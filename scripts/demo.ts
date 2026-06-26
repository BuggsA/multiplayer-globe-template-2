/**
 * CLI demo — plays a complete AI-vs-AI game and prints the match log.
 * Run with:  npm run demo
 */
import { createGame } from '../src/engine/state';
import { aiTakeTurn } from '../src/engine/ai';
import { ALL_CARDS } from '../src/data/cards';
import type { GameState } from '../src/engine/types';

// Build two faction decks (2 copies of each card to fill 20 slots)
function buildDeck(faction: string) {
  return ALL_CARDS
    .filter(c => c.faction === faction || c.faction === 'neutral')
    .flatMap(c => [c, c])
    .slice(0, 20);
}

const playerDeck = buildDeck('embercrest');
const opponentDeck = buildDeck('tidewarden');

console.log('=================================================');
console.log(' SPELLFORGE CLASH — AI Demo (Embercrest vs Tidewarden)');
console.log('=================================================');
console.log(`Player deck: ${playerDeck.length} cards (Embercrest + Neutral)`);
console.log(`Opponent deck: ${opponentDeck.length} cards (Tidewarden + Neutral)`);
console.log('');

let state: GameState = createGame(playerDeck, opponentDeck, 42);
let turnCount = 0;
const MAX_TURNS = 60;

while (state.phase !== 'game_over' && turnCount < MAX_TURNS) {
  state = aiTakeTurn(state, 'greedy');
  turnCount++;
}

// Print the full match log
console.log('--- MATCH LOG ---');
for (const entry of state.log) {
  console.log(entry);
}

console.log('');
console.log('--- FINAL STATE ---');
console.log(`Player life: ${state.player.life}`);
console.log(`Opponent life: ${state.opponent.life}`);
console.log(`Turns played: ${turnCount}`);
console.log(`Player board: ${state.player.board.map(c => `${c.name}(${c.power}/${c.health})`).join(', ') || 'empty'}`);
console.log(`Opponent board: ${state.opponent.board.map(c => `${c.name}(${c.power}/${c.health})`).join(', ') || 'empty'}`);
console.log('');

if (state.phase === 'game_over') {
  console.log(`🏆 WINNER: ${state.winner?.toUpperCase() ?? 'DRAW'}`);
} else {
  console.log('⏰ Game reached turn limit without a winner.');
}
