// Стоп-правила зв'язок (рішення власника 29.12.2026, пороги зі «Стратегії маркетингу FINEKO», розділ 7).
// (пороги власника 29.12.2026: 500 грн без заявок; 2 000 грн без продажів; заявка дорожча $50 — попередження, $100 — стоп; 100 відвідувачів без заявки)
// Щодо зв'язки-гіпотези зі статусом «тест», в якої зараз крутиться хоч одне оголошення:
//  1) витрачено поріг без жодної заявки;
//  2) набралось стільки справжніх відвідувачів, а заявок нема;
//  3) заявки є, а витрачено поріг без жодного продажу;
//  4) ціна заявки: дорожче $50 — лише попередження, дорожче $100 — стоп.
// За замовчуванням правила ВИМКНЕНІ (rules.stopEnabled = 0). Коли ввімкнені: завжди сигнал власнику й запис у журнал;
// оголошення ставимо на паузу лише якщо рівень самостійності проєкту ≥ 2 (через services/actions.js: усі запобіжники там).
const fs = require('node:fs');
const { execFile } = require('node:child_process');
const { db } = require('@ads/db');
const logger = require('@ads/logger');
const { rulesOf } = require('./rules');
const { logAction } = require('../services/journal');

// Ключі кроків, що вважаються заявкою (сайт, квіз, боти).
const LEAD_KEYS = new Set(['form_submit', 'tg_click', 'quiz_result', 'booking', 'Відповів на питання', 'Попросив запис на розмову', 'Гарячий лід передано власнику', 'Гарячий лід передано експерту', 'Діалог завершено', 'Побачив пропозицію демо']);
const sumSteps = (rows, pred) => rows.reduce((s, a) => s + Object.entries(a.steps || {}).filter(([k]) => pred(k)).reduce((x, [, n]) => x + n, 0), 0);

/** Чиста оцінка: { stop, reasons[], warnings[] }. rows — оголошення зв'язки (з adRows), rules — rulesOf(project). */
function evaluate(bundle, rows, rules, usdRate = 42) {
  if (!rules.stopEnabled) return { stop: false, reasons: [], warnings: [], off: true };
  if (bundle.kind === 'working' || bundle.status !== 'test') return { stop: false, reasons: [], warnings: [] };
  if (!rows.some((a) => a.running)) return { stop: false, reasons: [], warnings: [] };
  const spend = rows.reduce((s, a) => s + a.spend, 0);
  const leads = sumSteps(rows, (k) => LEAD_KEYS.has(k));
  const sales = rows.reduce((s, a) => s + (a.sales || 0), 0);
  const views = sumSteps(rows, (k) => k === 'view');
  const budget = Number(bundle.testBudgetUsd) > 0 ? Math.min(Number(bundle.testBudgetUsd) * usdRate, rules.stopBudgetUah || Infinity) : rules.stopBudgetUah;
  const reasons = []; const warnings = [];
  if (budget > 0 && spend >= budget && !leads && !sales) reasons.push(`${Math.round(spend)} грн витрачено без жодної заявки (поріг ${Math.round(budget)} грн)`);
  if (views >= rules.stopVisitors && !leads && !sales) reasons.push(`${views} відвідувачів, заявок 0`);
  if (rules.stopNoSalesUah > 0 && leads && !sales && spend >= rules.stopNoSalesUah) reasons.push(`${Math.round(spend)} грн витрачено без жодного продажу (поріг ${rules.stopNoSalesUah} грн)`);
  if (leads) {
    const costUsd = spend / leads / usdRate;
    if (rules.stopLeadStopUsd > 0 && costUsd > rules.stopLeadStopUsd) reasons.push(`ціна заявки $${Math.round(costUsd)} вища за $${rules.stopLeadStopUsd}`);
    else if (rules.stopLeadWarnUsd > 0 && costUsd > rules.stopLeadWarnUsd) warnings.push(`ціна заявки $${Math.round(costUsd)} вища за $${rules.stopLeadWarnUsd} (попередження, без зупинки)`);
  }
  return { stop: reasons.length > 0, reasons, warnings, spend, leads, sales, views };
}

async function notify(text) {
  const script = process.env.REPORT_NOTIFY_SCRIPT || '/root/notify-owner.sh';
  if (!fs.existsSync(script)) throw new Error('Нема скрипта сповіщень');
  await new Promise((ok, no) => execFile('bash', [script, text], { timeout: 30000 }, (e, so, se) => (e ? no(new Error(String(se || e.message).slice(0, 200))) : ok(so))));
}

/** Перевірка всіх зв'язок проєкту після синхронізації. Кабінет Meta чіпає лише через actions.perform і лише за рівня самостійності ≥ 2. */
async function checkProject(projectId) {
  const project = await db.project.findUnique({ where: { id: projectId } });
  const rules = rulesOf(project);
  if (!rules.stopEnabled) return { enabled: false };
  const { adRows, period } = require('../routes/ads');
  const { adInBundle } = require('../routes/bundles');
  const actions = require('../services/actions');
  const today = new Date().toISOString().slice(0, 10);
  const all = await adRows(project, period({ from: '2000-01-01', to: today }), {});
  const bundles = await db.bundle.findMany({ where: { projectId, status: 'test' } });
  const out = { enabled: true, triggered: [] };
  for (const b of bundles) {
    const rows = all.filter((a) => adInBundle(a, b));
    const v = evaluate(b, rows, rules, Number(project.usdRate) || 42);
    if (!v.stop && v.warnings.length) {
      const warned = await db.actionLog.findFirst({ where: { projectId, kind: 'stop_warn', target: b.code, createdAt: { gte: new Date(Date.now() - 24 * 3600 * 1000) } } });
      if (!warned) {
        await logAction(projectId, 'rule:stop', 'stop_warn', { target: b.code, after: { warnings: v.warnings }, reason: v.warnings.join('; ') });
        try { await notify(`⚠️ Зв'язка ${b.code} «${b.name}»: ${v.warnings.join('; ')}.`); } catch (e) { logger.warn(`[stop] попередження не надіслано: ${e.message}`); }
        out.triggered.push({ code: b.code, warnings: v.warnings });
      }
    }
    if (!v.stop) continue;
    const key = `${b.code}:${v.reasons.join('|')}`;
    const seen = await db.actionLog.findFirst({ where: { projectId, kind: 'stop_rule', target: b.code, createdAt: { gte: new Date(Date.now() - 24 * 3600 * 1000) } } });
    if (seen) continue; // сигнал раз на добу на зв'язку
    const running = rows.filter((a) => a.running);
    const paused = [];
    if (project.autonomyLevel >= 2) for (const a of running) { const r = await actions.perform(project, { kind: 'pause_ad', adId: a.id, reason: `Стоп-правило: ${v.reasons.join('; ')}` }, { actor: 'rule:stop' }); if (r.status === 'done') paused.push(a.name); }
    await logAction(projectId, 'rule:stop', 'stop_rule', { target: b.code, after: { reasons: v.reasons, paused, running: running.length }, reason: key });
    const text = `⛔ Зв'язка ${b.code} «${b.name}»: ${v.reasons.join('; ')}.\n${paused.length ? `Поставлено на паузу оголошень: ${paused.length}.` : `Оголошень у роботі: ${running.length}. Автопаузу не виконано (рівень самостійності ${project.autonomyLevel}, потрібен 2): вимкніть вручну, якщо згодні.`}`;
    try { await notify(text); } catch (e) { logger.warn(`[stop] сигнал не надіслано: ${e.message}`); }
    out.triggered.push({ code: b.code, reasons: v.reasons, paused: paused.length });
  }
  return out;
}

module.exports = { evaluate, checkProject, LEAD_KEYS };
