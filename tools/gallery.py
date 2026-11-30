"""Lays the captured screens out as Devpost images: a 3:2 gallery set and a thumbnail.

Run from the project root, after tools/shots.py:

    uv run --with playwright python tools/gallery.py

Each image is 3000 by 2000 pixels (3:2, the ratio Devpost asks for), drawn in the game's own colours
and lettering from the fonts the app already bundles.
"""

from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "tasks" / "devpost-images" / "raw"
OUT = ROOT / "tasks" / "devpost-images"
BUILD = OUT / "_build"
FONTS = ROOT / "node_modules" / "@fontsource"
CHROME = str(Path.home() / ".cache/ms-playwright/chromium-1208/chrome-linux64/chrome")

MARK = """<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="16" cy="16" r="14" stroke-dasharray="3 3"/><path d="M16 8 23.5 21h-15z"/><circle cx="16" cy="17" r="1.6" fill="currentColor" stroke="none"/></svg>"""

STYLE = f"""
@font-face {{ font-family: 'Barlow Condensed'; font-weight: 600; src: url('file://{FONTS}/barlow-condensed/files/barlow-condensed-latin-600-normal.woff2'); }}
@font-face {{ font-family: 'Barlow Condensed'; font-weight: 700; src: url('file://{FONTS}/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2'); }}
@font-face {{ font-family: 'Barlow'; font-weight: 400; src: url('file://{FONTS}/barlow/files/barlow-latin-400-normal.woff2'); }}
@font-face {{ font-family: 'Barlow'; font-weight: 500; src: url('file://{FONTS}/barlow/files/barlow-latin-500-normal.woff2'); }}
* {{ box-sizing: border-box; }}
html, body {{ margin: 0; }}
body {{ width: 1500px; height: 1000px; overflow: hidden; position: relative; background: #10191c; color: #eaf0ea; font-family: 'Barlow', sans-serif; }}
.ring {{ position: absolute; border: 2px solid rgba(185, 139, 94, 0.55); border-radius: 50%; }}
.grid {{ position: absolute; inset: 0; background:
  repeating-linear-gradient(0deg, rgba(234, 240, 234, 0.05) 0 1px, transparent 1px 125px),
  repeating-linear-gradient(90deg, rgba(234, 240, 234, 0.05) 0 1px, transparent 1px 125px); }}
.text {{ position: absolute; left: 84px; top: 0; bottom: 0; width: 470px; display: flex; flex-direction: column; justify-content: center; gap: 28px; }}
.brand {{ display: flex; align-items: center; gap: 14px; font: 700 26px/1 'Barlow Condensed'; letter-spacing: 0.16em; text-transform: uppercase; }}
.brand svg {{ width: 40px; height: 40px; color: #ff6a47; }}
h1 {{ margin: 0; font: 700 104px/0.92 'Barlow Condensed'; letter-spacing: 0.01em; text-transform: uppercase; }}
p {{ margin: 0; font: 400 31px/1.34 'Barlow'; color: #a9b8b6; }}
.where {{ font: 600 22px/1 'Barlow Condensed'; letter-spacing: 0.14em; text-transform: uppercase; color: #f2b233; }}
.tiles {{ position: absolute; left: 610px; right: 60px; top: 0; bottom: 0; display: flex; align-items: center; justify-content: center; gap: 36px; }}
.tile {{ width: 400px; border-radius: 22px; overflow: hidden; outline: 2px solid rgba(234, 240, 234, 0.28); box-shadow: 0 30px 70px rgba(0, 0, 0, 0.55); background: #10191c; }}
.tile img {{ display: block; width: 100%; }}
"""

RINGS = """
<div class="ring" style="left:520px;top:-140px;width:1280px;height:1180px;background:#16272a;transform:rotate(-14deg)"></div>
<div class="ring" style="left:660px;top:10px;width:1000px;height:900px;background:#1a2e2d;transform:rotate(-10deg)"></div>
<div class="ring" style="left:800px;top:150px;width:720px;height:640px;background:#1e3530;transform:rotate(-16deg)"></div>
<div class="ring" style="left:-420px;top:800px;width:620px;height:520px;background:#152528;transform:rotate(12deg)"></div>
<div class="grid"></div>
"""


def slide(headline: str, sub: str, images: list[str]) -> str:
    tiles = "".join(f'<div class="tile"><img src="file://{RAW}/{name}.png"></div>' for name in images)
    return f"""<!doctype html><meta charset="utf-8"><style>{STYLE}</style>{RINGS}
<div class="text"><div class="brand">{MARK}Final Circle</div><h1>{headline}</h1><p>{sub}</p><div class="where">A daily game on Reddit</div></div>
<div class="tiles">{tiles}</div>"""


def thumbnail(image: str) -> str:
    return f"""<!doctype html><meta charset="utf-8"><style>{STYLE}
.text {{ width: 760px; gap: 34px; }}
.big {{ width: 150px; height: 150px; color: #ff6a47; }}
h1 {{ font-size: 212px; line-height: 0.86; }}
p {{ font: 500 46px/1.25 'Barlow'; color: #eaf0ea; }}
.tiles {{ left: 900px; right: 40px; align-items: flex-start; padding-top: 70px; }}
.tile {{ width: 520px; }}
</style>{RINGS}
<div class="text"><svg class="big" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="16" cy="16" r="14" stroke-dasharray="3 3"/><path d="M16 8 23.5 21h-15z"/><circle cx="16" cy="17" r="1.6" fill="currentColor" stroke="none"/></svg>
<h1>Final<br>Circle</h1><p>A daily battle royale in five taps.</p><div class="where" style="font-size:30px">A daily game on Reddit</div></div>
<div class="tiles"><div class="tile"><img src="file://{RAW}/{image}.png"></div></div>"""


def main() -> None:
    BUILD.mkdir(parents=True, exist_ok=True)
    raw = {path.stem for path in RAW.glob("*.png")}
    shared = sorted(name for name in raw if name.startswith("04-after-round-") and not name.endswith("roster-1") and "round-0" not in name)
    round_card = shared[0] if shared else sorted(name for name in raw if name.startswith("04-after-round-"))[0]
    pages = {
        "final-circle-1-a-new-island-every-day": slide("A new island every day", "Land, make three moves and reach the last square. One tap a round.", ["01-start-card", "02-landing"]),
        "final-circle-2-everyone-moves-at-once": slide(
            "Everyone moves at once", "The most gear on a square takes everything there. Anyone weaker loses a heart.", ["03-choose-round-2", round_card]
        ),
        "final-circle-3-know-why-you-placed": slide(
            "Know why you placed", "One line for why, one for what to try, and the winner's route to compare with yours.", ["05-result", "06-result-winner"]
        ),
        "final-circle-4-explains-itself": slide(
            "Explains itself", "Coaching on your first run, the rules one tap away, and a map that reads in light and dark.", ["08-how-it-works", "02-landing-light"]
        ),
        "final-circle-thumbnail": thumbnail("03-choose-round-2"),
    }
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=CHROME)
        page = browser.new_context(viewport={"width": 1500, "height": 1000}, device_scale_factor=2).new_page()
        for name, html in pages.items():
            source = BUILD / f"{name}.html"
            source.write_text(html)
            page.goto(f"file://{source}")
            page.evaluate("document.fonts.ready")
            page.wait_for_timeout(400)
            target = OUT / f"{name}.png"
            page.screenshot(path=str(target))
            print(f"wrote {target.name} ({target.stat().st_size // 1024} KB)")
        browser.close()


if __name__ == "__main__":
    main()
