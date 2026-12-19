"""Prepare center crops for benchmark.cjs from a local directory of BSDS JPEGs."""
from pathlib import Path
import sys
from PIL import Image

for path in sorted(Path(sys.argv[1]).glob("*.jpg")):
    with Image.open(path) as image:
        x, y = (image.width - 160) // 2, (image.height - 160) // 2
        if min(x, y) < 0:
            raise ValueError(f"Image too small: {path.name}")
        crop = image.convert("RGB").crop((x, y, x + 160, y + 160)).convert("RGBA")
        path.with_suffix(".rgba").write_bytes(crop.tobytes())
