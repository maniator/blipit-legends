"""Prepare bounded, local browser textures from the MakeHuman CC0 system pack.

Usage: python scripts/prepare-broadcast-player-textures.py /path/to/system-assets \
  public/broadcast/players/v1

The uniform is neutralized for runtime team tinting; source logos and shoe
marks are removed. Skin/eye maps keep the source photo detail.
"""
from pathlib import Path
import sys
from PIL import Image, ImageFilter, ImageOps

source, out = map(Path, sys.argv[1:])
out.mkdir(parents=True, exist_ok=True)

def save_jpg(image, name, size):
    image = image.convert('RGB')
    image.thumbnail((size, size), Image.Resampling.LANCZOS)
    image.save(out / name, quality=89, optimize=True)

for label, pattern in (
    ('skin-light.jpg', 'young_caucasian_male/young_lightskinned_male_diffuse.png'),
    ('skin-dark.jpg', 'young_african_male/young_darkskinned_male_diffuse.png'),
    ('skin-medium.jpg', 'young_asian_male/young_lightskinned_male_diffuse3.png'),
):
    save_jpg(Image.open(source / 'skins' / pattern), label, 1024)
save_jpg(Image.open(source / 'eyes/materials/brown_eye.png'), 'eyes.jpg', 256)
hair = Image.open(source / 'hair/short01/short01_diffuse.png').convert('RGBA')
hair.thumbnail((512, 512), Image.Resampling.LANCZOS)
hair.save(out / 'hair.webp', lossless=True, method=6)

uniform = Image.open(source / 'clothes/male_casualsuit06/male_casualsuit06_diffuse.png')
uniform = ImageOps.grayscale(uniform.resize((1024, 1024), Image.Resampling.LANCZOS))
# Preserve photographed folds but replace the denim color and deep stonewash
# with more uniform baseball fabric. Scrub the shirt graphics.
shirt = uniform.crop((0, 0, 1024, 465))
shirt = shirt.point(lambda n: int(max(0, min(255, 225 + (n - 190) * .72))))
for box in ((192, 121, 319, 172), (465, 117, 654, 192), (728, 150, 798, 188)):
    clean = Image.new('L', (box[2] - box[0], box[3] - box[1]), 231)
    mask = Image.new('L', clean.size, 255).filter(ImageFilter.GaussianBlur(2))
    shirt.paste(clean, box[:2], mask)
uniform = uniform.point(lambda n: int(max(150, min(250, 198 + (n - 95) * .48))))
uniform.paste(shirt, (0, 0))
uniform.paste(220, (835, 972, 1024, 1024))
save_jpg(uniform, 'uniform.jpg', 1024)

shoes = Image.open(source / 'clothes/shoes06/shoes06_diffuse.png').convert('RGB')
shoes.thumbnail((512,512), Image.Resampling.LANCZOS)
shoes = ImageOps.grayscale(shoes)
# Paint over the small shoe toe brand mark while retaining leather/mesh grain.
box = (208, 412, 290, 438)
patch = shoes.crop((208, 388, 290, 414)).filter(ImageFilter.GaussianBlur(1.4))
shoes.paste(patch, box[:2])
tongue_box = (207, 159, 320, 220)
tongue = shoes.crop((207, 122, 320, 183)).filter(ImageFilter.GaussianBlur(1.2))
shoes.paste(tongue, tongue_box[:2])
save_jpg(shoes, 'cleats.jpg', 512)
