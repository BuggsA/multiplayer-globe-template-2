import { describe, it, expect } from 'vitest';
import { createGame } from '../src/engine/state';
import { attack, playCard, endTurn } from '../src/engine/actions';
import type { CardDef, GameState } from '../src/engine/types';

// ── Minimal card factories ────────────────────────────────────────────────────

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
    flavorText: 'test card',
  };
}

function setup(playerCards: CardDef[], opponentCards: CardDef[]): GameState {
  // Create 10-card decks from the given cards (repeat as needed)
  const pDeck = Array.from({ length: 10 }, (_, i) => playerCards[i % playerCards.length]);
  const oDeck = Array.from({ length: 10 }, (_, i) => opponentCards[i % opponentCards.length]);
  return createGame(pDeck, oDeck, 1);
}

// Helper: advance to a turn with enough mana, playing and ending until opponent
// is at their first turn with a creature ready.
// ── Tests: basic combat ───────────────────────────────────────────────────────

describe('combat — basic', () => {
  it('creature vs creature both take damage', () => {
    const a = makeCreature({ id: 'a', power: 3, health: 5 });
    const b = makeCreature({ id: 'b', power: 2, health: 4 });
    let s = setup([a], [b]);

    // Get a swift version so it can attack turn 1
    const aSwift = makeCreature({ id: 'aswift', power: 3, health: 5, keywords: [{ tag: 'swift' }] });
    s = setup([aSwift], [b]);
    const pHand = s.player.hand.find(h => h.def.id === 'aswift')!;
    s = playCard(s, pHand.instanceId);

    // Opponent plays their creature — end player turn, opponent plays on their turn
    s = endTurn(s);
    const oHand = s.opponent.hand.find(h => h.def.id === 'b')!;
    s = playCard(s, oHand.instanceId);
    s = endTurn(s); // back to player

    const pCreature = s.player.board.find(c => c.cardId === 'aswift')!;
    const oCreature = s.opponent.board.find(c => c.cardId === 'b')!;
    expect(pCreature).toBeDefined();
    expect(oCreature).toBeDefined();

    s = attack(s, pCreature.instanceId, oCreature.instanceId);

    // p creature took 2 damage (b's power), o creature took 3 damage (a's power)
    const pAfter = s.player.board.find(c => c.cardId === 'aswift');
    const oAfter = s.opponent.board.find(c => c.cardId === 'b');

    expect(pAfter?.health).toBe(3); // 5 - 2 = 3
    expect(oAfter?.health).toBe(1); // 4 - 3 = 1
  });

  it('creature with lethal damage is removed from board', () => {
    const a = makeCreature({ id: 'a', power: 5, health: 2, keywords: [{ tag: 'swift' }] });
    const b = makeCreature({ id: 'b', power: 1, health: 3 });
    let s = setup([a], [b]);

    const pHand = s.player.hand.find(h => h.def.id === 'a')!;
    s = playCard(s, pHand.instanceId);

    s = endTurn(s);
    const oHand = s.opponent.hand.find(h => h.def.id === 'b')!;
    s = playCard(s, oHand.instanceId);
    s = endTurn(s);

    const pCreature = s.player.board.find(c => c.cardId === 'a')!;
    const oCreature = s.opponent.board.find(c => c.cardId === 'b')!;

    s = attack(s, pCreature.instanceId, oCreature.instanceId);

    // b dies (3 health - 5 damage = -2), a also dies (2 health - 1 damage = 1... no wait)
    // a: 2 health, b attacks with 1 power → a.health = 2 - 1 = 1, stays alive
    // b: 3 health, a attacks with 5 power → b.health = 3 - 5 = -2, dies
    expect(s.player.board.find(c => c.cardId === 'a')).toBeDefined(); // survives
    expect(s.opponent.board.find(c => c.cardId === 'b')).toBeUndefined(); // dead
  });

  it('attacking the enemy hero reduces their life', () => {
    const a = makeCreature({ id: 'a', power: 4, health: 4, keywords: [{ tag: 'swift' }] });
    let s = setup([a], [makeCreature({ id: 'dummy', cost: 1, power: 1, health: 1 })]);

    const pHand = s.player.hand.find(h => h.def.id === 'a')!;
    s = playCard(s, pHand.instanceId);

    const creature = s.player.board[0];
    s = attack(s, creature.instanceId, 'enemy_hero');

    expect(s.opponent.life).toBe(26); // 30 - 4
  });
});

// ── Tests: element advantage ──────────────────────────────────────────────────

describe('combat — element advantage', () => {
  it('attacker gets +2 damage against favoured faction', () => {
    // Embercrest beats Galewing
    const ember = makeCreature({
      id: 'ember', faction: 'embercrest', power: 3, health: 5,
      keywords: [{ tag: 'swift' }],
    });
    const gale = makeCreature({ id: 'gale', faction: 'galewing', power: 2, health: 6 });
    let s = setup([ember], [gale]);

    const pHand = s.player.hand.find(h => h.def.id === 'ember')!;
    s = playCard(s, pHand.instanceId);

    s = endTurn(s);
    const oHand = s.opponent.hand.find(h => h.def.id === 'gale')!;
    s = playCard(s, oHand.instanceId);
    s = endTurn(s);

    const pC = s.player.board.find(c => c.cardId === 'ember')!;
    const oC = s.opponent.board.find(c => c.cardId === 'gale')!;
    s = attack(s, pC.instanceId, oC.instanceId);

    // gale takes 3 + 2 (element) = 5 damage → health 6 - 5 = 1
    // ember takes 2 (no bonus vs embercrest) → health 5 - 2 = 3
    const galeAfter = s.opponent.board.find(c => c.cardId === 'gale');
    const emberAfter = s.player.board.find(c => c.cardId === 'ember');
    expect(galeAfter?.health).toBe(1);
    expect(emberAfter?.health).toBe(3);
  });

  it('no bonus when factions are not in advantage cycle', () => {
    // Embercrest vs Stonehaven — no advantage for either (embercrest beats galewing, not stonehaven)
    const ember = makeCreature({
      id: 'ember', faction: 'embercrest', power: 3, health: 5,
      keywords: [{ tag: 'swift' }],
    });
    const stone = makeCreature({ id: 'stone', faction: 'stonehaven', power: 2, health: 4 });
    let s = setup([ember], [stone]);

    const pHand = s.player.hand.find(h => h.def.id === 'ember')!;
    s = playCard(s, pHand.instanceId);

    s = endTurn(s);
    const oHand = s.opponent.hand.find(h => h.def.id === 'stone')!;
    s = playCard(s, oHand.instanceId);
    s = endTurn(s);

    const pC = s.player.board.find(c => c.cardId === 'ember')!;
    const oC = s.opponent.board.find(c => c.cardId === 'stone')!;
    s = attack(s, pC.instanceId, oC.instanceId);

    // No bonus: stone takes 3, ember takes 2
    expect(s.opponent.board.find(c => c.cardId === 'stone')?.health).toBe(1); // 4 - 3
    expect(s.player.board.find(c => c.cardId === 'ember')?.health).toBe(3);   // 5 - 2
  });
});

// ── Tests: Pierce ─────────────────────────────────────────────────────────────

describe('combat — Pierce', () => {
  it('excess damage carries to enemy hero when Pierce', () => {
    const piercer = makeCreature({
      id: 'piercer', power: 6, health: 5,
      keywords: [{ tag: 'swift' }, { tag: 'pierce' }],
    });
    const wall = makeCreature({ id: 'wall', power: 1, health: 3 });
    let s = setup([piercer], [wall]);

    const pHand = s.player.hand.find(h => h.def.id === 'piercer')!;
    s = playCard(s, pHand.instanceId);

    s = endTurn(s);
    const oHand = s.opponent.hand.find(h => h.def.id === 'wall')!;
    s = playCard(s, oHand.instanceId);
    s = endTurn(s);

    const pC = s.player.board.find(c => c.cardId === 'piercer')!;
    const oC = s.opponent.board.find(c => c.cardId === 'wall')!;
    s = attack(s, pC.instanceId, oC.instanceId);

    // wall has 3 health, piercer attacks for 6 → excess = 3, goes to hero
    expect(s.opponent.board.find(c => c.cardId === 'wall')).toBeUndefined();
    expect(s.opponent.life).toBe(27); // 30 - 3 pierce damage
  });
});

// ── Tests: Ward ───────────────────────────────────────────────────────────────

describe('combat — Ward', () => {
  it('Ward absorbs the first hit and is then gone', () => {
    const strong = makeCreature({
      id: 'strong', power: 5, health: 5,
      keywords: [{ tag: 'swift' }],
    });
    const warded = makeCreature({ id: 'warded', power: 1, health: 2, keywords: [{ tag: 'ward' }] });
    let s = setup([strong], [warded]);

    const pHand = s.player.hand.find(h => h.def.id === 'strong')!;
    s = playCard(s, pHand.instanceId);

    s = endTurn(s);
    const oHand = s.opponent.hand.find(h => h.def.id === 'warded')!;
    s = playCard(s, oHand.instanceId);
    s = endTurn(s);

    const pC = s.player.board.find(c => c.cardId === 'strong')!;
    const oC = s.opponent.board.find(c => c.cardId === 'warded')!;
    s = attack(s, pC.instanceId, oC.instanceId);

    // Ward absorbs 5 damage → warded survives with full 2 health
    const wardedAfter = s.opponent.board.find(c => c.cardId === 'warded');
    expect(wardedAfter).toBeDefined();
    expect(wardedAfter?.health).toBe(2);
    expect(wardedAfter?.wardUsed).toBe(true);
  });

  it('second hit penetrates after Ward is used', () => {
    const a = makeCreature({
      id: 'a', power: 2, health: 10,
      keywords: [{ tag: 'swift' }],
    });
    const warded = makeCreature({ id: 'warded', power: 1, health: 3, keywords: [{ tag: 'ward' }] });
    let s = setup([a], [warded]);

    const pHand = s.player.hand.find(h => h.def.id === 'a')!;
    s = playCard(s, pHand.instanceId);

    s = endTurn(s);
    const oHand = s.opponent.hand.find(h => h.def.id === 'warded')!;
    s = playCard(s, oHand.instanceId);
    s = endTurn(s);

    const pC = s.player.board.find(c => c.cardId === 'a')!;
    const oC = s.opponent.board.find(c => c.cardId === 'warded')!;

    // First attack — Ward absorbs
    s = attack(s, pC.instanceId, oC.instanceId);
    expect(s.opponent.board.find(c => c.cardId === 'warded')?.wardUsed).toBe(true);

    // End turn + re-enter with fresh attack eligibility
    s = endTurn(s);  // opponent's turn
    s = endTurn(s);  // back to player's turn

    const pC2 = s.player.board.find(c => c.cardId === 'a')!;
    const oC2 = s.opponent.board.find(c => c.cardId === 'warded')!;

    // Second attack — Ward is used, damage goes through
    s = attack(s, pC2.instanceId, oC2.instanceId);
    const wardedAfter = s.opponent.board.find(c => c.cardId === 'warded');
    expect(wardedAfter?.health).toBe(1); // 3 - 2 = 1
  });
});

// ── Tests: Drain ──────────────────────────────────────────────────────────────

describe('combat — Drain', () => {
  it('Drain heals owner by effective attack power when dealing damage', () => {
    const drainer = makeCreature({
      id: 'drainer', power: 3, health: 4,
      keywords: [{ tag: 'swift' }, { tag: 'drain' }],
    });
    const target = makeCreature({ id: 'target', power: 1, health: 5 });
    let s = setup([drainer], [target]);

    // Damage player hero to 20 so we can verify healing
    s = { ...s, player: { ...s.player, life: 20 } };

    const pHand = s.player.hand.find(h => h.def.id === 'drainer')!;
    s = playCard(s, pHand.instanceId);

    s = endTurn(s);
    const oHand = s.opponent.hand.find(h => h.def.id === 'target')!;
    s = playCard(s, oHand.instanceId);
    s = endTurn(s);

    const pC = s.player.board.find(c => c.cardId === 'drainer')!;
    const oC = s.opponent.board.find(c => c.cardId === 'target')!;
    s = attack(s, pC.instanceId, oC.instanceId);

    // Drainer deals 3 damage → heals 3
    expect(s.player.life).toBe(23);
  });
});

// ── Tests: Guard ─────────────────────────────────────────────────────────────

describe('combat — Guard', () => {
  it('cannot attack hero if enemy has Guard creature', () => {
    const attacker = makeCreature({
      id: 'atk', power: 3, health: 3,
      keywords: [{ tag: 'swift' }],
    });
    const guard = makeCreature({ id: 'guard', power: 2, health: 5, keywords: [{ tag: 'guard' }] });
    let s = setup([attacker], [guard]);

    const pHand = s.player.hand.find(h => h.def.id === 'atk')!;
    s = playCard(s, pHand.instanceId);

    s = endTurn(s);
    const oHand = s.opponent.hand.find(h => h.def.id === 'guard')!;
    s = playCard(s, oHand.instanceId);
    s = endTurn(s);

    const pC = s.player.board.find(c => c.cardId === 'atk')!;

    expect(() => attack(s, pC.instanceId, 'enemy_hero')).toThrow(/Guard/);
  });

  it('can attack Guard creature directly', () => {
    const attacker = makeCreature({
      id: 'atk', power: 6, health: 6,
      keywords: [{ tag: 'swift' }],
    });
    const guard = makeCreature({ id: 'guard', power: 2, health: 3, keywords: [{ tag: 'guard' }] });
    let s = setup([attacker], [guard]);

    const pHand = s.player.hand.find(h => h.def.id === 'atk')!;
    s = playCard(s, pHand.instanceId);

    s = endTurn(s);
    const oHand = s.opponent.hand.find(h => h.def.id === 'guard')!;
    s = playCard(s, oHand.instanceId);
    s = endTurn(s);

    const pC = s.player.board.find(c => c.cardId === 'atk')!;
    const oC = s.opponent.board.find(c => c.cardId === 'guard')!;

    // Should NOT throw
    expect(() => attack(s, pC.instanceId, oC.instanceId)).not.toThrow();
  });
});

// ── Tests: game over / lethal ─────────────────────────────────────────────────

describe('lethal detection', () => {
  it('game ends when opponent life drops to 0', () => {
    const lethal = makeCreature({
      id: 'lethal', power: 30, health: 5,
      keywords: [{ tag: 'swift' }],
    });
    let s = setup([lethal], [makeCreature({ id: 'd', cost: 1, power: 1, health: 1 })]);

    // Set opponent life to 5 so our 30-power creature kills them
    s = { ...s, opponent: { ...s.opponent, life: 5 } };

    const pHand = s.player.hand.find(h => h.def.id === 'lethal')!;
    s = playCard(s, pHand.instanceId);

    const pC = s.player.board[0];
    s = attack(s, pC.instanceId, 'enemy_hero');

    expect(s.phase).toBe('game_over');
    expect(s.winner).toBe('player');
  });

  it('combat damage is simultaneous — attacker takes counter-damage even if defender dies', () => {
    // killer (5/1) attacks mirror (5/1): both should die (simultaneous damage)
    const killer = makeCreature({
      id: 'killer', power: 5, health: 1,
      keywords: [{ tag: 'swift' }],
    });
    const mirror = makeCreature({ id: 'mirror', power: 5, health: 1, keywords: [{ tag: 'guard' }] });

    let s = setup([killer], [mirror]);

    const pHand = s.player.hand.find(h => h.def.id === 'killer')!;
    s = playCard(s, pHand.instanceId);

    s = endTurn(s);
    const oHand = s.opponent.hand.find(h => h.def.id === 'mirror')!;
    s = playCard(s, oHand.instanceId);
    s = endTurn(s);

    const pC = s.player.board.find(c => c.cardId === 'killer')!;
    const oC = s.opponent.board.find(c => c.cardId === 'mirror')!;
    s = attack(s, pC.instanceId, oC.instanceId);

    // Both creatures must die — damage is simultaneous
    expect(s.player.board.find(c => c.cardId === 'killer')).toBeUndefined();
    expect(s.opponent.board.find(c => c.cardId === 'mirror')).toBeUndefined();
  });
});
