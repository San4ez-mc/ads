// Приймає цифри оголошень з Meta (зняті конектором за розкладом) і пише їх у ту базу проєкту, якому належить оголошення.
// Вживання (на сервері): node scripts/meta-push-insights.js <файл.json>
// Файл: { "insights": [{ adExternalId, date: "РРРР-ММ-ДД", spend, impressions, reach, clicks, linkClicks, frequency, actions: {} }] }
// У кабінеті Meta нічого не змінюється. Проєкт береться з оголошення (Кіро й основний проєкт розділені).
require('dotenv').config({ path: require('node:path').join(__dirname, '../.env') });
const fs = require('node:fs');
const { db } = require('@ads/db');
const { saveInsights } = require('../apps/api/src/services/sync');

(async () => {
  const file = process.argv[2];
  if (!file) throw new Error('Вживання: node scripts/meta-push-insights.js <файл.json>');
  const rows = (JSON.parse(fs.readFileSync(file, 'utf8')).insights || []).filter((r) => /^\d{5,25}$/.test(String(r.adExternalId)) && /^\d{4}-\d{2}-\d{2}$/.test(String(r.date)));
  const num = (v) => { const n = Number(v ?? 0); return Number.isFinite(n) && n >= 0 ? n : 0; };
  const clean = rows.map((r) => ({ adExternalId: String(r.adExternalId), date: r.date, spend: num(r.spend), currency: r.currency || 'UAH', impressions: Math.round(num(r.impressions)), reach: Math.round(num(r.reach)), clicks: Math.round(num(r.clicks)), linkClicks: Math.round(num(r.linkClicks)), frequency: r.frequency ? num(r.frequency) : null, actions: r.actions || {} }));
  const ads = await db.ad.findMany({ where: { channel: 'meta', externalId: { in: [...new Set(clean.map((r) => r.adExternalId))] } }, select: { externalId: true, projectId: true } });
  const projectOf = new Map(ads.map((a) => [a.externalId, a.projectId]));
  const byProject = new Map();
  for (const r of clean) { const p = projectOf.get(r.adExternalId); if (!p) continue; byProject.set(p, [...(byProject.get(p) || []), r]); }
  for (const [projectId, list] of byProject) {
    const conn = await db.connection.findFirst({ where: { projectId, channel: 'meta' } });
    if (!conn) { console.log('проєкт', projectId.slice(-4), 'без підключення Meta: пропущено', list.length); continue; }
    console.log('проєкт', projectId.slice(-4), JSON.stringify(await saveInsights(conn, list)));
  }
  console.log('рядків у файлі', clean.length, 'знайдено оголошень', ads.length);
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
