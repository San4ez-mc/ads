// Стоп-правила зв'язок: вимкнені за замовчуванням; бюджет, відвідувачі, ціна заявки; кабінет не чіпається чистою оцінкою.
const test = require('node:test');
const assert = require('node:assert');
const { evaluate } = require('../src/lib/stopRules');
const { rulesOf } = require('../src/lib/rules');

const ON = { stopEnabled: 1, stopBudgetUah: 300, stopVisitors: 100, stopLeadCostUah: 600 };
const bundle = { status: 'test', kind: 'hypothesis', testBudgetUsd: null };
const row = (o) => ({ running: true, spend: 0, sales: 0, steps: {}, ...o });

test('за замовчуванням правила вимкнені', () => {
  assert.strictEqual(rulesOf({}).stopEnabled, 0);
  assert.strictEqual(evaluate(bundle, [row({ spend: 9999 })], rulesOf({})).stop, false);
});
test('бюджет тесту з\'їдено без заявок — стоп; із заявкою — ні', () => {
  assert.strictEqual(evaluate(bundle, [row({ spend: 350 })], ON).stop, true);
  assert.strictEqual(evaluate(bundle, [row({ spend: 350, steps: { form_submit: 2 } })], ON).stop, false);
});
test('100 відвідувачів без заявки — стоп', () => assert.match(evaluate(bundle, [row({ spend: 50, steps: { view: 120 } })], ON).reasons[0], /відвідувачів/));
test('дорога заявка — стоп; зупинена зв\'язка й робоча воронка не чіпаються', () => {
  assert.strictEqual(evaluate(bundle, [row({ spend: 900, steps: { form_submit: 1 } })], ON).stop, true);
  assert.strictEqual(evaluate(bundle, [row({ spend: 900, running: false })], ON).stop, false);
  assert.strictEqual(evaluate({ ...bundle, kind: 'working' }, [row({ spend: 900 })], ON).stop, false);
});
