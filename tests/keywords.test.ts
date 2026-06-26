import { describe, it, expect } from 'vitest';
import { createGame } from '../src/engine/state';
import { playCard, attack, endTurn } from '../src/engine/actions';
import type { CardDef, GameState } from '../src/engine/types';

function makeCreature(overrides: Partial<CardDef> & { id: string }): CardDef {
  return {
    id: overrides.id,
    name: overrides.name ?? overrides.id,
    faction: overrides.faction ?? 'embercrest',
    cost: overrides.cost ?? 1,
    type: 'creature',
    power: overrides.power ?? 2,
    health: overrides.health ?? 2,
    rarity: 'common',
    keywords: overrides.keywords ?? [],
    effects: [],
    flavorText: 'test',
  };
}

function makeSpell(overrides: Partial<CardDef> & { id: string }): CardDef {
  return {
    id: overrides.id,
    name: overrides.name ?? overrides.id,
    faction: overrides.faction ?? 'embercrest',
    cost: overrides.cost ?? 1,
    type: 'spell',
    rarity: 'common',
    keywords: [],
    effects: overrides.effects ?? [],
    flavorText: 'test',
  };
}

function setup(playerCards: CardDef[], opponentCards?: CardDef[]): GameState {
  const oCards = opponentCards ?? [makeCreature({ id: 'dummy', cost: 1, power: 1, health: 1 })];
  const pDeck = Array.from({ length: 10 }, (_, i) => playerCards[i % playerCards.length]);
  const oDeck = Array.from({ length: 10 }, (_, i) => oCards[i % oCards.length]);
  return createGame(pDeck, oDeck, 1);
}

// ── Swift ─────────────────────────────────────────────────────────────────────

describe('keyword: Swift', () => {
  it('Swift creature can attack the turn it is played', () => {
    const swift = makeCreature({ id: 'swift', cost: 1, power: 2, health: 2, keywords: [{ tag: 'swift' }] });
    let s = setup([swift]);

    const hc = s.player.hand.find(h => h.def.id === 'swift')!;
    s = playCard(s, hc.instanceId);

    const creature = s.player.board[0];
    expect(creature.hasSummoningSickness).toBe(false);
    // Should be able to attack without error
    expect(() => attack(s, creature.instanceId, 'enemy_hero')).not.toThrow();
  });

  it('non-Swift creature cannot attack the turn it is played', () => {
    const slow = makeCreature({ id: 'slow', cost: 1, power: 2, health: 2 });
    let s = setup([slow]);

    const hc = s.player.hand.find(h => h.def.id === 'slow')!;
    s = playCard(s, hc.instanceId);

    const creature = s.player.board[0];
    expect(creature.hasSummoningSickness).toBe(true);
    expect(() => attack(s, creature.instanceId, 'enemy_hero')).toThrow(/summoning sickness/);
  });

  it('non-Swift creature can attack after surviving a turn', () => {
    const slow = makeCreature({ id: 'slow', cost: 1, power: 2, health: 5 });
    let s = setup([slow]);

    const hc = s.player.hand.find(h => h.def.id === 'slow')!;
    s = playCard(s, hc.instanceId);

    s = endTurn(s); // opponent's turn
    s = endTurn(s); // back to player

    const creature = s.player.board.find(c => c.cardId === 'slow')!;
    expect(creature.hasSummoningSickness).toBe(false);
    expect(() => attack(s, creature.instanceId, 'enemy_hero')).not.toThrow();
  });
});

// ── Burst ─────────────────────────────────────────────────────────────────────

describe('keyword: Burst', () => {
  it('Burst deals damage to target on play', () => {
    const burster = makeCreature({
      id: 'burster', cost: 1, power: 1, health: 1,
      keywords: [{ tag: 'burst', amount: 3 }],
    });
    let s = setup([burster]);
    const initialLife = s.opponent.life;

    const hc = s.player.hand.find(h => h.def.id === 'burster')!;
    // Burst targeting enemy hero
    s = playCard(s, hc.instanceId, 'enemy_hero');

    expect(s.opponent.life).toBe(initialLife - 3);
  });

  it('Burst can target an enemy creature', () => {
    const burster = makeCreature({
      id: 'burster', cost: 1, power: 1, health: 1,
      keywords: [{ tag: 'burst', amount: 2 }],
    });
    const wall = makeCreature({ id: 'wall', cost: 1, power: 1, health: 3 });
    let s = setup([burster], [wall]);

    // Opponent plays wall on their turn
    s = endTurn(s);
    const oHc = s.opponent.hand.find(h => h.def.id === 'wall')!;
    s = playCard(s, oHc.instanceId);
    s = endTurn(s); // back to player

    const wallCreature = s.opponent.board.find(c => c.cardId === 'wall')!;
    const hc = s.player.hand.find(h => h.def.id === 'burster')!;
    s = playCard(s, hc.instanceId, wallCreature.instanceId);

    // Wall takes 2 burst damage: 3 - 2 = 1
    expect(s.opponent.board.find(c => c.cardId === 'wall')?.health).toBe(1);
  });
});

// ── Mend ─────────────────────────────────────────────────────────────────────

describe('keyword: Mend', () => {
  it('Mend restores life on play', () => {
    const healer = makeCreature({
      id: 'healer', cost: 1, power: 1, health: 2,
      keywords: [{ tag: 'mend', amount: 5 }],
    });
    let s = setup([healer]);
    // Damage player to 20
    s = { ...s, player: { ...s.player, life: 20 } };

    const hc = s.player.hand.find(h => h.def.id === 'healer')!;
    s = playCard(s, hc.instanceId);

    expect(s.player.life).toBe(25);
  });

  it('Mend does not heal beyond max life', () => {
    const healer = makeCreature({
      id: 'healer', cost: 1, power: 1, health: 2,
      keywords: [{ tag: 'mend', amount: 20 }],
    });
    let s = setup([healer]);
    // Player already at max (30)

    const hc = s.player.hand.find(h => h.def.id === 'healer')!;
    s = playCard(s, hc.instanceId);

    expect(s.player.life).toBe(s.player.maxLife);
  });
});

// ── Rally ─────────────────────────────────────────────────────────────────────

describe('keyword: Rally', () => {
  it('Rally gives all allies +N power on play', () => {
    const ally = makeCreature({ id: 'ally', cost: 1, power: 2, health: 2, keywords: [{ tag: 'swift' }] });
    const rallier = makeCreature({
      id: 'rallier', cost: 1, power: 1, health: 1,
      keywords: [{ tag: 'rally', amount: 2 }],
    });
    let s = setup([ally, rallier]);

    // Need 2 mana to play both cards — advance to turn 2
    s = endTurn(s); // opponent's turn (mana 1)
    s = endTurn(s); // player's turn 2 (mana 2)

    // Play ally first
    const allyHc = s.player.hand.find(h => h.def.id === 'ally')!;
    s = playCard(s, allyHc.instanceId);

    // Verify ally is on board
    expect(s.player.board.find(c => c.cardId === 'ally')?.power).toBe(2);

    // Play rallier (1 mana remaining)
    const rallierHc = s.player.hand.find(h => h.def.id === 'rallier')!;
    s = playCard(s, rallierHc.instanceId);

    // All allies (including the rallier itself) get +2
    const allyAfter = s.player.board.find(c => c.cardId === 'ally');
    expect(allyAfter?.power).toBe(4); // 2 + 2
  });
});

// ── Echo ─────────────────────────────────────────────────────────────────────

describe('keyword: Echo', () => {
  it('Echo repeats on-play effects twice', () => {
    const echo = makeCreature({
      id: 'echo', cost: 2, power: 1, health: 1,
      keywords: [{ tag: 'burst', amount: 2 }, { tag: 'echo' }],
    });
    let s = setup([echo]);
    const initialLife = s.opponent.life;

    // Mana will be 1 on turn 1 — advance to turn 2
    s = endTurn(s); // opponent's turn
    s = endTurn(s); // player's turn 2 (mana = 2)

    const hc = s.player.hand.find(h => h.def.id === 'echo')!;
    s = playCard(s, hc.instanceId, 'enemy_hero');

    // Burst 2 fires twice = 4 damage total
    expect(s.opponent.life).toBe(initialLife - 4);
  });
});

// ── Spell effects ─────────────────────────────────────────────────────────────

describe('spell effects', () => {
  it('damage spell reduces creature health', () => {
    const dmgSpell = makeSpell({
      id: 'dmg', cost: 1,
      effects: [{ type: 'damage', amount: 3, target: 'chosen_enemy_creature' }],
    });
    const wall = makeCreature({ id: 'wall', cost: 1, power: 1, health: 4 });
    let s = setup([dmgSpell], [wall]);

    s = endTurn(s);
    const oHc = s.opponent.hand.find(h => h.def.id === 'wall')!;
    s = playCard(s, oHc.instanceId);
    s = endTurn(s); // back to player

    const wallC = s.opponent.board.find(c => c.cardId === 'wall')!;
    const spellHc = s.player.hand.find(h => h.def.id === 'dmg')!;
    s = playCard(s, spellHc.instanceId, wallC.instanceId);

    expect(s.opponent.board.find(c => c.cardId === 'wall')?.health).toBe(1); // 4 - 3
  });

  it('draw spell adds cards to hand', () => {
    const draw = makeSpell({
      id: 'draw', cost: 1,
      effects: [{ type: 'draw', amount: 2 }],
    });
    let s = setup([draw]);
    const handSizeBefore = s.player.hand.length;

    const hc = s.player.hand.find(h => h.def.id === 'draw')!;
    s = playCard(s, hc.instanceId);

    // Played 1 card from hand (-1), drew 2 (+2) = net +1
    expect(s.player.hand.length).toBe(handSizeBefore - 1 + 2);
  });

  it('destroy spell removes creature from board', () => {
    const destroy = makeSpell({
      id: 'destroy', cost: 1,
      effects: [{ type: 'destroy', target: 'chosen_enemy_creature' }],
    });
    const bigWall = makeCreature({ id: 'bigwall', cost: 1, power: 1, health: 99 });
    let s = setup([destroy], [bigWall]);

    s = endTurn(s);
    const oHc = s.opponent.hand.find(h => h.def.id === 'bigwall')!;
    s = playCard(s, oHc.instanceId);
    s = endTurn(s); // back to player

    const wallC = s.opponent.board.find(c => c.cardId === 'bigwall')!;
    const spellHc = s.player.hand.find(h => h.def.id === 'destroy')!;
    s = playCard(s, spellHc.instanceId, wallC.instanceId);

    expect(s.opponent.board.find(c => c.cardId === 'bigwall')).toBeUndefined();
  });
});
