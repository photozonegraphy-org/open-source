"""Prepare public archive test photos in a scratch directory. Pillow required."""
from pathlib import Path
from urllib.request import urlopen
from PIL import Image
import argparse
import hashlib
import time

parser = argparse.ArgumentParser()
parser.add_argument("directory", type=Path)
folder = parser.parse_args().directory
folder.mkdir(parents=True, exist_ok=True)
root = Path(__file__).resolve().parents[2] / "astrophotography-noise-reducer" / "training"
manifest = dict(line.split() for line in (root / "sha256.txt").read_text().splitlines())

for collection in ("sources", "holdout", "observatories"):
    for name in (root / (collection + ".txt")).read_text().splitlines():
        eso = collection == "observatories"
        site = ("https://www.eso.org/public/archives/images/screen/" if eso else
                "https://esahubble.org/media/archives/images/screen/")
        key = name[4:] if eso else name
        path = folder / (name + ".jpg")
        if not path.exists():
            time.sleep(.5)
            with urlopen(site + key + ".jpg", timeout=35) as stream:
                image = stream.read()
            path.write_bytes(image)
        with Image.open(path) as im:
            rgb = im.convert("RGB")
        x = rgb.width // 2 - 80
        y = max(0, rgb.height // (3 if eso else 2) - 80)
        crop = rgb.crop((x,y,x+160,y+160)).convert("RGBA").tobytes()
        if hashlib.sha256(crop).hexdigest() != manifest[name]:
            raise ValueError("Check archive image or JPEG decoder for " + name)
        (folder / (name+".rgba")).write_bytes(crop)
print("Prepared 200 verified archive images and crops.")
