/**
 * Card validation script — run with:  npm run validate
 * Exits with code 1 if there are blocking errors.
 */
import { ALL_CARDS } from '../src/data/cards';
import { validateCards, cardSetSummary } from '../src/engine/validation';

const errors = validateCards(ALL_CARDS);
const summary = cardSetSummary(ALL_CARDS);

console.log('=== Spellforge Clash — Card Set Validation ===');
console.log(`\nTotal cards: ${summary.total}`);
console.log('\nBy faction:');
for (const [faction, count] of Object.entries(summary.byFaction).sort()) {
  console.log(`  ${faction.padEnd(12)}: ${count}`);
}
console.log('\nBy rarity:');
for (const [rarity, count] of Object.entries(summary.byRarity)) {
  console.log(`  ${rarity.padEnd(12)}: ${count}`);
}
console.log('\nBy cost:');
for (const [cost, count] of Object.entries(summary.byCost).sort((a, b) => Number(a[0]) - Number(b[0]))) {
  const bar = '█'.repeat(count);
  console.log(`  ${String(cost).padStart(2)} mana: ${bar} (${count})`);
}

if (errors.length === 0) {
  console.log('\n✅ All cards are valid!\n');
  process.exit(0);
}

const blocking = errors.filter(e => !e.message.includes('Possible outlier'));
const warnings = errors.filter(e => e.message.includes('Possible outlier'));

if (warnings.length > 0) {
  console.log(`\n⚠️  Balance warnings (${warnings.length}):`);
  for (const w of warnings) {
    console.log(`  [${w.cardId}] ${w.field}: ${w.message}`);
  }
}

if (blocking.length > 0) {
  console.log(`\n❌ Blocking errors (${blocking.length}):`);
  for (const e of blocking) {
    console.log(`  [${e.cardId}] ${e.field}: ${e.message}`);
  }
  process.exit(1);
} else {
  console.log('\n✅ No blocking errors.\n');
  process.exit(0);
}
