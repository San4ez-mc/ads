// Щоденний звіт власнику: які гіпотези тестували сьогодні (ціль → результат → досягли чи ні) і які тестуємо завтра.
// Будується з наших даних (зв'язки, цілі, витрати за день). Надсилається в Telegram через воронку Flows
// `ads-daily-report` (REPORT_WEBHOOK_URL), а якщо воронки ще нема — через /root/notify-owner.sh на сервері.
const fs = require('node:fs');
const { execFile } = require('node:child_process');
const { db } = require('@ads/db');
const logger = require('@ads/logger');
const { adRows, period } = require('../routes/ads');
const { adInBundle } = require('../routes/bundles');
const { evaluateTargets } = require('../lib/targets');
const { round2 } = require('../lib/money');
const { localDate } = require('../lib/days');
const { logAction } = require('./journal');

const addDays = (s, n) => new Date(new Date(`${s}T00:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);
const sumRows = (ads) => {
  const t = { spend: 0, linkClicks: 0, sales: 0, revenue: 0, impressions: 0 };
  for (const a of ads) { t.spend += a.spend; t.linkClicks += a.linkClicks; t.sales += a.sales; t.revenue += a.revenue; t.impressions += a.impressions; }
  return t;
};
const uah = (n) => `${Math.round(n * 100) / 100} ₴`;
const STATE_WORD = { ok: 'досягли', behind: 'не досягли', none: 'рано судити' };

/** Підсумок за ціллю: усі цілі досягнуто — «досягли», хоч одна гірша — «не досягли», даних нема — «рано судити». */
function goalState(targets, totals) {
  if (!targets.length) return { state: 'none', note: 'ціль не задано' };
  if (totals.linkClicks < 100 && !totals.sales) return { state: 'none', note: 'менше 100 переходів, рано судити' };
  const states = targets.map((t) => t.state);
  if (states.includes('behind')) return { state: 'behind', note: '' };
  if (states.every((s) => s === 'ok')) return { state: 'ok', note: '' };
  return { state: 'none', note: 'ще нема даних' };
}

async function buildReport(project, date = localDate(new Date(), project.timezone)) {
  const today = period({ from: date, to: date });
  const all = period({ from: '2000-01-01', to: date });
  const [todayRows, allRows, bundles] = await Promise.all([
    adRows(project, today, {}), adRows(project, all, {}),
    db.bundle.findMany({ where: { projectId: project.id, status: { not: 'archived' } }, orderBy: { createdAt: 'asc' } }),
  ]);
  const tomorrow = addDays(date, 1);
  const out = { project: project.name, date, tomorrow, hypothesesToday: [], hypothesesPlanned: [], working: [], paused: [], totals: sumRows(todayRows) };
  out.totals = { spend: round2(out.totals.spend), sales: out.totals.sales, revenue: round2(out.totals.revenue), linkClicks: out.totals.linkClicks };

  for (const b of bundles) {
    const tAds = todayRows.filter((a) => adInBundle(a, b));
    const aAds = allRows.filter((a) => adInBundle(a, b));
    const td = sumRows(tAds); const total = sumRows(aAds);
    const planned = b.plannedAt ? b.plannedAt.toISOString().slice(0, 10) : null;
    const targets = evaluateTargets(b.targets, total);
    const goalLine = [b.hypothesis, targets.length ? `Цифри: ${targets.map((t) => `${t.label.toLowerCase()} ${t.better === 'low' ? 'не більше' : 'не менше'} ${t.value}${t.unit ? ` ${t.unit}` : ''}`).join('; ')}` : 'Ціль у цифрах не задано'].filter(Boolean).join('. ');
    const base = { code: b.code, name: b.name, product: b.product, goal: goalLine };

    if (b.kind === 'working') {
      if (td.spend > 0 || ['works', 'scale'].includes(b.status)) out.working.push({ ...base, line: `сьогодні витрачено ${uah(td.spend)}, переходів ${td.linkClicks}, продажів ${td.sales}${total.sales ? `; усього продажів ${total.sales}, ціна продажу ${uah(total.spend / total.sales)}` : ''}` });
      continue;
    }
    if (b.status === 'draft' && planned === tomorrow) { out.hypothesesPlanned.push({ ...base, startNote: 'старт завтра' }); continue; }
    if (b.status === 'draft' && planned && planned <= date && td.spend === 0) { out.hypothesesPlanned.push({ ...base, startNote: 'мала стартувати, ще не запущена' }); continue; }
    // Лише ті, що справді витрачали сьогодні: зупинені зв'язки зі старим статусом «тест» (Q1, E1…) не засмічують звіт.
    if (b.status === 'test' && td.spend === 0) { out.paused.push(`${b.code || b.name}`); continue; }
    if (td.spend > 0) {
      const g = goalState(targets, total);
      const results = `сьогодні: витрачено ${uah(td.spend)}, переходів ${td.linkClicks}, продажів ${td.sales}; усього: витрачено ${uah(total.spend)}, переходів ${total.linkClicks}, продажів ${total.sales}${targets.length ? `. По цілях: ${targets.map((t) => `${t.label.toLowerCase()} ${t.current ?? 'нема даних'}${t.unit ? ` ${t.unit}` : ''} із ${t.value} (${STATE_WORD[t.state] || t.state})`).join('; ')}` : ''}`;
      const stopRule = b.stopRule?.text ? ` Правило зупинки: ${b.stopRule.text}` : '';
      out.hypothesesToday.push({ ...base, results, status: g.state, verdictLine: `${STATE_WORD[g.state]}${g.note ? ` (${g.note})` : ''}.${stopRule}` });
      if (b.status === 'test') out.hypothesesPlanned.push({ ...base, startNote: 'продовжуємо тест' });
    }
  }
  return out;
}

function formatText(r) {
  const L = [`Звіт по рекламі, ${r.date}${r.project ? ` (${r.project})` : ''}`, ''];
  L.push('ТЕСТУВАЛИ СЬОГОДНІ');
  if (!r.hypothesesToday.length) L.push('Жодної гіпотези не крутилось: реклама на паузі.');
  r.hypothesesToday.forEach((h, i) => { L.push(`${i + 1}. ${h.code ? `${h.code} · ` : ''}${h.name}`, `Ціль: ${h.goal}`, `Результат: ${h.results}`, `Підсумок: ${h.verdictLine}`, ''); });
  L.push('ТЕСТУЄМО ЗАВТРА');
  if (!r.hypothesesPlanned.length) L.push('Нових гіпотез на завтра не заплановано.');
  r.hypothesesPlanned.forEach((h, i) => { L.push(`${i + 1}. ${h.code ? `${h.code} · ` : ''}${h.name} (${h.startNote})`, `Ціль: ${h.goal}`, ''); });
  if (r.working.length) { L.push('РОБОЧІ ВОРОНКИ'); r.working.forEach((w) => L.push(`${w.code ? `${w.code} · ` : ''}${w.name}: ${w.line}`)); L.push(''); }
  if (r.paused && r.paused.length) { L.push(`НА ПАУЗІ (сьогодні без витрат): ${r.paused.join(', ')}`); L.push(''); }
  L.push(`РАЗОМ ЗА ДЕНЬ: витрачено ${uah(r.totals.spend)}, переходів ${r.totals.linkClicks}, продажів ${r.totals.sales}.`);
  return L.join('\n').slice(0, 3900);
}

/** Надіслати: спершу воронка Flows (структура звіту живе там), інакше службовий скрипт на сервері. */
async function sendReport(r) {
  const url = process.env.REPORT_WEBHOOK_URL;
  if (url) {
    // Воронка Flows приймає ключ у тілі (заголовки двигун не віддає) і завжди відповідає ok: успіх видно по приходу звіту.
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: process.env.REPORT_WEBHOOK_KEY || '', ...r, whenLabel: 'вечір', note: '', totals: { ...r.totals, currency: 'грн' } }) });
    if (!res.ok) throw new Error(`Воронка звіту відповіла ${res.status}`);
    return 'flows';
  }
  const script = process.env.REPORT_NOTIFY_SCRIPT || '/root/notify-owner.sh';
  if (!fs.existsSync(script)) throw new Error('Нема ні REPORT_WEBHOOK_URL, ні скрипта сповіщень');
  await new Promise((resolve, reject) => execFile('bash', [script, formatText(r)], { timeout: 30000 }, (e, so, se) => (e ? reject(new Error(String(se || e.message).slice(0, 200))) : resolve(so))));
  return 'script';
}

/** Раз на добу о 21:00 за київським часом (хвилини 0–4), по кожному проєкту, у якого є зв'язки. */
async function tick() {
  try {
    const now = new Date();
    const hm = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Kyiv', hour: '2-digit', minute: '2-digit', hour12: false }).format(now);
    const [h, m] = hm.split(':').map(Number);
    if (h !== Number(process.env.REPORT_HOUR || 21) || m > 4) return;
    const projects = await db.project.findMany({ where: { bundles: { some: { status: { not: 'archived' } } } } });
    for (const p of projects) {
      const date = localDate(now, p.timezone);
      const done = await db.actionLog.findFirst({ where: { projectId: p.id, kind: 'daily_report', target: date, status: 'done' } });
      if (done) continue;
      try {
        const r = await buildReport(p, date);
        // Порожній звіт (нічого не крутилось, нічого не заплановано) не шлемо: так KIRO без реклами не засмічує Telegram.
        if (!r.hypothesesToday.length && !r.hypothesesPlanned.length && !r.working.length && !r.totals.spend) continue;
        const via = await sendReport(r);
        await logAction(p.id, 'system', 'daily_report', { target: date, after: { via, hypotheses: r.hypothesesToday.length, planned: r.hypothesesPlanned.length } });
      } catch (e) { await logAction(p.id, 'system', 'daily_report', { target: date, reason: String(e.message).slice(0, 300), status: 'failed' }); logger.warn(`[report] ${e.message}`); }
    }
  } catch (e) { logger.warn(`[report] tick: ${e.message}`); }
}

function startScheduler() {
  if (process.env.REPORT_ENABLED !== '1') return;
  setInterval(tick, 60 * 1000).unref();
  logger.info('Щоденний звіт увімкнено');
}

module.exports = { buildReport, formatText, sendReport, startScheduler };
