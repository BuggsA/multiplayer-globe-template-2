import type { Faction } from './types';

export const FACTION_NAMES: Record<Faction, string> = {
  embercrest: 'Embercrest',
  tidewarden: 'Tidewarden',
  stonehaven: 'Stonehaven',
  galewing: 'Galewing',
  voidthorn: 'Voidthorn',
};

export const FACTION_COLORS: Record<Faction, string> = {
  embercrest: '#DC2626',
  tidewarden: '#2563EB',
  stonehaven: '#92400E',
  galewing: '#0891B2',
  voidthorn: '#7C3AED',
};

export const FACTION_PHILOSOPHIES: Record<Faction, string> = {
  embercrest: 'Strike first, strike hard.',
  tidewarden: 'The current shapes all things.',
  stonehaven: 'Deep roots weather any storm.',
  galewing: 'A thousand blades in the gust.',
  voidthorn: 'What you cannot see will unmake you.',
};

export const FACTION_PLAYSTYLE: Record<Faction, string> = {
  embercrest: 'Aggressive — fast creatures and direct damage.',
  tidewarden: 'Control — tough defenders and healing.',
  stonehaven: 'Ramp / big creatures — slow start, overwhelming late game.',
  galewing: 'Tempo / swarm — swift creatures and pressure.',
  voidthorn: 'Disruption / value — draining, piercing, and removal.',
};

// Element cycle: key faction beats value faction in combat (+2 damage bonus).
// Embercrest > Galewing > Stonehaven > Voidthorn > Tidewarden > Embercrest
export const ELEMENT_BEATS: Record<Faction, Faction> = {
  embercrest: 'galewing',
  galewing:   'stonehaven',
  stonehaven: 'voidthorn',
  voidthorn:  'tidewarden',
  tidewarden: 'embercrest',
};

export const ELEMENT_ADVANTAGE_BONUS = 2;

export function getElementBonus(
  attackerFaction: Faction | 'neutral',
  defenderFaction: Faction | 'neutral',
): number {
  if (attackerFaction === 'neutral' || defenderFaction === 'neutral') return 0;
  return ELEMENT_BEATS[attackerFaction] === defenderFaction ? ELEMENT_ADVANTAGE_BONUS : 0;
}
