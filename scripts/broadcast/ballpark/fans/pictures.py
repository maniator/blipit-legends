"""Packs a person's photographs into one square, and finds the cloth that may change colour."""

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import binary_dilation, binary_propagation, gaussian_filter, median_filter

from skeleton import INDEX

SIZE = 512
WORK = 512
# Left, top, width and height of each material's share of the square, as fractions of it.
PLACES = {"body": (0, 0, 0.5, 1), "head": (0.5, 0, 0.5, 0.6875), "opacity": (0.5, 0.6875, 0.5, 0.3125)}


def placed(uv, name):
    left, top, width, height = PLACES[name]
    return np.clip(uv, 0, 1) * [width, height] + [left, top]


def unbranded(picture, box):
    """Paints cloth over a badge: the colour around it, with the weave of the cloth beside it."""
    small = picture.convert("RGB").resize((1024, 1024), Image.LANCZOS)
    rgb = np.asarray(small).astype(np.float32)
    left, top, right, bottom = (round(v * 1024) for v in box)
    hole = np.zeros(rgb.shape[:2], np.float32)
    hole[top:bottom, left:right] = 1
    wide = max(6, (right - left) / 4)
    blur = lambda values, size: np.stack([gaussian_filter(values[..., c], size) for c in range(3)], -1)
    around = blur(rgb * (1 - hole)[..., None], wide) / np.maximum(gaussian_filter(1 - hole, wide), 1e-3)[..., None]
    beside = np.roll(rgb, bottom - top if top > 1024 - bottom else top - bottom, 0)
    weave = beside - blur(beside, 5)
    edge = gaussian_filter(hole, 3)[..., None]
    return Image.fromarray(np.clip(rgb * (1 - edge) + (around + weave) * edge, 0, 255).astype(np.uint8))


def _covered(surface, chosen):
    """Texels under the chosen triangles."""
    sheet = Image.new("L", (WORK, WORK))
    pen = ImageDraw.Draw(sheet)
    for corners in surface.uv[surface.triangles[chosen]] * WORK:
        pen.polygon([tuple(c) for c in corners], fill=255)
    return np.asarray(sheet) > 0


def _tone(rgb):
    """Colour with brightness counted for less, so folds and shadows stay with their cloth."""
    rgb = rgb.astype(float)
    light = rgb.sum(-1, keepdims=True) + 24
    return np.concatenate([rgb / light * 3.2, light / 900], -1)


def shirt(surface, level):
    """Where the shirt is: around the torso and arms, wherever it does not look like skin."""
    picture = np.asarray(surface.picture.convert("RGB").resize((WORK, WORK), Image.LANCZOS))
    tone = _tone(picture)
    bones = lambda *names: sum(surface.weights[:, INDEX[n]] for n in names)
    hands = (bones(*(part + side for part in ("hand", "fingers", "tips", "thumb") for side in ("_l", "_r"))) > 0.9).astype(float)
    upper = bones("spine_01", "spine_02", "spine_03", "clavicle_l", "clavicle_r", "neck_01",
                  "upperarm_l", "upperarm_r", "lowerarm_l", "lowerarm_r")  # fmt: skip
    of = lambda which: which[surface.triangles].mean(1)
    chest = (level > 0.62) & (level < 0.9) & (bones("spine_02", "spine_03") > 0.7)
    region = _covered(surface, ((of(upper) > 0.5) | (of(level) < 0.56)) & (of(level) > 0.4) & (of(hands) < 0.5))
    # Shirts hang below the belt, so trousers get a say too.
    legs = (level > 0.2) & (level < 0.36)
    skin, cloth, trousers = (
        np.median(tone[_covered(surface, of(w.astype(float)) > 0.99)], 0) for w in (hands, chest, legs)
    )
    gap = lambda to: np.linalg.norm(tone - to, axis=-1)
    looks = np.minimum(gap(skin), gap(skin * [1, 1, 1, 0.75])) * 1.15 > np.minimum(gap(cloth), 0.35)
    looks &= ~(_covered(surface, of(level) < 0.5) & (gap(trousers) < gap(cloth)))
    mask = median_filter(region & looks, 7)
    # Hems end where the cloth ends, not at a height: follow the same cloth down from the waist.
    below = _covered(surface, (of(level) > 0.27) & (of(hands) < 0.5))
    same = below & looks & (gap(cloth) < np.minimum(0.3, gap(trousers) * 0.8))
    mask = median_filter(binary_propagation(mask, mask=mask | same), 5)
    light = (picture[mask] / 255.0) ** 2.2 @ [0.3, 0.6, 0.1] if mask.any() else np.ones(1)
    return gaussian_filter(binary_dilation(mask, iterations=2).astype(np.float32), 0.8), float(np.median(light))


def pack(surfaces, mask):
    """The person's square, and a grey one: cloth to recolour, or how solid a strand of hair is."""
    colour, grey = Image.new("RGB", (SIZE, SIZE)), Image.new("L", (SIZE, SIZE))
    for s in surfaces:
        left, top, width, height = (round(v * SIZE) for v in PLACES[s.name])
        fit = lambda image: image.resize((width, height), Image.LANCZOS)
        colour.paste(fit(_filled(s)), (left, top))
        if s.name == "body":
            grey.paste(fit(Image.fromarray((np.clip(mask, 0, 1) * 255).astype(np.uint8))), (left, top))
        if s.name == "opacity":
            grey.paste(fit(s.picture.getchannel("A")), (left, top))
    return np.asarray(colour), np.asarray(grey)


def _filled(surface):
    """Spreads colour into the unused parts, so distant versions do not pick up black edges."""
    small = surface.picture.resize((1024, 1024), Image.LANCZOS)
    rgb = np.asarray(small.convert("RGB")).astype(np.float32)
    if surface.name == "opacity":
        used = np.asarray(small.getchannel("A")) > 100
    else:
        used = rgb.sum(-1) > 12
    for spread in (4, 24, 90):
        share = gaussian_filter(used.astype(np.float32), spread)
        blur = np.stack([gaussian_filter(rgb[..., c] * used, spread) for c in range(3)], -1)
        near = (~used) & (share > 0.02)
        rgb[near] = blur[near] / share[near][:, None]
        used = used | near
    return Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))
