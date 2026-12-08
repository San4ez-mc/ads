// Відсів перевірок посилань роботами Meta: без бази, лише функції.
const test = require('node:test');
const assert = require('node:assert');
const { isBotReferrer, burstClickIds } = require('../src/lib/botClicks');

test('адреса робота — рівно http://m.facebook.com без скісної риски', () => {
  assert.equal(isBotReferrer('http://m.facebook.com'), true);
  assert.equal(isBotReferrer('http://m.facebook.com/'), false);
  assert.equal(isBotReferrer('https://facebook.com/'), false);
  assert.equal(isBotReferrer('https://instagram.com/'), false);
  assert.equal(isBotReferrer(null), false);
});

test('пачка: 7 переходів одного сайту за 2 хвилини — роботи, поодинокі — ні', () => {
  const t0 = Date.parse('2026-12-07T12:56:05Z');
  const pack = Array.from({ length: 7 }, (_, i) => ({ clickId: `b${i}`, site: 'auto-lp', ts: new Date(t0 + i * 10000) }));
  const people = [
    { clickId: 'p1', site: 'auto-lp', ts: new Date(t0 + 600000) },
    { clickId: 'p2', site: 'auto-lp', ts: new Date(t0 + 900000) },
    { clickId: 'k1', site: 'kiro-lp', ts: new Date(t0 + 5000) },
  ];
  const got = burstClickIds([...pack, ...people]);
  assert.deepEqual([...got].sort(), pack.map((c) => c.clickId).sort());
});

test('6 переходів за 2 хвилини — ще не пачка', () => {
  const t0 = Date.parse('2026-12-06T15:02:00Z');
  const six = Array.from({ length: 6 }, (_, i) => ({ clickId: `x${i}`, site: 'auto-lp', ts: new Date(t0 + i * 15000) }));
  assert.equal(burstClickIds(six).size, 0);
});
