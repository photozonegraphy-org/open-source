"""Fetch public sequence test inputs to a scratch directory, never bundled."""
from pathlib import Path
from urllib.request import urlopen
from io import BytesIO
from PIL import Image
import argparse
import time

parser = argparse.ArgumentParser()
parser.add_argument("directory", type=Path)
args = parser.parse_args()
folder = args.directory / "mw"
folder.mkdir(exist_ok=True, parents=True)
source = "https://raw.githubusercontent.com/javierbyte/startrails/main/public/sample/"
for i in range(84):
    photo = folder / f"example-startrail-{i:05d}.jpg"
    if not photo.exists():
        time.sleep(.3)
        with urlopen(source + photo.name, timeout=30) as response:
            data = response.read()
        Image.open(BytesIO(data)).verify()
        photo.write_bytes(data)
    with Image.open(photo) as image:
        if image.size != (364, 547):
            raise ValueError("Unexpected dimensions for " + photo.name)
        photo.with_suffix(".rgb").write_bytes(image.convert("RGB").tobytes())
print("Prepared 84 frames.")
