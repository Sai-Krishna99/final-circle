"""THROWAWAY spike. Not product code, no tests.

Question: does a plan-and-reveal battle royale have enough structure to be worth playing?
Each player commits a drop cell plus five moves (and, in some variants, three boosts).
All plans in a lobby are then resolved together.
"""
from __future__ import annotations

import math
import random
import statistics
import sys
import time
from collections import Counter, defaultdict
from dataclasses import dataclass

N = 7
LOBBY = 100
ROUNDS = 6
ZONE = [99, 4, 3, 2, 1, 0]  # max distance from centre allowed after each round
BOOSTS = 3
BOOST_POWER = 2
TEMP = 1.0  # how tightly the bot crowd agrees on the "best" routes
ARCHETYPES = ["random", "greedy", "balanced", "avoider", "camper"]
MIXES = {
    "base": [20, 30, 25, 15, 10],
    "greedy-heavy": [10, 60, 15, 10, 5],
    "cautious": [10, 10, 30, 40, 10],
}

Plan = tuple[tuple[int, ...], frozenset[int]]


@dataclass(frozen=True)
class Config:
    name: str
    n: int = 7
    lobby: int = 100
    hp: int = 1
    tie: str = "trade"  # trade: tied top all lose; flip: coin flip; standoff: everyone in the cell loses
    boosts: bool = True
    bonus: str = "fight"  # kill bonus per "kill" or once per "fight" won


CONFIGS = {
    "v0": [
        Config("7x7, 100p, 1 life, no boost, ties trade", boosts=False, bonus="kill"),
        Config("7x7, 100p, 1 life, no boost, ties flip", boosts=False, tie="flip", bonus="kill"),
        Config("7x7, 100p, 1 life, boost, ties trade", bonus="kill"),
        Config("7x7, 100p, 1 life, boost, ties flip", tie="flip", bonus="kill"),
    ],
    "v2": [
        Config("B 9x9, 100p, 1 life, trade", n=9),
        Config("D 7x7, 100p, 2 lives, standoff", hp=2, tie="standoff"),
        Config("F 9x9, 100p, 2 lives, standoff", n=9, hp=2, tie="standoff"),
        Config("H 9x9, 60p, 2 lives, standoff", n=9, lobby=60, hp=2, tie="standoff"),
    ],
    "v1": [
        Config("A reference: 7x7, 100p, 1 life, trade, bonus per kill", bonus="kill"),
        Config("B bigger map: 9x9, 100p, 1 life, trade", n=9),
        Config("C smaller lobby: 7x7, 60p, 1 life, trade", lobby=60),
        Config("D two lives: 7x7, 100p, standoff", hp=2, tie="standoff"),
        Config("E three lives: 7x7, 100p, standoff", hp=3, tie="standoff"),
        Config("F two lives, bigger map: 9x9, 100p, standoff", n=9, hp=2, tie="standoff"),
        Config("G three lives, bigger map: 9x9, 100p, standoff", n=9, hp=3, tie="standoff"),
    ],
}


@dataclass(frozen=True)
class Map:
    loot: tuple[int, ...]
    centre: int


def xy(cell: int) -> tuple[int, int]:
    return cell % N, cell // N


def label(cell: int) -> str:
    x, y = xy(cell)
    return f"{'ABCDEFGHI'[x]}{y + 1}"


def dist(a: int, b: int) -> int:
    ax, ay = xy(a)
    bx, by = xy(b)
    return max(abs(ax - bx), abs(ay - by))


def make_map(rng: random.Random) -> Map:
    mid = N // 2
    centre = rng.randint(mid - 1, mid + 1) + N * rng.randint(mid - 1, mid + 1)
    loot = [rng.choices([0, 1, 2], [50, 35, 15])[0] for _ in range(N * N)]
    for hot in rng.sample(range(N * N), 3 if N == 7 else 5):
        loot[hot] = rng.choice([4, 5])
    return Map(tuple(loot), centre)


def next_cells(m: Map, cell: int, t_next: int) -> list[int]:
    x, y = xy(cell)
    out = []
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            nx, ny = x + dx, y + dy
            if 0 <= nx < N and 0 <= ny < N:
                c = nx + N * ny
                if dist(c, m.centre) <= ZONE[t_next]:
                    out.append(c)
    return out


def random_path(m: Map, rng: random.Random) -> tuple[int, ...]:
    path = [rng.randrange(N * N)]
    for t in range(1, ROUNDS):
        path.append(rng.choice(next_cells(m, path[-1], t)))
    return tuple(path)


def best_loot_paths(m: Map) -> list[tuple[int, ...]]:
    """One loot-greedy path per drop cell (dynamic programme, stays earn nothing)."""
    best = [[0.0] * (N * N) for _ in range(ROUNDS)]
    step = [[0] * (N * N) for _ in range(ROUNDS)]
    for t in range(ROUNDS - 2, -1, -1):
        for c in range(N * N):
            options = [((m.loot[n] if n != c else 0) + best[t + 1][n], n) for n in next_cells(m, c, t + 1)]
            best[t][c], step[t][c] = max(options, default=(-1e9, c))
    paths = []
    for drop in range(N * N):
        path = [drop]
        for t in range(ROUNDS - 1):
            path.append(step[t][path[-1]])
        paths.append(tuple(path))
    return paths


def score(m: Map, path: tuple[int, ...], archetype: str) -> float:
    if archetype == "greedy":
        return sum(m.loot[c] for c in set(path))
    if archetype == "balanced":
        return sum(m.loot[c] if m.loot[c] <= 2 else -2 for c in set(path))
    if archetype == "avoider":
        return -2 * sum(m.loot[c] for c in path) + sum(dist(c, m.centre) for c in path)
    if archetype == "camper":
        return -2.0 * sum(dist(c, m.centre) for c in path)
    return 0.0


def boosts_for(m: Map, path: tuple[int, ...], archetype: str, rng: random.Random) -> frozenset[int]:
    if archetype == "greedy":
        return frozenset(sorted(range(ROUNDS), key=lambda t: -m.loot[path[t]])[:BOOSTS])
    if archetype == "camper":
        return frozenset({3, 4, 5})
    if archetype == "avoider":
        return frozenset({4, 5, rng.randrange(4)})
    if archetype == "balanced":
        return frozenset({5, *rng.sample(range(5), 2)})
    return frozenset(rng.sample(range(ROUNDS), BOOSTS))


def build_pools(m: Map, rng: random.Random, size: int = 400) -> dict[str, list[Plan]]:
    paths = list({random_path(m, rng) for _ in range(4000)} | set(best_loot_paths(m)))
    paths.append((m.centre,) * ROUNDS)
    pools: dict[str, list[Plan]] = {}
    for archetype in ARCHETYPES:
        scores = [score(m, p, archetype) for p in paths]
        top = max(scores)
        weights = [math.exp((s - top) / TEMP) for s in scores]
        chosen = rng.choices(paths, weights, k=size)
        pools[archetype] = [(p, boosts_for(m, p, archetype, rng)) for p in chosen]
    return pools


def sample_lobby(pools: dict[str, list[Plan]], mix: list[int], rng: random.Random, n: int) -> tuple[list[Plan], list[str]]:
    kinds = rng.choices(ARCHETYPES, mix, k=n)
    return [rng.choice(pools[k]) for k in kinds], kinds


def run_match(m: Map, plans: list[Plan], cfg: Config, rng: random.Random, watch: int | None = None) -> dict:
    n = len(plans)
    gear = [0] * n
    hp = [cfg.hp] * n
    alive = [True] * n
    died_round = [ROUNDS] * n
    final_key = [(0, 0, 0)] * n
    fights = [0] * n
    fights_won = [0] * n
    causes: Counter[str] = Counter()
    loot = list(m.loot)
    alive_after = []
    final_showdown = 0
    log: list[str] = []

    def hit(i: int, t: int, cause: str, power: int, lethal: bool = False) -> None:
        hp[i] = 0 if lethal else hp[i] - 1
        if hp[i] > 0:
            if i == watch:
                log.append(f"  round {t}: lost a life ({cause}) at {label(plans[i][0][t])}, {hp[i]} left")
            return
        alive[i] = False
        died_round[i] = t
        final_key[i] = (0, power, 0)
        causes[cause] += 1
        if i == watch:
            log.append(f"  round {t}: eliminated ({cause}) at {label(plans[i][0][t])}")

    for t in range(ROUNDS):
        cells: dict[int, list[int]] = defaultdict(list)
        for i in range(n):
            if not alive[i]:
                continue
            cell = plans[i][0][t]
            if dist(cell, m.centre) > ZONE[t]:
                hit(i, t, "storm", gear[i], lethal=True)
            else:
                cells[cell].append(i)
        if t == ROUNDS - 1:
            final_showdown = sum(len(v) for v in cells.values())
        for cell, occupants in cells.items():
            winner: int | None = occupants[0]
            if len(occupants) > 1:
                power = {i: gear[i] + (BOOST_POWER if cfg.boosts and t in plans[i][1] else 0) for i in occupants}
                for i in occupants:
                    fights[i] += 1
                winner = None
                remaining = sorted(occupants, key=lambda i: -power[i])
                while remaining and winner is None:
                    top = [i for i in remaining if power[i] == power[remaining[0]]]
                    if len(top) == 1:
                        winner = top[0]
                    elif cfg.tie == "flip":
                        winner = rng.choice(top)
                    elif cfg.tie == "standoff":
                        break
                    else:
                        remaining = remaining[len(top):]
                top_power = max(power.values())
                for i in occupants:
                    if i == winner:
                        continue
                    if power[i] < (power[winner] if winner is not None else top_power):
                        cause = "outgunned"
                    else:
                        cause = {"flip": "coin flip", "standoff": "standoff"}.get(cfg.tie, "trade")
                    hit(i, t, cause, power[i])
                if winner is not None:
                    fights_won[winner] += 1
                    gear[winner] += (len(occupants) - 1) if cfg.bonus == "kill" else 1
                    if winner == watch:
                        log.append(f"  round {t}: won a {len(occupants)}-way fight at {label(cell)}")
                    if t == ROUNDS - 1:
                        final_key[winner] = (1, 0, 0)
            if winner is not None and loot[cell]:
                gear[winner] += loot[cell]
                if winner == watch:
                    log.append(f"  round {t}: looted +{loot[cell]} at {label(cell)} (gear {gear[winner]})")
                loot[cell] = 0
        alive_after.append(sum(alive))

    for i in range(n):
        if alive[i]:
            final_key[i] = (final_key[i][0], gear[i], hp[i])
    order = list(range(n))
    rng.shuffle(order)
    order.sort(key=lambda i: (-died_round[i], tuple(-k for k in final_key[i])))
    rank = [0] * n
    for position, i in enumerate(order):
        rank[i] = position + 1
    return {
        "rank": rank,
        "alive_after": alive_after,
        "causes": causes,
        "final_showdown": final_showdown,
        "rounds_lived": died_round,
        "fights": fights,
        "fights_won": fights_won,
        "log": log,
    }


def spearman(a: list[float], b: list[float]) -> float:
    def ranks(values: list[float]) -> list[float]:
        order = sorted(range(len(values)), key=lambda i: values[i])
        out = [0.0] * len(values)
        for position, i in enumerate(order):
            out[i] = position
        return out

    return statistics.correlation(ranks(a), ranks(b))


def evaluate(m: Map, plan: Plan, lobbies: list[list[Plan]], cfg: Config, rng: random.Random) -> list[int]:
    return [run_match(m, [plan] + lobby, cfg, rng)["rank"][0] for lobby in lobbies]


def shape_experiment(maps: list[Map], pools: list[dict], cfg: Config, rng: random.Random) -> None:
    curves, causes, showdowns = [], Counter(), []
    lived, fought, won, contested = [], [], [], []
    for m, pool in zip(maps, pools):
        for _ in range(60):
            plans, _ = sample_lobby(pool, MIXES["base"], rng, LOBBY)
            result = run_match(m, plans, cfg, rng)
            drops = Counter(p[0][0] for p in plans)
            contested += [drops[p[0][0]] > 1 for p in plans]
            curves.append(result["alive_after"])
            causes.update(result["causes"])
            showdowns.append(result["final_showdown"])
            lived += result["rounds_lived"]
            fought += [f > 0 for f in result["fights"]]
            won += [w > 0 for w in result["fights_won"]]
    curve = [round(statistics.mean(c[t] for c in curves)) for t in range(ROUNDS)]
    total = sum(causes.values())
    share = ", ".join(f"{k} {100 * v / total:.0f}%" for k, v in causes.most_common())
    print(f"  alive after each round (of {LOBBY}): {curve}")
    print(f"  deaths: {share}")
    print(
        f"  a typical player: out in round 0 {100 * sum(r == 0 for r in lived) / len(lived):.0f}%, "
        f"median rounds survived {statistics.median(lived):.0f}, "
        f"was in a fight {100 * sum(fought) / len(fought):.0f}%, won a fight {100 * sum(won) / len(won):.0f}%"
    )
    print(f"  final-cell showdown size: {statistics.mean(showdowns):.1f}   shared their drop cell: {100 * sum(contested) / len(contested):.0f}%")


def meta_experiment(maps: list[Map], pools: list[dict], cfg: Config, rng: random.Random) -> None:
    for mix_name, mix in MIXES.items():
        ranks: dict[str, list[int]] = defaultdict(list)
        wins: Counter[str] = Counter()
        seats: Counter[str] = Counter()
        for m, pool in zip(maps, pools):
            for _ in range(60):
                plans, kinds = sample_lobby(pool, mix, rng, LOBBY)
                result = run_match(m, plans, cfg, rng)
                for kind, r in zip(kinds, result["rank"]):
                    ranks[kind].append(r)
                    seats[kind] += 1
                    wins[kind] += r == 1
        cells = "  ".join(f"{a} {statistics.mean(ranks[a]):.0f}/{LOBBY * wins[a] / seats[a]:.1f}x" for a in ARCHETYPES)
        best = min(ARCHETYPES, key=lambda a: statistics.mean(ranks[a]))
        print(f"  {mix_name:<13} {cells}   best: {best}")


def skill_experiment(maps: list[Map], pools: list[dict], cfg: Config, rng: random.Random, narrate: bool) -> None:
    rows = []
    for index, (m, pool) in enumerate(zip(maps, pools)):
        candidates: list[Plan] = []
        for archetype in ARCHETYPES:
            candidates += rng.sample(pool[archetype], 24)
        candidates = list(dict.fromkeys(candidates))
        train = [sample_lobby(pool, MIXES["base"], rng, LOBBY - 1)[0] for _ in range(40)]
        test = [sample_lobby(pool, MIXES["base"], rng, LOBBY - 1)[0] for _ in range(60)]
        train_scores = [statistics.mean(evaluate(m, c, train, cfg, rng)) for c in candidates]
        test_ranks = [evaluate(m, c, test, cfg, rng) for c in candidates]
        test_scores = [statistics.mean(r) for r in test_ranks]
        order = sorted(range(len(candidates)), key=lambda i: train_scores[i])
        best = order[0]

        # People copy what works: 30% of the lobby now plays the ten best-looking plans.
        copied = [candidates[i] for i in order[:10]]
        shifted = [
            [rng.choice(copied) if rng.random() < 0.3 else p for p in sample_lobby(pool, MIXES["base"], rng, LOBBY - 1)[0]]
            for _ in range(40)
        ]
        shifted_scores = [statistics.mean(evaluate(m, c, shifted, cfg, rng)) for c in candidates]
        new_best = min(range(len(candidates)), key=lambda i: shifted_scores[i])

        # How much does changing a single step of the best plan matter?
        path, boosts = candidates[best]
        deltas = []
        for _ in range(25):
            t = rng.randrange(ROUNDS)
            options = [
                c
                for c in (range(N * N) if t == 0 else next_cells(m, path[t - 1], t))
                if c != path[t] and (t == ROUNDS - 1 or dist(c, path[t + 1]) <= 1) and dist(c, m.centre) <= ZONE[t]
            ]
            if not options:
                continue
            mutated = path[:t] + (rng.choice(options),) + path[t + 1:]
            deltas.append(abs(statistics.mean(evaluate(m, (mutated, boosts), test[:30], cfg, rng)) - test_scores[best]))

        rows.append(
            {
                "avg": statistics.mean(test_scores),
                "best": test_scores[best],
                "win": 100 * sum(r == 1 for r in test_ranks[best]) / len(test),
                "top10": 100 * sum(r <= LOBBY // 10 for r in test_ranks[best]) / len(test),
                "spread": statistics.pstdev(test_ranks[best]),
                "stability": spearman(train_scores, test_scores),
                "after_copy": shifted_scores[best],
                "new_best_differs": candidates[new_best][0][0] != candidates[best][0][0],
                "delta": statistics.median(deltas) if deltas else 0.0,
            }
        )
        if narrate and index == 0:
            print(f"  sample match for the best plan on map 1 (path {' '.join(label(c) for c in path)}, boosts {sorted(boosts)}):")
            result = run_match(m, [candidates[best]] + test[0], cfg, rng, watch=0)
            print("\n".join(result["log"]) or "  (nothing happened)")
            print(f"  finished {result['rank'][0]} of {LOBBY}")

    def mean(key: str) -> float:
        return statistics.mean(r[key] for r in rows)

    print(f"  average plan places {mean('avg'):.0f}; best-read plan places {mean('best'):.0f}, wins {mean('win'):.0f}%, top-10% {mean('top10'):.0f}%")
    print(f"  same plan, different lobbies: placement swings by +/-{mean('spread'):.0f}; plan quality carries over between lobbies: {mean('stability'):.2f}")
    print(f"  after 30% copy the best plans: old best drops to place {mean('after_copy'):.0f}; a different drop becomes best on {sum(r['new_best_differs'] for r in rows)}/{len(rows)} maps")
    print(f"  changing one step of the best plan moves its average place by {mean('delta'):.0f} (median)")


def main() -> None:
    global N, LOBBY, TEMP
    TEMP = next((float(a.split("=")[1]) for a in sys.argv[1:] if a.startswith("--temp=")), 1.0)
    batch = next((a for a in sys.argv[1:] if a in CONFIGS), "v1")
    for cfg in CONFIGS[batch]:
        N, LOBBY = cfg.n, cfg.lobby
        rng = random.Random(7)
        maps = [make_map(rng) for _ in range(4)]
        pools = [build_pools(m, rng) for m in maps]
        started = time.time()
        print(f"\n=== {cfg.name} ===")
        shape_experiment(maps, pools, cfg, rng)
        print("  mean place / win rate vs fair share, by crowd type:")
        meta_experiment(maps, pools, cfg, rng)
        skill_experiment(maps, pools, cfg, rng, narrate="--narrate" in sys.argv)
        print(f"  ({time.time() - started:.0f}s)")


if __name__ == "__main__":
    main()
