"""Head, forearms and hands from the base mesh, plus hair grown off the scalp and jaw."""

import numpy as np
from garments import collar, ramp, sleeve
from meshops import Nearest, clip, normals, smooth, triangulate
from part import Part
from PIL import Image


def landmarks(athlete):
    mh, v = athlete.mh, athlete.vertices
    cube = lambda n: v[mh.base.cubes[n]].mean(0)  # noqa: E731
    # The rig's mouth joint sits inside the skull, so find the lips from their texture mask.
    lips = np.asarray(Image.open(mh.root / "textures/mpfb_lips.jpg"), float) / 255
    pairs = {(a, b) for f, u, g in zip(mh.base.faces, mh.base.face_uvs, mh.base.face_groups) if g == "body" for a, b in zip(f, u)}
    size = lips.shape[0] - 1
    red = [a for a, b in pairs if lips[int((1 - mh.base.uvs[b][1]) * size), int(mh.base.uvs[b][0] * size)] > 0.5]
    # The ears are whatever MakeHuman's ear shape sliders move.
    ears = []
    for side in "lr":
        for slider, least in (("wing-incr", 0.15), ("shape-round", 0.5)):
            index, delta = mh.target(f"ears/{side}-ear-{slider}")
            size = np.linalg.norm(delta, axis=1)
            ears.append(index[size > least * size.max()])
    ears = v[np.concatenate(ears)]
    return {"ear": Nearest(ears), "ear_front": ears[:, 2].max(), "eye": cube("joint-l-eye"), "mouth": v[red].mean(0) * [0, 1, 1], "head": athlete.joints["head"], "neck": athlete.joints["neck_01"]}


def surface(athlete, *groups):
    """Triangles with one vertex per position and texture coordinate."""
    base = athlete.mh.base
    pairs, faces = {}, []
    for f, u, g in zip(base.faces, base.face_uvs, base.face_groups):
        if g not in groups:
            continue
        ids = [pairs.setdefault((a, b), len(pairs)) for a, b in zip(f, u)]
        faces += [[ids[0], ids[i], ids[i + 1]] for i in range(1, len(ids) - 1)]
    pairs = np.array(list(pairs))
    source = pairs[:, 0]
    whole = triangulate(athlete.group(*groups))
    n = normals(athlete.vertices, whole)[source]
    return athlete.vertices[source], np.array(faces), n, athlete.bone_weights()[source], athlete.morphs()[source], base.uvs[pairs[:, 1]]


def cut(name, zone, data, value, density=1.0):
    v, f, n, w, m, uv = data
    v, f, n, w, m, uv = clip(v, f, value, n, w, m, uv)
    n /= np.linalg.norm(n, axis=1, keepdims=True)
    return Part(name, v, f, w, m, zone, n=n, uv=uv, atlas="skin", density=density)


def rim(mark, v):
    """Height of the hat line: level above the brow, dropping behind the ears."""
    back = ramp(-v[:, 2], -0.09, 0.05)
    return mark["eye"][1] + 0.047 - 0.030 * back


def head(athlete, mark):
    data = surface(athlete, "body")
    v, uv = data[0], data[5]
    # Only the front of the mouth is kept, so closed lips never show daylight.
    mouth_lining = (uv[:, 0] > 0.75) & (uv[:, 1] < 0.142) & (v[:, 2] < mark["mouth"][2] - 0.022)
    # Skin under the jersey ends soon and sinks, so shrugging shoulders never push it through.
    below = collar(v) - v[:, 1]
    data = (v - data[2] * 0.012 * ramp(below, 0.004, 0.022)[:, None], *data[1:])
    value = np.minimum(0.024 - below, 0.130 - np.abs(v[:, 0]))
    value = np.minimum(value, rim(mark, v) + 0.022 - v[:, 1])
    value[mouth_lining] = -1
    return cut("head", "skin", data, value)


def eyes(athlete):
    data = surface(athlete, "helper-l-eye", "helper-r-eye")
    v = data[0]
    side = np.sign(v[:, 0])
    uv = np.zeros((len(v), 2))
    for s in (-1, 1):
        pick = side == s
        q = v[pick] - v[pick].mean(0)
        r = np.linalg.norm(q, axis=1).max()
        uv[pick] = q[:, :2] / r  # looks straight ahead; the baker paints this tile
    front = np.concatenate([np.where(side[data[1]].mean(1) != 0, 1, 0)])
    keep = np.array([data[2][t].mean(0)[2] > 0.05 for t in data[1]]) & (front > 0)
    part = Part("eyes", data[0], data[1], data[3], data[4], "eye", n=data[2], uv=uv, atlas="eye")
    old = part.uv
    used = part.keep(keep)
    part.uv = old[used]
    return part


def arm_and_hand(athlete):
    data = surface(athlete, "body")
    v = data[0]
    along = np.where((v[:, 0] > 0.2) & (v[:, 1] > 0.9), sleeve(athlete, v), -1)
    wrist, d = athlete.joints["hand_l"], np.array(athlete.hands["hand_l"]["direction"])
    past = np.where((v[:, 0] > 0.3) & (v[:, 1] > 0.9), (v - wrist) @ d + 0.012, -1)
    # Fills the cuff of a fielder's glove, where the whole hand would poke through the leather.
    wrist = cut("wrist", "arm", data, np.minimum(past, 0.036 - past))
    wrist.v -= wrist.n * 0.0065 * ramp(np.array((wrist.v - athlete.joints["hand_l"]) @ d), 0.0, 0.022)[:, None]
    return cut("arm", "arm", data, np.minimum(along - 0.60, -past + 0.003)), cut("hand", "hand", data, past), wrist


def hairline(mark, v):
    """Positive where scalp hair grows, for the part of the head below a hat."""
    eye, z = mark["eye"], v[:, 2]
    # Temples: recede from the hat line down to a narrow sideburn in front of the ear.
    front = mark["ear_front"] + 0.011 + 0.30 * np.clip(v[:, 1] - eye[1] + 0.005, 0, 1)
    sideburn = np.minimum(front - z, v[:, 1] - (eye[1] - 0.026))
    ragged = 0.0022 * np.sin(v[:, 0] * 410) + 0.0016 * np.sin(v[:, 0] * 930 + 1)
    low = eye[1] - 0.070 - 0.010 * np.exp(-((v[:, 0] / 0.030) ** 2)) + ragged  # dips at the middle of the neck
    nape = np.minimum(0.055 - z, v[:, 1] - (low + 0.35 * np.clip(z + 0.02, 0, 1)))
    return np.minimum(np.maximum(sideburn, nape), mark["ear"].distance(v) - 0.003)


def beard_line(mark, v):
    """Positive where stubble grows: jaw, chin and moustache."""
    eye, mouth = mark["eye"], mark["mouth"]
    x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]
    cheek = mouth[1] + 0.004 + 1.25 * np.clip(x - 0.032, 0, 1)  # climbs to the sideburns
    jaw = np.minimum(cheek - y, y - (mouth[1] - 0.085 + 0.45 * np.clip(0.12 - z, 0, 0.12)))
    jaw = np.minimum(jaw, z - 0.035 - (mark["ear_front"] - 0.030) * ramp(y, eye[1] - 0.066, eye[1] - 0.045))
    lips = 0.011 - np.linalg.norm(np.stack([x * 0.42, y - mouth[1]], 1), axis=1)
    upper = np.minimum(mouth[1] + 0.021 - y, 0.034 - x)
    full = np.minimum(np.maximum(jaw, np.minimum(upper, y - mouth[1])), eye[1] - 0.032 - y)
    return np.where(lips > 0, -lips, full)


def weld(part):
    """Joins vertices split by a texture seam, which would part when the surface is lifted."""
    _, first, index = np.unique(np.round(part.v, 6), axis=0, return_index=True, return_inverse=True)
    for name in ("v", "n", "w", "m", "z", "uv"):
        setattr(part, name, getattr(part, name)[first])
    part.f = index.reshape(-1)[part.f]
    return part


def shell(athlete, mark, name, line, depth, steps=3):
    data = surface(athlete, "body")
    v = data[0]
    value = np.where((v[:, 1] > mark["neck"][1] - 0.03) & (np.abs(v[:, 0]) < 0.12), line(mark, v), -1)
    value = np.minimum(value, rim(mark, v) + 0.012 - v[:, 1])
    part = weld(cut(name, "hair", data, value))
    # Clippers fade the back and sides: hair thins toward the neck.
    grow = np.clip(line(mark, part.v) / np.where(part.v[:, 2] < 0.03, 0.032, 0.014), 0, 1)
    lift = 0.0022 * np.clip(grow * 4, 0, 1) - 0.0008 + depth(mark, part.v) * grow
    part.v = part.v + smooth(part.n, part.f, 4) * lift[:, None]
    part.n = normals(part.v, part.f)
    return part


def hair(athlete, mark):
    # Hats squeeze hair flat near the rim, so it only gains body below it.
    # In front of the ears it stays cropped.
    free = lambda mark, v: ramp(rim(mark, v) - v[:, 1], 0.0, 0.035) * (1 - 0.9 * ramp(v[:, 2], mark["ear_front"] - 0.030, mark["ear_front"]))  # noqa: E731
    short = shell(athlete, mark, "hair_short", hairline, lambda k, v: 0.0008 + 0.004 * free(k, v))
    full = shell(athlete, mark, "hair_full", hairline, lambda k, v: 0.0010 + 0.011 * free(k, v))
    return [short, full]
