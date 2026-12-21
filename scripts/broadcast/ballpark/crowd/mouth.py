"""Mouths that open: which skin follows the jaw, and what shows between the lips.

The base mesh has separate upper and lower lips with a lining behind them, so dropping the jaw
opens a real mouth. The browser does the moving; this file only says how much each point follows.
"""

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra

# Middle of the upper and lower lip where they meet. Every body shares the base mesh's numbering.
UPPER, LOWER = 468, 494
# While faces are being reduced the jaw hangs this far open, so the lips stay two separate edges.
OPEN = 0.3


def smoothstep(low, high, x):
    t = np.clip((x - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def meeting(shape):
    return (shape[UPPER] + shape[LOWER]) / 2


def size_of(library, shape):
    """Head size against an average adult, from the distance between the eyes."""
    return shape[np.unique(library.faces["helper-l-eye"])].mean(0)[0] / 0.0295


def hinge_of(mouth, size):
    return mouth + np.array([0, 0.045, -0.105]) * size


def jaw_weights(p, t, upper, lower, mouth, size):
    """1 for the lower lip and chin, 0 for everything that belongs to the skull."""
    edges = np.vstack([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
    length = np.linalg.norm(p[edges[:, 0]] - p[edges[:, 1]], axis=1)
    graph = coo_matrix((length, edges.T), shape=(len(p), len(p))).tocsr().minimum(1e9)
    from_upper, from_lower = dijkstra(graph, directed=False, indices=[upper, lower])
    far = np.where(np.isfinite(from_upper), from_upper, 1)
    near = np.where(np.isfinite(from_lower), from_lower, 1)
    side = smoothstep(0.36, 0.64, far / np.maximum(1e-6, far + near))
    d = (p - mouth) / size
    # Fade out toward the ears, up the cheeks and down the throat.
    ear = smoothstep(-0.105, -0.03, d[:, 2])
    cheek = 1 - smoothstep(-0.005, 0.03, d[:, 1])
    throat = smoothstep(-0.1, -0.05, d[:, 1])
    return side * ear * cheek * throat


def dropped(p, jaw, mouth, size, angle=OPEN):
    """How far each point moves when the jaw swings open. The shader does the same sum."""
    q = p - hinge_of(mouth, size)
    a = angle * jaw
    y = q[:, 1] * np.cos(a) - q[:, 2] * np.sin(a)
    z = q[:, 1] * np.sin(a) + q[:, 2] * np.cos(a)
    return np.stack([np.zeros(len(p)), y - q[:, 1], z - q[:, 2]], 1)


def lining(p, normals, mouth, size):
    """Points inside the mouth, which face backward behind the lips."""
    d = (p - mouth) / size
    near = (np.abs(d[:, 0]) < 0.034) & (np.abs(d[:, 1]) < 0.03) & (d[:, 2] > -0.09)
    return near & ((normals[:, 2] < 0.05) | (d[:, 2] < -0.03))


def interior(library, shape, size):
    """Upper teeth and the dark of the throat: positions, triangles, jaw weight and shade."""
    mouth = meeting(shape)
    a = np.linspace(-1, 1, 9)
    arc = lambda y, back: np.stack([a * 0.019, np.full(9, y), -back - 0.017 * a**2], 1)
    teeth = np.concatenate([arc(0.006, 0.0115), arc(-0.0015, 0.0105)])
    rows = [[i, i + 9, i + 1] for i in range(8)] + [[i + 1, i + 9, i + 10] for i in range(8)]
    across, up = np.meshgrid([-0.032, 0.032], [0.02, -0.03])
    throat = np.stack([across.ravel(), up.ravel(), np.full(4, -0.042)], 1)
    p = mouth + np.concatenate([teeth, throat]) * size
    t = np.array(rows + [[18, 20, 19], [19, 20, 21]])
    jaw = np.r_[np.zeros(18), 0, 0, 0.7, 0.7]
    shade = np.r_[np.full(9, 0.55), np.full(9, 1.0), np.full(4, 0.02)]
    return p, t, jaw, shade


_REACH, _GROW = 0.03, 2.0
_R = np.linspace(0, 0.6, 24001)
_WARPED = _R * (1 + _GROW * np.exp(-((_R / _REACH) ** 2)))


def magnify(p, centre, back=False):
    """Enlarges the mouth while a face is being reduced, so that detail is kept there."""
    d = p - centre
    r = np.linalg.norm(d, axis=1)
    to = np.interp(r, _WARPED, _R) if back else np.interp(r, _R, _WARPED)
    return centre + d * (to / np.maximum(1e-9, r))[:, None]
