# World Empire

A turn-based grand strategy game that runs in the browser. You lead one of 177 countries, one quarter per round, while the other 176 follow their own goals.

## Play

Open `dist/world-empire.html` in a browser. It is one self-contained file and works offline. Saves stay in that browser; the save dialog can also export a game as a code.

## What is in it

- **Free campaign:** economy, industry, energy, population, infrastructure, diplomacy, military and research, with events every quarter.
- **Research:** 30 projects in six fields. On level 3 each field offers two directions and you can take only one.
- **Scenarios:** six short campaigns with three goals each, one star per goal.
- **Weekly challenge:** a country, special rules and three goals, derived from the calendar week. Everyone gets the same start; results stay in the browser and can be copied as text.
- **Achievements:** 30 of them unlock four doctrines and three map styles.

Keyboard: `N` next round, `P` auto-play, `D` next decision, `S` save, `1` to `9` screens, `0` research, `M` sound.

## Work on it

```bash
npm install
```

```bash
npm start
```

`npm start` serves the source at http://localhost:8080 (it needs Python 3). No build step is required while developing.

| Command | What it does |
| --- | --- |
| `npm run build` | Bundles everything into `dist/world-empire.html` |
| `npm test` | Plays 18 long campaigns without a browser, checks the rules below and that every text has a German translation, plays every scenario, loads saves from the first version (`test/saves`) and lets a random player try to break the game |
| `node tools/i18n.mjs` | Lists texts that `src/i18n/de.js` does not translate yet |
| `npm run map` | Rebuilds the map shapes from Natural Earth data |

## Where things are

| Folder | Contents |
| --- | --- |
| `src/data` | Countries, governments, projects, events, research, scenarios, achievements, map shapes. Most balancing happens here. |
| `src/core` | Random numbers, formatting, the treasury ledger, world creation, saves, the player profile |
| `src/sim` | The simulation: economy, energy, projects, military, diplomacy, AI, events, research, scenarios, the round itself |
| `src/ui` | Map, sound, charts, dialogs, menu and one file for each group of screens |
| `src/main.js` | Page layout and the handler for every button |

## Languages

The game starts in German; English is one click away under Einstellungen, "Sprache". The source, the simulation and the saves are in English. `src/i18n/index.js` translates text while it is drawn, using the dictionary in `src/i18n/de.js`, so old saves and running games switch too. When you add or change a text, add it to the dictionary: `npm test` fails if one is missing.

## Rules the code enforces

- `core/ledger.js` is the only code that changes a treasury. Opening balance plus all entries equals the closing balance, checked every round.
- Private investment is recorded separately and never reaches the treasury.
- Bonds and loans raise debt by exactly the cash received.
- An event or project describes its effects from the same data that applies them, so the numbers shown are the numbers used.
- Lasting advantages from research, doctrines and special rules go through `sim/perks.js` and apply to the player's country only.
- Newer fields are added to old saves by `upgrade()` in `core/world.js`. Saves from the first version must keep loading.
- Timed effects are written as `[size, quarters]`; the test rejects anything else.

## Limits

- Country figures are rounded approximations for about 2025. Other start years are projected from them and use present-day borders and organisations.
- Conquest changes who controls a country, not the shape of its borders.
- Personalities, events and wars are fiction.

Map shapes: Natural Earth (public domain). Typeface: Archivo (SIL Open Font License, see `styles/fonts/OFL.txt`).
