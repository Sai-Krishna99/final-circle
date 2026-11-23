# Final Circle

Working title for an entry in Reddit's Game of the Day hackathon (submission deadline: December 8, 2026).

## Status

Concept testing. There is no game code yet. Everything under `spike/` is a throwaway experiment used to decide whether the idea is worth building.

The game itself will be a Devvit Web app (TypeScript client and server running inside a Reddit post). That project will be scaffolded at the repo root once the design is agreed.

## Concept under test

A daily plan-and-reveal battle royale:

- Each day brings a new small island.
- Every player secretly picks a landing square and a few moves.
- All plans resolve together, and each player watches a replay of how theirs played out against everyone else's.

The skill is guessing where the crowd will go.

## Spike

| File | What it is |
|---|---|
| `spike/br_sim.py` | Bot simulator for the first ruleset. Standard library only. |
| `spike/final-circle-playtest.html` | Playable single-page prototype of the simpler ruleset, against bots. |

Run the simulator:

```bash
python3 spike/br_sim.py v1
```

Open the playtest page in a browser to play it. It loads its fonts from Google Fonts and needs nothing else.

## License

MIT. See [LICENSE](LICENSE).
