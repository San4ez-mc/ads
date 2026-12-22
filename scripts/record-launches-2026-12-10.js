// 10.12.2026, власник: «все, що ти зробив в ads попало?». Ні: у кабінеті нова кампанія квізу (Q1), нова E1
// (бот-продавець для експертів), а стара Q1 і P1 вимкнені; «Історія» і зв'язки показували старе.
//
// cd scripts && node record-launches-2026-12-10.js            — показати зміни
// cd scripts && node record-launches-2026-12-10.js --apply    — записати (стара версія — у журнал дій)
const path = require('node:path');
require('dotenv').config({ path: path.resolve('../.env') });
const { db } = require('@ads/db');
const { logAction } = require(path.resolve('../apps/api/src/services/journal'));

const APPLY = process.argv.includes('--apply');
const D10 = new Date('2026-12-10T00:00:00Z');
const Q_ADS = ['120252988656250776', '120252988659600776', '120252988660670776', '120252988660940776'];
const E_ADS = ['120252990401550776', '120252990404330776', '120252990410840776'];
const Q_STOP = { text: 'Огляд 13–14.12. Тривога: відвідувач дорожчий за 25 грн або до результату квізу доходить менше 25%.' };
const E_STOP = { text: 'Висновки після ~100 переходів: скільки людей почали розмову з ботом і скільки залишили серйозну заявку.' };

const BUNDLE_Q1 = {
  hypothesis: 'З 10.12: кампанія «Q1 · Квіз · перегляди сторінки · 10.12», 300 грн/день, реклама шукає тих, хто відкриє сторінку (стара вчилась на оплаті, якої не було, і покази були дуже дорогі).',
  stopRule: Q_STOP,
};
const BUNDLE_P1 = { status: 'draft', endedAt: D10, verdict: 'Вимкнено 10.12: холодній аудиторії консультацію за 1 500 грн не продаємо, спершу безкоштовний крок.' };
const BUNDLE_E1 = {
  code: 'E1',
  name: 'Реклама одразу на бота-продавця для експертів',
  product: 'ШІ-продавець для експертів, $400',
  promise: 'Перевірте наживо: бот спробує продати вам себе',
  angle: 'Людина випробовує продукт, поки розмовляє з ним',
  hypothesis: 'Кампанія «E1 · Бот-продавець для експертів · кліки · 10.12», 100 грн/день, креативи content2 №2568–2570.',
  path: [{ key: 'flows:sell-ai-seller', note: 'Реклама → бот-продавець у Telegram' }, { key: 'manual:consult', note: 'Консультація і продаж' }],
  status: 'test',
  stopRule: E_STOP,
  startedAt: D10,
};
const EXP_Q2 = {
  code: 'Q2',
  title: 'Той самий квіз, реклама на перегляди сторінки',
  status: 'running',
  hypothesis: 'Якщо реклама шукає тих, хто відкриє сторінку, а не покупців, відвідувачі будуть дешевші й квіз пройдуть більше людей.',
  changed: 'Ціль реклами: перегляди сторінки замість оплати. Чотири нові креативи (content2 №2563–2566), кожен про свій біль.',
  audience: 'Україна, 25–55, без інтересів',
  pain: 'Зарплата за ручну роботу, незрозумілий прибуток, чати, боти',
  offer: 'Безкоштовний квіз на 4 запитання',
  creative: 'content2 №2563–2566',
  site: 'auto-lp.fineko.space/quiz.html',
  bot: 'без бота',
  adExtIds: Q_ADS,
  dateFrom: D10,
  budgetUah: 300,
};
const EXP_E1 = {
  code: 'E1',
  title: 'Реклама одразу на бота-продавця для експертів',
  status: 'running',
  hypothesis: 'Експерт повірить у ШІ-продавця, якщо сам поговорить із ним.',
  changed: 'Перший запуск реклами цього продукту, без сайту.',
  audience: 'Україна 25+, стрічки Facebook та Instagram',
  pain: 'Клієнти пишуть уночі, час іде на «не ваших»',
  offer: 'Поговорити з ботом, який продає сам себе. ШІ-продавець $400',
  creative: 'content2 №2568–2570',
  site: 'без сайту',
  bot: 'sell-ai-seller',
  adExtIds: E_ADS,
  dateFrom: D10,
  budgetUah: 100,
};

(async () => {
  const q1 = await db.bundle.findFirst({ where: { code: 'Q1' } });
  if (!q1) throw new Error('Зв\'язки Q1 нема');
  const projectId = q1.projectId;
  const p1 = await db.bundle.findFirst({ where: { projectId, code: 'P1' } });
  const e1 = await db.bundle.findFirst({ where: { projectId, code: 'E1' } });
  const exps = new Map((await db.experiment.findMany({ where: { projectId } })).map((e) => [e.code, e]));

  const bundles = [
    [q1, BUNDLE_Q1, 'Нова кампанія квізу з 10.12'],
    [p1, BUNDLE_P1, 'Кампанію P1 вимкнено 10.12'],
  ].filter(([cur]) => cur);
  const updates = [
    ['Q1', { status: 'stopped', dateTo: new Date('2026-12-09T00:00:00Z'), conclusion: 'Зупинено 10.12 без жодної справжньої оплати: реклама вчилась на оплаті, показ був дуже дорогий. Квіз проходили. Далі Q2: та сама сторінка, інша ціль реклами.' }],
    ['P1', { status: 'stopped', dateTo: D10, conclusion: 'Зупинено 10.12 без оплат: холодній аудиторії консультацію за 1 500 грн не продаємо. Даних замало, щоб судити про ціну в оголошенні.' }],
    ['V2', { status: 'stopped', conclusion: 'Окремо не запускали: замінено тестом E1 (10.12).' }],
  ].filter(([code]) => exps.get(code) && exps.get(code).status !== 'stopped');
  const creates = [{ ...EXP_Q2, parentId: exps.get('Q1')?.id || null }, { ...EXP_E1, parentId: exps.get('V2')?.id || null }].filter((e) => !exps.has(e.code));

  for (const [cur, data] of bundles) console.log(`Зв'язка ${cur.code}: міняю`, Object.keys(data).join(', '));
  console.log(e1 ? 'Зв\'язка E1 вже є' : 'Зв\'язка E1: створю');
  for (const [code, data] of updates) console.log(`Історія ${code}: ${exps.get(code).status} → ${data.status}`);
  for (const e of creates) console.log(`Історія ${e.code}: створю (${e.title})`);
  if (!APPLY) { console.log('\nПоказано без запису. Для запису: --apply'); return; }

  for (const [cur, data, reason] of bundles) {
    await db.bundle.update({ where: { id: cur.id }, data });
    await logAction(projectId, 'Claude', 'bundle_update', { target: `bundle:${cur.code}`, before: cur, after: data, reason });
  }
  if (!e1) {
    const created = await db.bundle.create({ data: { ...BUNDLE_E1, projectId } });
    await logAction(projectId, 'Claude', 'bundle_create', { target: `bundle:${created.id}`, after: BUNDLE_E1, reason: 'Запуск E1 10.12, погоджено власником' });
  }
  for (const [code, data] of updates) {
    const cur = exps.get(code);
    await db.experiment.update({ where: { id: cur.id }, data });
    await logAction(projectId, 'Claude', 'experiment_update', { target: `experiment:${code}`, before: { status: cur.status, dateTo: cur.dateTo }, after: data, reason: data.conclusion });
  }
  for (const e of creates) {
    await db.experiment.create({ data: { ...e, projectId } });
    await logAction(projectId, 'Claude', 'experiment_added', { target: `${e.code} ${e.title}` });
  }
  console.log('Записано.');
})().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(() => db.$disconnect());
