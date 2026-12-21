"""Inspect the GIFs written by browser.cjs with both editions enabled."""
import os
from pathlib import Path

from PIL import Image, ImageSequence


def match(rgb, expected):
    assert all(abs(a - b) < 14 for a, b in zip(rgb, expected)), (rgb, expected)


def verify(name):
    with Image.open(Path(os.environ["PO_OUT"]) / (name + ".gif")) as image:
        loop = image.info.get("loop")
        frames, delays = [], []
        for frame in ImageSequence.Iterator(image):
            frames.append(frame.convert("RGB"))
            delays.append(frame.info["duration"])
        print(name, image.size, len(frames), sum(delays), loop)
        assert loop == (None if name == "pg-reverse" else 0)
        if name.startswith("example"):
            assert delays == [400, 100, 100, 100, 100] * 4
            assert image.size == (640, 480)
            return
        assert image.size == (180, 120)

    def pixel(i, x=90):
        return frames[i].getpixel((x, 60))

    colors = [(255, 0, 0), (0, 255, 0), (0, 0, 255)]
    orders = {
        "pg-forward": [0, 1, 2],
        "pg-reverse": [2, 1, 0],
        "pg-bounce": [0, 1, 2, 1],
    }
    if name in orders:
        order = orders[name]
        assert delays == [[120, 350, 120][i] for i in order]
        for i, color in enumerate(order):
            match(pixel(i), colors[color])
        return

    assert delays == [120, 60, 60] * 3
    for i, color in enumerate(colors):
        match(pixel(i * 3), color)
    if name == "pg-fade":
        match(pixel(1), (170, 85, 0))
    if name == "pg-wipe":
        match(pixel(1, 15), colors[1])
        match(pixel(1, 160), colors[0])
    if name == "pg-slide":
        match(pixel(1, 15), colors[0])
        match(pixel(1, 160), colors[1])


if __name__ == "__main__":
    for case in (
        "example-open", "example-site", "pg-forward", "pg-reverse",
        "pg-bounce", "pg-fade", "pg-wipe", "pg-slide", "pg-dither",
    ):
        verify(case)
    print("All GIF order, transition, duration and loop checks passed")
