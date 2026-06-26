import type { Creature, GameState, PlayerKey } from './types';
import { getElementBonus } from './factions';
import { addLog, checkGameOver } from './state';

// ── Helpers ───────────────────────────────────────────────────────────────────

function hasKw(c: Creature, tag: string): boolean {
  return c.keywords.some(k => k.tag === tag);
}

// Apply direct damage to a creature instance (respecting Ward).
// Returns the new state, whether Ward absorbed, and actual damage dealt.
function applyDamageToCreature(
  state: GameState,
  target: Creature,
  targetOwner: PlayerKey,
  damage: number,
): { state: GameState; absorbed: boolean; actualDamage: number } {
  if (damage <= 0) return { state, absorbed: false, actualDamage: 0 };

  if (hasKw(target, 'ward') && !target.wardUsed) {
    const board = state[targetOwner].board.map(c =>
      c.instanceId === target.instanceId ? { ...c, wardUsed: true } : c,
    );
    return {
      state: addLog(
        { ...state, [targetOwner]: { ...state[targetOwner], board } },
        `  ${target.name}'s Ward absorbs the hit!`,
      ),
      absorbed: true,
      actualDamage: 0,
    };
  }

  const newHealth = target.health - damage;
  const board = state[targetOwner].board
    .map(c => c.instanceId === target.instanceId ? { ...c, health: newHealth } : c)
    .filter(c => c.health > 0);

  let s = { ...state, [targetOwner]: { ...state[targetOwner], board } };
  if (newHealth <= 0) s = addLog(s, `  ${target.name} is destroyed!`);

  return { state: s, absorbed: false, actualDamage: damage };
}

function applyDamageToHero(
  state: GameState,
  who: PlayerKey,
  damage: number,
  source: string,
): GameState {
  if (damage <= 0) return state;
  const newLife = state[who].life - damage;
  return addLog(
    { ...state, [who]: { ...state[who], life: newLife } },
    `  ${source} deals ${damage} damage to ${who}! (${newLife} life remaining)`,
  );
}

function applyHealToHero(state: GameState, who: PlayerKey, amount: number): GameState {
  if (amount <= 0) return state;
  const hero = state[who];
  const newLife = Math.min(hero.life + amount, hero.maxLife);
  return addLog(
    { ...state, [who]: { ...hero, life: newLife } },
    `  ${who} heals ${amount} life. (${newLife} life remaining)`,
  );
}

// ── Main combat resolution ────────────────────────────────────────────────────
// Combat damage is simultaneous: the defender always deals counter-damage to
// the attacker, even if the attacker's hit is lethal.

export function resolveAttack(
  state: GameState,
  attackerInstanceId: string,
  targetId: string,
): GameState {
  const who = state.activePlayer;
  const enemyWho: PlayerKey = who === 'player' ? 'opponent' : 'player';

  const attacker = state[who].board.find(c => c.instanceId === attackerInstanceId)!;

  // Mark attacker as having attacked this turn
  state = {
    ...state,
    [who]: {
      ...state[who],
      board: state[who].board.map(c =>
        c.instanceId === attackerInstanceId ? { ...c, hasAttackedThisTurn: true } : c,
      ),
    },
  };

  // ── vs. enemy hero ────────────────────────────────────────────────────────
  if (targetId === 'enemy_hero') {
    const power = attacker.power;  // no element bonus vs heroes
    state = addLog(state, `${attacker.name} attacks ${enemyWho} hero for ${power}!`);
    state = applyDamageToHero(state, enemyWho, power, attacker.name);
    if (hasKw(attacker, 'drain')) {
      state = applyHealToHero(state, who, power);
    }
    return checkGameOver(state);
  }

  // ── vs. enemy creature (simultaneous damage) ──────────────────────────────
  const defender = state[enemyWho].board.find(c => c.instanceId === targetId);
  if (!defender) throw new Error(`Target creature not found: ${targetId}`);

  const atkBonus = getElementBonus(attacker.faction, defender.faction);
  const defBonus = getElementBonus(defender.faction, attacker.faction);
  const effectiveAttack  = attacker.power + atkBonus;
  const effectiveDefense = defender.power + defBonus;

  // Pre-compute Ward status before any state mutation
  const attackerWardActive = hasKw(attacker, 'ward') && !attacker.wardUsed;

  const bonusNote = atkBonus > 0 ? ` (+${atkBonus} element bonus)` : '';
  state = addLog(
    state,
    `${attacker.name} (${effectiveAttack} atk) attacks ${defender.name} (${effectiveDefense} atk)${bonusNote}`,
  );

  // Step 1: attacker → defender
  const { state: s1, absorbed: defAbsorbed, actualDamage: dmgToDefender } =
    applyDamageToCreature(state, defender, enemyWho, effectiveAttack);
  state = s1;

  // Pierce: excess damage goes to enemy hero (only when defender takes real damage)
  if (!defAbsorbed && hasKw(attacker, 'pierce')) {
    const pierceDmg = Math.max(0, effectiveAttack - defender.health);
    if (pierceDmg > 0) {
      state = addLog(state, `  Pierce! ${pierceDmg} excess damage hits ${enemyWho} hero!`);
      state = applyDamageToHero(state, enemyWho, pierceDmg, `${attacker.name} (Pierce)`);
    }
  }

  // Drain: heal own hero for damage dealt to defender
  if (hasKw(attacker, 'drain') && dmgToDefender > 0) {
    state = applyHealToHero(state, who, dmgToDefender);
  }

  // Step 2: defender → attacker (simultaneous — always happens even if defender died,
  // because combat damage is resolved at the same moment for both sides).
  if (effectiveDefense > 0) {
    if (attackerWardActive) {
      // Attacker's Ward absorbs the counter-damage
      const board = state[who].board.map(c =>
        c.instanceId === attackerInstanceId ? { ...c, wardUsed: true } : c,
      );
      state = addLog(
        { ...state, [who]: { ...state[who], board } },
        `  ${attacker.name}'s Ward absorbs the counter-attack!`,
      );
    } else {
      // Counter-damage always applies (damage is simultaneous regardless of whether
      // the defender survived). defenderWardActive only affected incoming damage in Step 1.
      const freshAttacker = state[who].board.find(c => c.instanceId === attackerInstanceId);
      if (freshAttacker) {
        const { state: s2 } = applyDamageToCreature(state, freshAttacker, who, effectiveDefense);
        state = s2;
      }
    }
  }

  return checkGameOver(state);
}

// ── Damage / heal utilities for effects ──────────────────────────────────────

export function dealDamageToCreature(
  state: GameState,
  targetOwner: PlayerKey,
  targetInstanceId: string,
  amount: number,
  sourceName: string,
): GameState {
  const target = state[targetOwner].board.find(c => c.instanceId === targetInstanceId);
  if (!target) throw new Error(`Creature not found: ${targetInstanceId}`);
  state = addLog(state, `${sourceName} deals ${amount} damage to ${target.name}.`);
  const { state: s } = applyDamageToCreature(state, target, targetOwner, amount);
  return checkGameOver(s);
}

export function dealDamageToAllEnemyCreatures(
  state: GameState,
  who: PlayerKey,
  amount: number,
  sourceName: string,
): GameState {
  const enemyWho: PlayerKey = who === 'player' ? 'opponent' : 'player';
  const targets = [...state[enemyWho].board];
  state = addLog(state, `${sourceName} deals ${amount} damage to all enemy creatures.`);
  for (const target of targets) {
    if (!state[enemyWho].board.some(c => c.instanceId === target.instanceId)) continue;
    const { state: s } = applyDamageToCreature(state, target, enemyWho, amount);
    state = s;
  }
  return checkGameOver(state);
}

export function dealDamageToHero(
  state: GameState,
  who: PlayerKey,
  amount: number,
  sourceName: string,
): GameState {
  return checkGameOver(applyDamageToHero(state, who, amount, sourceName));
}

export { applyHealToHero };
