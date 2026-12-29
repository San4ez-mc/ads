// Життя зв'язки за цифрами реклами (без ручної роботи):
//  1) чернетка, оголошення якої вже витрачають гроші → статус «тест» і дата старту (перший день витрат);
//  2) кожен запуск (серія днів із витратами, розрив від 2 днів = новий запуск) — окремий запис у «Історії»:
//     дата старту, дата закінчення (коли витрат уже 2+ дні нема), скільки витрачено, денний бюджет груп.
// Читає лише власну базу; кабінет Meta не чіпає. Записи в «Історії» створюються й оновлюються лише тут (код <зв'язка>-З<номер>).
const { db } = require('@ads/db');

const day = (d) => new Date(d).toISOString().slice(0, 10);
const GAP_DAYS = 2;

async function syncBundleLifecycle(projectId) {
  const { inBundle } = require('../routes/bundles');
  const project = await db.project.findUnique({ where: { id: projectId }, select: { usdRate: true } });
  const rate = Number(project?.usdRate) || 42;
  const bundles = await db.bundle.findMany({ where: { projectId, status: { not: 'archived' } }, include: { ads: { select: { adId: true } } } });
  const ads = await db.ad.findMany({ where: { projectId }, select: { id: true, campaign: { select: { name: true } }, adSet: { select: { dailyBudget: true } } } });
  const rows = await db.insightDaily.findMany({ where: { ad: { projectId }, spend: { gt: 0 } }, select: { adId: true, date: true, spend: true, currency: true } });
  const linked = new Set(bundles.flatMap((b) => b.ads.map((x) => x.adId)));
  const today = day(new Date());
  const out = { started: 0, runs: 0 };
  for (const b of bundles) {
    // Явна прив'язка має перевагу над збігом за назвою кампанії (інакше кампанія з кількома кодами в назві приписує всі витрати кожній зв'язці).
    const mine = new Set([...b.ads.map((x) => x.adId), ...ads.filter((a) => !linked.has(a.id) && b.code && inBundle(a.campaign?.name, b.code)).map((a) => a.id)]);
    if (!mine.size) continue;
    const perDay = new Map();
    for (const r of rows) if (mine.has(r.adId)) { const k = day(r.date); perDay.set(k, (perDay.get(k) || 0) + Number(r.spend) * (r.currency === 'USD' ? rate : 1)); }
    const days = [...perDay.keys()].sort();
    if (!days.length) continue;
    if (b.status === 'draft') { await db.bundle.update({ where: { id: b.id }, data: { status: 'test', startedAt: b.startedAt || new Date(`${days[0]}T00:00:00Z`) } }); out.started += 1; }
    else if (!b.startedAt) await db.bundle.update({ where: { id: b.id }, data: { startedAt: new Date(`${days[0]}T00:00:00Z`) } });
    // Запуски: серії днів
    const runs = []; let cur = null;
    for (const d of days) {
      if (cur && (new Date(d) - new Date(cur.to)) / 86400000 <= GAP_DAYS) { cur.to = d; cur.spend += perDay.get(d); cur.days += 1; }
      else { cur = { from: d, to: d, spend: perDay.get(d), days: 1 }; runs.push(cur); }
    }
    const budget = ads.filter((a) => mine.has(a.id)).reduce((s, a) => s + (Number(a.adSet?.dailyBudget) || 0), 0);
    for (const [i, r] of runs.entries()) {
      const code = `${b.code || b.id.slice(-4)}-З${i + 1}`;
      const live = (new Date(today) - new Date(r.to)) / 86400000 < GAP_DAYS;
      const spend = Math.round(r.spend * 100) / 100;
      const data = {
        title: `Запуск ${i + 1}: ${b.name}`, status: live ? 'running' : 'stopped', dateFrom: new Date(`${r.from}T00:00:00Z`), dateTo: live ? null : new Date(`${r.to}T00:00:00Z`),
        budgetUah: spend, hypothesis: b.hypothesis || null, result: { runOf: b.id, bundleCode: b.code, days: r.days, spendUah: spend, from: r.from, to: r.to, adsInBundle: mine.size, dailyBudgetNote: budget || null, auto: true },
      };
      await db.experiment.upsert({ where: { projectId_code: { projectId, code } }, update: data, create: { ...data, projectId, code } });
      out.runs += 1;
    }
  }
  return out;
}

module.exports = { syncBundleLifecycle };
