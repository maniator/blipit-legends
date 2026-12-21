"""Turns the cached parts into the shipped textures, models and rig description.

Run: python build.py <anny data dir> <work dir>
"""

import json
import pickle
import sys
from pathlib import Path

import numpy as np
import occlusion
import paint_kit
import paint_skin
from athlete import MORPHS, REST, Athlete
from glb import Writer
from lod import LEVELS, STANDOFF, budget, ordered, simplify
from part import ZONES
from PIL import Image
from rig import full_weights, helpers, top_four
from skin import landmarks
from unwrap import pack

ROOT = REST.parents[4]
OUT = ROOT / "public/broadcast/characters"
KIT, SKIN = 2048, 2048


def save(name, image, quality=90):
    pixels = np.round(np.clip(image, 0, 1) * 255).astype(np.uint8)[::-1]
    path = OUT / f"{name}.webp"
    Image.fromarray(pixels).save(path, quality=quality, method=6)
    print(f"{path.name:18} {path.stat().st_size / 1024:7.0f} KB")


def normal_image(n):
    n = n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
    return n * 0.5 + 0.5


if __name__ == "__main__":
    athlete, work = Athlete(sys.argv[1]), Path(sys.argv[2])
    parts = pickle.loads((work / "parts.pickle").read_bytes())
    OUT.mkdir(parents=True, exist_ok=True)
    shaded = work / "ao.npz"
    if shaded.exists() and all(len(v) == len(parts[k].v) for k, v in np.load(shaded).items()):
        for k, v in np.load(shaded).items():
            parts[k].ao = v
    else:
        occlusion.bake(parts)
        np.savez(shaded, **{k: p.ao for k, p in parts.items()})

    bones = helpers(athlete, athlete.vertices)
    contract = list(athlete.joints)
    names = contract + [b[0] for b in bones]
    mark = landmarks(athlete)
    kit = [p for p in parts.values() if p.atlas == "kit"]
    pack(kit, KIT)
    sources = {}
    for part in parts.values():
        if part.atlas != "kit":
            sources[part.name], part.uv = part.uv, paint_skin.layout(part, mark)
    weights = {
        p.name: full_weights(names, np.pad(p.w, ((0, 0), (0, len(bones)))), p.v, athlete, p.name in ("hand", "wrist")) for p in parts.values()
    }
    levels = {
        level: {p.name: simplify(p, budget(p, level), weights[p.name], names) for p in parts.values()}
        for level in LEVELS
    }

    normal, mask, _ = paint_kit.paint(athlete, kit, levels["near"], KIT)
    save("kit-normal", normal_image(normal)), save("kit-mask", mask, 88)
    normal, mask = paint_skin.paint(athlete, parts, sources, levels["near"], SKIN)
    save("skin-normal", normal_image(normal)), save("skin-mask", mask, 92)

    for level, faces in levels.items():
        writer = Writer()
        for part in parts.values():
            keep, f = ordered(faces[part.name], len(part.v))
            joints, share = top_four(weights[part.name][keep])
            v = part.v + part.n * STANDOFF.get(level, {}).get(part.name, 0)
            writer.mesh(part.name, f, v[keep], part.n[keep], part.uv[keep], joints, share, part.z[keep], part.m[keep], MORPHS)
        size = writer.save(OUT / f"athlete-{level}.glb")
        print(f"athlete-{level}.glb {size / 1024:7.0f} KB ", {k: len(f) for k, f in faces.items()})

    rig = {
        "zones": ZONES,
        "morphs": MORPHS,
        "helpers": [
            {"name": n, "parent": parent, "position": [round(float(x), 4) for x in at], "driver": driver, "mode": mode, "share": k}
            for n, parent, at, driver, mode, k in bones
        ],
    }
    path = ROOT / "src/features/broadcast/renderer/characters/rig.json"
    path.write_text(json.dumps(rig, indent=2) + "\n")
