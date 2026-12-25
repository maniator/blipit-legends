"""Builds the people: photo faces, arms, hands, collars and hats, at three levels of detail.

Run: python people.py <anny data dir> <folder of Rocketbox avatars> <work dir> [--clothes | --new]
`--clothes` skips the faces and beards, and needs only the avatar named in BODY.
`--new` builds only the faces that have no files yet, adds them to people.json and touches nothing else.
Writes people-{near,mid,far}.glb, faces/*, arm and beard textures, and people.json and rig.json.
"""

import json
import pickle
import sys
from pathlib import Path

import grip
import numpy as np
from athlete import BUILDS, MORPHS, REST, Athlete
from expressions import EXPRESSIONS
from garments import neckline, ramp
from glb import Writer
from helmet import helmet
from lod import LEVELS, ordered, simplify
from meshops import Nearest, clip, normals
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from part import ZONES, Part
from PIL import Image, ImageDraw, ImageFilter
from rig import full_weights, helpers, top_four
from rocketbox import BODY, Person, find, linear, rounded, save
from skin import landmarks
from wardrobe import HatBlock, cap, collar, undershirt

ROOT = REST.parents[2]
OUT = ROOT / "public/broadcast/characters"
RENDERER = ROOT / "src/renderer/characters"

# Who lends what. Every name is an avatar in Microsoft Rocketbox.
PLAYERS = [
    "sports-male-01", "sports-male-02", "sports-male-04", "business-male-02", "business-male-03", "business-male-05",
    "business-male-06", "construction-male-08", "male-adult-01", "male-adult-07", "male-adult-08", "male-adult-10",
    "male-adult-11", "male-adult-12", "male-adult-16", "male-adult-20", "medical-male-02", "police-male-07",
    "police-male-01", "military-male-06",
    "business-male-01", "business-male-04", "male-adult-02", "male-adult-04", "male-adult-09", "male-adult-15",
    "military-male-04", "military-male-05", "pilot-male-02", "pilot-male-03", "police-male-06", "sports-male-03",
]  # fmt: skip
VETERANS = ["male-adult-03", "male-adult-05", "male-adult-13", "male-adult-14", "business-male-07"]

# Faces with facial hair of their own; the others can be given some.
BEARDED = {
    "police-male-01", "police-male-07", "sports-male-01", "business-male-05", "construction-male-08", "male-adult-04",
    "male-adult-15", "pilot-male-02",
}  # fmt: skip
# Whose hair is made of several pieces, all needed; anyone else's loose ones are hats and scarves.
LOCKS = {"sports-male-03"}
# Who wore a ponytail, too long for a jersey: it is left off, and the hole it leaves is closed.
PONYTAIL = {"male-adult-09"}
# Whose neck is lit as if a stiff collar still pressed on it.
COLLARED = {"pilot-male-03"}
# Whose beards are lent out, one per color channel, with how shaded the skin around them is.
BARBER = {"police-male-01": 0.32, "police-male-07": 0.05, "sports-male-01": 0.05}
# Clean-shaven faces to compare them with.
SHAVEN = ["male-adult-01", "male-adult-08", "male-adult-11", "medical-male-02"]
# The part of the face map that a beard can cover: left, top, width, height.
JAW = (0.25, 0.36, 0.5, 0.3)

# Triangles at the near level. Paired parts count once.
BUDGET = {
    "head": 3000, "arm": 420, "wrist": 80, "hand": 1150, "collar": 380,
    "undershirt": 160, "cap": 1300, "helmet": 2600,
}  # fmt: skip
FIRMER = {"mid": {"cap": 1.3, "helmet": 1.3, "head": 1.1}, "far": {"cap": 1.8, "helmet": 1.5, "head": 1.4}}
# The left arm and hand fill the lower right corner of the avatars' body map, this wide and high.
ARM_U, ARM_V = 0.32, 0.54


class Tailor:
    """Shared measurements, and conversion of cut meshes into parts."""

    def __init__(self, data, avatars):
        self.athlete, self.avatars = Athlete(data), Path(avatars)
        self.joints = self.athlete.joints
        self.mark = landmarks(self.athlete)
        fingers = grip.finger_bones(self.path(BODY), self.joints)
        self.bones = helpers(self.athlete, self.athlete.vertices)
        self.bones += [(name, parent, at, driver, "grip", 1.0) for name, parent, at, driver in fingers]
        self.names = list(self.joints) + [b[0] for b in self.bones]
        count = self.athlete.mh.body_count
        self.body, self.shapes = Nearest(self.athlete.vertices[:count]), self.athlete.morphs()[:count]
        self.upper, self.elbow = self.joints["upperarm_l"], self.joints["lowerarm_l"]

    def path(self, avatar):
        return find(self.avatars, avatar)

    def person(self, avatar):
        return Person(self.path(avatar), self.joints, self.names, self.mark["eye"])

    def builds(self, v):
        """How each point moves with a heavier, leaner or stronger body. The head never changes."""
        out = np.zeros((len(v), len(MORPHS), 3))
        blend = self.body.blend(v, self.shapes[:, : len(BUILDS)], 6)
        out[:, : len(BUILDS)] = blend * (1 - ramp(v[:, 1], 1.50, 1.58) * (np.abs(v[:, 0]) < 0.15))[:, None, None]
        return out

    def part(self, name, zone, atlas, v, f, n, uv, w):
        w = full_weights(self.names, w, v, self.athlete)
        return Part(name, v, f, w, self.builds(v), zone, n=n, uv=uv, atlas=atlas)

    def along(self, v):
        """0 at the shoulder, 1 at the elbow; -1 on the trunk."""
        bone = self.elbow - self.upper
        t = (np.abs(v[:, :1]) * [1, 0, 0] + v * [0, 1, 1] - self.upper) @ bone / (bone @ bone)
        return np.where(np.abs(v[:, 0]) > 0.17, t, -1)


def rooted(tailor, neck, bare):
    """Carries the neck on down inside the jersey, or a bowed head lifts its cut edge into view."""
    v, f, n, uv, w = neck
    _, first, weld = np.unique(np.round(v, 5), axis=0, return_index=True, return_inverse=True)
    weld = weld.reshape(-1)
    edges = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    key = np.sort(weld[edges], 1)
    _, inverse, count = np.unique(key, axis=0, return_inverse=True, return_counts=True)
    rim = edges[(count[inverse.reshape(-1)] == 1) & (v[edges][:, :, 1].max(1) < 1.68) & (v[edges][:, :, 1].min(1) > 1.52)]
    torso, skin = Nearest(bare[0]), BVHTree.FromPolygons(bare[0].tolist(), bare[1].tolist())
    ids = np.unique(rim)
    row = np.full(len(v), -1)
    row[ids] = np.arange(len(ids))
    # The photo is only flesh a little way in from its border, so the added skin samples there.
    touching = f[np.isin(f, ids).any(1)]
    inner = np.array([touching[(touching == i).any(1)].ravel() for i in ids], object)
    flesh = uv[ids] + 0.4 * np.array([uv[k[~np.isin(k, ids)]].mean(0) - uv[i] if (~np.isin(k, ids)).any() else [0, 0] for i, k in zip(ids, inner)])
    top = ids
    for drop, inset in ((0.022, 0.004), (0.050, 0.010), (0.085, 0.014)):
        q = v[ids] * [1.12, 1, 1.12] - [0, drop, 0]
        for i, p in enumerate(q):
            at, normal, _, _ = skin.find_nearest(Vector(p))
            q[i] = np.array(at) - np.array(normal) * inset
        new = len(v) + np.arange(len(ids))
        a, b = row[rim[:, 0]], row[rim[:, 1]]
        side = np.concatenate([np.stack([top[b], top[a], new[a]], 1), np.stack([top[b], new[a], new[b]], 1)])
        v, f, uv = np.concatenate([v, q]), np.concatenate([f, side]), np.concatenate([uv, flesh])
        n = np.concatenate([n, n[ids]])
        share = ramp(np.array([drop]), 0.0, 0.05)
        w = np.concatenate([w, w[ids] * (1 - share) + torso.blend(q, bare[4], 4) * share])
        top = new
    return v, f, n, uv, w


def arm_and_hand(tailor, body):
    v, f, n, uv, w = rounded(*body)
    names = tailor.names
    share = lambda *stems: w[:, [i for i, b in enumerate(names) if b.split("_")[0] in stems]].sum(1)  # noqa: E731
    limb = share("upperarm", "lowerarm", "hand", *grip.FINGERS)
    left = np.where((limb > 0.6) & (v[:, 0] > 0), tailor.along(v) - 0.64, -1)
    wrist = tailor.joints["hand_l"]
    past = (v - wrist) @ np.array(tailor.athlete.hands["hand_l"]["direction"]) + 0.012
    uv = np.stack([(uv[:, 0] - 1 + ARM_U) / ARM_U, uv[:, 1] / ARM_V], 1)
    out = []
    for name, field in (("arm", np.minimum(left, 0.003 - past)), ("hand", np.minimum(left, past))):
        cv, cf, cn, cuv, cw = clip(v, f, field, n, uv, w)
        cn /= np.linalg.norm(cn, axis=1, keepdims=True)
        # The sleeve ends at 0.80: above that the arm sinks, or it shows through when the elbow is far back.
        cv = cv - cn * 0.016 * ramp(-tailor.along(cv), -0.80, -0.70)[:, None]
        out.append(tailor.part(name, name, "arm", cv, cf, cn, cuv, cw))
    # Fills the cuff of a fielder's glove, where the whole hand would poke through the leather.
    cv, cf, cn, cuv, cw = clip(v, f, np.minimum(left, np.minimum(past, 0.036 - past)), n, uv, w)
    sunk = ramp((cv - wrist) @ np.array(tailor.athlete.hands["hand_l"]["direction"]), 0, 0.022)
    out.append(tailor.part("wrist", "arm", "arm", cv - cn * 0.0065 * sunk[:, None], cf, cn, cuv, cw))
    return out


def wide_enough(part, names):
    """Rigid parts are made with the contract's bones only."""
    return np.pad(part.w, ((0, 0), (0, len(names) - part.w.shape[1])))


def arm_texture(image, normal):
    """Skin detail around a mean of one half, so one map serves every skin tone."""
    size = image.shape[0]
    island = lambda m: m[int(size * (1 - ARM_V)) :, int(size * (1 - ARM_U)) :]  # noqa: E731
    skin = linear(island(image).astype(float))
    lit = skin[skin.sum(-1) > 0.15]
    save(np.where(skin.sum(-1, keepdims=True) > 0.05, skin / np.median(lit, 0) * 0.5, 0.5), OUT / "arm.webp", (512, 896), 88)
    save(island(normal), OUT / "arm-normal.webp", (512, 896), 85)


def skin_tone(image):
    """Median linear color of the cheeks; all the avatars' face maps share one layout."""
    size = image.shape[0]
    box = lambda x0, x1, y0, y1: image[int(y0 * size) : int(y1 * size), int(x0 * size) : int(x1 * size)].reshape(-1, 3)  # noqa: E731
    cheeks = np.concatenate([box(0.37, 0.42, 0.33, 0.40), box(0.58, 0.63, 0.33, 0.40)])
    return np.median(linear(cheeks.astype(float)), 0)


def hair_tone(image):
    """Median linear color of the hair at the side of the head."""
    size = image.shape[0]
    return np.median(linear(image[int(0.09 * size) : int(0.2 * size), int(0.05 * size) : int(0.2 * size)].reshape(-1, 3).astype(float)), 0)


def beards(tailor):
    """How much hair covers each point of the jaw, for three beards that fit every face."""
    left, top, width, height = JAW
    size = (640, 384)

    def jaw(avatar):
        image = tailor.person(avatar).images["head_color"]
        s = image.shape[0]
        crop = image[int(top * s) : int((top + height) * s), int(left * s) : int((left + width) * s)]
        light = np.asarray(Image.fromarray(np.uint8(np.clip(crop @ [0.3, 0.55, 0.15], 0, 1) * 255)).resize(size, Image.LANCZOS), float) / 255
        # Relative to the cheeks beside the nose, which are bare on everyone.
        return light / np.median(light[:26, 230:270])

    soft = lambda m, r: np.asarray(Image.fromarray(np.uint8(np.clip(m / 2, 0, 1) * 255)).filter(ImageFilter.GaussianBlur(r)), float) / 127.5  # noqa: E731
    bare = soft(np.mean([jaw(a) for a in SHAVEN], 0), 5)
    y, x = np.mgrid[0 : size[1], 0 : size[0]]
    x, y = left + (x + 0.5) / size[0] * width, top + (y + 0.5) / size[1] * height
    # Not on the nose or the lips, and thinning out toward the border of the patch.
    lips = ramp(np.hypot((x - 0.5) / 0.054, (y - 0.4045) / 0.0165), 0.85, 1.2)
    nose = ramp(y, 0.362, 0.372) + ramp(np.abs(x - 0.5), 0.05, 0.07)
    border = ramp(np.minimum(x - left, left + width - x), 0, 0.05) * ramp(top + height - y, 0.05, 0.11)
    sideburns = ramp(np.abs(x - 0.5), 0.15, 0.18) * (1 - ramp(y, 0.42, 0.45))
    keep = lips * np.clip(nose, 0, 1) * border * (1 - sideburns)
    hair = [np.clip((1 - jaw(a) / bare - shade) / (0.77 - shade), 0, 1) * keep for a, shade in BARBER.items()]
    save(np.stack(hair, -1), OUT / "beards.webp", size, 80)


def write(writer, name, part, faces, weights, shapes=MORPHS):
    keep, f = ordered(faces, len(part.v))
    joints, share = top_four(weights[keep])
    writer.mesh(name, f, part.v[keep], part.n[keep], part.uv[keep], joints, share, part.z[keep], part.m[keep], shapes)
    return len(f)


def budget(name, level):
    return int(BUDGET[name] * LEVELS[level] * FIRMER.get(level, {}).get(name, 1))


def lit_lids(v, f, n, blink):
    """An open eye folds its lid away from the light, so lids are lit the way they face when shut."""
    _, first, weld = np.unique(np.round(v, 5), axis=0, return_index=True, return_inverse=True)
    weld = weld.reshape(-1)
    shut = normals((v + blink)[first], weld[f])[weld]
    moved = np.linalg.norm(blink, axis=1)
    share = ramp(moved / moved.max(), 0.1, 0.5)[:, None]
    n = n * (1 - share) + shut * share
    return n / np.linalg.norm(n, axis=1, keepdims=True)


def bare_head(person, locks=False):
    """Head triangles without uniform caps, helmets and scarves: the face's own piece, eyes and mouth."""
    if locks:
        return person.is_head
    label, uv, at = person.islands(), person.uv[person.f], person.v[person.corner[person.f]]
    pieces = {i: label == i for i in np.unique(label[person.is_head])}
    face = max(pieces, key=lambda i: pieces[i].sum())
    inner = lambda m: (uv[m].max((0, 1)) < [0.35, 0.40]).all() and at[m][..., 1].mean() < 1.73  # noqa: E731
    return person.is_head & np.isin(label, [i for i, m in pieces.items() if i == face or inner(m)])


def pressed(v):
    """Long hair that lies closer to the head, as it does under a cap."""
    middle, reach = np.array([0, 0.03]), np.array([0.092, 0.115])
    out = (v[:, [0, 2]] - middle) / reach
    far = np.linalg.norm(out, axis=1)
    # The face stays as it is; nothing but hair is this far from the middle.
    share = np.maximum(ramp(-v[:, 2], -0.105, -0.085), ramp(np.abs(v[:, 0]), 0.082, 0.090)) * ramp(v[:, 1], 1.55, 1.60)
    near = np.where(far > 1, 1 + 0.3 * (far - 1), far) / np.maximum(far, 1e-6)
    v = v.copy()
    v[:, [0, 2]] = middle + out * reach * (1 + share * (near - 1))[:, None]
    return v


def plugged(v, f, n, uv, w):
    """Closes every hole at the back of the hair with a fan of triangles."""
    _, weld = np.unique(np.round(v, 5), axis=0, return_inverse=True)
    weld = weld.reshape(-1)
    edges = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    _, inverse, count = np.unique(np.sort(weld[edges], 1), axis=0, return_inverse=True, return_counts=True)
    rim = edges[(count[inverse.reshape(-1)] == 1) & (v[edges][:, :, 2].max(1) < -0.02) & (v[edges][:, :, 1].min(1) > 1.60)]
    ids = np.unique(rim)
    # Points of its own, all in one dark spot of the hair: across a seam the picture would run wild.
    middle = lambda x: x[ids].mean(0, keepdims=True)  # noqa: E731
    fan = np.stack([np.arange(len(rim)) * 2 + 1, np.arange(len(rim)) * 2, np.full(len(rim), rim.size)], 1) + len(v)
    grown = [np.concatenate([x, x[rim.ravel()], middle(x)]) for x in (v, n, w)]
    grown[1] /= np.linalg.norm(grown[1], axis=1, keepdims=True)
    uv = np.concatenate([uv, np.tile([[0.12, 0.84]], (rim.size + 1, 1))])
    return grown[0], np.concatenate([f, fan]), grown[1], uv, grown[2]


def bare_neck(v, f, n):
    """Lights the neck by its own shape, where the avatar leaned it into a stiff collar."""
    _, first, weld = np.unique(np.round(v, 5), axis=0, return_index=True, return_inverse=True)
    weld = weld.reshape(-1)
    share = ramp(-v[:, 1], -1.605, -1.585)[:, None]
    n = n * (1 - share) + normals(v[first], weld[f])[weld] * share
    return n / np.linalg.norm(n, axis=1, keepdims=True)


def worn(image, f, uv):
    """Blackens what no triangle shows: collars, badges and caps would only cost download."""
    size = image.shape[0]
    mask = Image.new("L", (size, size))
    draw = ImageDraw.Draw(mask)
    for corners in (uv[f] * [1, -1] + [0, 1]) * size:
        draw.polygon([tuple(p) for p in corners], fill=255)
    # A rim around it, for the smaller copies of the picture that are used from afar.
    kept = np.asarray(mask.resize((size // 8, size // 8), Image.BOX).filter(ImageFilter.MaxFilter(9)).resize((size, size)))
    return image * (kept > 0)[..., None]


def faces(tailor, bare, avatars):
    folder = OUT / "faces"
    folder.mkdir(exist_ok=True)
    people = []
    for avatar in avatars:
        person = tailor.person(avatar)
        v, f, n, uv, w = person.cut(bare_head(person, avatar in LOCKS))
        if avatar in LOCKS:
            v = pressed(v)
        if avatar in PONYTAIL:
            v, f, n, uv, w = plugged(v, f, n, uv, w)
        # Collarbones stay under the jersey when the shoulders move.
        sunk = ramp(neckline(v), 0.0, 0.02) * ramp(-v[:, 1], -1.60, -1.56)
        v, f, n, uv, w = rooted(tailor, (v - n * 0.010 * sunk[:, None], f, n, uv, w), bare)
        if avatar in COLLARED:
            n = bare_neck(v, f, n)
        moving = np.zeros((len(v), len(EXPRESSIONS), 3))
        moving[: len(person.source)] = person.expressions[person.source]
        lit = lit_lids(v, f, n, moving[:, list(EXPRESSIONS).index("blink")])
        part = tailor.part("head", "skin", "face", v, f, n, uv, w)
        still = moving[:, :0]
        writer, sizes = Writer("MIT, Copyright (c) 2020 Microsoft"), {}
        for level in LEVELS:
            head = simplify(part, budget("head", level), part.w, tailor.names)
            # Nobody can read a face from further away.
            part.n, part.m = (lit, moving) if level == "near" else (n, still)
            sizes[level] = write(writer, level, part, head, part.w, list(EXPRESSIONS))
            part.n = n
        size = writer.save(folder / f"{avatar}.glb")
        save(worn(person.images["head_color"], f, uv), folder / f"{avatar}.webp", (1024, 1024), 78)
        save(worn(person.images["head_normal"], f, uv), folder / f"{avatar}-normal.webp", (512, 512), 82)
        tone = [round(float(c), 4) for c in skin_tone(person.images["head_color"])]
        hair = [round(float(c), 4) for c in hair_tone(person.images["head_color"])]
        people.append({"face": avatar, "tone": tone, "hair": hair, "veteran": avatar in VETERANS, "bearded": avatar in BEARDED})
        print(f"{avatar:22} {size / 1024:5.0f} KB  {sizes}  tone {tone}")
    return people


if __name__ == "__main__":
    tailor = Tailor(sys.argv[1], sys.argv[2])
    names = tailor.names
    body = tailor.person(BODY)
    bare = body.cut(body.is_body)
    everyone, listed = [*PLAYERS, *VETERANS], RENDERER / "people.json"
    if "--new" in sys.argv:
        known = json.loads(listed.read_text())
        built = {p["face"]: p for p in known + faces(tailor, bare, [a for a in everyone if a not in {p["face"] for p in known}])}
        listed.write_text(json.dumps([built[a] for a in everyone], indent=2) + "\n")
        sys.exit()
    sewn = pickle.loads((Path(sys.argv[3]) / "parts.pickle").read_bytes())["jersey"]
    shirt = sewn.v, sewn.f, sewn.n, np.zeros((len(sewn.v), 2)), wide_enough(sewn, names)
    parts = [
        tailor.part("collar", "collar", "plain", *collar(tailor, shirt)),
        tailor.part("undershirt", "undershirt", "plain", *undershirt(bare)),
        *arm_and_hand(tailor, bare),
    ]
    block = HatBlock(tailor.athlete)
    head = helmet(block.carry)
    head.uv = np.zeros((len(head.v), 2))
    for hat in (cap(block), head):
        hat.w = wide_enough(hat, names)
        parts.append(hat)

    arm_texture(body.images["body_color"], body.images["body_normal"])
    if "--clothes" not in sys.argv:
        beards(tailor)
    for level in LEVELS:
        writer = Writer("MIT, Copyright (c) 2020 Microsoft; hats GPL-3.0")
        counts = {p.name: write(writer, p.name, p, simplify(p, budget(p.name, level), p.w, names), p.w) for p in parts}
        size = writer.save(OUT / f"people-{level}.glb")
        print(f"people-{level}.glb {size / 1024:5.0f} KB", counts)

    if "--clothes" not in sys.argv:
        listed.write_text(json.dumps(faces(tailor, bare, everyone), indent=2) + "\n")
    hand = next(p for p in parts if p.name == "hand")
    places = {b[0]: b[2] for b in tailor.bones}
    poses = grip.holds(grip.Hand(hand, names, places, tailor.joints, tailor.athlete.hands["hand_l"]))
    rig = {
        "zones": ZONES,
        "morphs": MORPHS,
        "leans": grip.LEANS,
        "helpers": [
            {"name": n, "parent": parent, "position": [round(float(x), 4) for x in at], "driver": driver, "mode": mode, "share": share}
            | poses.get(n, {})
            for n, parent, at, driver, mode, share in tailor.bones
        ],
    }
    (RENDERER / "rig.json").write_text(json.dumps(rig, indent=2) + "\n")
