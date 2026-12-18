"""Recreate the benchmark input directory with Pillow. Test crops stay outside the repository."""
from pathlib import Path
from urllib.request import urlopen
from io import BytesIO
import argparse
import time
import hashlib
from PIL import Image

parser = argparse.ArgumentParser()
parser.add_argument("directory", type=Path)
args = parser.parse_args()
args.directory.mkdir(parents=True, exist_ok=True)
root = Path(__file__).resolve().parents[1] / "training"
manifest = dict(line.split() for line in (root / "sha256.txt").read_text().splitlines())
for collection in ("sources", "holdout", "observatories"):
    for name in (root / (collection + ".txt")).read_text().splitlines():
        target = args.directory / (name + ".rgba")
        if not target.exists():
            eso = collection == "observatories"
            site = ("https://www.eso.org/public/archives/images/screen/" if eso else
                    "https://esahubble.org/media/archives/images/screen/")
            key = name[4:] if eso else name
            time.sleep(.5)
            with urlopen(site + key + ".jpg", timeout=30) as stream:
                rgb = Image.open(BytesIO(stream.read())).convert("RGB")
            x = rgb.width // 2 - 80
            y = max(0, rgb.height // (3 if eso else 2) - 80)
            data = rgb.crop((x, y, x+160, y+160)).convert("RGBA").tobytes()
            target.write_bytes(data)
        if hashlib.sha256(target.read_bytes()).hexdigest() != manifest[name]:
            raise ValueError("Test crop changed. Check source file or JPEG decoder for " + name)
print("All reference crops match.")
