"""Turns ambientCG photographs into the park's grass, clay, concrete and building pictures.

    python3 -I build.py <folder with the unpacked ambientCG 1K-JPG files> [output folder]

The ground pictures are stored as light relative to their own average, a quarter meaning average.
The renderer multiplies its colours by them, so mowing, damp patches and team parks keep the exact
tones they were tuned to, and from far away, where a picture blurs to its average, it vanishes.
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

HEADROOM = 4.0
"""Brightest value kept, as a multiple of the average."""

SIZE = 1024
FACADE = 512
FACADES = ("Facade018A", "Facade019A", "Facade020A", "Facade006")


def photo(folder: Path, name: str) -> np.ndarray:
    (path,) = folder.glob(f"{name}_1K-JPG*_Color.jpg")
    return np.asarray(Image.open(path).convert("RGB"), dtype=np.float32) / 255


def linear(c: np.ndarray) -> np.ndarray:
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def encoded(c: np.ndarray) -> np.ndarray:
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055)


def relative(picture: np.ndarray, contrast: float, flatten: float) -> np.ndarray:
    """Divides out the average and the broad stains that would give the repeat away."""
    light = linear(picture)
    broad = np.stack(
        [gaussian_filter(light[..., c], SIZE * flatten, mode="wrap") for c in range(3)], axis=-1
    )
    ratio = (light / np.maximum(broad, 1e-4)) ** contrast
    return ratio / ratio.mean(axis=(0, 1))


def save(path: Path, values: np.ndarray, quality: int) -> None:
    image = Image.fromarray((np.clip(values, 0, 1) * 255 + 0.5).astype(np.uint8))
    image.save(path, quality=quality, method=6)
    print(f"{path.name}: {path.stat().st_size / 1024:.0f} KB")


def main() -> None:
    source = Path(sys.argv[1])
    here = Path(__file__).resolve()
    target = Path(sys.argv[2]) if len(sys.argv) > 2 else here.parents[3] / "public/broadcast/ballpark/photos"
    target.mkdir(parents=True, exist_ok=True)

    for name, photograph, contrast, flatten, quality in (
        ("grass", "Grass004", 1.0, 0.06, 56),
        ("clay", "Ground054", 1.5, 0.08, 60),
        ("concrete", "Concrete034", 1.9, 0.2, 74),
    ):
        ratio = relative(photo(source, photograph), contrast, flatten)
        save(target / f"{name}.webp", encoded(ratio / HEADROOM), quality)

    # One above the other with the ground floor first, ready to load as layers.
    layers = [
        np.asarray(
            Image.fromarray((photo(source, name) * 255).astype(np.uint8)).resize(
                (FACADE, FACADE), Image.LANCZOS
            )
        )[::-1]
        for name in FACADES
    ]
    save(target / "facades.webp", np.concatenate(layers).astype(np.float32) / 255, 66)


if __name__ == "__main__":
    main()
