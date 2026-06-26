import type { CardDef, EffectDef, GameState, PlayerKey } from './types';
import {
  dealDamageToCreature,
  dealDamageToAllEnemyCreatures,
  dealDamageToHero,
  applyHealToHero,
} from './combat';
import { addLog, checkGameOver, drawCardForPlayer } from './state';

// ── Effect resolution ─────────────────────────────────────────────────────────
// `who` = the player resolving the effect (caster / active player)
// `target` = instanceId of a creature, or 'player_hero' / 'enemy_hero'

export function resolveEffect(
  state: GameState,
  who: PlayerKey,
  effect: EffectDef,
  target: string | undefined,
  sourceName: string,
): GameState {
  const enemyWho: PlayerKey = who === 'player' ? 'opponent' : 'player';

  switch (effect.type) {
    case 'damage': {
      const tgt = effect.target;
      if (tgt === 'enemy_hero') {
        return dealDamageToHero(state, enemyWho, effect.amount, sourceName);
      }
      if (tgt === 'all_enemy_creatures') {
        return dealDamageToAllEnemyCreatures(state, who, effect.amount, sourceName);
      }
      // Targeted effects need a target argument
      if (!target) throw new Error(`${sourceName} requires a target.`);
      if (target === 'enemy_hero') {
        return dealDamageToHero(state, enemyWho, effect.amount, sourceName);
      }
      if (target === 'player_hero') {
        return dealDamageToHero(state, who, effect.amount, sourceName);
      }
      // target is a creature instanceId — figure out which side owns it
      const ownerOfTarget = findCreatureOwner(state, target);
      return dealDamageToCreature(state, ownerOfTarget, target, effect.amount, sourceName);
    }

    case 'heal': {
      return applyHealToHero(state, who, effect.amount);
    }

    case 'draw': {
      let s = state;
      for (let i = 0; i < effect.amount; i++) {
        s = drawCardForPlayer(s, who);
      }
      return addLog(s, `${who} draws ${effect.amount} card(s) from ${sourceName}.`);
    }

    case 'destroy': {
      if (!target) throw new Error(`${sourceName} requires a target.`);
      const ownerOfTarget = findCreatureOwner(state, target);
      const creature = state[ownerOfTarget].board.find(c => c.instanceId === target);
      if (!creature) throw new Error(`Creature ${target} not found.`);
      const s = addLog(
        {
          ...state,
          [ownerOfTarget]: {
            ...state[ownerOfTarget],
            board: state[ownerOfTarget].board.filter(c => c.instanceId !== target),
          },
        },
        `${sourceName} destroys ${creature.name}!`,
      );
      return checkGameOver(s);
    }
  }
}

// Resolve all effects of a card (used for spells and some on-play abilities).
export function resolveCardEffects(
  state: GameState,
  who: PlayerKey,
  def: CardDef,
  target: string | undefined,
): GameState {
  for (const effect of def.effects) {
    state = resolveEffect(state, who, effect, target, def.name);
    if (state.phase === 'game_over') break;
  }
  return state;
}

// ── Keyword on-play effects ───────────────────────────────────────────────────

export function resolveOnPlayKeywords(
  state: GameState,
  who: PlayerKey,
  def: CardDef,
  target: string | undefined,
  echo: boolean,
): GameState {
  const enemyWho: PlayerKey = who === 'player' ? 'opponent' : 'player';
  const repetitions = echo ? 2 : 1;

  for (let rep = 0; rep < repetitions; rep++) {
    for (const kw of def.keywords) {
      if (state.phase === 'game_over') return state;

      if (kw.tag === 'burst') {
        const burstTarget = target ?? 'enemy_hero';
        if (burstTarget === 'enemy_hero') {
          state = dealDamageToHero(state, enemyWho, kw.amount, `${def.name} Burst`);
        } else if (burstTarget === 'player_hero') {
          state = dealDamageToHero(state, who, kw.amount, `${def.name} Burst`);
        } else {
          const owner = findCreatureOwner(state, burstTarget);
          state = dealDamageToCreature(state, owner, burstTarget, kw.amount, `${def.name} Burst`);
        }
      } else if (kw.tag === 'mend') {
        state = applyHealToHero(state, who, kw.amount);
        state = addLog(state, `${def.name} Mend restores ${kw.amount} life.`);
      } else if (kw.tag === 'rally') {
        // Give all OTHER allied creatures +N power
        state = {
          ...state,
          [who]: {
            ...state[who],
            board: state[who].board.map(c => ({
              ...c,
              power: c.cardId === def.id && !c.hasSummoningSickness ? c.power : c.power + kw.amount,
              // Actually rally affects ALL allies on board including the new one?
              // Standard: rally buffs your OTHER creatures, not the creature itself.
              // We'll buff all existing board members (the new creature is added before this runs,
              // so we skip the one that was just played by checking hasSummoningSickness if needed).
              // For simplicity: buff ALL creatures on the friendly board.
            })),
          },
        };
        state = addLog(state, `${def.name} Rally gives all allies +${kw.amount} power.`);
      }
    }
  }

  return state;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function findCreatureOwner(state: GameState, instanceId: string): PlayerKey {
  if (state.player.board.some(c => c.instanceId === instanceId)) return 'player';
  if (state.opponent.board.some(c => c.instanceId === instanceId)) return 'opponent';
  throw new Error(`Creature ${instanceId} not found on any board.`);
}
