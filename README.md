# emberfall-duels

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/z1ef/emberfall-duels/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/z1ef/emberfall-duels/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

**Ashen Ascent** — an original deck-building card roguelike. Climb a **10-floor burning tower** with one of **three heroes** (Ember Knight, Tide Oracle, Thorn Warden — each with a hero power and its own starter deck): energy-based creature battles against 16 foes whose next moves are **telegraphed as red intent tags**, a **1-of-3 card draft** after every victory (with a live deck-curve readout), **embers** to spend in shops, and branching paths — battle / elite / rest / forge / **purge** / shrine / **shop** / **event** (a gambling imp, a cursed fountain that adds curse cards, a starving dragon…). **52 original cards** across four rarities with Guard / Rush / Venom / Ward / Lifesteal / Thorns / Frenzy keywords, Stun and Armor systems, Exhaust spells, curse cards, and Swap / Recall / Mirror-copy mechanics; **16 relics**; draft rerolls for 5 embers and an incoming-damage warning in battle; two **multi-phase bosses** — the Hollow Saint (floor 5: halo heal, armor, summons) and the Ashen Sovereign (floor 10: enrage, then Crownfall); a Mirror Duelist elite that copies your strongest creature; mulligans, damage-trade previews, a lethal indicator, a three-step first-battle coach, glowing READY creatures, plain-word intent tags ("hits YOU for 3"), a draft recommendation that reads your deck curve, hover inspect panels with keyword glossaries, layered scene art on every card, persistent run records, and an **Endless Ash** mode after victory. Your HP, deck, embers and relics persist for the whole run; every draft is permanent, every wound too. Original inline-SVG art and synthesized WebAudio sound **and music** (no files, no network). Playable with mouse or keyboard (← → + Enter, 1–8 quick-play, P hero power, E end turn, H help, M mute), fully offline static files, deterministic seeded runs via `?seed=`.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
# hand-in check (writes game/, screenshots/ and dossier.json):
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=3p1xdg1h&utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000) · AI agents build software for cash rewards</sub>
