import assert from 'node:assert/strict';
import { DutchBot } from '../src/bot.js';
import { createDeck, DutchGame, getCardPoints } from '../src/game.js';

function assertDeckIntegrity(game, context = '') {
  const seen = new Set();
  const collect = (card, where) => {
    if (!card) return;
    assert.ok(!seen.has(card.id), `Duplicate card ${card.id} at ${where} (${context})`);
    seen.add(card.id);
  };

  game.drawPile.forEach((c) => collect(c, 'drawPile'));
  game.discardPile.forEach((c) => collect(c, 'discardPile'));
  if (game.drawnCard) collect(game.drawnCard, 'drawnCard');
  if (game.heldDiscardCard) collect(game.heldDiscardCard, 'heldDiscardCard');
  game.slots.player.forEach((c, i) => collect(c, `player[${i}]`));
  game.slots.bot.forEach((c, i) => collect(c, `bot[${i}]`));

  assert.equal(seen.size, 52, `Expected 52 unique cards, got ${seen.size} (${context})`);
}

const g = new DutchGame({ difficulty: 'hard', cardCount: 6, chaosMode: true });
g.startNewMatch({ cardCount: 6, chaosMode: true, starter: 'player' });
assert.equal(g.slots.player.length, 6);
assert.equal(g.slots.bot.length, 6);
assert.equal(g.canFinishInitialPeek(), false);
g.selectInitialPeekCard(1);
g.selectInitialPeekCard(4);
assert.equal(g.canFinishInitialPeek(), true);
g.finishInitialPeek();
assertDeckIntegrity(g, '6-card chaos start');
assert.equal(getCardPoints('K', 'red'), 0);
console.log('✓ Testy silnika Dutch (6 kart, wybór 2 kart, zrzut bez luk, Chaos) OK!');
