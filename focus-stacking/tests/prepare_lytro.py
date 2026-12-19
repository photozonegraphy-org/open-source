"""Prepare extracted Lytro input pairs and triples in separate directories."""
from pathlib import Path
from PIL import Image
import sys

for source in Path(sys.argv[1]).rglob('lytro-*.jpg'):
    source.with_suffix('.rgba').write_bytes(Image.open(source).convert("RGBA").tobytes())
