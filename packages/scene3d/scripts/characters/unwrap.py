"""Flattens every patch with Blender's minimum-stretch solver and packs one kit atlas."""

import bpy
import numpy as np
from garments import mesh_object

MARGIN = 9  # texels
FLAT = 14  # texels reserved for each untextured patch


def flatten(v, f):
    """UVs in metres, turned so that up in the bind pose is up in the texture."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    item = mesh_object("patch", v, f)
    item.data.uv_layers.new(name="uv")
    bpy.context.view_layer.objects.active = item
    item.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.unwrap(method="CONFORMAL", margin=0)
    bpy.ops.object.mode_set(mode="OBJECT")
    raw = np.empty(len(f) * 6)
    item.data.uv_layers[0].uv.foreach_get("vector", raw)
    loops = np.empty(len(f) * 3, int)
    item.data.loops.foreach_get("vertex_index", loops)
    uv = np.zeros((len(v), 2))
    uv[loops] = raw.reshape(-1, 2)
    e1, e2 = v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]
    area = np.linalg.norm(np.cross(e1, e2), axis=1).sum()
    d1, d2 = uv[f[:, 1]] - uv[f[:, 0]], uv[f[:, 2]] - uv[f[:, 0]]
    signed = (d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]).sum()
    if signed < 0:
        uv[:, 0] *= -1
    uv *= np.sqrt(area / max(abs(signed), 1e-12))
    up = v[:, 1] - v[:, 1].mean()
    g = (uv - uv.mean(0)).T @ up
    turn = np.pi / 2 - np.arctan2(g[1], g[0])
    c, s = np.cos(turn), np.sin(turn)
    uv = uv @ np.array([[c, s], [-s, c]])
    return uv - uv.min(0)


def project(v, f):
    """UVs in metres, seen straight from the side a scanned piece faces."""
    view = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]).sum(0)
    view /= np.linalg.norm(view)
    x = np.cross([0, 1, 0] if abs(view[1]) < 0.9 else [0, 0, 1], view)
    x /= np.linalg.norm(x)
    uv = np.stack([v @ x, v @ np.cross(view, x)], 1)
    return uv - uv.min(0)


def pack(parts, size, most=4000.0):
    """Shelf-packs every kit patch at up to `most` texels per metre.

    Returns {(part, label): (x, y, w, h, texels per metre)}.
    """
    flats, charts = [], []
    for part in parts:
        part.uv = np.zeros((len(part.v), 2))
        for label, mask in part.patches:
            f = part.f[mask]
            used, local = np.unique(f, return_inverse=True)
            if label.endswith("flat"):
                flats.append((part, label, used))
            else:
                charts.append([part, label, used, (project if part.scan else flatten)(part.v[used], local.reshape(f.shape)) * part.density])
    charts.sort(key=lambda c: -c[3][:, 1].max())

    def attempt(scale):
        x = y = MARGIN
        shelf, places = 0, []
        for chart in charts:
            w, h = np.ceil(chart[3].max(0) * scale).astype(int) + 1
            if x + w + MARGIN > size:
                x, y, shelf = MARGIN, y + shelf + MARGIN * 2, 0
            if x + w + MARGIN > size:
                return None
            places.append((x, y, w, h))
            x, shelf = x + w + MARGIN * 2, max(shelf, h)
        return places if y + shelf + MARGIN * 2 + FLAT < size else None

    low, high = (most, most) if attempt(most) else (100.0, most)
    for _ in range(24):
        middle = (low + high) / 2
        low, high = (middle, high) if attempt(middle) else (low, middle)
    places, regions = attempt(low), {}
    for (part, label, used, uv), (x, y, w, h) in zip(charts, places):
        part.uv[used] = (uv * low + [x + 0.5, y + 0.5]) / size
        regions[(part.name, label)] = (x, y, w, h, low * part.density)
    for i, (part, label, used) in enumerate(flats):
        # Bars, studs and buckles need no texture detail: they share a blank strip.
        part.uv[used] = [(MARGIN + 6 + (i % 60) * 2) / size, (size - FLAT / 2) / size]
    return regions
