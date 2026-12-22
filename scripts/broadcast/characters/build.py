"""Turns the cached equipment parts into the shipped textures and models.

People, uniforms and hats come from people.py, which also writes the rig description.

Run: python build.py <anny data dir> <work dir> <folder of scans>
"""

import pickle
import sys
from pathlib import Path

import numpy as np
import occlusion
import paint_kit
import scans
from athlete import MORPHS, REST, Athlete
from equipment import Hand
from glb import Writer
from lod import LEVELS, STANDOFF, budget, ordered, simplify
from PIL import Image
from rig import full_weights, helpers, top_four
from unwrap import pack

ROOT = REST.parents[4]
OUT = ROOT / "public/broadcast/characters"
KIT = 2048
# The rest were made for clothes that people.py has replaced.
SHIPPED = ("sock", "shoe", "catcher_helmet", "mask", "glove", "mitt", "chest_protector", "shin_guard", "bat")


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
    parts["glove"] = scans.glove(sys.argv[3], Hand(athlete), contract, len(MORPHS))
    parts["shoe"] = scans.cleat(sys.argv[3], parts["shoe"], len(MORPHS))
    kit = [parts[name] for name in SHIPPED]
    pack(kit, KIT)
    weights = {
        p.name: full_weights(names, np.pad(p.w, ((0, 0), (0, len(bones)))), p.v, athlete) for p in kit
    }
    levels = {
        level: {p.name: simplify(p, budget(p, level), weights[p.name], names) for p in kit}
        for level in LEVELS
    }

    normal, mask, _ = paint_kit.paint(athlete, kit, levels["near"], KIT)
    save("kit-normal", normal_image(normal)), save("kit-mask", mask, 88)
    for level, faces in levels.items():
        writer = Writer()
        for part in (parts[name] for name in SHIPPED):
            keep, f = ordered(faces[part.name], len(part.v))
            joints, share = top_four(weights[part.name][keep])
            v = part.v + part.n * STANDOFF.get(level, {}).get(part.name, 0)
            writer.mesh(part.name, f, v[keep], part.n[keep], part.uv[keep], joints, share, part.z[keep], part.m[keep], MORPHS)
        size = writer.save(OUT / f"equipment-{level}.glb")
        print(f"equipment-{level}.glb {size / 1024:7.0f} KB ", {k: len(faces[k]) for k in SHIPPED})
