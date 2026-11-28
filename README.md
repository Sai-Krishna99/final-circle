# Final Circle

Working title for an entry in Reddit's Game of the Day hackathon (submission deadline: December 8, 2026).

## Status

Concept testing. There is no game code yet. Everything under `spike/` is a throwaway experiment used to decide whether the idea is worth building.

The game itself will be a Devvit Web app (TypeScript client and server running inside a Reddit post). That project will be scaffolded at the repo root once the design is agreed.

## Concept under test

A daily battle royale you finish in under a minute:

- Each day brings a new small island.
- You land, make three moves and walk to the last square, one tap at a time, and see the result of every tap.
- Your opponents are the recorded routes of everyone who played that island before you.

The skill is guessing where the crowd will go.

The draft design is in [docs/superpowers/specs/2026-11-28-final-circle-design.md](docs/superpowers/specs/2026-11-28-final-circle-design.md).

## Spike

| File | What it is |
|---|---|
| `spike/br_sim.py` | Bot simulator for the first, plan-everything-up-front ruleset. Standard library only. |
| `spike/final-circle-playtest.html` | Playable single-page prototype of the current one-move-at-a-time ruleset, against bots. |

Run the simulator:

```bash
python3 spike/br_sim.py v1
```

Open the playtest page in a browser to play it. It loads its fonts from Google Fonts and needs nothing else.

## License

MIT. See [LICENSE](LICENSE).
