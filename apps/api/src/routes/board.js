// Карта — головний екран: люди (аватари) → їхні зв'язки → під кожним кроком коментарі (аватарів, платформи, власника)
// → нижче історія перевірок. Тут же зведення для «Аналітики» і продажі, внесені кількістю.
const express = require('express');
const { evaluateTargets } = require('../lib/targets');
const { db } = require('@ads/db');
const { NotFoundError, ValidationError } = require('@ads/errors');
const asyncHandler = require('../middleware/asyncHandler');
const { buildPlan } = require('./plan');
const { inBundle } = require('./bundles');
const { buildAdvice } = require('../lib/advice');
const { publicAvatar } = require('../lib/avatars');
const { expireStale } = require('../services/avatarRuns');
const { logAction } = require('../services/journal');
const c2 = require('../channels/content2');
const { decrypt } = require('../lib/secrets');
const { round2 } = require('../lib/money');
const { period } = require('./ads');

const router = express.Router();
const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const date = (s) => new Date(`${s}T00:00:00Z`);

/** Стовпчики таблиці зв'язки: реклама → кожен крок шляху → продаж. */
function columnsOf(lane) {
  const cols = [{ key: 'ad', type: 'ad', title: 'Реклама' }];
  lane.path.forEach((p, i) => {
    if (p.kind === 'element') cols.push({ key: p.element.key, type: p.element.type, title: p.element.name, domain: p.element.domain || null, note: p.note, steps: p.element.steps });
    else cols.push({ key: `note:${i}`, type: 'note', title: p.note || 'Крок без даних' });
  });
  cols.push({ key: 'sale', type: 'sale', title: 'Продаж' });
  return cols;
}

/** Куди покласти пораду: за ключовими словами «сайт / бот / оголошення» і тим, які стовпчики в зв'язці є. */
function columnFor(cols, hint) {
  const t = String(hint || '').toLowerCase();
  const first = (type) => cols.find((c) => c.type === type)?.key;
  if (/оголош|реклам|креатив|^ads$/.test(t)) return 'ad';
  if (/сайт|сторін|лендінг|квіз|^site$/.test(t)) return first('site') || 'ad';
  if (/бот|повідомл|^flows$/.test(t)) return first('flows') || 'ad';
  if (/оплат|продаж|ціна/.test(t)) return 'sale';
  return 'ad';
}

const mentions = (text, code) => !!code && new RegExp(`(^|[^A-Za-zА-Яа-яІіЇїЄє0-9])${String(code).replace(/[^A-Za-zА-Яа-яІіЇїЄє0-9-]/g, '')}([^A-Za-zА-Яа-яІіЇїЄє0-9]|$)`).test(text);

/** Коментарі аватарів: беремо останнє проходження кожного аватара цією зв'язкою. */
function avatarComments(runs, names, cols) {
  const out = []; const seen = new Set();
  for (const r of runs) {
    if (r.status !== 'done' || seen.has(r.audienceId)) continue;
    seen.add(r.audienceId);
    const who = names.get(r.audienceId) || {};
    const res = r.result || {};
    for (const s of res.steps || []) {
      const step = (r.steps || []).find((x) => x.n === s.n);
      if (!step) continue;
      const column = cols.some((c) => c.key === step.column) ? step.column : columnFor(cols, step.kind === 'bot' ? 'бот' : step.kind === 'pay' ? 'оплата' : step.kind);
      out.push({ id: `${r.id}:${s.n}`, who: 'avatar', column, avatarId: r.audienceId, name: who.name, photoUrl: who.photoUrl, stepTitle: step.title, text: s.thought, objection: s.objection || null, emotion: s.emotion || null, mood: s.mood, leaves: res.leftAt === s.n, date: r.finishedAt });
    }
    for (const [i, a] of (res.advice || []).entries()) out.push({ id: `${r.id}:a${i}`, who: 'avatar', advice: true, column: columnFor(cols, a.where), avatarId: r.audienceId, name: who.name, photoUrl: who.photoUrl, stepTitle: a.where, text: a.change, date: r.finishedAt });
  }
  return out;
}

async function contentSummary(project) {
  try {
    const conn = await db.connection.findFirst({ where: { projectId: project.id, channel: 'content2', secretRead: { not: null } } });
    if (!conn) return null;
    return await c2.contentSummary(conn.externalId, decrypt(conn.secretRead), conn.config?.projectId || project.content2ProjectId);
  } catch { return null; } // стара версія контент-платформи або вона недоступна: карта працює без цього
}

async function board(project, query) {
  await expireStale(project.id);
  const plan = await buildPlan(project, query);
  const [audiences, runs, comments, proposals, experiments, sales, notes, connections, content] = await Promise.all([
    db.audience.findMany({ where: { projectId: project.id }, orderBy: { createdAt: 'asc' } }),
    db.avatarRun.findMany({ where: { projectId: project.id }, orderBy: { createdAt: 'desc' }, take: 300 }),
    db.mapComment.findMany({ where: { projectId: project.id }, orderBy: { createdAt: 'asc' }, take: 1000 }),
    db.proposal.findMany({ where: { projectId: project.id, status: { not: 'rejected' } }, orderBy: [{ priority: 'asc' }, { createdAt: 'desc' }], take: 200 }),
    db.experiment.findMany({ where: { projectId: project.id }, orderBy: { createdAt: 'desc' }, take: 100 }),
    db.manualSale.findMany({ where: { projectId: project.id, soldAt: { gte: date(plan.from), lte: date(plan.to) } }, orderBy: { soldAt: 'desc' } }),
    db.creativeNote.findMany({ where: { projectId: project.id } }),
    db.connection.findMany({ where: { projectId: project.id }, select: { channel: true, name: true, status: true, config: true, lastError: true, lastSyncAt: true, secretRead: true } }),
    contentSummary(project),
  ]);
  const names = new Map(audiences.map((a) => [a.id, a]));
  const advice = buildAdvice(plan.map, { project, overview: null, connections });
  const usedProposals = new Set(); const usedAdvice = new Set(); const usedExperiments = new Set();

  const lanes = plan.lanes.map((lane) => {
    const b = lane.bundle;
    const cols = columnsOf(lane);
    const adIds = new Set(lane.ads.map((a) => a.externalId));
    const mine = runs.filter((r) => r.task === 'walk' && r.bundleId === b.id);
    const list = avatarComments(mine, names, cols);

    for (const [i, a] of advice.entries()) {
      if (!a.ad || !adIds.has(a.ad)) continue;
      usedAdvice.add(i);
      list.push({ id: `advice:${i}`, who: 'ai', kind: 'rule', column: a.kind === 'funnel' ? columnFor(cols, 'сайт') : 'ad', title: a.title, text: a.text, severity: a.severity, preliminary: !!a.preliminary, action: a.action || null });
    }
    for (const p of proposals) {
      if (!mentions(`${p.externalId.replace(/[._-]/g, ' ')} ${p.title}`, b.code)) continue;
      usedProposals.add(p.id);
      list.push({ id: `proposal:${p.id}`, proposalId: p.id, who: 'ai', kind: 'proposal', column: columnFor(cols, p.target), title: p.title, text: p.details, status: p.status, date: p.createdAt });
    }
    for (const c of comments.filter((x) => x.bundleId === b.id)) list.push({ id: c.id, commentId: c.id, who: c.author === 'ai' ? 'ai' : 'owner', kind: 'comment', column: cols.some((x) => x.key === c.column) ? c.column : 'ad', text: c.text, done: c.done, date: c.createdAt });
    for (const n of notes) {
      const ad = lane.ads.find((a) => a.note && a.note.key === n.key);
      if (ad) list.push({ id: `note:${n.id}`, who: 'owner', kind: 'note', column: 'ad', title: ad.name, text: n.text, date: n.updatedAt });
    }

    const history = experiments.filter((e) => (b.code && e.code.toUpperCase() === b.code.toUpperCase()) || (Array.isArray(e.adExtIds) && e.adExtIds.some((id) => adIds.has(id))));
    history.forEach((e) => usedExperiments.add(e.id));

    const laneSales = sales.filter((s) => s.bundleId === b.id);
    const qty = laneSales.reduce((n, s) => n + s.qty, 0); const sum = laneSales.reduce((n, s) => n + Number(s.amount), 0);
    const total = lane.metrics.sales + qty;
    const running = mine.find((r) => r.audienceId === b.audience?.id);
    return {
      bundle: b,
      metrics: { ...lane.metrics, sales: total, autoSales: lane.metrics.sales, manualSales: qty, revenue: round2(lane.metrics.revenue + sum), saleCost: total && lane.metrics.spend ? round2(lane.metrics.spend / total) : null },
      targets: evaluateTargets(b.targets, { spend: lane.metrics.spend, linkClicks: lane.metrics.linkClicks, sales: total, revenue: round2(lane.metrics.revenue + sum) }),
      columns: cols,
      ads: lane.ads, creatives: lane.creatives,
      comments: list,
      walk: { running: mine.some((r) => r.status === 'running'), error: running?.status === 'error' ? running.error : null, warnings: running?.warnings || [], stories: [...new Map(mine.filter((r) => r.status === 'done').reverse().map((r) => [r.audienceId, { avatarId: r.audienceId, name: names.get(r.audienceId)?.name, story: r.result?.story, wouldPay: r.result?.wouldPay, leftAt: r.result?.leftAt ? (r.steps.find((s) => s.n === r.result.leftAt)?.title || null) : null, date: r.finishedAt }])).values()] },
      history: history.map((e) => ({ id: e.id, code: e.code, title: e.title, status: e.status, hypothesis: e.hypothesis, changed: e.changed, creative: e.creative, audience: e.audience, from: day(e.dateFrom), to: day(e.dateTo), budgetUah: e.budgetUah === null ? null : Number(e.budgetUah), result: e.result, conclusion: e.conclusion })),
      sales: laneSales.map((s) => ({ id: s.id, qty: s.qty, amount: Number(s.amount), note: s.note, soldAt: day(s.soldAt) })),
    };
  });

  // Те, що не стосується конкретної зв'язки.
  const general = [
    ...advice.map((a, i) => ({ a, i })).filter(({ i }) => !usedAdvice.has(i)).map(({ a, i }) => ({ id: `advice:${i}`, who: 'ai', kind: 'rule', title: a.title, text: a.text, severity: a.severity, preliminary: !!a.preliminary, action: a.action || null })),
    ...proposals.filter((p) => !usedProposals.has(p.id) && p.status !== 'done').map((p) => ({ id: `proposal:${p.id}`, proposalId: p.id, who: 'ai', kind: 'proposal', target: p.target, title: p.title, text: p.details, status: p.status, date: p.createdAt })),
    ...comments.filter((c) => !c.bundleId).map((c) => ({ id: c.id, commentId: c.id, who: c.author === 'ai' ? 'ai' : 'owner', kind: 'comment', text: c.text, done: c.done, date: c.createdAt })),
  ];

  const avatars = audiences.map((a) => ({
    ...publicAvatar(a),
    working: runs.filter((r) => r.audienceId === a.id && r.status === 'running').map((r) => r.task),
    lastError: (() => { const r = runs.find((x) => x.audienceId === a.id && x.task !== 'walk'); return r?.status === 'error' ? r.error : null; })(),
    content: content ? (content.personas?.[a.content2PersonaId] || { cold: 0, warm: 0, hot: 0, other: 0 }) : null,
  }));

  return {
    from: plan.from, to: plan.to, target: plan.target, metaConnected: plan.metaConnected, contentConnected: plan.contentConnected, contentError: plan.contentError,
    limits: { dailyLimitUsd: Number(project.dailyLimitUsd), usdRate: Number(project.usdRate), dryRun: project.dryRun, autonomyLevel: project.autonomyLevel },
    content: content ? { days: content.days, noPersona: content.noPersona } : null,
    avatars, lanes, general,
  };
}

router.get('/board', asyncHandler(async (req, res) => {
  res.json({ ok: true, data: await board(req.project, req.query) });
}));

// ── Коментарі власника ──
async function ownBundle(req, id) {
  const b = await db.bundle.findFirst({ where: { id: String(id), projectId: req.project.id } });
  if (!b) throw new NotFoundError('Bundle', id);
  return b;
}

router.post('/comments', asyncHandler(async (req, res) => {
  const text = String(req.body?.text || '').trim().slice(0, 4000);
  if (!text) throw new ValidationError('Напишіть коментар');
  const bundleId = req.body?.bundleId ? (await ownBundle(req, req.body.bundleId)).id : null;
  const column = String(req.body?.column || 'general').slice(0, 120);
  const c = await db.mapComment.create({ data: { projectId: req.project.id, bundleId, column, text, author: 'owner' } });
  res.status(201).json({ ok: true, data: c });
}));

async function ownComment(req) {
  const c = await db.mapComment.findFirst({ where: { id: req.params.id, projectId: req.project.id } });
  if (!c) throw new NotFoundError('Comment', req.params.id);
  return c;
}

router.patch('/comments/:id', asyncHandler(async (req, res) => {
  const c = await ownComment(req);
  const data = {};
  if (req.body?.done !== undefined) data.done = !!req.body.done;
  if (req.body?.text !== undefined) { const t = String(req.body.text).trim().slice(0, 4000); if (!t) throw new ValidationError('Коментар порожній'); data.text = t; }
  res.json({ ok: true, data: await db.mapComment.update({ where: { id: c.id }, data }) });
}));

router.delete('/comments/:id', asyncHandler(async (req, res) => {
  const c = await ownComment(req);
  await db.mapComment.delete({ where: { id: c.id } });
  res.json({ ok: true, data: { deleted: true } });
}));

// ── Аналітика ──
router.get('/analytics', asyncHandler(async (req, res) => {
  const p = period(req.query);
  const plan = await buildPlan(req.project, req.query);
  const adIds = [...new Set(plan.lanes.flatMap((l) => l.ads.map((a) => a.externalId)))];
  const [rows, sales] = await Promise.all([
    db.insightDaily.findMany({ where: { date: { gte: date(p.from), lte: date(p.to) }, ad: { projectId: req.project.id, externalId: { in: adIds } } }, select: { date: true, spend: true, currency: true, linkClicks: true, impressions: true, actions: true, ad: { select: { externalId: true } } } }),
    db.manualSale.findMany({ where: { projectId: req.project.id, soldAt: { gte: date(p.from), lte: date(p.to) } }, orderBy: [{ soldAt: 'desc' }, { createdAt: 'desc' }] }),
  ]);
  const rate = Number(req.project.usdRate) || 42;
  const days = [];
  for (let t = date(p.from).getTime(); t <= date(p.to).getTime() && days.length < 400; t += 86400000) days.push(new Date(t).toISOString().slice(0, 10));

  const bundles = plan.lanes.map((l) => {
    const ids = new Set(l.ads.map((a) => a.externalId));
    const byDay = new Map(days.map((d) => [d, { date: d, spend: 0, clicks: 0, sales: 0 }]));
    for (const r of rows) {
      const slot = ids.has(r.ad.externalId) && byDay.get(day(r.date));
      if (slot) { slot.spend += Number(r.spend) * (r.currency === 'USD' ? rate : 1); slot.clicks += r.linkClicks; }
    }
    // «Meta бачить / хаб бачить»: переглядів сторінки за даними Meta (landing_page_view) і за подіями на сайті; різниця = втрачені після кліку.
    let metaViews = 0; for (const r of rows) if (ids.has(r.ad.externalId)) metaViews += Number(r.actions?.landingViews || 0);
    const siteEl = l.path.find((x) => x.kind === 'element' && x.element.type === 'site'); const viewStep = siteEl && siteEl.element.steps.find((s) => s.key === 'view');
    const hubViews = viewStep ? viewStep.people : null;
    const mine = sales.filter((s) => s.bundleId === l.bundle.id);
    for (const s of mine) { const slot = byDay.get(day(s.soldAt)); if (slot) slot.sales += s.qty; }
    const qty = mine.reduce((n, s) => n + s.qty, 0); const sum = mine.reduce((n, s) => n + Number(s.amount), 0);
    const m = l.metrics; const total = m.sales + qty;
    // Воронка: покази → переходи → кожен крок шляху → продажі. Відсоток — від попереднього кроку з даними.
    const funnel = [{ title: 'Покази', people: m.hasAds ? m.impressions : null }, { title: 'Переходи', people: m.hasAds ? m.linkClicks : null }];
    for (const step of l.path.filter((x) => x.kind === 'element')) for (const s of [...step.element.steps].filter((s) => s.branch !== 'side').sort((a, b) => a.order - b.order)) funnel.push({ title: `${step.element.name}: ${s.title}`, people: s.people });
    funnel.push({ title: 'Продажі', people: m.hasAds || qty ? total : null });
    let prev = null;
    for (const f of funnel) { f.fromPrev = prev && f.people !== null ? Math.round((f.people / prev) * 1000) / 10 : null; if (f.people) prev = f.people; }
    return {
      id: l.bundle.id, name: l.bundle.name, code: l.bundle.code, status: l.bundle.status, avatar: l.bundle.audience?.name || null,
      spend: m.spend, impressions: m.impressions, linkClicks: m.linkClicks, ctr: m.impressions ? Math.round((m.linkClicks / m.impressions) * 10000) / 100 : null,
      cpc: m.linkClicks ? round2(m.spend / m.linkClicks) : null, sales: total, manualSales: qty, revenue: round2(m.revenue + sum),
      saleCost: total && m.spend ? round2(m.spend / total) : null, funnel,
      views: { meta: m.hasAds ? metaViews : null, hub: hubViews, clicks: m.linkClicks, hubOfClicks: hubViews !== null && m.linkClicks ? Math.round((hubViews / m.linkClicks) * 1000) / 10 : null, metaOfClicks: metaViews && m.linkClicks ? Math.round((metaViews / m.linkClicks) * 1000) / 10 : null },
      daily: [...byDay.values()].map((d) => ({ ...d, spend: round2(d.spend) })),
    };
  });
  res.json({ ok: true, data: {
    from: p.from, to: p.to, target: plan.target, bundles,
    sales: sales.map((s) => ({ id: s.id, bundleId: s.bundleId, qty: s.qty, amount: Number(s.amount), note: s.note, soldAt: day(s.soldAt) })),
  } });
}));

router.post('/analytics/sales', asyncHandler(async (req, res) => {
  const b = await ownBundle(req, req.body?.bundleId);
  const qty = Number(req.body?.qty);
  if (!Number.isInteger(qty) || qty < 1 || qty > 10000) throw new ValidationError('Кількість продажів — ціле число від 1');
  const amount = req.body?.amount === '' || req.body?.amount === undefined || req.body?.amount === null ? 0 : Number(req.body.amount);
  if (!(amount >= 0 && amount < 1e10)) throw new ValidationError('Сума — число від 0');
  const soldAt = String(req.body?.soldAt || new Date().toISOString().slice(0, 10));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(soldAt) || Number.isNaN(date(soldAt).getTime())) throw new ValidationError('Дата у форматі РРРР-ММ-ДД');
  const s = await db.manualSale.create({ data: { projectId: req.project.id, bundleId: b.id, qty, amount, soldAt: date(soldAt), note: String(req.body?.note || '').trim().slice(0, 500) || null } });
  await logAction(req.project.id, req.actor, 'sales_added', { target: b.name, after: { qty, amount, soldAt } });
  res.status(201).json({ ok: true, data: { id: s.id } });
}));

router.delete('/analytics/sales/:id', asyncHandler(async (req, res) => {
  const s = await db.manualSale.findFirst({ where: { id: req.params.id, projectId: req.project.id } });
  if (!s) throw new NotFoundError('Sale', req.params.id);
  await db.manualSale.delete({ where: { id: s.id } });
  await logAction(req.project.id, req.actor, 'sales_removed', { before: { qty: s.qty, amount: Number(s.amount) } });
  res.json({ ok: true, data: { deleted: true } });
}));

module.exports = router;
