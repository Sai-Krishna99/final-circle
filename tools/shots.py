"""Captures the game's screens from the local preview, for the Devpost gallery.

Start the preview with no invented players, then run this from the project root:

    PORT=5181 PREVIEW_EMPTY=1 PREVIEW_USER=<your username> npx tsx tools/preview.ts
    uv run --with playwright python tools/shots.py

It plays one real run through the real client and game service and saves a PNG of each screen at
three times phone resolution. Playwright is needed only for this script; it is not a project dependency.
"""

import sys
from pathlib import Path

from playwright.sync_api import Page, sync_playwright

BASE = "http://localhost:5181"
CHROME = str(Path.home() / ".cache/ms-playwright/chromium-1208/chrome-linux64/chrome")
OUT = Path(__file__).resolve().parent.parent / "tasks" / "devpost-images" / "raw"
SIZE = 7


def distance(a: int, b: int) -> int:
    return max(abs(a % SIZE - b % SIZE), abs(a // SIZE - b // SIZE))


def run_of(page: Page) -> dict:
    return page.evaluate("fetch('/api/run').then(response => response.json())")


def settle(page: Page, ms: int = 1400) -> None:
    page.evaluate("document.fonts.ready")
    page.wait_for_timeout(ms)


def choose(board: dict, want_shared: bool) -> int:
    """Goes for the most gear in reach, stays off squares holding someone stronger, and once shares a square it can win."""
    you, squares, legal = board["you"], board["squares"], board["legal"]
    crates = {}
    for crate in board["crates"]:
        if crate["round"] == board["round"]:
            crates[crate["cell"]] = crates.get(crate["cell"], 0) + crate["gear"]
    coming = [crate["cell"] for crate in board["crates"] if crate["round"] == board["round"] + 1]

    def others(cell: int) -> int:
        return squares[cell]["players"] - (1 if you["standing"] and you["position"] == cell else 0)

    def worth(cell: int) -> tuple:
        strongest = squares[cell]["strongestOther"]
        danger = 100 if strongest is not None and strongest > you["gear"] else 0
        near = -min((distance(cell, target) for target in coming), default=0)
        return (squares[cell]["ground"] + crates.get(cell, 0) - danger, near, -distance(cell, board["lastSquare"]))

    if want_shared:
        winnable = [cell for cell in legal if others(cell) >= 1 and (squares[cell]["strongestOther"] or 0) < you["gear"]]
        if winnable:
            return max(winnable, key=worth)
    return max(legal, key=worth)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=CHROME)

        def phone(height: int, scheme: str = "dark") -> Page:
            return browser.new_context(viewport={"width": 390, "height": height}, device_scale_factor=3, color_scheme=scheme).new_page()

        def shot(page: Page, name: str) -> None:
            page.screenshot(path=str(OUT / f"{name}.png"))
            print("saved", name)

        card = phone(512)
        card.goto(f"{BASE}/splash.html")
        card.wait_for_selector(".fc-btn")
        settle(card, 800)
        shot(card, "01-start-card")

        light = phone(780, "light")
        light.goto(f"{BASE}/game.html")
        light.wait_for_selector(".fc-cell")
        settle(light, 800)
        shot(light, "02-landing-light")

        game = phone(780)
        game.goto(f"{BASE}/game.html")
        game.wait_for_selector(".fc-cell")
        settle(game, 800)
        shot(game, "02-landing")

        shared_done = False
        snapshot = run_of(game)
        while snapshot["outcome"] is None:
            board = snapshot["board"]
            round_now = board["round"]
            if round_now < 4:
                want_shared = not shared_done and round_now >= 1
                cell = choose(board, want_shared)
                game.locator(".fc-cell").nth(cell).click()
                settle(game, 500)
                if round_now in (0, 2):
                    shot(game, f"03-choose-round-{round_now}")
            game.locator(".fc-actions .fc-btn").click()
            game.wait_for_function(
                "round => fetch('/api/run').then(response => response.json()).then(run => run.outcome !== null || run.board.round > round)", arg=round_now
            )
            settle(game)
            snapshot = run_of(game)
            last = snapshot["rounds"][-1] if snapshot["rounds"] else None
            if snapshot["outcome"] is None:
                roster = len(last["roster"]) if last else 0
                if roster > 1:
                    shared_done = True
                shot(game, f"04-after-round-{round_now}-roster-{roster}")

        outcome = snapshot["outcome"]
        print("outcome", outcome["place"], "of", outcome["players"], "gear", outcome["gear"], "hearts", outcome["hearts"], "shared", outcome["shared"])
        game.wait_for_selector(".fc-result")
        settle(game)
        shot(game, "05-result")
        winner = game.locator('[aria-label^="Winner"]')
        if winner.count() > 0:
            winner.click()
            settle(game, 500)
            shot(game, "06-result-winner")
        landed = game.locator('[aria-label^="Landed"]')
        if landed.count() > 0:
            landed.click()
            settle(game, 500)
            shot(game, "07-result-landed")
        game.locator('[aria-label="How it works"]').click()
        settle(game, 500)
        shot(game, "08-how-it-works")

        done = phone(512)
        done.goto(f"{BASE}/splash.html")
        done.wait_for_selector(".fc-btn")
        settle(done, 800)
        shot(done, "09-start-card-played")
        browser.close()


if __name__ == "__main__":
    sys.exit(main())
