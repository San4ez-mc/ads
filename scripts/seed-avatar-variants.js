// Додає в проєкти ads аватарів-гіпотез за продуктами (scripts/avatar-variants/*.js): по 5 людей на продукт.
// Безпечно повторювати: знайдений за іменем аватар отримує лише те, чого в нього ще нема; написане людьми не чіпаємо.
//   node scripts/seed-avatar-variants.js          — записати
//   node scripts/seed-avatar-variants.js --dry    — лише показати, що буде
//   --only=KIRO                                   — лише набори цього проєкту (за назвою)
//   --product=<продукт>                            — лише набір цього продукту (за назвою)
//   --into=<назва проєкту>                        — усіх у один проєкт (для перевірки на локальному демо)
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const { db } = require('@ads/db');
const { cleanProfile, describe, filled } = require('../apps/api/src/lib/avatars');

const TEXT = ['gender', 'occupation', 'bio', 'habits', 'emotions', 'pains', 'goals', 'triggers', 'objections', 'language'];

(async () => {
  const dry = process.argv.includes('--dry');
  const into = (process.argv.find((a) => a.startsWith('--into=')) || '').slice(7);
  const only = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7);
  const prod = (process.argv.find((a) => a.startsWith('--product=')) || '').slice(10);
  const sets = ['razbir', 'instagram', 'part1', 'part2', 'part3', 'kiro'].flatMap((p) => require(`./avatar-variants/${p}.js`)).filter((x) => !only || x.project === only).filter((x) => !prod || x.product === prod);
  const projects = new Map((await db.project.findMany({ select: { id: true, name: true } })).map((p) => [p.name, p.id]));
  let created = 0; let updated = 0; let same = 0;
  for (const set of sets) {
    const projectId = projects.get(into || set.project);
    if (!projectId) { console.log(`Проєкту «${set.project}» нема, пропускаю ${set.product}`); continue; }
    for (const v of set.variants) {
      const profile = cleanProfile(v.profile);
      const cur = await db.audience.findFirst({ where: { projectId, name: v.name } });
      if (!cur) {
        const data = { projectId, name: v.name, age: v.age || null, product: set.product, profile, targeting: { countries: ['UA'] } };
        for (const k of TEXT) data[k] = v[k] || null;
        data.description = describe(data) || null;
        if (!dry) await db.audience.create({ data });
        created += 1; continue;
      }
      const patch = {};
      if (!cur.product) patch.product = set.product;
      if (!cur.age && v.age) patch.age = v.age;
      for (const k of TEXT) if (!filled(cur[k]) && filled(v[k])) patch[k] = v[k];
      const have = cleanProfile(cur.profile); const merged = { ...profile, ...have };
      if (JSON.stringify(merged) !== JSON.stringify(have)) patch.profile = merged;
      if (Object.keys(patch).length) { if (!dry) await db.audience.update({ where: { id: cur.id }, data: patch }); updated += 1; } else same += 1;
    }
  }
  console.log(`${dry ? '[проба] ' : ''}Створено: ${created}, доповнено: ${updated}, без змін: ${same}`);
  await db.$disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
