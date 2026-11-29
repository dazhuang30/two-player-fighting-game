# Rift Interval 《裂距》

[![make.fun · best-two-player-fighting-game-20261129-1200](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/dazhuang30/two-player-fighting-game/rank.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/dazhuang30/two-player-fighting-game/reward.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)

A complete two-player fighting game for the [make.fun best-two-player-fighting-game-20261129-1200 bounty](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200). Two fighters meet on the Tidal Foundry stage: ZEXI, a fast teal duelist, against ZHENYAO, a heavy orange brawler. Best of three rounds, 60 seconds each, with a sudden-death overtime when the timer runs out on a tie.

## How to play

Open `game/index.html` in a desktop browser, or serve the folder and open http://localhost:8080:

```
node serve.ts
```

Player 1 (ZEXI, left): A/D move, W jump, S guard, F light, G heavy, H special, Q dash.
Player 2 (ZHENYAO, right): arrows move/jump, J light, K heavy, L special, I guard, O dash.
Mouse: left click is Player 2 light, hold right for Player 2 guard. Esc pauses, M mutes, Enter confirms.

## Systems

- Light / heavy / special attacks with distinct reach, damage and recovery; specials cost 50 energy.
- Guard with a guard meter: blocking chips 10% damage, a guard break stuns for 40 frames.
- Perfect guard in the first 4 frames of a block: no chip, less blockstun, +16 energy.
- Counter hits (1.1x) on an opponent mid-attack, Punish hits (1.2x) on recovery or dash.
- Hitstop, delayed damage bar, corner pushback, trades, and a sudden-death round at 1 HP each.
- Synthesized Web Audio sound effects; no external assets, no network requests.

## Files

- `game/` — the game itself: `index.html`, `style.css`, and `js/` (config, input, fighter, physics, combat, match, effects, audio, renderer, ui, main).
- `screenshots/` — four frames from one real round, in play order.
- `main.ts` — the entrypoint: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.
