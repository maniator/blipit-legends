"""Builds every full-resolution part and caches them in the work directory.

Run: python parts.py <anny data dir> <work dir>
"""

import pickle
import sys
import time
from pathlib import Path

import clothing
import equipment
import headgear
import skin
from athlete import Athlete


def everything(athlete, work):
    mark = skin.landmarks(athlete)
    skull = headgear.Skull(athlete)
    yield skin.head(athlete, mark)
    yield skin.eyes(athlete)
    yield from skin.arm_and_hand(athlete)
    yield from skin.hair(athlete, mark)
    yield clothing.jersey(athlete, work)
    yield clothing.pants(athlete, work, "pants")
    yield clothing.pants(athlete, work, "pants_high")
    yield clothing.belt(athlete, work)
    yield clothing.sock(athlete)
    yield clothing.shoe(athlete)
    yield headgear.cap(skull)
    yield headgear.helmet(skull)
    yield headgear.catcher_helmet(skull)
    yield headgear.mask(skull)
    yield equipment.glove(athlete)
    yield equipment.mitt(athlete)
    yield equipment.chest_protector(athlete, work)
    yield equipment.shin_guard(athlete)
    yield equipment.bat(athlete)


if __name__ == "__main__":
    data, work = sys.argv[1], Path(sys.argv[2])
    parts, clock = {}, time.time()
    for part in everything(Athlete(data), work):
        parts[part.name] = part
        print(f"{part.name:16} {len(part.v):6} vertices {len(part.f):6} triangles {len(part.patches)} patches  {time.time() - clock:.1f}s")
        clock = time.time()
    (work / "parts.pickle").write_bytes(pickle.dumps(parts))
