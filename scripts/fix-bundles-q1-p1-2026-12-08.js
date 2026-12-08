// 08.12.2026, власник: «краще в ads перейменуй». Кампанії в кабінеті названо «Q1 · …» і «P1 · …» без [код],
// тож карта не бачила їхніх цифр (код зіставлення виправлено в routes/bundles.js → inBundle).
// Тут — дані: зв'язка Q1 описувала старий бот-тест, а живий Q1 — квіз на сайті → зошит 349 грн; зв'язки P1 не було.
// Також «Історія»: Q1/P1 крутяться з 06.12, але стояли як «заплановано» і без фото-оголошень від 07.12.
//
// node scripts/fix-bundles-q1-p1-2026-12-08.js            — показати зміни
// node scripts/fix-bundles-q1-p1-2026-12-08.js --apply    — записати (стара версія — у журнал дій)
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const { db } = require('@ads/db');
const { logAction } = require('../apps/api/src/services/journal');

const APPLY = process.argv.includes('--apply');
const AUD_START = 'Власник бізнесу: хоче ШІ, не знає з чого почати';
const AUD_ROUTINE = 'Власник малого бізнесу: тоне в ручній роботі';
const STOP = { text: 'Рішення не раніше 09–10.12 (навчання з 07.12). Якщо до того нема жодної оплати — для Q1 пропонуємо вчити рекламу на «почав оплату» (InitiateCheckout) замість «оплатив» (Purchase).' };

const Q1 = {
  name: 'Квіз на 4 запитання → зошит за 349 грн',
  product: 'Робочий зошит 349 грн (Карта бонусом), доплата 1 151 грн до консультації',
  promise: 'Ваш результат за 4 запитання: з чого почати автоматизацію',
  angle: 'Незнайомій людині легше заплатити 349 грн після свого результату, ніж 1 500 грн одразу',
  hypothesis: 'Квіз на сайті → набір 349 грн → доплата за консультацію. Кампанія «Q1 · Квіз → зошит 349 грн · 04.12», реклама вчиться на оплаті (Purchase). З 07.12 крутяться оголошення з фото власника.',
  path: [
    { key: 'site:auto-lp', note: 'Реклама → квіз auto-lp.fineko.space/quiz.html → оплата набору 349 грн' },
    { key: 'manual:consult', note: 'Доплата 1 151 грн і консультація' },
  ],
  status: 'test',
};
const P1 = {
  code: 'P1',
  name: 'Ціна 1 500 грн у рекламі → сторінка консультації',
  product: 'Розбір процесу, 1500 грн',
  promise: 'Консультація 60–90 хв і PDF-план, 1 500 грн',
  angle: 'Назвавши ціну в оголошенні, платимо лише за тих, кого вона не лякає',
  hypothesis: 'Кампанія «P1 · Консультація 1 500 грн · 04.12», реклама вчиться на оплаті (Purchase). З 07.12 крутяться оголошення з фото власника і p1a.',
  path: [
    { key: 'site:auto-lp', note: 'Реклама → сторінка консультації: оплата 1 500 грн або Telegram' },
    { key: 'calendar:matsuk', note: 'Запис на час' },
    { key: 'manual:consult', note: 'Консультація і продаж далі' },
  ],
  status: 'test',
};
const EXP = {
  Q1: ['120252898573320776', '120252898589410776', '120252935870260776', '120252935870880776'],
  P1: ['120252898609040776', '120252898623870776', '120252935873920776', '120252935874720776'],
};

(async () => {
  const old = await db.bundle.findFirst({ where: { code: 'Q1' } });
  if (!old) throw new Error('Зв\'язки Q1 нема');
  const projectId = old.projectId;
  const auds = await db.audience.findMany({ where: { projectId } });
  const aud = (n) => { const a = auds.find((x) => x.name === n); if (!a) throw new Error(`Нема аудиторії «${n}»`); return a.id; };
  const q1 = { ...Q1, audienceId: aud(AUD_START), stopRule: STOP, startedAt: old.startedAt || new Date('2026-12-06T00:00:00Z') };
  const p1 = { ...P1, projectId, audienceId: aud(AUD_ROUTINE), stopRule: STOP, testBudgetUsd: null, startedAt: new Date('2026-12-06T00:00:00Z') };
  const hasP1 = await db.bundle.findFirst({ where: { projectId, code: 'P1' } });
  const exps = await db.experiment.findMany({ where: { projectId, code: { in: ['Q1', 'P1'] } } });

  console.log('Q1 було:', { name: old.name, path: old.path, status: old.status });
  console.log('Q1 стане:', { name: q1.name, path: q1.path, status: q1.status });
  console.log(hasP1 ? 'P1 вже є — не створюю' : 'P1 створю:', hasP1 ? '' : { name: p1.name, path: p1.path });
  for (const e of exps) console.log(`Історія ${e.code}: ${e.status} → running, оголошень ${(e.adExtIds || []).length} → ${EXP[e.code].length}`);
  if (!APPLY) { console.log('\nПоказано без запису. Для запису: --apply'); return; }

  await db.bundle.update({ where: { id: old.id }, data: q1 });
  await logAction(projectId, 'Claude', 'bundle_update', { target: 'bundle:Q1', before: old, after: q1, reason: 'Зв\'язка Q1 під живу кампанію квіз → зошит 349 грн (08.12, власник)' });
  if (!hasP1) {
    const created = await db.bundle.create({ data: p1 });
    await logAction(projectId, 'Claude', 'bundle_create', { target: `bundle:${created.id}`, after: p1, reason: 'Зв\'язки P1 не було, а кампанія P1 крутиться з 06.12' });
  }
  for (const e of exps) {
    const data = { status: 'running', adExtIds: EXP[e.code], dateFrom: e.dateFrom || new Date('2026-12-06T00:00:00Z') };
    await db.experiment.update({ where: { id: e.id }, data });
    await logAction(projectId, 'Claude', 'experiment_update', { target: `experiment:${e.code}`, before: { status: e.status, adExtIds: e.adExtIds }, after: data, reason: 'Тест іде з 06.12; додано фото-оголошення від 07.12' });
  }
  console.log('Записано.');
})().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(() => db.$disconnect());
