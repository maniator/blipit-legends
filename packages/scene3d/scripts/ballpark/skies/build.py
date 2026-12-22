"""Turns Poly Haven skies into the park's day and sunset skies.

    python3 -I build.py <folder with the 8K PNG files> [output folder]

Only the half above the horizon is kept, turned so the sun stands in the middle of the picture.
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image

SKIES = {
    # Name: photograph, and where its sun is, as a share of the way round.
    "day": ("kloofendal_48d_partly_cloudy_puresky", 0.595),
    "sunset": ("belfast_sunset_puresky", 0.64),
}
SIZE = (4096, 1024)


def main() -> None:
    source = Path(sys.argv[1])
    root = Path(__file__).resolve().parents[3]
    target = Path(sys.argv[2]) if len(sys.argv) > 2 else root / "public/broadcast/ballpark/skies"
    target.mkdir(parents=True, exist_ok=True)
    for name, (photograph, sun) in SKIES.items():
        picture = Image.open(source / f"{photograph}.png").convert("RGB")
        picture = picture.crop((0, 0, picture.width, picture.height // 2)).resize(SIZE, Image.LANCZOS)
        turned = np.roll(np.asarray(picture), round((0.5 - sun) * SIZE[0]), axis=1)
        path = target / f"{name}.webp"
        Image.fromarray(turned).save(path, quality=84, method=6)
        print(f"{path.name}: {path.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
