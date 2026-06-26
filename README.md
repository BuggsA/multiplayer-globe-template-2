# Spellforge Clash

A single-player collectible card game with deckbuilding, pack opening, and a campaign against AI opponents. 100% original IP — original world, factions, cards, and art.

## Quickstart

```bash
npm install
npm run dev       # start the Vite dev server
npm run demo      # watch an AI vs AI match in the terminal
npm run validate  # validate the card library
npm test          # run the engine test suite
npm run build     # production build
```

## World & Factions

**Aethermoor** — a realm where five elemental factions vie for dominance.

| Faction | Element | Style | Color |
|---|---|---|---|
| **Embercrest** | Fire | Aggressive — burn and fast creatures | Red |
| **Tidewarden** | Water | Control — tough defenders, healing | Blue |
| **Stonehaven** | Earth | Ramp — slow start, massive late threats | Brown |
| **Galewing** | Wind | Tempo/Swarm — cheap Swift creatures | Cyan |
| **Voidthorn** | Shadow | Disruption/Value — Drain, Pierce, removal | Purple |

**Element cycle** (each faction deals +2 damage in combat against the next):
```
Embercrest → Galewing → Stonehaven → Voidthorn → Tidewarden → Embercrest
```

## Core Rules

- Both heroes start at **30 life**. Reduce the opponent to 0 to win.
- **Mana**: starts at 1 crystal, +1 per turn (max 10), fully refills each turn.
- **Turn order**: draw a card → play cards → attack → end turn.
- **Creatures**: have Power (attack) and Health; persist on board (max 6 per side).
- **Summoning sickness**: creatures can't attack the turn they're played (unless Swift).
- **Combat**: each creature deals Power damage to its target; both trade in creature vs creature. Favoured element deals +2.
- **Fatigue**: drawing from an empty deck deals escalating damage (1, 2, 3…).

## Keyword Reference

| Keyword | Effect |
|---|---|
| **Guard** | Must be attacked before other targets or the hero |
| **Swift** | No summoning sickness — can attack the turn played |
| **Burst N** | Deals N damage to a chosen target on play |
| **Mend N** | Restores N life to your hero on play |
| **Rally N** | Gives all your other creatures +N Power on play |
| **Pierce** | Excess combat damage carries through to the enemy hero |
| **Ward** | Absorbs the first instance of damage (then gone) |
| **Drain** | When this creature deals combat damage, heal your hero for that amount |
| **Echo** | Repeats all on-play effects a second time |

## Adding Cards

Edit `src/data/cards.ts`. Each card follows this schema:

```ts
{
  id: 'unique_id',
  name: 'Card Name',
  faction: 'embercrest',    // or tidewarden / stonehaven / galewing / voidthorn / neutral
  cost: 3,
  type: 'creature',         // or 'spell'
  power: 3,                 // creatures only
  health: 4,                // creatures only
  rarity: 'common',         // common / rare / epic / legendary
  keywords: [{ tag: 'swift' }, { tag: 'burst', amount: 2 }],
  effects: [],              // for spells: [{ type: 'damage', amount: 3, target: 'chosen' }]
  flavorText: 'One line of flavor.',
}
```

Run `npm run validate` after adding cards to catch errors and flag stat outliers.

## Adding Keywords

1. Add the tag to `KeywordDef` union in `src/engine/types.ts`
2. Handle it in `src/engine/effects.ts` (`resolveOnPlayKeywords`) for on-play effects
3. Handle it in `src/engine/combat.ts` for combat effects
4. Add it to the validation whitelist in `src/engine/validation.ts`

## Project Structure

```
src/
  engine/
    types.ts        — all type definitions
    factions.ts     — faction names, colors, element cycle
    rng.ts          — seeded PRNG + shuffle
    state.ts        — game state creation, turn management
    combat.ts       — combat resolution (damage, Ward, Pierce, Drain)
    effects.ts      — keyword & spell effect interpreter
    actions.ts      — playCard, attack, endTurn
    ai.ts           — AI opponent (passive / greedy / lookahead tiers)
    validation.ts   — card data validator + balance checker
  data/
    cards.ts        — full card library
  main.tsx          — React entry point (UI built in Phase 2+)
tests/
  combat.test.ts    — combat, element bonus, Pierce, Ward, Drain, Guard
  keywords.test.ts  — all keyword effects + spells
  actions.test.ts   — turn loop, mana, fatigue, board limits, AI smoke test
scripts/
  demo.ts           — CLI AI-vs-AI game demo
  validate-cards.ts — card library validation script
```

## Build Phases

| Phase | Status | Deliverable |
|---|---|---|
| **1 — Engine** | ✅ Complete | TS engine, 30+ cards, Vitest suite, CLI demo |
| **2 — Playable UI** | ⏳ Next | React board, clickable combat, greedy AI |
| **3 — Collection / Packs** | ⏳ | Pack opening, deckbuilder, token economy, save system |
| **4 — Art Engine** | ⏳ | Procedural SVG card art, animations, faction theming |
| **5 — Campaign + Balance** | ⏳ | 8–12 boss campaign, AI tiers, 100+ cards |
| **6 — Polish** | ⏳ | Settings, How-to-Play, a11y, README, CREDITS |

## What's Next (after Phase 6)

- **Draft mode** — limited format with pack-based deck construction
- **Ranked ladder** — ELO-based seasonal ladder with cosmetic rewards
- **More factions** — expand beyond 5 elements (dual-faction cards, splash splashing)
- **Online play** — WebSocket multiplayer via Cloudflare Workers
- **AI-art upgrade** — opt-in script to generate card illustrations via image API
- **Replay system** — record + replay match replays
- **Daily challenge** — seeded daily puzzle duel with unique rewards
