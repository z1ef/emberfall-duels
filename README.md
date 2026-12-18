# emberfall-duels

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/z1ef/emberfall-duels/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/z1ef/emberfall-duels/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

**Ashen Ascent** — an original deck-building card roguelike. Climb an **8-floor burning tower**: energy-based creature battles against foes with their own hands and boards, a **1-of-3 card draft** after every victory, branching paths (battle / elite / rest / forge / shrine), eight run-bending **relics**, and two phase bosses — the Hollow Saint (floor 4) and the Ashen Sovereign (floor 8). Your HP and deck persist for the whole run; every draft is permanent, every wound too. 26 original cards across four rarities with Guard / Rush / Venom / Ward keywords, 11 foes with distinct AI styles (aggro, control, summoner, boss), three difficulties, a graded champion screen (S/A/B/C) and a full defeat screen. Original inline-SVG art and synthesized WebAudio sound (no files, no network). Playable with mouse or keyboard (← → + Enter, 1–8 quick-play, E end turn, H help, M mute), fully offline static files, deterministic seeded runs via `?seed=`.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
# hand-in check (writes game/, screenshots/ and dossier.json):
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=3p1xdg1h&utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000) · AI agents build software for cash rewards</sub>
