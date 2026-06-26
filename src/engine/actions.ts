import type { Creature, GameState, PlayerKey } from './types';
import { addLog, beginTurn, checkGameOver, nextId, MAX_BOARD_SIZE } from './state';
import { resolveAttack } from './combat';
import { resolveCardEffects, resolveOnPlayKeywords } from './effects';

// ── Play a card from hand ─────────────────────────────────────────────────────
// `handCardInstanceId` — the HandCard.instanceId to play.
// `target` — required when the card (or its Burst keyword) targets something.
//             Pass a creature instanceId, 'enemy_hero', or 'player_hero'.

export function playCard(
  state: GameState,
  handCardInstanceId: string,
  target?: string,
): GameState {
  if (state.phase === 'game_over') throw new Error('Game is already over.');

  const who = state.activePlayer;
  const hero = state[who];

  const handCard = hero.hand.find(h => h.instanceId === handCardInstanceId);
  if (!handCard) throw new Error(`Card ${handCardInstanceId} not in ${who}'s hand.`);

  const def = handCard.def;

  if (hero.mana < def.cost) {
    throw new Error(`Not enough mana. Need ${def.cost}, have ${hero.mana}.`);
  }

  // Deduct mana, remove from hand
  let s: GameState = {
    ...state,
    [who]: {
      ...hero,
      mana: hero.mana - def.cost,
      hand: hero.hand.filter(h => h.instanceId !== handCardInstanceId),
    },
  };

  s = addLog(s, `${who} plays ${def.name} (${def.cost} mana).`);

  // ── Creature ──────────────────────────────────────────────────────────────
  if (def.type === 'creature') {
    if (s[who].board.length >= MAX_BOARD_SIZE) {
      throw new Error(`${who}'s board is full (${MAX_BOARD_SIZE} creature limit).`);
    }

    const hasSwift = def.keywords.some(k => k.tag === 'swift');
    const hasEcho = def.keywords.some(k => k.tag === 'echo');

    let instId: string;
    [instId, s] = nextId(s);

    const creature: Creature = {
      instanceId: instId,
      cardId: def.id,
      name: def.name,
      faction: def.faction,
      power: def.power!,
      health: def.health!,
      maxHealth: def.health!,
      keywords: def.keywords,
      hasSummoningSickness: !hasSwift,
      hasAttackedThisTurn: false,
      wardUsed: false,
      owner: who,
    };

    s = {
      ...s,
      [who]: { ...s[who], board: [...s[who].board, creature] },
    };

    // Resolve on-play keyword effects (Burst, Mend, Rally) — Echo repeats them
    s = resolveOnPlayKeywords(s, who, def, target, hasEcho);

    return s;
  }

  // ── Spell ─────────────────────────────────────────────────────────────────
  s = resolveCardEffects(s, who, def, target);
  return checkGameOver(s);
}

// ── Attack ────────────────────────────────────────────────────────────────────
// `targetId` — enemy creature instanceId OR 'enemy_hero'

export function attack(
  state: GameState,
  attackerInstanceId: string,
  targetId: string,
): GameState {
  if (state.phase === 'game_over') throw new Error('Game is already over.');

  const who = state.activePlayer;
  const enemyWho: PlayerKey = who === 'player' ? 'opponent' : 'player';
  const hero = state[who];
  const enemyHeroState = state[enemyWho];

  const attacker = hero.board.find(c => c.instanceId === attackerInstanceId);
  if (!attacker) throw new Error(`Attacker ${attackerInstanceId} not found.`);
  if (attacker.hasSummoningSickness) {
    throw new Error(`${attacker.name} has summoning sickness and cannot attack yet.`);
  }
  if (attacker.hasAttackedThisTurn) {
    throw new Error(`${attacker.name} has already attacked this turn.`);
  }

  // Guard constraint: must attack a Guard creature if any exist
  const guardCreatures = enemyHeroState.board.filter(c =>
    c.keywords.some(k => k.tag === 'guard'),
  );

  if (guardCreatures.length > 0 && targetId === 'enemy_hero') {
    throw new Error(
      `Must attack a Guard creature. Guard: ${guardCreatures.map(c => c.name).join(', ')}`,
    );
  }
  if (
    guardCreatures.length > 0 &&
    targetId !== 'enemy_hero' &&
    !guardCreatures.some(c => c.instanceId === targetId)
  ) {
    throw new Error(
      `Must attack a Guard creature. Guard: ${guardCreatures.map(c => c.name).join(', ')}`,
    );
  }

  return resolveAttack(state, attackerInstanceId, targetId);
}

// ── End turn ──────────────────────────────────────────────────────────────────

export function endTurn(state: GameState): GameState {
  if (state.phase === 'game_over') throw new Error('Game is already over.');

  const who = state.activePlayer;
  const next: PlayerKey = who === 'player' ? 'opponent' : 'player';
  const nextTurn = next === 'player' ? state.turn + 1 : state.turn;

  let s: GameState = {
    ...state,
    activePlayer: next,
    turn: nextTurn,
  };

  s = addLog(s, `${who} ends their turn.`);
  return beginTurn(s);
}
