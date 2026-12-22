"""Real gear from 3D scans: brought to size, put on the body, simplified, and read as texture detail.

Every scan is CC BY 4.0. Makers' marks are painted out here, before anything is written.
"""

from dataclasses import dataclass
from pathlib import Path

import bpy
import fast_simplification
import numpy as np
import xatlas
from garments import ramp
from meshops import Nearest, normals, smooth
from part import ZONES, Part
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import KDTree
from skimage.measure import marching_cubes

# Objaverse ids, by the names the files are saved under.
GLOVE, CLEAT = "521804314ee74a3e976c84e235757ea0", "bea4014ee75241d98b0053641d15f91e"
LIGHT = np.array([0.3, 0.55, 0.15])


@dataclass
class Scan:
    """Every point of a scan with its color, in metres and in the frame the part is modeled in."""

    v: np.ndarray
    f: np.ndarray
    points: np.ndarray  # the surface sampled closely, with the normal and color of each sample
    facing: np.ndarray
    color: np.ndarray  # as photographed, 0 to 1
    tree: KDTree = None

    def move(self, matrix, offset):
        """`matrix` rows are the new axes, times the scale."""
        self.v, self.points = self.v @ matrix.T + offset, self.points @ matrix.T + offset
        self.facing = self.facing @ matrix.T
        self.facing /= np.maximum(np.linalg.norm(self.facing, axis=1, keepdims=True), 1e-9)
        if np.linalg.det(matrix) < 0:
            self.f = self.f[:, ::-1]
        self.tree = None
        return self

    def at(self, p, n, count=10):
        """Normal and color of the scan beside each point, from the sheet that faces the same way."""
        self.tree = self.tree or KDTree(self.points)
        distance, i = self.tree.query(p, count, workers=-1)
        facing = np.einsum("nkd,nd->nk", self.facing[i], n)
        w = np.exp(-((distance / (distance[:, 2:3] + 2e-4)) ** 2)) * np.where(facing > 0.1, 1, 1e-4)
        w /= w.sum(1, keepdims=True)
        normal = np.einsum("nk,nkd->nd", w, self.facing[i])
        return normal / np.maximum(np.linalg.norm(normal, axis=1, keepdims=True), 1e-9), np.einsum("nk,nkd->nd", w, self.color[i])


def bake_source(tree):
    """The photograph: whatever image feeds the color, or the only one of an unlit scan."""
    images = [n for n in tree.nodes if n.type == "TEX_IMAGE" and n.image]
    if not images:
        raise SystemExit("the scan has no color photograph")
    lit = next((n for n in tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    links = lit.inputs["Base Color"].links if lit else ()
    return next((n for n in images if links and links[0].from_node == n), images[0])


def load(folder, name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(Path(folder) / f"{name}.glb"))
    pieces = [o for o in bpy.data.objects if o.type == "MESH"]
    with bpy.context.temp_override(active_object=pieces[0], object=pieces[0], selected_editable_objects=pieces):
        if len(pieces) > 1:
            bpy.ops.object.join()  # big scans arrive in parts
    item = pieces[0]
    mesh = item.data
    mesh.calc_loop_triangles()
    v = np.empty(len(mesh.vertices) * 3)
    mesh.vertices.foreach_get("co", v)
    v = v.reshape(-1, 3) @ np.array(item.matrix_world.to_3x3()).T
    f, loops = (np.empty(len(mesh.loop_triangles) * 3, int) for _ in range(2))
    mesh.loop_triangles.foreach_get("vertices", f), mesh.loop_triangles.foreach_get("loops", loops)
    uv = np.empty(len(mesh.loops) * 2)
    mesh.uv_layers[0].uv.foreach_get("vector", uv)
    uv = uv.reshape(-1, 2)
    material = mesh.materials[0].node_tree
    source = bake_source(material)
    image = source.image
    width, height = image.size
    pixels = np.empty(width * height * 4, np.float32)
    image.pixels.foreach_get(pixels)
    pixels = pixels.reshape(height, width, 4)[..., :3]
    # Texture seams store a point more than once.
    v, first, weld = np.unique(np.round(v, 6), axis=0, return_index=True, return_inverse=True)
    f = weld.reshape(-1)[f].reshape(-1, 3)
    n, uv = normals(v, f), uv[loops].reshape(-1, 3, 2)
    # A coarse scan keeps its detail in the photograph, so it is sampled between its corners.
    steps = max(1, int(np.ceil(np.sqrt(500_000 / len(f)))))
    grid = [(a, b) for a in range(steps) for b in range(steps - a)]
    share = np.array([(a + 1 / 3, b + 1 / 3) for a, b in grid]) / steps
    share = np.column_stack([share, 1 - share.sum(1)])
    mixed = lambda q: np.einsum("sk,fkd->sfd", share, q).reshape(-1, q.shape[-1])  # noqa: E731
    at = mixed(uv) % 1 * [width, height]
    x, y = at[:, 0].astype(int) % width, at[:, 1].astype(int) % height
    return Scan(v, f, mixed(v[f]), mixed(n[f]), pixels[y, x].astype(float))


def solid(scan, reach):
    """One closed skin around everything, without the folds and holes scanners leave."""
    step = reach * 0.6
    low = scan.points.min(0) - 3 * reach
    size = np.ceil((np.ptp(scan.points, 0) + 6 * reach) / step).astype(int)
    tree = KDTree(scan.points)
    sheet = np.stack(np.meshgrid(np.arange(size[1]), np.arange(size[2]), indexing="ij"), -1).reshape(-1, 2)
    away = np.empty(size, np.float32)
    for i in range(size[0]):
        cells = np.column_stack([np.full(len(sheet), i), sheet]) * step + low
        away[i] = tree.query(cells, distance_upper_bound=3 * reach, workers=-1)[0].reshape(size[1:])
    v, f, _, _ = marching_cubes(np.minimum(away, 3 * reach), reach)
    v, f = v * step + low, f[:, ::-1]
    v, f = biggest(v, f)
    n = normals(v, f)
    near = tree.query(v)[1]
    if ((v - scan.points[near]) * n).sum() < 0:
        f, n = f[:, ::-1], -n
    # The skin floats one reach outside the scan; let it settle.
    v = smooth(v - n * reach * 0.9, f, 3)
    # An open scan was wrapped on both sides, and nobody sees the inner one.
    agree = smooth(np.sign((scan.facing[near] * n).sum(1))[:, None], f, 6)[:, 0]
    return biggest(v, f[agree[f].mean(1) > 0])


def biggest(v, f):
    """The largest connected piece."""
    links = coo_matrix((np.ones(len(f) * 2), (f[:, [0, 1]].ravel(), f[:, [1, 2]].ravel())), (len(v), len(v)))
    label = connected_components(links, directed=False)[1][f[:, 0]]
    used, f = np.unique(f[label == np.bincount(label).argmax()], return_inverse=True)
    return v[used], f.reshape(-1, 3)


def reduced(scan, triangles, reach=0.0022):
    """A light mesh cut into flat charts that repeat the vertices along their seams."""
    v, f = solid(scan, reach)
    v, f = fast_simplification.simplify(v.astype(np.float32), f.astype(np.int32), target_count=triangles, agg=4)
    f = f.astype(int)
    label = charts(v, f)
    key, f = np.unique(np.column_stack([np.repeat(label, 3), f.ravel()]), axis=0, return_inverse=True)
    n = scan.at(v, normals(v, smoothed(f, key)))[0]
    return v[key[:, 1]].astype(float), f.reshape(-1, 3), n[key[:, 1]], [(f"chart{c}", label == c) for c in np.unique(label)]


def smoothed(f, key):
    """Corners by their place in space instead of their place in the texture."""
    return key[f.reshape(-1, 3), 1]


def charts(v, f, least=60):
    """Splits a surface into pieces that can each be photographed from one side."""
    atlas = xatlas.Atlas()
    atlas.add_mesh(v.astype(np.float32), f.astype(np.uint32))
    atlas.generate()
    source, index, _ = atlas[0]
    links = coo_matrix((np.ones(len(f) * 2), (index[:, [0, 1]].ravel(), index[:, [1, 2]].ravel())), (len(source),) * 2)
    label = connected_components(links, directed=False)[1][index[:, 0]]
    edges = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1)
    order = np.lexsort(edges.T)
    same = (edges[order][1:] == edges[order][:-1]).all(1)
    a, b = order[:-1][same] % len(f), order[1:][same] % len(f)
    length = np.linalg.norm(v[edges[order[:-1][same], 0]] - v[edges[order[:-1][same], 1]], axis=1)
    flat = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    area = np.linalg.norm(flat, axis=1)

    def seen(faces):
        """Share of the area that shows from the side the piece faces."""
        view = flat[faces].sum(0)
        view /= np.maximum(np.linalg.norm(view), 1e-12)
        slope = flat[faces] @ view / np.maximum(area[faces], 1e-12)
        return area[faces][slope > 0.35].sum() / area[faces].sum()

    waiting = True
    while waiting:
        waiting = False
        ids, count = np.unique(label, return_counts=True)
        for c in ids[np.argsort(count)]:
            mine = label == c
            touch = mine[a] != mine[b]
            if not mine.any() or not touch.any():
                continue
            other = np.where(mine[a], label[b], label[a])[touch]
            need = 0.93 if mine.sum() < least else 0.985
            fits = [(length[touch][other == o].sum(), o) for o in np.unique(other) if seen(mine | (label == o)) > need]
            if fits:
                label[mine] = max(fits)[1]
                waiting = True
    return label


def glove(folder, hand, names, shapes):
    """A left-hand fielder's glove. The fingers and thumb close a little with the hand."""
    scan = load(folder, GLOVE)
    turn = np.array([[0.07172, -0.05167, -0.06877], [0.07913, 0.07474, 0.02638], [0.03372, -0.06549, 0.08437]])
    scan.move(turn, [0.467, -0.589, 0.625])
    scan.color = plain(scan.color)
    scan.move(hand.axes.T, hand.origin)
    v, f, n, patches = reduced(scan, 2600)
    q = (v - hand.origin) @ hand.axes.T
    w = np.zeros((len(v), len(names)))
    w[:, names.index("fingers_l")] = 0.5 * ramp(q[:, 1], 0.085, 0.15) * ramp(q[:, 0], -0.075, -0.035)
    w[:, names.index("thumb_l")] = 0.5 * ramp(-q[:, 0], 0.045, 0.085) * ramp(q[:, 1], 0.04, 0.12)
    w[:, names.index("hand_l")] = 1 - w.sum(1)
    part = Part("glove", v, f, w, np.zeros((len(v), shapes, 3)), "glove", n=n, density=1.3)
    part.patches, part.scan = patches, scan
    return part


def plain(color):
    """Ink on tan leather is dark without being brown; it takes the tone of the leather around it."""
    light, warm = color @ LIGHT, color[:, 0] - color[:, 2]
    ink = np.clip((0.20 - warm) / 0.08, 0, 1) * np.clip((0.42 - light) / 0.10, 0, 1)
    return color * (1 - ink[:, None]) + np.median(color, 0) * 0.85 * ink[:, None]


def unmarked(scan):
    """The maker's sign sits in the middle of each pale side panel, and is filled in from around it."""
    light = scan.color @ LIGHT
    pale = (light > 0.45) & (scan.color[:, 1] - scan.color[:, 2] < 0.1)
    few = np.random.default_rng(1).choice(len(light), 12_000, replace=False)
    around = pale[few][KDTree(scan.points[few]).query(scan.points, 120, workers=-1)[1]].mean(1)
    sign = ~pale & (around > 0.42) & (np.abs(scan.facing[:, 0]) > 0.5)
    color = scan.color.copy()
    color[sign] = np.median(scan.color[pale], 0)
    return color


def cleat(folder, old, shapes):
    """The left shoe, sized to the one it replaces and moved by the same bones."""
    scan = load(folder, CLEAT)
    low, high = old.v.min(0), old.v.max(0)
    span = np.ptp(scan.v, 0)
    size = np.array([1.16, 1.10, 1.0]) * (high[2] - low[2]) / span[0]
    scan.move(np.array([[0, -size[0], 0], [0, 0, size[1]], [size[2], 0, 0]]), np.zeros(3))
    middle = (low + high) / 2
    shift = [middle[0] - (scan.v[:, 0].min() + scan.v[:, 0].max()) / 2, -scan.v[:, 1].min(), low[2] - scan.v[:, 2].min()]
    scan.move(np.eye(3), np.array(shift))
    scan.color = unmarked(scan)
    v, f, n, patches = reduced(scan, 1500)
    part = Part("shoe", v, f, Nearest(old.v).blend(v, old.w, 4), np.zeros((len(v), shapes, 3)), "shoe", n=n, density=1.3)
    part.z[v[:, 1] < 0.019] = ZONES.index("sole")
    part.patches, part.scan = patches, scan
    return part


def leather(p, color):
    """(shade, trim, roughness) of the glove. The team color or hide is multiplied in by the game."""
    light = color @ LIGHT
    shade = light / np.quantile(light, 0.80)
    pale = np.clip((0.26 - (color[:, 0] - color[:, 2])) / 0.10, 0, 1) * np.clip((light - 0.42) / 0.12, 0, 1)
    return np.clip(shade, 0.12, 1), pale, 0.62 - 0.14 * np.clip(shade - 0.7, 0, 0.4)


def synthetic(p, color):
    """The cleat: dark upper, with the pale side panels as the second color. Lime parts turn dark."""
    light = color @ LIGHT
    lime = np.clip((color[:, 1] - color[:, 2] - 0.12) / 0.12, 0, 1)
    panel = np.clip((light - 0.42) / 0.14, 0, 1) * (1 - lime)
    inside = p[:, 1] > 0.030
    shade = np.where(panel > 0.5, light / 0.78, np.clip(0.55 + (light - 0.10) * 2.2, 0.3, 1))
    shade = shade * (1 - lime) + 0.80 * lime
    return np.clip(shade, 0.2, 1), panel * inside, 0.46 + 0.10 * panel


def sculpted(p, color):
    """The mitt is not photographed: `mitt.py` stores its shade, trim and roughness in place of a color."""
    return color.T


SURFACES = {"glove": leather, "mitt": sculpted, "shoe": synthetic}
