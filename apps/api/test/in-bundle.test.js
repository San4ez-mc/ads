// Як кампанія прив'язується до зв'язки за назвою. Без бази.
const test = require('node:test');
const assert = require('node:assert');
const { inBundle } = require('../src/routes/bundles');

test('код у квадратних дужках, будь-де в назві', () => {
  assert.ok(inBundle('[B1] V1 З чого почати ШІ → Карта', 'B1'));
  assert.ok(inBundle('Тест [q1] осінь', 'Q1'));
});

test('код на початку назви з роздільником', () => {
  assert.ok(inBundle('Q1 · Квіз → зошит 349 грн · 04.12', 'Q1'));
  assert.ok(inBundle('P1 · Консультація 1 500 грн · 04.12', 'P1'));
  assert.ok(inBundle('p1 - консультація', 'P1'));
  assert.ok(inBundle('A1: лендінг', 'A1'));
});

test('схожий, але інший код не підходить', () => {
  assert.ok(!inBundle('Q10 · Інший квіз', 'Q1'));
  assert.ok(!inBundle('Q1A · щось', 'Q1'));
  assert.ok(!inBundle('Про Q1 · квіз', 'Q1'));
  assert.ok(!inBundle('udi-acqusition-ABO-Ukraine-15$-banner_11.07', 'A1'));
  assert.ok(!inBundle('Q1 · Квіз', null));
});
