import type { CardDef, Faction, Rarity } from './types';

export interface ValidationError {
  cardId: string;
  field: string;
  message: string;
}

const VALID_FACTIONS: Array<Faction | 'neutral'> = [
  'embercrest', 'tidewarden', 'stonehaven', 'galewing', 'voidthorn', 'neutral',
];
const VALID_RARITIES: Rarity[] = ['common', 'rare', 'epic', 'legendary'];
const VALID_KEYWORD_TAGS = ['guard', 'swift', 'burst', 'mend', 'rally', 'pierce', 'ward', 'drain', 'echo'];
const MAX_COST = 12;

// Rough stat-per-mana upper bound (to flag outliers).
// A 1-cost creature shouldn't have more than 3 total stats (power + health).
// Each mana adds ~2 stats, with scaling for keywords.
function statBudget(cost: number, keywordCount: number): number {
  const base = Math.max(2, cost * 2);
  const keywordTax = keywordCount * 1.5; // each keyword is ~1.5 stat equivalent
  return base - keywordTax + 2; // small buffer
}

export function validateCards(cards: CardDef[]): ValidationError[] {
  const errors: ValidationError[] = [];
  const seenIds = new Set<string>();

  for (const card of cards) {
    const e = (field: string, msg: string) => errors.push({ cardId: card.id, field, message: msg });

    // id
    if (!card.id || typeof card.id !== 'string') {
      e('id', 'Missing or invalid id');
    } else if (seenIds.has(card.id)) {
      e('id', `Duplicate card id: ${card.id}`);
    } else {
      seenIds.add(card.id);
    }

    // name
    if (!card.name?.trim()) e('name', 'Missing name');

    // faction
    if (!VALID_FACTIONS.includes(card.faction as Faction | 'neutral')) {
      e('faction', `Invalid faction: ${card.faction}`);
    }

    // cost
    if (typeof card.cost !== 'number' || card.cost < 0 || card.cost > MAX_COST) {
      e('cost', `Cost must be 0–${MAX_COST}, got ${card.cost}`);
    }

    // type-specific
    if (card.type === 'creature') {
      if (typeof card.power !== 'number' || card.power < 0) {
        e('power', `Creatures need non-negative power, got ${card.power}`);
      }
      if (typeof card.health !== 'number' || card.health < 1) {
        e('health', `Creatures need health ≥ 1, got ${card.health}`);
      }

      // Balance check: flag stat outliers
      const totalStats = (card.power ?? 0) + (card.health ?? 0);
      const budget = statBudget(card.cost, card.keywords.length);
      if (totalStats > budget + 6) { // generous buffer so legendaries pass
        e(
          'stats',
          `Possible outlier: ${totalStats} total stats for cost ${card.cost} ` +
          `(budget ~${budget}). Verify this is intentional.`,
        );
      }
    } else if (card.type === 'spell') {
      if (card.effects.length === 0) {
        e('effects', 'Spells must have at least one effect');
      }
    } else {
      e('type', `Invalid type: ${(card as CardDef).type}`);
    }

    // rarity
    if (!VALID_RARITIES.includes(card.rarity)) {
      e('rarity', `Invalid rarity: ${card.rarity}`);
    }

    // keywords
    for (const kw of card.keywords) {
      if (!VALID_KEYWORD_TAGS.includes(kw.tag)) {
        e('keywords', `Unknown keyword tag: ${kw.tag}`);
      }
      if (kw.tag === 'burst' && (kw as { tag: 'burst'; amount: number }).amount <= 0) {
        e('keywords', 'Burst amount must be > 0');
      }
      if (kw.tag === 'mend' && (kw as { tag: 'mend'; amount: number }).amount <= 0) {
        e('keywords', 'Mend amount must be > 0');
      }
      if (kw.tag === 'rally' && (kw as { tag: 'rally'; amount: number }).amount <= 0) {
        e('keywords', 'Rally amount must be > 0');
      }
    }

    // flavor text
    if (!card.flavorText?.trim()) e('flavorText', 'Missing flavor text');
  }

  return errors;
}

// Summarises per-faction card counts and rarity spread
export function cardSetSummary(cards: CardDef[]) {
  const byFaction: Record<string, number> = {};
  const byRarity: Record<Rarity, number> = { common: 0, rare: 0, epic: 0, legendary: 0 };
  const byCost: Record<number, number> = {};

  for (const c of cards) {
    byFaction[c.faction] = (byFaction[c.faction] ?? 0) + 1;
    byRarity[c.rarity]++;
    byCost[c.cost] = (byCost[c.cost] ?? 0) + 1;
  }

  return { total: cards.length, byFaction, byRarity, byCost };
}
