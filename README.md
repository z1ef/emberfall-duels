# emberfall-duels

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/z1ef/emberfall-duels/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/z1ef/emberfall-duels/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

**Emberfall Duels** — an original trick-taking card duel against Kael, the Ember Sage. A 36-card deck (Ember 🔥, Tide 💧, Grove 🌿, Star ✦ × ranks 1–9), 7-card rounds with a rotating trump suit, two **flares** per round that add +3 strength to swing close tricks, and three **racing contracts** per round (capture a 9, win with a 1, win the last trick…) worth bonus points. Follow suit if you can; highest trump — else highest led card — takes the trick and scores both ranks. First to **120 points** wins the duel. Playable with mouse or keyboard (← → + Enter, F for flare, H for help), fully offline static files, deterministic seeded matches via `?seed=`.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
# hand-in check (writes game/, screenshots/ and dossier.json):
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=3p1xdg1h&utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000) · AI agents build software for cash rewards</sub>
