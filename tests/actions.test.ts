import { describe, it, expect } from 'vitest';
import { createGame, drawCardForPlayer } from '../src/engine/state';
import { playCard, attack, endTurn } from '../src/engine/actions';
import type { CardDef, GameState } from '../src/engine/types';

function makeCreature(overrides: Partial<CardDef> & { id: string }): CardDef {
  return {
    id: overrides.id,
    name: overrides.name ?? overrides.id,
    faction: 'neutral',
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

function setup(playerCards: CardDef[], opponentCards?: CardDef[]): GameState {
  const oCards = opponentCards ?? [makeCreature({ id: 'dummy' })];
  const pDeck = Array.from({ length: 10 }, (_, i) => playerCards[i % playerCards.length]);
  const oDeck = Array.from({ length: 10 }, (_, i) => oCards[i % oCards.length]);
  return createGame(pDeck, oDeck, 42);
}

// ── Turn start / mana ─────────────────────────────────────────────────────────

describe('turn management', () => {
  it('player starts with 1 mana on turn 1', () => {
    const s = setup([makeCreature({ id: 'c' })]);
    expect(s.player.mana).toBe(1);
    expect(s.player.maxMana).toBe(1);
  });

  it('mana increments by 1 each turn (caps at 10)', () => {
    let s = setup([makeCreature({ id: 'c' })]);

    // Play through multiple turns
    for (let i = 0; i < 9; i++) {
      s = endTurn(s); // opponent
      s = endTurn(s); // player
    }

    // After 10 full rounds, mana is capped at 10
    expect(s.player.maxMana).toBe(10);
    expect(s.player.mana).toBe(10);
  });

  it('opponent gets 1 mana on their first turn', () => {
    let s = setup([makeCreature({ id: 'c' })]);
    s = endTurn(s); // switch to opponent

    expect(s.opponent.mana).toBe(1);
    expect(s.opponent.maxMana).toBe(1);
  });

  it('playing a card costs mana', () => {
    const c = makeCreature({ id: 'c', cost: 1 });
    let s = setup([c]);
    const manaBefore = s.player.mana;

    const hc = s.player.hand.find(h => h.def.id === 'c')!;
    s = playCard(s, hc.instanceId);

    expect(s.player.mana).toBe(manaBefore - 1);
  });

  it('cannot play a card when insufficient mana', () => {
    const expensive = makeCreature({ id: 'exp', cost: 5 });
    const s = setup([expensive]);
    // Turn 1: only 1 mana, card costs 5

    const hc = s.player.hand.find(h => h.def.id === 'exp')!;
    expect(() => playCard(s, hc.instanceId)).toThrow(/mana/);
  });
});

// ── Drawing / fatigue ────────────────────────────────────────────────────────

describe('fatigue', () => {
  it('drawing from empty deck deals fatigue damage', () => {
    // Create a state with an empty deck
    let s = setup([makeCreature({ id: 'c' })]);
    // Empty the player's deck
    s = { ...s, player: { ...s.player, deck: [], fatigueCount: 0 } };

    const lifeBefore = s.player.life;
    s = drawCardForPlayer(s, 'player');

    expect(s.player.life).toBe(lifeBefore - 1); // first fatigue = 1 damage
    expect(s.player.fatigueCount).toBe(1);
  });

  it('fatigue damage escalates', () => {
    let s = setup([makeCreature({ id: 'c' })]);
    s = { ...s, player: { ...s.player, deck: [], fatigueCount: 3 } };

    const lifeBefore = s.player.life;
    s = drawCardForPlayer(s, 'player');

    expect(s.player.life).toBe(lifeBefore - 4); // fatigueCount + 1 = 4
  });

  it('game ends when fatigue kills a hero', () => {
    let s = setup([makeCreature({ id: 'c' })]);
    s = {
      ...s,
      player: { ...s.player, deck: [], life: 1, fatigueCount: 0 },
    };

    s = drawCardForPlayer(s, 'player');

    expect(s.phase).toBe('game_over');
    expect(s.winner).toBe('opponent');
  });
});

// ── Board limits ──────────────────────────────────────────────────────────────

describe('board limits', () => {
  it('cannot play a 7th creature (board full)', () => {
    const swift = makeCreature({
      id: 'swift', cost: 1, power: 1, health: 1,
      keywords: [{ tag: 'swift' }],
    });
    let s = setup([swift]);

    // Advance to turn 6 so we have enough mana (we need to play 6 creatures)
    // We'll manually seed 6 creatures on the board
    s = {
      ...s,
      player: {
        ...s.player,
        board: Array.from({ length: 6 }, (_, i) => ({
          instanceId: `inst_${i}`,
          cardId: 'swift',
          name: 'swift',
          faction: 'neutral' as const,
          power: 1,
          health: 1,
          maxHealth: 1,
          keywords: [],
          hasSummoningSickness: false,
          hasAttackedThisTurn: false,
          wardUsed: false,
          owner: 'player' as const,
        })),
      },
    };

    const hc = s.player.hand.find(h => h.def.id === 'swift');
    if (hc) {
      expect(() => playCard(s, hc.instanceId)).toThrow(/board is full/);
    }
  });
});

// ── Hand management ───────────────────────────────────────────────────────────

describe('hand management', () => {
  it('playing a card removes it from hand', () => {
    const c = makeCreature({ id: 'c', cost: 1 });
    let s = setup([c]);
    const handSizeBefore = s.player.hand.length;

    const hc = s.player.hand.find(h => h.def.id === 'c')!;
    s = playCard(s, hc.instanceId);

    expect(s.player.hand.length).toBe(handSizeBefore - 1);
  });

  it('creature appears on board after being played', () => {
    const c = makeCreature({ id: 'c', cost: 1 });
    let s = setup([c]);

    const hc = s.player.hand.find(h => h.def.id === 'c')!;
    s = playCard(s, hc.instanceId);

    expect(s.player.board.some(cr => cr.cardId === 'c')).toBe(true);
  });

  it('each card in hand has a unique instanceId', () => {
    const c = makeCreature({ id: 'c', cost: 1 });
    const deck = Array.from({ length: 10 }, () => c);
    const s = createGame(deck, deck, 1);

    const ids = s.player.hand.map(h => h.instanceId);
    const unique = new Set(ids);
    expect(unique.size).toBe(ids.length);
  });
});

// ── Attack restrictions ───────────────────────────────────────────────────────

describe('attack restrictions', () => {
  it('creature cannot attack twice in the same turn', () => {
    const swift = makeCreature({
      id: 'swift', cost: 1, power: 1, health: 10,
      keywords: [{ tag: 'swift' }],
    });
    let s = setup([swift]);

    const hc = s.player.hand.find(h => h.def.id === 'swift')!;
    s = playCard(s, hc.instanceId);

    const creature = s.player.board[0];
    s = attack(s, creature.instanceId, 'enemy_hero'); // first attack

    const creatureAfter = s.player.board.find(c => c.cardId === 'swift')!;
    expect(() => attack(s, creatureAfter.instanceId, 'enemy_hero')).toThrow(/already attacked/);
  });

  it('attack restrictions reset each turn', () => {
    const slow = makeCreature({ id: 'slow', cost: 1, power: 1, health: 10 });
    let s = setup([slow]);

    // Place slow on board (with sickness)
    const hc = s.player.hand.find(h => h.def.id === 'slow')!;
    s = playCard(s, hc.instanceId);

    // End and re-enter player's turn
    s = endTurn(s);
    s = endTurn(s);

    // Now it can attack
    const creature = s.player.board.find(c => c.cardId === 'slow')!;
    expect(creature.hasSummoningSickness).toBe(false);
    expect(creature.hasAttackedThisTurn).toBe(false);
    expect(() => attack(s, creature.instanceId, 'enemy_hero')).not.toThrow();
  });
});

// ── AI integration smoke test ─────────────────────────────────────────────────

describe('AI smoke test', () => {
  it('AI can play a full game without crashing', async () => {
    const { aiTakeTurn } = await import('../src/engine/ai');
    const { ALL_CARDS } = await import('../src/data/cards');

    const embercrestDeck = ALL_CARDS
      .filter(c => c.faction === 'embercrest' || c.faction === 'neutral')
      .flatMap(c => [c, c])
      .slice(0, 20);
    const tidewardenDeck = ALL_CARDS
      .filter(c => c.faction === 'tidewarden' || c.faction === 'neutral')
      .flatMap(c => [c, c])
      .slice(0, 20);

    let s = createGame(embercrestDeck, tidewardenDeck, 7);
    let turns = 0;

    while (s.phase !== 'game_over' && turns < 60) {
      s = aiTakeTurn(s, 'greedy');
      turns++;
    }

    // Game must have ended or hit turn limit
    expect(s.phase === 'game_over' || turns >= 60).toBe(true);
  });
});

// ── Card validation integration ───────────────────────────────────────────────

describe('card data validation', () => {
  it('all cards in ALL_CARDS pass validation', async () => {
    const { ALL_CARDS } = await import('../src/data/cards');
    const { validateCards } = await import('../src/engine/validation');

    const errors = validateCards(ALL_CARDS);
    // Filter to real errors (not the balance-flag warnings for legendaries)
    const blocking = errors.filter(e => !e.message.includes('Possible outlier'));
    expect(blocking).toHaveLength(0);
  });

  it('all card ids are unique', async () => {
    const { ALL_CARDS } = await import('../src/data/cards');
    const ids = ALL_CARDS.map(c => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
