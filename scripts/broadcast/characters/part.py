"""A piece of a character: geometry plus everything a level of detail has to carry."""

from dataclasses import dataclass, field

import numpy as np
from meshops import clip, compact, normals

ZONES = (
    "skin eye hair jersey pants belt metal sock shoe sole cap bill button "
    "glove lace helmet pad cage guard strap wood handle arm hand lining collar undershirt"
).split()


@dataclass
class Part:
    name: str
    v: np.ndarray
    f: np.ndarray
    w: np.ndarray  # dense, contract bones
    m: np.ndarray  # (vertices, morphs, 3)
    zone: str
    n: np.ndarray = None
    uv: np.ndarray = None
    atlas: str = "kit"
    density: float = 1.0  # texels relative to the jersey
    ao: np.ndarray = None
    z: np.ndarray = None  # zone index per vertex
    scan: object = None  # the photographed original, for parts made from one
    out: np.ndarray = None  # which way each vertex moves to stand further off, when that is not its normal
    patches: list = field(default_factory=list)  # (label, face mask) set by splitting

    def __post_init__(self):
        if self.n is None:
            self.n = normals(self.v, self.f)
        if self.z is None:
            self.z = np.full(len(self.v), ZONES.index(self.zone))
        if not self.patches:
            self.patches = [("all", np.ones(len(self.f), bool))]

    def split(self, label, value, only=""):
        """Cuts along value(v) = 0 so each side becomes its own clean-edged patch.

        Untextured rims stay whole, as do patches whose label lacks `only`.
        """
        self.out = None
        patches, pieces, offset, faces = [], [], 0, []
        for name, mask in self.patches:
            whole = name.endswith("flat") or only not in name
            for side, sign in (("", 1),) if whole else (("+", 1), ("-", -1)):
                f = self.f[mask]
                q = np.ones(len(self.v)) if whole else value(self.v) * sign
                if (q[f] > 0).sum() == 0:
                    continue
                v, f, *rest = clip(self.v, f, q, self.n, self.w, self.m, self.z[:, None].astype(float))
                pieces.append((v, *rest))
                faces.append(f + offset)
                patches.append((name if whole else f"{name}{side}{label}", len(f)))
                offset += len(v)
        self.v, self.n, self.w, self.m, z = (np.concatenate(p) for p in zip(*pieces))
        self.n /= np.linalg.norm(self.n, axis=1, keepdims=True)
        self.z = np.round(z[:, 0]).astype(int)
        self.f = np.concatenate(faces)
        starts = np.cumsum([0, *[c for _, c in patches]])
        self.patches = []
        for (name, count), start in zip(patches, starts):
            mask = np.zeros(len(self.f), bool)
            mask[start : start + count] = True
            self.patches.append((name, mask))
        return self

    def keep(self, mask):
        """Drops faces outside `mask` (per face)."""
        f = self.f[mask]
        used, self.f, self.v, self.n, self.w, self.m, self.z = compact(f, self.v, self.n, self.w, self.m, self.z)
        self.patches = [("all", np.ones(len(self.f), bool))]
        return used


def join(name, *parts):
    offset, faces, patches = 0, [], []
    total = sum(len(p.f) for p in parts)
    start = 0
    for p in parts:
        faces.append(p.f + offset)
        for label, mask in p.patches:
            whole = np.zeros(total, bool)
            whole[start : start + len(p.f)] = mask
            patches.append((f"{p.name}:{label}", whole))
        offset += len(p.v)
        start += len(p.f)
    stack = lambda key: np.concatenate([getattr(p, key) for p in parts])  # noqa: E731
    out = Part(name, stack("v"), np.concatenate(faces), stack("w"), stack("m"), parts[0].zone, n=stack("n"),
               atlas=parts[0].atlas, density=parts[0].density, z=stack("z"), patches=patches)  # fmt: skip
    out.out = np.concatenate([p.n if p.out is None else p.out for p in parts])
    if all(p.uv is not None for p in parts):
        out.uv = stack("uv")
    return out


def thicken(v, f, w, m, depth, n=None):
    """Turns an open shell into a slab by folding its rim inwards."""
    n = normals(v, f) if n is None else n
    half = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    key = np.sort(half, axis=1)
    _, inverse, count = np.unique(key, axis=0, return_inverse=True, return_counts=True)
    rim = half[count[inverse.reshape(-1)] == 1]
    ids = np.unique(rim)
    outer = dict(zip(ids, range(len(v), len(v) + len(ids))))
    inner = dict(zip(ids, range(len(v) + len(ids), len(v) + 2 * len(ids))))
    sides = [[outer[b], outer[a], inner[a]] for a, b in rim] + [[outer[b], inner[a], inner[b]] for a, b in rim]
    v2 = np.concatenate([v, v[ids], v[ids] - n[ids] * depth])
    f2 = np.concatenate([f, np.array(sides, int)])
    n2 = normals(v2, f2)
    n2[: len(v)] = n
    # Moved further off, the rim has to go where the face beside it goes, or a slit opens between them.
    out = np.concatenate([n, n[ids], n[ids]])
    return v2, f2, np.concatenate([w, w[ids], w[ids]]), np.concatenate([m, m[ids], m[ids]]), n2, out


def slab(name, v, f, w, m, depth, zone, density=1.0):
    """A thickened part whose folded rim needs no texture of its own."""
    count = len(f)
    v, f, w, m, n, out = thicken(v, f, w, m, depth)
    part = Part(name, v, f, w, m, zone, n=n, density=density)
    top = np.arange(len(f)) < count
    part.patches = [("all", top), ("rimflat", ~top)]
    part.out = out
    return part


def rigid(count, athlete, bone, morphs):
    w = np.zeros((count, len(athlete.joints)))
    w[:, list(athlete.joints).index(bone)] = 1
    return w, np.zeros((count, morphs, 3))
