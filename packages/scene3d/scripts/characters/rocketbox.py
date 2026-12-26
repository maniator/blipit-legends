"""Reads Microsoft Rocketbox avatars and moves them onto the broadcast skeleton.

Rocketbox (MIT, Copyright (c) 2020 Microsoft) supplies the faces, arms, hands and the cloth that
uniforms are cut from. Every avatar shares one skeleton and texture layout, so parts mix freely.
"""

from pathlib import Path

import numpy as np
from garments import ramp
from expressions import EXPRESSIONS
from grip import FINGERS, frame
from PIL import Image

ONE = {"Pelvis": "pelvis", "Spine": "spine_01", "Spine1": "spine_02", "Spine2": "spine_03", "Neck": "neck_01"}
LIMB = {
    "Clavicle": "clavicle", "UpperArm": "upperarm", "Forearm": "lowerarm", "Hand": "hand",
    "Thigh": "thigh", "Calf": "calf", "Foot": "foot", "Toe0": "ball",
}  # fmt: skip
NEXT = {"upperarm": "lowerarm", "lowerarm": "hand", "thigh": "calf", "calf": "foot"}
# An athlete is thicker than an office worker: each limb and the neck swell about their bone.
GROWTH = {"neck_01": 1.10, "upperarm": 1.12, "lowerarm": 1.10, "thigh": 1.10, "calf": 1.08}
# The body whose neck, arms and hands everyone shares, and that uniforms are cut for.
BODY = "sports-male-04"
HIP_HEIGHT = 0.950  # measured on the avatar's thigh, so that the crotch keeps its height


def bone_of(name):
    """Our bone for one of Rocketbox's; anything in the face belongs to the head."""
    name = name.replace("Bip01 ", "")
    if name in ONE:
        return ONE[name]
    if name[1:2] == " ":
        side, rest = name[0].lower(), name[2:]
        if rest in LIMB:
            return f"{LIMB[rest]}_{side}"
        if rest.startswith("Finger"):
            joint = int(rest[7]) + 1 if len(rest) == 8 else 1
            return f"{FINGERS[int(rest[6])]}_{joint}_{side}"
    return "head"


def find(folder, avatar):
    """An avatar's model: a .glb file of its name, or the .fbx file with face shapes in Microsoft's own repository."""
    glb = Path(folder) / f"{avatar}.glb"
    if glb.exists():
        return glb
    name = "_".join(word.capitalize() for word in avatar.split("-"))
    return next(Path(folder).glob(f"Assets/Avatars/*/{name}/Export/{name}_facial.fbx"))


def photos(path, materials):
    """The pictures that lie beside an .fbx file, as float images. A folder can hold those of another avatar too."""
    images = {}
    for part in ("head", "body"):
        owner = next(m for m in materials if m.endswith(f"_{part}"))
        for kind in ("color", "normal"):
            for file in (path.parents[1] / "Textures").glob(f"{owner}_{kind}*.tga"):
                images[f"{part}_{kind}"] = np.asarray(Image.open(file).convert("RGB"), np.float32) / 255
    return images


def load(path):
    """Plain arrays of an avatar's mesh, y up, in metres. Textures come as float images."""
    import bpy

    bpy.ops.wm.read_factory_settings(use_empty=True)
    fbx = path.suffix == ".fbx"
    (bpy.ops.import_scene.fbx if fbx else bpy.ops.import_scene.gltf)(filepath=str(path))
    item = max((o for o in bpy.data.objects if o.type == "MESH"), key=lambda o: len(o.data.vertices))
    rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    mesh, world = item.data, np.array(item.matrix_world)
    upright = lambda p: np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1)  # noqa: E731
    v = np.array([x.co for x in mesh.vertices]) @ world[:3, :3].T + world[:3, 3]
    n = np.array([x.vector for x in mesh.corner_normals]) @ world[:3, :3].T
    names = [b.name for b in rig.data.bones]
    heads = np.array([rig.matrix_world @ b.head_local for b in rig.data.bones])
    group = [names.index(g.name) if g.name in names else -1 for g in item.vertex_groups]
    w = np.zeros((len(v), len(names)))
    for x in mesh.vertices:
        for g in x.groups:
            if group[g.group] >= 0:
                w[x.index, group[g.group]] += g.weight
    shapes = {}
    for name, mix in EXPRESSIONS.items():
        blend = np.zeros_like(v)
        for key, amount in mix.items():
            block = mesh.shape_keys.key_blocks[key]
            moved, still = np.empty(len(v) * 3), np.empty(len(v) * 3)
            block.data.foreach_get("co", moved)
            mesh.shape_keys.reference_key.data.foreach_get("co", still)
            blend += amount * (moved - still).reshape(-1, 3)
        shapes[name] = upright(blend @ world[:3, :3].T)
    mesh.calc_loop_triangles()
    images = photos(path, [m.name for m in mesh.materials]) if fbx else {}
    for image in () if fbx else bpy.data.images:
        kind = next((k for k in ("head_color", "head_normal", "body_color", "body_normal") if k in image.name), None)
        if kind and image.size[0]:
            pixels = np.empty(image.size[0] * image.size[1] * 4, np.float32)
            image.pixels.foreach_get(pixels)
            images[kind] = pixels.reshape(image.size[1], image.size[0], 4)[::-1, :, :3].copy()
    return {
        "v": upright(v), "n": upright(n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)), "w": w / np.maximum(w.sum(1, keepdims=True), 1e-6),
        "uv": np.array([x.uv for x in mesh.uv_layers[0].data]), "corner": np.array([x.vertex_index for x in mesh.loops]),
        "f": np.array([t.loops for t in mesh.loop_triangles]), "material": np.array([t.material_index for t in mesh.loop_triangles]),
        "materials": [m.name for m in mesh.materials], "bones": names, "shapes": shapes, "heads": upright(heads), "images": images,
    }  # fmt: skip


def turn(a, b):
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    v = np.cross(a, b)
    k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + k + k @ k / (1 + a @ b)


class Person:
    """An avatar standing in our bind pose. `names` lists the bones its weights cover."""

    def __init__(self, path, joints, names, eye):
        raw = load(path)
        self.images, self.f, self.corner, self.uv = raw["images"], raw["f"], raw["corner"], raw["uv"]
        at = lambda bone: raw["heads"][raw["bones"].index(f"Bip01 {bone}")]  # noqa: E731
        own = {}
        for s in "LR":
            low = s.lower()
            for theirs, ours in LIMB.items():
                own[f"{ours}_{low}"] = at(f"{s} {theirs}")
            own[f"thigh_{low}"] = own[f"thigh_{low}"] * [1, 0, 1] + [0, HIP_HEIGHT, 0]
            own[f"fingers_{low}"] = np.mean([at(f"{s} Finger{k}") for k in (1, 2, 3, 4)], 0)
            own[f"thumb_{low}"] = at(f"{s} Finger0")
        shift = (eye - at("LEye")) * [0, 1, 1]
        v, n, corner = raw["v"], raw["n"], raw["corner"]
        w = np.zeros((len(v), len(names)))
        for i, bone in enumerate(raw["bones"]):
            w[:, names.index(bone_of(bone))] += raw["w"][:, i]
        out, bent = np.zeros_like(v), np.zeros_like(n)
        for i, bone in enumerate(names):
            if w[:, i].max() == 0:
                continue
            moved, r = self.move(bone, v, own, joints, shift)
            out += w[:, i, None] * moved
            bent += w[corner, i, None] * (n @ r.T)
        self.w, self.names = w, names
        self.v = self.broaden(out)
        self.n = bent / np.maximum(np.linalg.norm(bent, axis=1, keepdims=True), 1e-6)
        self.raw = v
        # The head is only ever moved, never turned, so its shapes fit as they are.
        self.expressions = np.stack(list(raw["shapes"].values()), 1)
        head = next(i for i, m in enumerate(raw["materials"]) if "head" in m)
        body = next(i for i, m in enumerate(raw["materials"]) if "body" in m)
        self.is_head, self.is_body = raw["material"] == head, raw["material"] == body

    @staticmethod
    def move(bone, v, own, joints, shift):
        stem, side = (bone[:-2], bone[-2:]) if bone[-2] == "_" else (bone, "")
        if stem in NEXT:
            child = NEXT[stem] + side
            r = turn(own[child] - own[bone], joints[child] - joints[bone])
            axis = own[child] - own[bone]
            length = np.linalg.norm(axis)
            axis = axis / length
            q = v - own[bone]
            along = q @ axis
            stretch = np.linalg.norm(joints[child] - joints[bone]) / length
            grow = (1 + (GROWTH[stem] - 1) * np.clip(1.15 - np.abs(along / length - 0.45) * 1.1, 0, 1))[:, None]
            if stem == "thigh":  # not across the middle, where the legs meet
                grow = np.where(q[:, :1] * np.sign(own[bone][0]) > -0.02, grow, 1)
            q = (q - np.outer(along, axis)) * grow + np.outer(along + np.clip(along, 0, length) * (stretch - 1), axis)
            return q @ r.T + joints[bone], r
        if stem == "hand" or stem.split("_")[0] in FINGERS:
            basis = lambda d: frame(d[f"fingers{side}"] - d[f"hand{side}"], d[f"thumb{side}"] - d[f"hand{side}"])  # noqa: E731
            r = basis(joints) @ basis(own).T
            return (v - own[f"hand{side}"]) @ r.T + joints[f"hand{side}"], r
        if stem in ("foot", "ball"):
            return v - own[f"foot{side}"] + joints[f"foot{side}"], np.eye(3)
        if stem == "neck_01":
            base, axis = np.array([0, 1.50, -0.030]), np.array([0, 0.12, 0.030])
            axis = axis / np.linalg.norm(axis)
            radius = v - base - np.outer((v - base) @ axis, axis)
            return v + radius * ((GROWTH[stem] - 1) * (1 - ramp(v[:, 1], 1.545, 1.60)))[:, None] + shift, np.eye(3)
        return v + shift, np.eye(3)

    def share(self, *stems):
        return self.w[:, [i for i, n in enumerate(self.names) if n.split("_")[0] in stems]].sum(1)

    def broaden(self, v):
        """Chest and trapezius of someone who lifts."""
        trunk = [self.names.index(n) for n in ("spine_02", "spine_03", "clavicle_l", "clavicle_r", "neck_01")]
        chest = ramp(v[:, 1], 1.20, 1.36) * (1 - ramp(v[:, 1], 1.46, 1.53)) * self.w[:, trunk].sum(1)
        v = v + chest[:, None] * ((v - [0, 0, 0.02]) * [0.045, 0, 0.05])
        slope = np.exp(-(((np.abs(v[:, 0]) - 0.085) / 0.045) ** 2)) * ramp(v[:, 1], 1.46, 1.50)
        v[:, 1] += 0.010 * slope * (1 - self.w[:, self.names.index("head")])
        return v

    def cut(self, faces):
        """(v, f, n, uv, w) of some triangles, with one vertex per position, normal and texel."""
        f = self.f[faces]
        key = np.round(np.concatenate([self.v[self.corner], self.uv, self.n], 1), 5)
        use = np.unique(f)
        _, first, inverse = np.unique(key[use], axis=0, return_index=True, return_inverse=True)
        lut = np.zeros(len(key), int)
        lut[use] = inverse.reshape(-1)
        pick = use[first]
        self.source = self.corner[pick]  # which original vertex each one came from
        return self.v[self.corner[pick]], lut[f], self.n[pick], self.uv[pick], self.w[self.corner[pick]]

    def islands(self):
        """Label per triangle: pieces of the mesh that are not sewn together in the texture."""
        key = np.round(np.concatenate([self.raw[self.corner], self.uv], 1), 5)
        _, joined = np.unique(key, axis=0, return_inverse=True)
        f = joined.reshape(-1)[self.f]
        parent = np.arange(f.max() + 1)

        def root(x):
            while parent[x] != x:
                parent[x] = parent[parent[x]]
                x = parent[x]
            return x

        for a, b, c in f:
            parent[root(a)] = root(b)
            parent[root(b)] = root(c)
        return np.array([root(x) for x in f[:, 0]])


def rounded(v, f, n, uv, w):
    """Splits every triangle in four; new points bulge along the normals, so outlines round off."""
    _, weld = np.unique(np.round(v, 4), axis=0, return_inverse=True)
    weld = weld.reshape(-1)
    shared = np.zeros((weld.max() + 1, 3))
    np.add.at(shared, weld, n)
    s = shared[weld]
    s /= np.maximum(np.linalg.norm(s, axis=1, keepdims=True), 1e-6)
    e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1)
    e, index = np.unique(e, axis=0, return_inverse=True)
    ab, bc, ca = index.reshape(3, -1) + len(v)
    a, b = e.T
    d = v[b] - v[a]
    bulge = (np.sum(d * s[b], 1)[:, None] * s[b] - np.sum(d * s[a], 1)[:, None] * s[a]) / 8
    half = lambda x: np.concatenate([x, (x[a] + x[b]) / 2])  # noqa: E731
    n2 = half(n)
    p, q, r = f.T
    faces = np.concatenate([np.stack(x, 1) for x in ((p, ab, ca), (q, bc, ab), (r, ca, bc), (ab, bc, ca))])
    return np.concatenate([v, (v[a] + v[b]) / 2 + bulge]), faces, n2 / np.maximum(np.linalg.norm(n2, axis=1, keepdims=True), 1e-6), half(uv), half(w)


def linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def save(image, path, size, quality):
    pixels = Image.fromarray(np.round(np.clip(image, 0, 1) * 255).astype(np.uint8))
    pixels.resize(size, Image.LANCZOS).save(Path(path), quality=quality, method=6)
