"""Drapes jersey and pants over the athlete with Blender's cloth solver.

Run: python garments.py <anny data dir> <work dir> <jersey|pants|pants_high>
"""

import sys
from pathlib import Path

import bpy
import numpy as np
from athlete import Athlete
from meshops import boundary, clip, compact, normals, smooth, subdivide, triangulate

BELT = 1.055


def to_blender(v):
    return np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)


def from_blender(v):
    return np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)


def mesh_object(name, v, f):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(to_blender(v).tolist(), [], f.tolist())
    mesh.update()
    item = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(item)
    return item


def suit(athlete):
    """The base mesh's body suit: one clean surface without anatomical detail."""
    v = athlete.vertices
    f = triangulate(athlete.group("helper-tights"))
    used, f, v = compact(f, v)
    return v, f, athlete.bone_weights()[used], athlete.morphs()[used]


def drape(body, garment, pinned, *, grow, frames=60, stiffness=14, bend=0.35, damping=6):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    collider = mesh_object("body", *body)
    collider.modifiers.new("c", "COLLISION")
    collider.collision.thickness_outer = 0.004
    collider.collision.cloth_friction = 12
    v, f = garment
    item = mesh_object("cloth", v, f)
    group = item.vertex_groups.new(name="pin")
    for i in np.nonzero(pinned > 0)[0]:
        group.add([int(i)], float(pinned[i]), "REPLACE")
    cloth = item.modifiers.new("cloth", "CLOTH")
    s = cloth.settings
    s.quality, s.mass = 5, 0.25
    s.tension_stiffness = s.compression_stiffness = stiffness
    s.shear_stiffness, s.bending_stiffness = stiffness / 2, bend
    s.tension_damping = s.compression_damping = damping
    s.air_damping = 2
    s.vertex_group_mass = "pin"
    s.pin_stiffness = 5
    s.shrink_min = -grow
    c = cloth.collision_settings
    c.collision_quality, c.distance_min = 2, 0.004
    cloth.point_cache.frame_end = frames
    scene = bpy.context.scene
    scene.frame_end = frames
    for frame in range(1, frames + 1):
        scene.frame_set(frame)
    done = item.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    out = np.empty(len(done.vertices) * 3)
    done.vertices.foreach_get("co", out)
    return from_blender(out.reshape(-1, 3))


def ramp(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def collar(v):
    """Height of the neck opening: high behind, falling to a shallow V in front."""
    # A plane cuts the neck in one clean oval; the V is a second, gentler cut in front.
    notch = 0.052 * np.clip(1 - np.hypot(v[:, 0], 0.004) / 0.066, 0, 1) * ramp(v[:, 2], 0.02, 0.06)
    return 1.592 - 0.52 * np.clip(v[:, 2] + 0.05, 0, 0.15) - notch


def sleeve(athlete, v):
    """Distance along the upper arm, 0 at the shoulder and 1 at the elbow."""
    a, b = athlete.joints["upperarm_l"], athlete.joints["lowerarm_l"]
    q = np.abs(v[:, :1]) * [1, 0, 0] + v * [0, 1, 1]
    return (q - a) @ (b - a) / ((b - a) @ (b - a))


def jersey(athlete):
    v, f, *carried = subdivide(*suit(athlete))
    body = v, f
    arm = sleeve(athlete, v)
    out = np.where(np.abs(v[:, 0]) > 0.2, arm, -1)
    keep = np.minimum(np.minimum(v[:, 1] - (BELT - 0.05), 0.80 - out), collar(v) - v[:, 1])
    v, f, *carried = clip(v, f, keep, *carried)
    arm = np.where(np.abs(v[:, 0]) > 0.2, sleeve(athlete, v), 0)
    loose = 0.010 + 0.022 * ramp(-v[:, 1], -1.46, -1.25) * (arm <= 0.2) + 0.030 * ramp(arm, 0.0, 0.7)
    loose *= 0.25 + 0.75 * ramp(1.58 - v[:, 1], 0, 0.07)
    tucked = 1 - ramp(v[:, 1], BELT - 0.01, BELT + 0.045)
    loose = loose * (1 - tucked) + 0.005 * tucked
    n = smooth(normals(v, f), f, 12)
    rest = smooth(v, f, 14, fixed=boundary(f, len(v))) + n * loose[:, None]
    neck = np.clip(1 - (collar(v) - v[:, 1]) / 0.02, 0, 1) * (np.abs(v[:, 0]) < 0.10)
    pinned = np.where(v[:, 1] < BELT + 0.004, 1.0, neck * 0.9)
    return body, (rest, f), pinned, carried, {"grow": 0.030}


def pants(athlete, hem, cuff):
    v, f, *carried = subdivide(*suit(athlete))
    body = v, f
    legs = np.abs(v[:, 0]) < 0.36
    keep = np.minimum(np.minimum(BELT + 0.012 - v[:, 1], v[:, 1] - hem), np.where(legs, 1, -1))
    v, f, *carried = clip(v, f, keep, *carried)
    down = ramp(-v[:, 1], -1.03, -0.80)
    loose = 0.004 + 0.012 * down + 0.007 * ramp(-v[:, 1], -0.55, -0.35) * (hem < 0.3)
    near_hem = 1 - ramp(v[:, 1], hem, hem + (0.05 if cuff else 0.004))
    loose = loose * (1 - near_hem) + (0.009 if cuff else 0.020) * near_hem
    n = smooth(normals(v, f), f, 12)
    rest = smooth(v, f, 10, fixed=boundary(f, len(v))) + n * loose[:, None]
    # Keep the inner legs from crossing the middle of the body.
    side = np.sign(v[:, 0])
    low = v[:, 1] < 0.86
    rest[low, 0] = side[low] * np.maximum(np.abs(rest[low, 0]), 0.004)
    pinned = np.where(v[:, 1] > BELT - 0.03, 1.0, 0.0)
    if cuff:
        pinned = np.maximum(pinned, near_hem * 0.95)
    else:
        pinned = np.maximum(pinned, near_hem * 0.4)
    return body, (rest, f), pinned, carried, {"grow": 0.014}


GARMENTS = {
    "jersey": jersey,
    "pants": lambda a: pants(a, 0.075, False),
    "pants_high": lambda a: pants(a, 0.44, True),
}

CREASES = {"jersey": {"grow": 0.060}, "pants": {"grow": 0.050}, "pants_high": {"grow": 0.055}}

if __name__ == "__main__":
    data, work, name = sys.argv[1:4]
    body, (rest, f), pinned, (weights, morphs), options = GARMENTS[name](Athlete(data))
    rest_mesh, f0 = rest, f
    v = drape(body, (rest, f), pinned, **options)
    v, f, rest, weights, morphs = subdivide(v, f, rest, weights, morphs)
    # A second pass on the finer cloth, cut a little too large, settles into real creases.
    _, _, held = subdivide(rest_mesh, f0, pinned[:, None])
    held = np.where(held[:, 0] > 0.5, held[:, 0], 0)
    v = drape(body, (v, f), held, **CREASES[name], frames=25, stiffness=20, bend=0.08, damping=4)
    np.savez_compressed(Path(work) / f"{name}.npz", v=v, f=f, rest=rest, w=weights, m=morphs)
    print(name, len(v), "vertices", "finite" if np.isfinite(v).all() else "EXPLODED")
