/**
 * AI opponent — three difficulty tiers:
 *   passive   – plays cards and attacks randomly/naively
 *   greedy    – plays the highest-cost card it can, prioritises killing trades
 *   lookahead – looks one step ahead for lethal opportunities
 */
import type { Creature, GameState, HandCard, PlayerKey } from './types';
import { playCard, attack, endTurn } from './actions';

export type AIDifficulty = 'passive' | 'greedy' | 'lookahead';

// ── Public entry point ────────────────────────────────────────────────────────

export function aiTakeTurn(state: GameState, difficulty: AIDifficulty = 'greedy'): GameState {
  if (state.phase === 'game_over') return state;

  // 1. Play cards
  state = aiPlayCards(state, difficulty);
  if (state.phase === 'game_over') return state;

  // 2. Attack with all creatures
  state = aiAttack(state, difficulty);
  if (state.phase === 'game_over') return state;

  // 3. End turn
  return endTurn(state);
}

// ── Card playing ──────────────────────────────────────────────────────────────

function aiPlayCards(state: GameState, difficulty: AIDifficulty): GameState {
  const who = state.activePlayer;

  // Keep trying to play cards until no valid play exists
  let changed = true;
  while (changed && state.phase !== 'game_over') {
    changed = false;
    const hero = state[who];
    const affordable = hero.hand.filter(h => h.def.cost <= hero.mana);
    if (affordable.length === 0) break;

    // Sort by cost descending (greedy) or randomly (passive)
    let sorted: HandCard[];
    if (difficulty === 'passive') {
      sorted = [...affordable].sort(() => Math.random() - 0.5);
    } else {
      sorted = [...affordable].sort((a, b) => b.def.cost - a.def.cost);
    }

    // Find a playable card (board space check)
    const enemyWho: PlayerKey = who === 'player' ? 'opponent' : 'player';
    const enemy = state[enemyWho];

    for (const hc of sorted) {
      // Check board space for creatures
      if (hc.def.type === 'creature' && state[who].board.length >= 6) continue;

      // Determine a target for spells/burst
      const target = aiChooseTarget(state, who, hc, difficulty);

      try {
        state = playCard(state, hc.instanceId, target);
        changed = true;
        break;
      } catch {
        // Not playable right now — try next
      }
    }

    // Suppress "enemy is unused" lint warning
    void enemy;
  }

  return state;
}

// ── Target selection ──────────────────────────────────────────────────────────

function aiChooseTarget(
  state: GameState,
  who: PlayerKey,
  hc: HandCard,
  _difficulty: AIDifficulty,
): string | undefined {
  const enemyWho: PlayerKey = who === 'player' ? 'opponent' : 'player';
  const enemy = state[enemyWho];

  // Check if the card or its keywords need a target
  const hasBurst = hc.def.keywords.some(k => k.tag === 'burst');
  const needsTarget = hc.def.effects.some(e =>
    'target' in e && (
      e.target === 'chosen' ||
      e.target === 'chosen_creature' ||
      e.target === 'chosen_enemy_creature'
    ),
  ) || (hc.def.type === 'spell' && hc.def.effects.some(e => e.type === 'destroy'));

  if (!hasBurst && !needsTarget) return undefined;

  // Prefer killing an enemy creature; otherwise target the hero
  if (enemy.board.length > 0) {
    // Spells: prefer lowest-health creature to confirm kills
    const sorted = [...enemy.board].sort((a, b) => a.health - b.health);
    return sorted[0].instanceId;
  }

  return 'enemy_hero';
}

// ── Combat ────────────────────────────────────────────────────────────────────

function aiAttack(state: GameState, difficulty: AIDifficulty): GameState {
  const who = state.activePlayer;
  const enemyWho: PlayerKey = who === 'player' ? 'opponent' : 'player';

  const canAttack = (c: Creature) => !c.hasSummoningSickness && !c.hasAttackedThisTurn;

  // Process each attacker that can act
  let attackers = state[who].board.filter(canAttack);

  while (attackers.length > 0 && state.phase !== 'game_over') {
    const attacker = attackers[0];
    const target = aiChooseAttackTarget(state, who, enemyWho, attacker, difficulty);

    try {
      state = attack(state, attacker.instanceId, target);
    } catch {
      // Shouldn't happen — skip this attacker
    }

    // Refresh list (board may have changed)
    attackers = state[who].board.filter(canAttack);
  }

  return state;
}

function aiChooseAttackTarget(
  state: GameState,
  _who: PlayerKey,
  enemyWho: PlayerKey,
  attacker: Creature,
  difficulty: AIDifficulty,
): string {
  const enemy = state[enemyWho];
  const guardCreatures = enemy.board.filter(c => c.keywords.some(k => k.tag === 'guard'));

  // Must attack Guard if any exist
  if (guardCreatures.length > 0) {
    // Choose the Guard creature attacker can trade most favourably with
    return bestTrade(guardCreatures) ?? guardCreatures[0].instanceId;
  }

  // Lookahead: check if attacking the hero wins the game
  if (difficulty === 'lookahead') {
    const hasPierce = attacker.keywords.some(k => k.tag === 'pierce');
    if (hasPierce || enemy.board.length === 0) {
      if (attacker.power >= enemy.life) return 'enemy_hero';
    }
  }

  // Greedy: kill a creature if we get a favourable trade
  if (difficulty !== 'passive' && enemy.board.length > 0) {
    const killable = enemy.board.filter(c => {
      const dies = c.health <= attacker.power;
      const weAlsoLose = attacker.health <= c.power;
      return dies && !weAlsoLose; // favourable trade
    });
    if (killable.length > 0) {
      return bestTrade(killable) ?? killable[0].instanceId;
    }

    // Even trade: still worthwhile if enemy creature is higher value
    const evenTrade = enemy.board.filter(c => c.health <= attacker.power);
    if (evenTrade.length > 0) {
      return bestTrade(evenTrade) ?? evenTrade[0].instanceId;
    }
  }

  // Default: go face
  return 'enemy_hero';
}

// Returns the instanceId of the highest-value target (power + health).
function bestTrade(targets: Creature[]): string | undefined {
  if (targets.length === 0) return undefined;
  return [...targets].sort((a, b) => (b.power + b.health) - (a.power + a.health))[0].instanceId;
}
