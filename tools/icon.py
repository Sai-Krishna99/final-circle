"""Draws the app listing icon: the last-square mark over the island's contour rings.

Run from the project root:  uv run --with pillow python tools/icon.py
Pillow is needed only for this script; it is not a project dependency.
"""

import math
from pathlib import Path

from PIL import Image, ImageDraw

SIZE = 1024
SCALE = 2  # drawn at twice the size and scaled down, for smooth edges
GROUND = "#10191c"
BANDS = ["#1c3230", "#223a35", "#2a4238", "#35493a"]
CONTOUR = "#b98b5e"
GRID = (234, 240, 234, 30)
MARK = "#ff6a47"
INK = "#eaf0ea"


def ellipse(cx: float, cy: float, rx: float, ry: float, turn: float, steps: int = 180) -> list[tuple[float, float]]:
    angle = math.radians(turn)
    points = []
    for step in range(steps):
        t = 2 * math.pi * step / steps
        x, y = rx * math.cos(t), ry * math.sin(t)
        points.append((cx + x * math.cos(angle) - y * math.sin(angle), cy + x * math.sin(angle) + y * math.cos(angle)))
    return points


def dashed_circle(draw: ImageDraw.ImageDraw, centre: float, radius: float, width: int, dashes: int) -> None:
    sweep = 360 / dashes
    box = [centre - radius, centre - radius, centre + radius, centre + radius]
    for dash in range(dashes):
        draw.arc(box, dash * sweep, dash * sweep + sweep * 0.55, fill=INK, width=width)


def main() -> None:
    side = SIZE * SCALE
    centre = side / 2
    image = Image.new("RGB", (side, side), GROUND)
    draw = ImageDraw.Draw(image, "RGBA")

    # The hill: four bands around the last square, each a little off-round, as on the game's map.
    rings = [(0.62, 0.50, -18), (0.47, 0.38, -12), (0.33, 0.27, -20), (0.20, 0.16, -8)]
    for (rx, ry, turn), fill in zip(rings, BANDS):
        outline = ellipse(centre, centre, rx * side, ry * side, turn)
        draw.polygon(outline, fill=fill)
        draw.line(outline + outline[:1], fill=CONTOUR, width=5 * SCALE // 2, joint="curve")

    # The survey grid, seven squares a side.
    for line in range(1, 7):
        offset = side * line / 7
        draw.line([(offset, 0), (offset, side)], fill=GRID, width=SCALE)
        draw.line([(0, offset), (side, offset)], fill=GRID, width=SCALE)

    # The last-square mark: a triangulation point inside a dashed circle.
    dashed_circle(draw, centre, side * 0.255, 9 * SCALE, 16)
    half, top, base = side * 0.155, centre - side * 0.165, centre + side * 0.105
    draw.line([(centre, top), (centre + half, base), (centre - half, base), (centre, top)], fill=MARK, width=13 * SCALE, joint="curve")
    for corner in [(centre, top), (centre + half, base), (centre - half, base)]:
        draw.ellipse([corner[0] - 6.5 * SCALE, corner[1] - 6.5 * SCALE, corner[0] + 6.5 * SCALE, corner[1] + 6.5 * SCALE], fill=MARK)
    dot = side * 0.03
    draw.ellipse([centre - dot, centre + side * 0.02 - dot, centre + dot, centre + side * 0.02 + dot], fill=MARK)

    out = Path(__file__).resolve().parent.parent / "assets" / "icon.png"
    out.parent.mkdir(exist_ok=True)
    image.resize((SIZE, SIZE), Image.LANCZOS).quantize(colors=128).save(out, optimize=True)
    print(f"wrote {out} ({out.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
