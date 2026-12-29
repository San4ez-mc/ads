// Стоп-правила зв'язок: вимкнені за замовчуванням; бюджет, відвідувачі, ціна заявки; кабінет не чіпається чистою оцінкою.
const test = require('node:test');
const assert = require('node:assert');
const { evaluate } = require('../src/lib/stopRules');
const { rulesOf } = require('../src/lib/rules');

const ON = { stopEnabled: 1, stopBudgetUah: 500, stopNoSalesUah: 2000, stopVisitors: 100, stopLeadWarnUsd: 50, stopLeadStopUsd: 100 };
const bundle = { status: 'test', kind: 'hypothesis', testBudgetUsd: null };
const row = (o) => ({ running: true, spend: 0, sales: 0, steps: {}, ...o });

test('за замовчуванням правила вимкнені', () => {
  assert.strictEqual(rulesOf({}).stopEnabled, 0);
  assert.strictEqual(evaluate(bundle, [row({ spend: 9999 })], rulesOf({})).stop, false);
});
test('500 грн без заявок — стоп; із заявкою — ні', () => {
  assert.strictEqual(evaluate(bundle, [row({ spend: 450 })], ON).stop, false);
  assert.strictEqual(evaluate(bundle, [row({ spend: 520 })], ON).stop, true);
  assert.strictEqual(evaluate(bundle, [row({ spend: 520, steps: { form_submit: 2 } })], ON).stop, false);
});
test('заявки є, продажів нема: стоп лише з 2 000 грн', () => {
  assert.strictEqual(evaluate(bundle, [row({ spend: 1900, steps: { form_submit: 20 } })], ON).stop, false);
  assert.strictEqual(evaluate(bundle, [row({ spend: 2100, steps: { form_submit: 20 } })], ON).stop, true);
  assert.strictEqual(evaluate(bundle, [row({ spend: 2100, steps: { form_submit: 20 }, sales: 1 })], ON).stop, false);
});
test('100 відвідувачів без заявки — стоп', () => assert.match(evaluate(bundle, [row({ spend: 50, steps: { view: 120 } })], ON).reasons[0], /відвідувачів/));
test('ціна заявки: до $50 нічого, вище $50 попередження, вище $100 стоп', () => {
  const r = (spend) => evaluate(bundle, [row({ spend, steps: { form_submit: 1 }, sales: 1 })], ON, 40);
  assert.deepStrictEqual([r(1200).stop, r(1200).warnings.length], [false, 0]);
  assert.deepStrictEqual([r(2400).stop, r(2400).warnings.length], [false, 1]);
  assert.strictEqual(r(4400).stop, true);
});
test('зупинена зв\'язка й робоча воронка не чіпаються', () => {
  assert.strictEqual(evaluate(bundle, [row({ spend: 900, running: false })], ON).stop, false);
  assert.strictEqual(evaluate({ ...bundle, kind: 'working' }, [row({ spend: 900 })], ON).stop, false);
});
