"""Produce a static decimated seated spectator from the CC0 MakeHuman baseball rig.

Usage:
  blender -b -t 2 --python scripts/build-broadcast-spectator.py -- \
    /path/to/makehuman/makehuman/data /path/to/system-assets \
    public/broadcast/stadium/v1/spectator.glb

Derived from the same MakeHuman assets as the baseball player. No external
services, copyrighted team branding, or runtime network dependencies.
"""
import math
import runpy
import sys
import tempfile
from pathlib import Path

import bpy
from mathutils import Vector

source, assets, output = map(Path, sys.argv[sys.argv.index("--") + 1:])
output = output.resolve()
builder = Path(__file__).resolve().with_name("build-broadcast-player.py")
with tempfile.TemporaryDirectory() as staging:
    original_args = sys.argv
    sys.argv = [str(builder), "--", str(source.resolve()), str(assets.resolve()),
                str(Path(staging) / "player.glb")]
    runpy.run_path(str(builder))
    sys.argv = original_args

rig = bpy.data.objects["AthleteRig"]
for side, sign in (("left", -1), ("right", 1)):
    pose = rig.pose.bones
    for joint, angles in (
        ("Thigh", (-math.pi/2, 0, 0)),
        ("Shin", (math.pi/2, 0, 0)),
        ("UpperArm", (-.02, 0, sign*1.08)),
        ("Forearm", (-.75, 0, sign*.08)),
    ):
        bone = pose[side + joint]
        bone.rotation_mode = "XYZ"
        bone.rotation_euler = angles
bpy.context.view_layer.update()
deps = bpy.context.evaluated_depsgraph_get()
parts = []
targets = ({"Skin": 32, "Uniform": 56, "Hair": 12, "Eyes": 8, "Footwear": 16}
           if output.stem.endswith("-low")
           else {"Skin": 160, "Uniform": 240, "Hair": 48, "Eyes": 20, "Footwear": 48})
for name, target in targets.items():
    original = bpy.data.objects[name]
    evaluated = original.evaluated_get(deps)
    mesh = bpy.data.meshes.new_from_object(evaluated)
    obj = bpy.data.objects.new("Spectator" + name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.matrix_world = evaluated.matrix_world
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    decimate = obj.modifiers.new("Spectator distance geometry", "DECIMATE")
    decimate.ratio = min(1, target / max(1, sum(len(poly.vertices)-2 for poly in mesh.polygons)))
    bpy.ops.object.modifier_apply(modifier=decimate.name)
    for face in obj.data.polygons:
        face.use_smooth = True
    parts.append(obj)
for obj in list(bpy.data.objects):
    if obj not in parts:
        bpy.data.objects.remove(obj, do_unlink=True)

# Position relative to stadium terrace, with feet on the ground. The seated
# hip position is moved behind the front edge of the chair.
bpy.context.view_layer.update()
min_z = min((obj.matrix_world @ Vector(v.co)).z for obj in parts for v in obj.data.vertices)
for obj in parts:
    world = obj.matrix_world.copy()
    for v in obj.data.vertices:
        v.co = world @ v.co
        v.co.z -= min_z
        v.co.y += 0.05
    obj.matrix_world.identity()
    obj.data.update()
    if obj.data.materials:
        obj.data.materials[0].name = obj.name
    print(obj.name, "vertices", len(obj.data.vertices), "faces", len(obj.data.polygons))
output.parent.mkdir(exist_ok=True, parents=True)
bpy.ops.export_scene.gltf(filepath=str(output), export_format="GLB", export_animations=False)
