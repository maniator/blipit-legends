"""Reads the CC0 MakeHuman base mesh, body targets and game rig from the pinned `anny` wheel.

Only files under `anny/data/mpfb2` are read, and those carry a CC0 dedication. Nothing in the
wheel is executed. Axes are the project's own: metres, +y up, facing +z, the person's left is +x.
"""

import gzip
import hashlib
import itertools
import json
import zipfile

import numpy as np

WHEEL = "anny-0.6.2-py3-none-any.whl"
ROOT = "anny/data/mpfb2/"
METRES_PER_UNIT = 0.1
AGE_STOPS = [("baby", 0.0), ("child", 0.1875), ("young", 0.5), ("old", 1.0)]


class Library:
    def __init__(self, path):
        self.sha256 = hashlib.sha256(open(path, "rb").read()).hexdigest()
        self.zip = zipfile.ZipFile(path)
        self.names = set(self.zip.namelist())
        self.positions, self.faces = self._read_base()
        self.rig = json.loads(self.read("rigs/standard/rig.game_engine.json"))
        self.weights = json.loads(self.read("rigs/standard/weights.game_engine.json"))["weights"]
        self.groups = json.loads(self.read("mesh_metadata/basemesh_vertex_groups.json"))
        self._targets = {}

    def read(self, name):
        return self.zip.read(ROOT + name)

    def _read_base(self):
        positions, faces, group = [], {}, None
        for line in self.read("3dobjs/base.obj").decode().splitlines():
            if line.startswith("v "):
                positions.append([float(v) for v in line.split()[1:4]])
            elif line.startswith("g "):
                group = line.split()[1]
            elif line.startswith("f "):
                quad = [int(t.split("/")[0]) - 1 for t in line.split()[1:]]
                faces.setdefault(group, []).append(quad)
        return np.array(positions), faces

    def target(self, name):
        """Sparse vertex offsets, or None when the library has no such target."""
        full = f"{ROOT}targets/{name}.target.gz"
        if full not in self.names:
            return None
        if name not in self._targets:
            text = gzip.decompress(self.zip.read(full)).decode()
            rows = [l.split() for l in text.splitlines() if l and not l.startswith("#")]
            data = np.array(rows, dtype=float).reshape(-1, 4)
            self._targets[name] = (data[:, 0].astype(int), data[:, 1:4])
        return self._targets[name]

    def shape(self, gender, age, muscle, weight, height, race, details=()):
        """Blend macro targets the way MakeHuman does: products of per-axis weights."""
        out = self.positions.copy()

        def add(name, amount):
            found = self.target(name) if amount > 1e-4 else None
            if found:
                out[found[0]] += amount * found[1]

        sexes = [("female", 1 - gender), ("male", gender)]
        ages = _age_weights(age)
        muscles = _centered(muscle, "minmuscle", "averagemuscle", "maxmuscle")
        weights = _centered(weight, "minweight", "averageweight", "maxweight")
        heights = [("minheight", max(0, 1 - 2 * height)), ("maxheight", max(0, 2 * height - 1))]
        for (g, wg), (a, wa) in itertools.product(sexes, ages):
            for r, wr in race.items():
                add(f"macrodetails/{r}-{g}-{a}", wg * wa * wr)
            for (m, wm), (k, wk) in itertools.product(muscles, weights):
                share = wg * wa * wm * wk
                add(f"macrodetails/universal-{g}-{a}-{m}-{k}", share)
                for h, wh in heights:
                    add(f"macrodetails/height/{g}-{a}-{m}-{k}-{h}", share * wh)
        for name, amount in details:
            add(name, amount)
        return out * METRES_PER_UNIT


def _age_weights(age):
    for (lo, a), (hi, b) in zip(AGE_STOPS, AGE_STOPS[1:]):
        if a <= age <= b:
            t = (age - a) / (b - a)
            return [(lo, 1 - t), (hi, t)]
    raise ValueError(age)


def _centered(value, low, mid, high):
    return [
        (low, max(0, 1 - 2 * value)),
        (mid, 1 - abs(2 * value - 1)),
        (high, max(0, 2 * value - 1)),
    ]
