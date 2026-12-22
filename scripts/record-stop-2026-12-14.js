// 14.12.2026, власник: «ок, зупини». Обидві кампанії вимкнені в кабінеті; «Історія» ще показує тести як запущені.
//
// cd scripts && node record-stop-2026-12-14.js            — показати зміни
// cd scripts && node record-stop-2026-12-14.js --apply    — записати
const path = require('node:path');
require('dotenv').config({ path: path.resolve('../.env') });
const { db } = require('@ads/db');
const { logAction } = require(path.resolve('../apps/api/src/services/journal'));

const APPLY = process.argv.includes('--apply');
const D14 = new Date('2026-12-14T00:00:00Z');
const STOPS = {
  Q2: 'Зупинено 14.12. За весь час 1 143 відкрили сторінку, 13 почали квіз, 1 дійшов до результату. Обмеження віку 25–45 (11.12) поведінку не змінило. Перед новим запуском з’ясувати, чи переходи з Reels не випадкові.',
  E1: 'Зупинено 14.12. 336 переходів і жодної розмови з ботом, обмеження віку 25–45 не допомогло. Далі вести людей через власну коротку сторінку з однією кнопкою.',
};

(async () => {
  const q1 = await db.bundle.findFirst({ where: { code: 'Q1' } });
  if (!q1) throw new Error('Зв\'язки Q1 нема');
  const projectId = q1.projectId;
  const exps = await db.experiment.findMany({ where: { projectId, code: { in: Object.keys(STOPS) } } });
  for (const cur of exps.filter((e) => e.status !== 'stopped')) {
    const data = { status: 'stopped', dateTo: D14, conclusion: STOPS[cur.code] };
    console.log(`Історія ${cur.code}: ${cur.status} → ${data.status}`);
    if (!APPLY) continue;
    await db.experiment.update({ where: { id: cur.id }, data });
    await logAction(projectId, 'Claude', 'experiment_update', { target: `experiment:${cur.code}`, before: { status: cur.status, dateTo: cur.dateTo }, after: data, reason: data.conclusion });
  }
  console.log(APPLY ? 'Записано.' : '\nПоказано без запису. Для запису: --apply');
})().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(() => db.$disconnect());
