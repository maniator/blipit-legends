"""Create the browser player rig from verified MakeHuman CC0 system assets.

Usage: blender -b -t 2 --python scripts/build-broadcast-player.py -- \
  /path/to/makehuman/makehuman/data /path/to/extracted-system-assets \
  public/broadcast/players/v1/player.glb

Texture processing is separate (prepare-broadcast-player-textures.py). Nothing
in this build requires an ML model, a cloud API, or runtime third-party URLs.
"""

import json
import sys
from collections import defaultdict
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

source, assets, output = map(Path, sys.argv[sys.argv.index("--") + 1:])
bpy.ops.wm.read_factory_settings(use_empty=True)


def read_obj(path, group=None):
    verts, uv, faces = [], [], []
    current = None
    for line in path.read_text().splitlines():
        parts = line.split()
        if not parts:
            continue
        if parts[0] == 'v':
            verts.append(tuple(map(float, parts[1:4])))
        elif parts[0] == 'vt':
            uv.append(tuple(map(float, parts[1:3])))
        elif parts[0] == 'g':
            current = parts[1]
        elif parts[0] == 'f' and (group is None or current == group):
            faces.append([tuple(int(x) - 1 for x in part.split('/')[:2])
                          for part in parts[1:]])
    return np.array(verts), uv, faces


original, uv, faces = read_obj(source / '3dobjs/base.obj', 'body')
body = original.copy()
for target in ('caucasian-male-young', 'universal-male-young-averagemuscle-averageweight'):
    for line in (source / 'targets/macrodetails' / (target + '.target')).read_text().splitlines():
        if not line or line.startswith('#'):
            continue
        i, x, y, z = line.split()
        body[int(i)] += np.array([float(x), float(y), float(z)])

# MakeHuman coordinates are decimeters, Y up, Z forward; Blender is Z up.
floor = body[:13380, 1].min()
def convert(v):
    return Vector((float(v[0]) * .1, float(-v[2]) * .1, float(v[1] - floor) * .1))


rig_data = json.loads((source / 'rigs/default.mhskel').read_text())
full_bones = rig_data['bones']
names = {
    'root': 'hips', 'spine05': 'spine', 'spine03': 'chest', 'spine01': 'upperChest',
    'neck01': 'neck', 'head': 'head',
}
for suffix, side in (('L', 'left'), ('R', 'right')):
    for upstream, local in (('clavicle','Shoulder'), ('upperarm01','UpperArm'),
                            ('lowerarm01','Forearm'), ('wrist','Hand'),
                            ('upperleg01','Thigh'), ('lowerleg01','Shin'),
                            ('foot','Foot'), ('toe1-1','Toe')):
        names[f'{upstream}.{suffix}'] = side + local
    for finger in range(1, 6):
        for segment in range(1, 3):
            names[f'finger{finger}-{segment}.{suffix}'] = f'{side}Finger{finger}_{segment}'


def parent_kept(upstream):
    while upstream is not None and upstream not in names:
        upstream = full_bones[upstream]['parent']
    return upstream


raw_weights = json.loads((source / 'rigs/default_weights.mhw').read_text())['weights']
body_weights = [defaultdict(float) for _ in body]
for upstream, pairs in raw_weights.items():
    canonical = names[parent_kept(upstream) or 'root']
    for index, value in pairs:
        body_weights[index][canonical] += value

rig = bpy.data.armatures.new('AthleteSkeleton')
rig_obj = bpy.data.objects.new('AthleteRig', rig)
bpy.context.collection.objects.link(rig_obj)
bpy.context.view_layer.objects.active = rig_obj
rig_obj.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for upstream, name in names.items():
    edit = rig.edit_bones.new(name)
    head = body[rig_data['joints'][full_bones[upstream]['head']]].mean(axis=0)
    edit.head = convert(head)
    # Aligned axes on every joint make native Three.js anatomical rotations
    # independent of the lengths/directions of the upstream rig's bones.
    edit.tail = edit.head + Vector((0, 0, .09))
for upstream, name in names.items():
    parent = parent_kept(full_bones[upstream]['parent'])
    if parent is not None:
        rig.edit_bones[name].parent = rig.edit_bones[names[parent]]
bpy.ops.object.mode_set(mode='OBJECT')


def make_mesh(name, points, uvs, polygons, weights):
    used = sorted({p[0] for face in polygons for p in face})
    remap = {old: new for new, old in enumerate(used)}
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([convert(points[i]) for i in used], [],
                     [[remap[p[0]] for p in face] for face in polygons])
    mesh.update()
    uv_layer = mesh.uv_layers.new(name='UVMap')
    for poly, face in zip(mesh.polygons, polygons):
        poly.use_smooth = True
        for loop_idx, pair in zip(poly.loop_indices, face):
            uv_layer.data[loop_idx].uv = uvs[pair[1]]
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    material.node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value = .75
    mesh.materials.append(material)
    groups = {joint: obj.vertex_groups.new(name=joint) for joint in names.values()}
    for old, new in remap.items():
        influences = sorted(weights[old].items(), key=lambda p: p[1], reverse=True)[:4]
        influences = [(k, v) for k, v in influences if v > .00001]
        if not influences:
            influences = [('hips', 1)]
        total = sum(v for _, v in influences)
        for joint, value in influences:
            groups[joint].add([new], value / total, 'REPLACE')
    obj.parent = rig_obj
    modifier = obj.modifiers.new('Anatomical skinning', 'ARMATURE')
    modifier.object = rig_obj
    return obj, remap


def proxy(path):
    points, texcoords, polygons = read_obj(path.with_suffix('.obj'))
    refs, deleted, scales = [], set(), {}
    mode = None
    for raw in path.read_text().splitlines():
        line = raw.strip().split()
        if not line or line[0].startswith('#'):
            continue
        if line[0] in ('x_scale','y_scale','z_scale'):
            axis = 'xyz'.index(line[0][0])
            a, b = map(int, line[1:3])
            scales[axis] = abs(body[a, axis] - body[b, axis]) / float(line[3])
        elif line[0] in ('verts','delete_verts'):
            mode = line[0]
        elif mode == 'verts' and line[0].isdigit():
            refs.append(line)
        elif mode == 'delete_verts' and line[0].isdigit():
            i = 0
            while i < len(line):
                start = int(line[i])
                if i + 2 < len(line) and line[i + 1] == '-':
                    deleted.update(range(start, int(line[i + 2]) + 1))
                    i += 3
                else:
                    deleted.add(start)
                    i += 1
    if len(refs) != len(points):
        raise ValueError(f'{path}: {len(refs)} refs for {len(points)} vertices')
    weights = []
    for idx, r in enumerate(refs):
        if len(r) == 1:
            base = int(r[0])
            points[idx] = body[base]
            weights.append(body_weights[base])
        else:
            ids = list(map(int, r[:3]))
            coefficients = np.array(list(map(float, r[3:6])))
            offset = np.array(list(map(float, r[6:9])))
            points[idx] = (body[ids] * coefficients[:, None]).sum(axis=0) + offset * [
                scales.get(i, 1) for i in range(3)]
            weight = defaultdict(float)
            for joint_id, coefficient in zip(ids, coefficients):
                for joint, value in body_weights[joint_id].items():
                    weight[joint] += value * coefficient
            weights.append(weight)
    return points, texcoords, polygons, weights, deleted

hidden = set()
for name, path in (
    ('Uniform', assets / 'clothes/male_casualsuit06/male_casualsuit06.mhclo'),
    ('Footwear', assets / 'clothes/shoes06/shoes06.mhclo'),
    ('Hair', assets / 'hair/short01/short01.mhclo'),
    ('Eyes', source / 'eyes/low-poly/low-poly.mhclo'),
):
    points, texcoords, polygons, weights, deleted = proxy(path)
    make_mesh(name, points, texcoords, polygons, weights)
    hidden.update(deleted)
skin_faces = [face for face in faces if not all(p[0] in hidden for p in face)]
skin, remap = make_mesh('Skin', body, uv, skin_faces, body_weights)

# Stable facial variation: subtle nose width and jaw depth from the CC0
# MakeHuman target library, blended by appearance hash in the browser.
skin.shape_key_add(name='Basis')
for name, file in (('NoseWidth', 'nose/nose-width1-incr.target'),
                   ('JawShape', 'chin/chin-width-incr.target')):
    path = source / 'targets' / file
    if not path.exists():
        continue
    key = skin.shape_key_add(name=name)
    for line in path.read_text().splitlines():
        if not line or line.startswith('#'):
            continue
        i, x, y, z = line.split()
        if int(i) in remap:
            key.data[remap[int(i)]].co += Vector((float(x)*.1, -float(z)*.1, float(y)*.1))

output.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(output), export_format='GLB',
                         export_animations=False, export_skins=True,
                         export_all_influences=False)
