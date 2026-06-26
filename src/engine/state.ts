import type { CardDef, GameState, HandCard, HeroState, PlayerKey } from './types';
import { seededRNG, shuffle } from './rng';

const STARTING_LIFE = 30;
const OPENING_HAND_SIZE = 3;
const MAX_BOARD_SIZE = 6;
const MAX_HAND_SIZE = 8;
const MAX_MANA = 10;

export { MAX_BOARD_SIZE, MAX_HAND_SIZE, MAX_MANA };

function makeHero(deck: CardDef[]): HeroState {
  return {
    life: STARTING_LIFE,
    maxLife: STARTING_LIFE,
    mana: 0,
    maxMana: 0,
    deck,
    hand: [],
    board: [],
    fatigueCount: 0,
  };
}

// ── Internal helpers ──────────────────────────────────────────────────────────

export function nextId(state: GameState): [string, GameState] {
  const id = `inst_${state.nextInstanceId}`;
  return [id, { ...state, nextInstanceId: state.nextInstanceId + 1 }];
}

export function addLog(state: GameState, msg: string): GameState {
  return { ...state, log: [...state.log, msg] };
}

// Low-level card draw for a specific player side (used internally).
// Does NOT switch active player context — draws for 'who'.
export function drawCardForPlayer(
  state: GameState,
  who: PlayerKey,
): GameState {
  const hero = state[who];

  // Fatigue
  if (hero.deck.length === 0) {
    const dmg = hero.fatigueCount + 1;
    const newLife = hero.life - dmg;
    const s = addLog(
      {
        ...state,
        [who]: { ...hero, life: newLife, fatigueCount: hero.fatigueCount + 1 },
      },
      `${who} has no cards left and takes ${dmg} fatigue damage!`,
    );
    return checkGameOver(s);
  }

  // Hand full — card is lost
  if (hero.hand.length >= MAX_HAND_SIZE) {
    const [topCard, ...rest] = hero.deck;
    return addLog(
      { ...state, [who]: { ...hero, deck: rest } },
      `${who}'s hand is full — ${topCard.name} is discarded.`,
    );
  }

  // Normal draw
  const [topCard, ...rest] = hero.deck;
  let s = state;
  let instId: string;
  [instId, s] = nextId(s);
  const handCard: HandCard = { instanceId: instId, def: topCard };
  return {
    ...s,
    [who]: { ...s[who], deck: rest, hand: [...s[who].hand, handCard] },
  };
}

// ── Game-over detection ───────────────────────────────────────────────────────

export function checkGameOver(state: GameState): GameState {
  if (state.phase === 'game_over') return state;
  const pDead = state.player.life <= 0;
  const oDead = state.opponent.life <= 0;
  if (pDead && oDead) {
    return addLog({ ...state, phase: 'game_over', winner: 'draw' }, 'Both heroes fall — a draw!');
  }
  if (pDead) {
    return addLog({ ...state, phase: 'game_over', winner: 'opponent' }, 'Player is defeated!');
  }
  if (oDead) {
    return addLog({ ...state, phase: 'game_over', winner: 'player' }, 'Opponent is defeated!');
  }
  return state;
}

// ── Game creation ─────────────────────────────────────────────────────────────

export function createGame(
  playerDeck: CardDef[],
  opponentDeck: CardDef[],
  seed = 0,
): GameState {
  const rng = seededRNG(seed);

  let state: GameState = {
    turn: 1,
    activePlayer: 'player',
    player: makeHero(shuffle(playerDeck, rng)),
    opponent: makeHero(shuffle(opponentDeck, rng)),
    log: ['=== Spellforge Clash begins! ==='],
    phase: 'main',
    nextInstanceId: 0,
  };

  // Opening hands (alternate draws for fair randomness)
  for (let i = 0; i < OPENING_HAND_SIZE; i++) {
    state = drawCardForPlayer(state, 'player');
    state = drawCardForPlayer(state, 'opponent');
  }

  // Begin player's first turn: +1 card, mana set to 1
  state = beginTurn(state);

  return state;
}

// ── Turn management ───────────────────────────────────────────────────────────

export function beginTurn(state: GameState): GameState {
  const who = state.activePlayer;
  const hero = state[who];

  // Increment mana
  const newMaxMana = Math.min(hero.maxMana + 1, MAX_MANA);
  let s: GameState = {
    ...state,
    [who]: {
      ...hero,
      maxMana: newMaxMana,
      mana: newMaxMana,
      // Clear attack flags and summoning sickness on this player's creatures
      board: hero.board.map(c => ({
        ...c,
        hasSummoningSickness: false,
        hasAttackedThisTurn: false,
      })),
    },
  };

  // Draw 1 card
  s = drawCardForPlayer(s, who);
  s = addLog(s, `--- ${who}'s turn ${s.turn} begins. Mana: ${newMaxMana}/${newMaxMana} ---`);

  return s;
}
