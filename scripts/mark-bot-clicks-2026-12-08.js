// 08.12.2026: разово перечитати всі події сайтів, щоб старі переходи отримали адресу, з якої прийшли, і позначку
// «робот Meta» (lib/botClicks.js). Події не дублюються (запис за id події), курсор після прогону — на останній події.
// node scripts/mark-bot-clicks-2026-12-08.js           — показати, скільки переходів зараз позначено
// node scripts/mark-bot-clicks-2026-12-08.js --apply   — перечитати й позначити
require('dotenv').config();
const { db } = require('@ads/db');
const { syncSiteEvents } = require('../apps/api/src/services/sync');

(async () => {
  const conns = await db.connection.findMany({ where: { channel: 'site', secretRead: { not: null } } });
  for (const c of conns) {
    const before = await db.click.count({ where: { projectId: c.projectId, isBot: true } });
    const all = await db.click.count({ where: { projectId: c.projectId } });
    console.log(`${c.name || c.id}: переходів ${all}, позначено роботами ${before}`);
    if (!process.argv.includes('--apply')) continue;
    await db.connection.update({ where: { id: c.id }, data: { cursor: '0' } });
    let r; let guard = 0;
    do { r = await syncSiteEvents(await db.connection.findUnique({ where: { id: c.id } })); guard += 1; console.log(' прогін', guard, JSON.stringify(r.stats || r)); }
    while (r.ok && (r.stats?.events || 0) >= 20000 && guard < 10);
    const after = await db.click.count({ where: { projectId: c.projectId, isBot: true } });
    const ev = await db.stepEvent.count({ where: { projectId: c.projectId, isBot: true } });
    console.log(` тепер роботами позначено переходів ${after}, подій ${ev}`);
  }
  if (!process.argv.includes('--apply')) console.log('\nЦе показ. Перечитати й позначити: --apply');
})().catch((e) => { console.error('FAIL', e.message); process.exitCode = 1; }).finally(() => db.$disconnect());
