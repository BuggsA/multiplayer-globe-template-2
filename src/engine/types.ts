export type Faction = 'embercrest' | 'tidewarden' | 'stonehaven' | 'galewing' | 'voidthorn';
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
export type CardType = 'creature' | 'spell';
export type PlayerKey = 'player' | 'opponent';

// ── Keywords ─────────────────────────────────────────────────────────────────

export type KeywordDef =
  | { tag: 'guard' }
  | { tag: 'swift' }
  | { tag: 'burst'; amount: number }
  | { tag: 'mend'; amount: number }
  | { tag: 'rally'; amount: number }
  | { tag: 'pierce' }
  | { tag: 'ward' }
  | { tag: 'drain' }
  | { tag: 'echo' };

// ── Effects (used by spells; creatures use keyword system) ────────────────────

export type EffectTarget =
  | 'chosen'                 // any creature or enemy hero (requires target arg)
  | 'chosen_creature'        // any creature on either side (requires target arg)
  | 'chosen_enemy_creature'  // enemy creature only (requires target arg)
  | 'all_enemy_creatures'    // automatic
  | 'enemy_hero';            // automatic

export type EffectDef =
  | { type: 'damage'; amount: number; target: EffectTarget }
  | { type: 'heal'; amount: number }
  | { type: 'draw'; amount: number }
  | { type: 'destroy'; target: 'chosen_enemy_creature' };

// ── Card definition (immutable template) ─────────────────────────────────────

export interface CardDef {
  id: string;
  name: string;
  faction: Faction | 'neutral';
  cost: number;
  type: CardType;
  power?: number;   // creatures only
  health?: number;  // creatures only
  rarity: Rarity;
  keywords: KeywordDef[];
  effects: EffectDef[];  // primarily for spells; creatures may have none
  flavorText: string;
}

// ── In-play creature instance ─────────────────────────────────────────────────

export interface Creature {
  instanceId: string;
  cardId: string;
  name: string;
  faction: Faction | 'neutral';
  power: number;
  health: number;
  maxHealth: number;
  keywords: KeywordDef[];
  hasSummoningSickness: boolean;
  hasAttackedThisTurn: boolean;
  wardUsed: boolean;
  owner: PlayerKey;
}

// ── Card in hand ──────────────────────────────────────────────────────────────

export interface HandCard {
  instanceId: string;
  def: CardDef;
}

// ── Hero / player state ───────────────────────────────────────────────────────

export interface HeroState {
  life: number;
  maxLife: number;
  mana: number;
  maxMana: number;
  deck: CardDef[];
  hand: HandCard[];
  board: Creature[];
  fatigueCount: number;  // increments each time drawing from empty deck
}

// ── Overall game state ────────────────────────────────────────────────────────

export interface GameState {
  turn: number;                     // full round count (increments when player's turn starts)
  activePlayer: PlayerKey;
  player: HeroState;
  opponent: HeroState;
  log: string[];
  phase: 'main' | 'game_over';
  winner?: PlayerKey | 'draw';
  nextInstanceId: number;           // monotonic counter for unique instance IDs
}

// ── Helper to get active / enemy hero from state ──────────────────────────────

export function activeHero(state: GameState): HeroState {
  return state[state.activePlayer];
}

export function enemyHero(state: GameState): HeroState {
  return state[state.activePlayer === 'player' ? 'opponent' : 'player'];
}

export function enemyKey(state: GameState): PlayerKey {
  return state.activePlayer === 'player' ? 'opponent' : 'player';
}
