// Дані для карти: креативи (кампанія → група → оголошення) + елементи шляху з кроками й кількістю людей у розрізі оголошень.
// Розкладку малює сторінка; тут лише цифри. Один запит на все (жодних запитів у циклі).
const express = require('express');
const { Prisma } = require('@prisma/client');
const { db } = require('@ads/db');
const asyncHandler = require('../middleware/asyncHandler');
const { adRows, period } = require('./ads');
const { verdict, LABEL } = require('../lib/verdict');
const { round2 } = require('../lib/money');
const { saleSteps } = require('../lib/sales');
const { adInBundle } = require('./bundles');
const meta = require('../channels/meta');
const { decrypt, scrub } = require('../lib/secrets');
const { analyze } = require('../lib/analyze');
const { rulesOf } = require('../lib/rules');
const { eventRange } = require('../lib/days');
const { library } = require('../services/library');
const { contentCreatives } = require('../services/launch');
const { makeMatcher } = require('../lib/creativeMatch');
const { withPain } = require('../lib/pains');

const router = express.Router();
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return null; } };

/** Дані карти як функція: їх же читають рекомендації й звіти. */
async function buildMapData(project, p, { all = false, bundleId = null } = {}) {
  const target = project.targetSaleCost === null ? null : Number(project.targetSaleCost);
  const rules = rulesOf(project);
  const when = eventRange(p.from, p.to, project.timezone);
  const bundle = bundleId ? await db.bundle.findFirst({ where: { id: String(bundleId), projectId: project.id } }) : null;
  const [allRows, allElements, counts] = await Promise.all([
    adRows(project, p, { onlyActive: !all }),
    db.element.findMany({ where: { projectId: project.id }, include: { steps: true }, orderBy: { createdAt: 'asc' } }),
    // Унікальні люди на кроці в розрізі оголошення; без person_key — рахуємо подію як окрему людину.
    db.$queryRaw(Prisma.sql`
      SELECT element_type AS "type", element_ref AS "ref", step_key AS "step", ad_ext_id AS "ad",
             count(DISTINCT coalesce(person_key, source_id))::int AS "people", coalesce(sum(amount), 0)::float AS "amount"
      FROM step_events
      WHERE project_id = ${project.id} AND is_test = false AND is_bot = false AND ts >= ${when.gte} AND ts < ${when.lt}
      GROUP BY 1, 2, 3, 4`),
  ]);

  const sale = await saleSteps(project.id);
  // Сума за замовчуванням для продажів без суми (етап бота «Оплатив»).
  for (const c of counts) if (sale.has(c.type, c.ref, c.step)) c.amount = sale.amountOf(c.type, c.ref, c.step, c.people, c.amount);
  const rows = bundle ? allRows.filter((a) => adInBundle(a, bundle)) : allRows;
  const pathKeys = bundle && Array.isArray(bundle.path) ? bundle.path.map((x) => x.key).filter(Boolean) : [];
  const elements = pathKeys.length ? allElements.filter((e) => pathKeys.includes(`${e.type}:${e.ref}`)) : allElements;
  const byStep = new Map();
  const adsInElement = new Map();
  for (const c of counts) {
    const ek = `${c.type}:${c.ref}`; const k = `${ek}|${c.step}`;
    const cur = byStep.get(k) || { total: 0, unknown: 0, amount: 0, byAd: {}, amountByAd: {} };
    cur.total += c.people; cur.amount += c.amount;
    if (c.ad) { cur.byAd[c.ad] = (cur.byAd[c.ad] || 0) + c.people; cur.amountByAd[c.ad] = (cur.amountByAd[c.ad] || 0) + c.amount; if (!adsInElement.has(c.ad)) adsInElement.set(c.ad, new Map()); const m = adsInElement.get(c.ad); m.set(ek, (m.get(ek) || 0) + c.people); } else cur.unknown += c.people;
    byStep.set(k, cur);
  }

  const els = elements.map((e) => {
    const key = `${e.type}:${e.ref}`;
    return {
      key, type: e.type, name: e.name, domain: e.config?.domain || null,
      steps: e.steps.sort((a, b) => a.order - b.order || String(a.branch || '').localeCompare(String(b.branch || ''))).map((s) => {
        const c = byStep.get(`${key}|${s.key}`) || { total: 0, unknown: 0, amount: 0, byAd: {}, amountByAd: {} };
        return { key: s.key, title: s.title, order: s.order, branch: s.branch, isSale: s.isSale, leadsTo: s.leadsTo, total: c.total, unknown: c.unknown, amount: round2(c.amount), byAd: c.byAd, amountByAd: c.amountByAd };
      }),
    };
  });

  // Куди веде оголошення: 1) туди, де є його події; 2) за адресою посилання (домен сайту); 3) невідомо.
  const byDomain = new Map(els.filter((e) => e.domain).map((e) => [String(e.domain).replace(/^www\./, ''), e.key]));
  const entryOf = (a) => {
    const seen = adsInElement.get(a.externalId);
    if (seen && seen.size) return [...seen.entries()].sort((x, y) => y[1] - x[1])[0][0];
    return byDomain.get(host(a.creative.linkUrl)) || null;
  };

  // Коментарі біля креативів: за креативом контент-платформи (зокрема створеним через «Запуск») або за самим оголошенням.
  const [noteRows, launches] = await Promise.all([db.creativeNote.findMany({ where: { projectId: project.id } }), db.launch.findMany({ where: { projectId: project.id }, select: { ids: true } })]);
  const notes = new Map(noteRows.map((n) => [n.key, n.text]));
  const launched = new Map(launches.flatMap((l) => Object.entries(l.ids?.items || {}).filter(([, i]) => i.ad).map(([creativeId, i]) => [i.ad, creativeId])));
  const noteOf = (a) => { const key = launched.get(a.externalId) || a.creativeKey; return { key, text: notes.get(key) || notes.get(`ad:${a.externalId}`) || '' }; };

  // Картинка й тексти з контент-платформи (звідти все й іде в Meta): посилання постійні. Нема пари або платформа
  // не відповіла — лишається те, що прийшло з кабінету.
  let match = () => null;
  try { match = makeMatcher((await contentCreatives(project)).creatives, launched); } catch { /* без контент-платформи */ }
  const creativeOf = (a) => {
    const m = match({ externalId: a.externalId, creativeKey: a.creativeKey, body: a.creative.body, title: a.creative.title });
    if (!m) return { ...a.creative, source: 'cabinet' };
    const { c, t } = m; const img = c.mediaType === 'image' && c.mediaUrl;
    return {
      ...a.creative,
      imageUrl: img || a.creative.imageUrl, videoUrl: c.mediaType === 'video' ? c.mediaUrl : null,
      title: a.creative.title || t?.headline || null, body: a.creative.body || t?.primary || null, cta: a.creative.cta || t?.cta || null,
      content2: { id: c.id, number: c.number }, persona: withPain(c).pain?.persona || null, source: 'content2',
    };
  };

  const camps = new Map();
  for (const a of rows) {
    if (!camps.has(a.campaign.id)) camps.set(a.campaign.id, { id: a.campaign.id, name: a.campaign.name, spend: 0, sales: 0, revenue: 0, adSets: new Map() });
    const c = camps.get(a.campaign.id);
    if (!c.adSets.has(a.adSet.id)) c.adSets.set(a.adSet.id, { ...a.adSet, ads: [] });
    const v = verdict({ spend: a.spend, sales: a.sales, target, rules });
    c.adSets.get(a.adSet.id).ads.push({ id: a.id, adSetId: a.adSet.id, adSetName: a.adSet.name, adSetBudget: a.adSet.dailyBudget, audience: a.adSet.audience, placements: a.adSet.placements, externalId: a.externalId, bundleIds: a.bundleIds || [], name: a.name, effectiveStatus: a.effectiveStatus, running: a.running, creative: creativeOf(a), spend: a.spend, impressions: a.impressions, linkClicks: a.linkClicks, cpc: a.cpc, ctr: a.ctr, sales: a.sales, revenue: a.revenue, upsellRevenue: a.upsellRevenue, upsellCount: a.upsellCount, saleCost: a.saleCost, verdict: v, verdictLabel: LABEL[v], entry: entryOf(a), note: noteOf(a) });
    c.spend += a.spend; c.sales += a.sales; c.revenue += a.revenue;
  }
  const campaigns = [...camps.values()].map((c) => ({ id: c.id, name: c.name, spend: round2(c.spend), sales: c.sales, revenue: round2(c.revenue), saleCost: c.sales ? round2(c.spend / c.sales) : null, verdict: verdict({ spend: c.spend, sales: c.sales, target, rules }), adSets: [...c.adSets.values()] })).sort((a, b) => b.spend - a.spend);

  return { from: p.from, to: p.to, currency: 'UAH', target, bundle: bundle ? { id: bundle.id, name: bundle.name, code: bundle.code } : null, campaigns, elements: els };
}

router.get('/map', asyncHandler(async (req, res) => {
  res.json({ ok: true, data: await buildMapData(req.project, period(req.query), { all: req.query.all === '1', bundleId: req.query.bundle || null }) });
}));

// Кнопка «Аналізувати»: цифри карти + витрати по площадках із кабінету → підказки під кожним блоком.
// Лише читання. Якщо Meta не відповіла, решта підказок усе одно рахується.
router.get('/map/analyze', asyncHandler(async (req, res) => {
  const p = period(req.query);
  const map = await buildMapData(req.project, p, { all: false, bundleId: req.query.bundle || null });
  const conns = await db.connection.findMany({ where: { projectId: req.project.id, channel: 'meta', secretRead: { not: null } } });
  const rows = []; const warnings = [];
  for (const c of conns) {
    if (c.config?.paused) { warnings.push('Звернення до Meta призупинені: площадки не читались'); continue; }
    try { rows.push(...await meta.fetchPlacements(decrypt(c.secretRead), c.externalId, p.from, p.to)); } catch (e) { warnings.push(`Площадки з кабінету «${c.name}» не отримано: ${scrub(e.message)}`); }
  }
  const emptyAdSets = await db.adSet.findMany({ where: { projectId: req.project.id, effectiveStatus: 'ACTIVE', campaign: { effectiveStatus: 'ACTIVE' }, ads: { none: {} } }, select: { name: true } });
  res.json({ ok: true, data: { ...analyze(map, rows, { project: req.project, emptyAdSets }), warnings, from: p.from, to: p.to } });
}));

// Полиця креативів на карті: усі креативи контент-платформи й оголошення кабінету, з позначкою, що вже в рекламі.
router.get('/map/library', asyncHandler(async (req, res) => {
  res.json({ ok: true, data: await library(req.project) });
}));

module.exports = router;
module.exports.buildMapData = buildMapData;
