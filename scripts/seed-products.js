// Початкове наповнення «Продуктів» і лід-магнітів у проєктах ads (16.12.2026).
// Джерело правди для того, що вже було: продукти й лід-магніти контент-платформи (знімок scripts/data/content2-products-2026-12-16.json,
// знято з бази content2 лише на читання). Поверх нього додані продукти, яких там ще нема (Instagram-бот, салони, курс, Ads).
// Безпечно повторювати: наявне не перезаписується, порожні поля заповнюються. УТП й переваги для реклами пише власник.
//   node scripts/seed-products.js          — записати
//   node scripts/seed-products.js --dry    — лише показати
//   --into=<назва проєкту>                 — усе в один проєкт (для локальної перевірки)
const path = require('node:path');
const fs = require('node:fs');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const { db } = require('@ads/db');

const SNAPSHOT = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/content2-products-2026-12-16.json'), 'utf8'));
// Назва в контент-платформі → код і назва в Ads.
const MAP = {
  'Розбір процесу': { code: 'consult', name: 'Розбір процесу', landingUrl: 'https://auto-lp.fineko.space/' },
  'ШІ-продавець для експертів': { code: 'seller-experts', name: 'ШІ-продавець для експертів' },
  'Контент-платформа': { code: 'content', name: 'Контент-платформа', serviceCode: 'content2' },
  'FINEKO Flows': { code: 'flows', name: 'FINEKO Flows', serviceCode: 'flows' },
  'Fineko CRM': { code: 'crm', name: 'Fineko CRM', serviceCode: 'crm' },
  'KIRO — додаток для пошуку подій': { code: 'kiro', name: 'Kiro' },
  'Квіз: що автоматизувати першим': { magnetOf: 'consult' },
};
const MAGNET_KIND = { 'Карта автоматизації': 'pdf', 'Квіз: що автоматизувати першим': 'quiz' };
const ENRICH = require('./data/product-enrich.js');
const adv = (t) => (t ? String(t).split(/;|\n/).map((x) => x.trim()).filter(Boolean).slice(0, 20) : []);

function fromSnapshot(project) {
  const out = []; const quizzes = [];
  for (const p of SNAPSHOT.filter((x) => x.project === project)) {
    const m = MAP[p.name];
    if (!m) { console.log(`Немає відповідності для «${p.name}», пропускаю`); continue; }
    if (m.magnetOf) { quizzes.push({ of: m.magnetOf, name: p.name, kind: 'quiz', status: p.isActive ? 'active' : 'paused', price: p.price ? p.price.split('(')[0].trim() : 'безкоштовно', what: p.description || null, url: 'https://auto-lp.fineko.space/quiz.html', notes: p.price && p.price.includes('(') ? p.price.slice(p.price.indexOf('(')) : null }); continue; }
    out.push({
      ...m, status: p.isActive ? 'active' : 'paused', price: p.price || null, summary: p.description || null, audience: p.audience || null, pains: p.pains || null,
      transformation: p.transformation || null, priority: p.priority || null, advantages: adv(p.benefits), sortOrder: p.sortOrder,
      leadMagnets: p.leadMagnets.map((l) => ({ name: l.name, kind: MAGNET_KIND[l.name] || (l.funnelSlug ? 'bot' : 'other'), status: l.isActive ? 'active' : 'paused', what: l.description || null, botFunnel: l.funnelSlug || null, botUsername: l.botUsername || null, baseStartParam: l.baseStartParam || null })),
    });
  }
  for (const q of quizzes) { const { of, ...mag } = q; const t = out.find((x) => x.code === of); if (t) t.leadMagnets.push(mag); }
  return out;
}

// Те, чого в контент-платформі нема.
const EXTRA = {
  FINEKO: [
    { code: 'consult', leadMagnets: [
      { name: 'Робочий зошит', kind: 'table', price: '349 грн', what: 'Платний зошит; Карта автоматизації додається бонусом.', notes: 'Зв\'язка Q1.' },
      { name: 'Безкоштовний аудит', kind: 'audit', price: 'безкоштовно', keyword: 'АУДИТ', status: 'draft', what: 'За словом-кодом АУДИТ.', notes: 'У знаннях контент-платформи слово-код вживати лише якщо власник підтвердив, що воно діє. Стан не підтверджено.' },
    ] },
    { code: 'seller-instagram', name: 'ШІ-продавець для Instagram-магазину', summary: 'ШІ-бот відповідає покупцям у директі Instagram, збирає замовлення й передає власнику готовий список.', notes: 'Рішення власника 16.12.2026: продаємо бота першим, Fineko CRM потім як допродаж.' },
    { code: 'beauty', name: 'ШІ-адміністратор для салонів' },
    { code: 'finance', name: 'Курс «Фінансова система»', price: '$300' },
    { code: 'ads', name: 'FINEKO Ads', serviceCode: 'ads', status: 'draft', summary: 'Платформа пошуку робочих рекламних зв\'язок: аватари, карта воронок, креативи, аналітика.' },
  ],
  KIRO: [],
};
const NOTES = {
  consult: 'Квіз у контент-платформі був окремим продуктом, тут він лід-магніт Розбору процесу. Слово КАРТА вживати лише якщо власник підтвердив, що воно діє.',
  crm: 'Продається як допродаж після ШІ-продавця для Instagram (рішення 16.12.2026), окремих аватарів нема.',
  'seller-experts': 'Орієнтир ніші: починаємо з юристів.',
};

(async () => {
  const dry = process.argv.includes('--dry');
  const into = (process.argv.find((a) => a.startsWith('--into=')) || '').slice(7);
  const projects = new Map((await db.project.findMany({ select: { id: true, name: true } })).map((p) => [p.name, p.id]));
  const sets = [
    { project: 'FINEKO', snap: 'FINEKO — Контент', also: 'Fineko CRM (продаж Деном)' },
    { project: 'KIRO', snap: 'KIRO' },
  ];
  let created = 0; let filledN = 0; let same = 0; let magnets = 0;
  for (const set of sets) {
    const projectId = projects.get(into || set.project);
    if (!projectId) { console.log(`Проєкту «${set.project}» нема, пропускаю`); continue; }
    const items = [...fromSnapshot(set.snap), ...(set.also ? fromSnapshot(set.also) : [])];
    for (const x of EXTRA[set.project] || []) { const i = items.find((q) => q.code === x.code); if (i) { i.leadMagnets = [...(i.leadMagnets || []), ...(x.leadMagnets || [])]; } else items.push({ ...x }); }
    let order = 0;
    for (const { leadMagnets = [], ...p } of items) {
      order += 1; if (NOTES[p.code] && !p.notes) p.notes = NOTES[p.code];
      let cur = await db.product.findFirst({ where: { projectId, code: p.code } });
      if (!cur) { if (!dry) cur = await db.product.create({ data: { ...p, projectId, sortOrder: p.sortOrder ?? order } }); created += 1; }
      else {
        const patch = {}; for (const [k, v] of Object.entries(p)) { const have = cur[k]; const empty = have === null || have === undefined || have === '' || (Array.isArray(have) && !have.length); if (v && !(Array.isArray(v) && !v.length) && empty) patch[k] = v; }
        if (Object.keys(patch).length) { if (!dry) await db.product.update({ where: { id: cur.id }, data: patch }); filledN += 1; } else same += 1;
      }
      if (!cur) continue;
      // Доповнення відомим (лише порожні поля; переваги й нотатка додаються, якщо їх ще нема).
      const e = ENRICH[p.code];
      if (e) {
        const patch = {};
        for (const k of ['audience', 'pains', 'transformation', 'utp']) if (e[k] && !cur[k]) patch[k] = e[k];
        const have = Array.isArray(cur.advantages) ? cur.advantages : [];
        const add = (e.advantagesAdd || []).filter((x) => !have.includes(x));
        if (add.length) patch.advantages = [...have, ...add].slice(0, 20);
        if (e.notesAdd && !String(cur.notes || '').includes(e.notesAdd)) patch.notes = [cur.notes, e.notesAdd].filter(Boolean).join('\n');
        if (Object.keys(patch).length) { if (!dry) await db.product.update({ where: { id: cur.id }, data: patch }); filledN += 1; }
      }
      for (const [i, m] of leadMagnets.entries()) {
        if (await db.leadMagnet.findFirst({ where: { productId: cur.id, name: m.name } })) continue;
        if (!dry) await db.leadMagnet.create({ data: { ...m, productId: cur.id, projectId, sortOrder: i } });
        magnets += 1;
      }
    }
  }
  console.log(`${dry ? '[проба] ' : ''}Продуктів створено: ${created}, доповнено: ${filledN}, без змін: ${same}; лід-магнітів додано: ${magnets}`);
  await db.$disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
