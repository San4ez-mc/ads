// Підтягує з сервера Кіро цифри по оголошеннях (установки, реєстрації, події, оплати) і кладе їх у кроки застосунку на карті.
// Запуск на сервері: node scripts/kiro-pull.js [днів=30]. Ключ: KIRO_ANALYTICS_KEY у .env (лише читання з боку Кіро).
// Оголошення знаходяться за міткою utm_content: у назві оголошення стоїть номер креативу (№2722), таблиця нижче зв'язує номер з міткою.
require('dotenv').config({ path: require('node:path').join(__dirname, '../.env') });
const { db } = require('@ads/db');

const BASE = process.env.KIRO_ANALYTICS_URL || 'https://kiro.fineko.space/api/v1/analytics-export';
// номер креативу в контент-платформі → utm_content у посиланні оголошення
const CONTENT_BY_CREATIVE = { 2722: 'k1-1', 2723: 'k2-2', 2725: 'k4-4', 2727: 'o5-1', 2728: 'o6-2', 2735: 'o8b-1', 2736: 'k1-v1', 2738: 'o5-v1', 2739: 'o7-v1', 2740: 'k1-v3' };
const STEPS = [
  ['install', 'Встановив застосунок', 10, 'installs'],
  ['register', 'Зареєструвався', 20, 'registrations'],
  ['event_published', 'Опублікував подію', 30, 'eventsPublished'],
  ['sub_paid', 'Оплатив підписку', 40, 'subscriptionsPaid'],
];

(async () => {
  const key = process.env.KIRO_ANALYTICS_KEY;
  if (!key) throw new Error('Нема KIRO_ANALYTICS_KEY у .env');
  const days = Number(process.argv[2]) || 30;
  const res = await fetch(`${BASE}/ads?days=${days}`, { headers: { 'x-analytics-key': key }, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`Кіро відповіло ${res.status}`);
  const body = await res.json();
  const rows = body.rows || body.data?.rows || [];

  const project = await db.project.findFirst({ where: { slug: 'kiro' } });
  const el = await db.element.upsert({ where: { projectId_type_ref: { projectId: project.id, type: 'manual', ref: 'kiro-app' } }, update: { name: 'Застосунок KIRO (Android)' }, create: { projectId: project.id, type: 'manual', ref: 'kiro-app', name: 'Застосунок KIRO (Android)' } });
  for (const [k, title, order] of STEPS) {
    await db.step.upsert({ where: { elementId_key: { elementId: el.id, key: k } }, update: { title, order }, create: { elementId: el.id, key: k, title, order, branch: null, isSale: k === 'sub_paid' } });
  }

  const ads = await db.ad.findMany({ where: { projectId: project.id, channel: 'meta' }, select: { externalId: true, name: true, adSet: { select: { externalId: true, campaign: { select: { externalId: true } } } } } });
  const adByContent = new Map();
  for (const a of ads) { const n = (a.name.match(/№(\d{4})/) || [])[1]; const c = CONTENT_BY_CREATIVE[n]; if (c) adByContent.set(c, a); }

  // Перераховуємо за кожен день і мітку: старі рядки цього дня знімаємо й пишемо заново, щоб зміна лічильника не плодила дублів.
  let written = 0; let organic = 0; let unknown = 0;
  for (const r of rows) {
    const content = r.content && r.content !== '(none)' ? r.content : null;
    const ad = content ? adByContent.get(content) : null;
    if (!content) { organic += 1; continue; }
    if (!ad) { unknown += 1; continue; }
    const ts = new Date(`${r.date}T12:00:00Z`);
    for (const [step, , , field] of STEPS) {
      const n = Math.max(0, Math.round(Number(r[field]) || 0));
      const prefix = `kiro:${r.date}:${content}:${step}:`;
      await db.stepEvent.deleteMany({ where: { projectId: project.id, elementType: 'manual', elementRef: 'kiro-app', sourceId: { startsWith: prefix } } });
      if (!n) continue;
      const amount = step === 'sub_paid' && n ? Number(r.subscriptionRevenue || 0) / n : null;
      await db.stepEvent.createMany({ data: Array.from({ length: n }, (_, i) => ({ projectId: project.id, elementType: 'manual', elementRef: 'kiro-app', sourceId: `${prefix}${i}`, stepKey: step, ts, adExtId: ad.externalId, adSetExtId: ad.adSet?.externalId || null, campaignExtId: ad.adSet?.campaign?.externalId || null, utmSource: 'facebook', amount, currency: amount ? (r.currency || 'UAH') : null })), skipDuplicates: true });
      written += n;
    }
  }
  console.log(`рядків від Кіро: ${rows.length}; записано подій: ${written}; органіка (без мітки): ${organic}; мітка без оголошення: ${unknown}`);
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
