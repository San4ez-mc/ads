// Аватари й карта: синхронізація проєктів і аватарів в обидва боки, проходження шляху (підроблені Flows, сайт і
// контент-платформа), коментарі трьох авторів під своїми кроками, продажі кількістю.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '../../../.env') });

const { db } = require('@ads/db');
const { encrypt } = require('../src/lib/secrets');
const { merge } = require('../src/lib/avatars');
const { pageBlocks } = require('../src/services/walkSteps');

const today = new Date().toISOString().slice(0, 10);
let project; let fake; let srv; let base; let bundle; let avatarId;
const c2 = { projects: [], personas: [], pushed: [] };
const flowCalls = [];
const borrowed = [];
let fakeUrl;

test.before(async () => {
  fake = http.createServer((req, res) => {
    let raw = ''; req.on('data', (d) => { raw += d; }).on('end', () => {
      const send = (data) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); };
      if (req.url === '/page') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<html><head><title>x</title></head><body><section><h1>Рутина зʼїдає вечори?</h1><p>Покажу, що з цього робиться саме, без вас. Один процес за одну зустріч.</p><a href="#">Записатись</a></section><script>var secret = 1;</script></body></html>'); }
      if (req.url.startsWith('/flows/script')) return send({ ok: true, data: { funnels: [{ slug: 'den', name: 'Ден', messages: [{ kind: 'message', text: 'Вітаю! Ось ваша карта.', buttons: ['Дякую'] }, { kind: 'payment', text: 'Рахунок 1500 грн', buttons: [] }] }] } });
      if (req.url === '/walk') { flowCalls.push(JSON.parse(raw)); return send({ ok: true }); }
      const b = JSON.parse(raw || '{}');
      if (b.action === 'projects') return send({ ok: true, data: { projects: c2.projects } });
      if (b.action === 'create_project') { const p = { id: `c2-new-${c2.projects.length}`, name: b.name }; c2.projects.push(p); return send({ ok: true, data: { id: p.id, created: true } }); }
      if (b.action === 'personas') return send({ ok: true, data: { personas: b.projectId === 'c2-main' ? c2.personas : [] } });
      if (b.action === 'upsert_persona') {
        c2.pushed.push(b);
        const cur = c2.personas.find((p) => p.id === b.personaId || p.name === b.name);
        if (cur) Object.assign(cur, b, { id: cur.id }); else c2.personas.push({ ...b, id: `p${c2.personas.length + 1}`, updatedAt: new Date().toISOString() });
        return send({ ok: true, data: { id: (cur || c2.personas[c2.personas.length - 1]).id } });
      }
      if (b.action === 'creatives') return send({ ok: true, data: { creatives: [{ id: 'g1', number: 7, hook: 'Рутина їсть вечори', text: 'Один процес за зустріч.', mediaUrl: 'https://x/a.jpg', mediaType: 'image' }] } });
      if (b.action === 'content_summary') return send({ ok: true, data: { days: 60, personas: { p1: { cold: 4, warm: 1, hot: 0, other: 0 } }, noPersona: { cold: 0, warm: 0, hot: 0, other: 0 } } });
      res.writeHead(400); res.end('{}');
    });
  });
  await new Promise((r) => fake.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${fake.address().port}`;
  fakeUrl = url;
  process.env.AVATAR_FLOW_URL = `${url}/walk`;
  process.env.AVATAR_ALLOW_LOCAL = '1';

  await db.project.deleteMany({ where: { OR: [{ slug: 'selftest-av' }, { name: { startsWith: 'АвТест ' } }] } });
  project = await db.project.create({ data: { name: 'АвТест головний', slug: 'selftest-av', apiKey: `ads_av_${Date.now()}`, content2ProjectId: 'c2-main' } });
  c2.projects = [{ id: 'c2-main', name: 'АвТест головний' }, { id: 'c2-kiro', name: 'АвТест KIRO' }];
  // Усі інші проєкти локальної бази вважаємо вже привʼязаними, щоб тест їх не чіпав.
  const others = await db.project.findMany({ where: { id: { not: project.id } }, include: { connections: { where: { channel: 'content2' } } } });
  for (const p of others) {
    const linked = p.connections[0]?.config?.projectId || p.content2ProjectId;
    // Непривʼязаний локальний проєкт тест тимчасово привʼязує сам, потім відвʼязує.
    if (!linked) { await db.project.update({ where: { id: p.id }, data: { content2ProjectId: `keep-${p.id}` } }); borrowed.push(p.id); }
    c2.projects.push({ id: linked || `keep-${p.id}`, name: p.name });
  }
  await db.connection.create({ data: { projectId: project.id, channel: 'content2', name: 'К', externalId: url, secretRead: encrypt('c2-key'), config: { projectId: 'c2-main' } } });
  await db.connection.create({ data: { projectId: project.id, channel: 'flows', name: 'F', externalId: `${url}/flows`, secretRead: encrypt('f-key'), config: { slugs: ['den'] } } });
  const site = await db.element.create({ data: { projectId: project.id, type: 'site', ref: 'lp', name: 'Лендінг', config: { domain: `${url}/page` } } });
  await db.step.createMany({ data: [{ elementId: site.id, key: 'view', title: 'Відкрив', order: 1 }] });
  await db.element.create({ data: { projectId: project.id, type: 'flows', ref: 'den', name: 'Ден' } });

  c2.personas = [{ id: 'p1', name: 'Максим', pains: 'Заявки губляться', updatedAt: new Date().toISOString() }];
  await db.audience.create({ data: { projectId: project.id, name: 'Тетяна', description: 'Звіти руками', targeting: {} } });

  const express = require('express');
  const app = express();
  const avatars = require('../src/routes/avatars');
  app.use('/api', avatars.open);
  app.use(express.json());
  app.use('/api', async (req, res, next) => { req.project = await db.project.findUnique({ where: { id: project.id } }); req.actor = 'user:1'; req.access = { role: 'superadmin' }; next(); }, avatars, require('../src/routes/board'));
  app.use(require('../src/middleware/errorHandler'));
  srv = app.listen(0, '127.0.0.1'); await new Promise((r) => srv.once('listening', r));
  base = `http://127.0.0.1:${srv.address().port}/api`;
});

test.after(async () => {
  const mine = await db.project.findMany({ where: { OR: [{ slug: 'selftest-av' }, { name: { startsWith: 'АвТест ' } }] }, select: { id: true } });
  await db.project.deleteMany({ where: { id: { in: mine.map((p) => p.id) } } });
  await db.connection.deleteMany({ where: { externalId: fakeUrl } });
  await db.project.updateMany({ where: { id: { in: borrowed } }, data: { content2ProjectId: null } });
  srv.closeAllConnections(); fake.closeAllConnections(); await new Promise((r) => srv.close(r)); await new Promise((r) => fake.close(r)); await db.$disconnect();
});

const call = async (method, url, body) => { const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, json: await r.json() }; };

test('злиття: порожнє не затирає заповнене, при розбіжності перемагає новіше', () => {
  const r = merge({ name: 'А', pains: 'тут', bio: '', habits: 'старе', updatedAt: '2026-01-01' }, { name: 'А', pains: '', bio: 'там', habits: 'нове', updatedAt: '2026-02-01' });
  assert.deepStrictEqual(r.pull, { bio: 'там', habits: 'нове' });
  assert.deepStrictEqual(r.push, { pains: 'тут' });
});

test('синхронізація: проєкт KIRO звʼязується за назвою, чужі проєкти не тягнуться, аватари летять в обидва боки', async () => {
  await db.project.create({ data: { name: 'АвТест KIRO', slug: `selftest-av-kiro`, apiKey: `ads_avk_${Date.now()}` } });
  c2.projects.push({ id: 'c2-client', name: 'АвТест клієнт TG1' });
  const r = await call('POST', '/avatars/sync');
  assert.strictEqual(r.status, 200, JSON.stringify(r.json));
  assert.deepStrictEqual(r.json.data.projects.linked, ['АвТест KIRO']);
  assert.strictEqual(await db.project.count({ where: { name: 'АвТест клієнт TG1' } }), 0, 'проєкт клієнта не зʼявився в рекламі');
  const kiro = await db.project.findFirst({ where: { name: 'АвТест KIRO' } });
  assert.strictEqual(kiro.content2ProjectId, 'c2-kiro');
  const here = await db.audience.findMany({ where: { projectId: project.id } });
  assert.deepStrictEqual(here.map((a) => a.name).sort(), ['Максим', 'Тетяна']);
  assert.ok(c2.personas.find((p) => p.name === 'Тетяна' && p.pains === 'Звіти руками'), 'Тетяна поїхала в контент-платформу');
  const again = await call('POST', '/avatars/sync');
  assert.strictEqual(again.json.data.projects.linked.length, 0, 'повтор нічого не дублює');
  assert.strictEqual(await db.audience.count({ where: { projectId: project.id } }), 2);
});

test('аватар проходить шлях: реклама, сайт, бот; відповідь приймається лише з правильним ключем', async () => {
  const max = await db.audience.findFirst({ where: { projectId: project.id, name: 'Максим' } });
  avatarId = max.id;
  bundle = await db.bundle.create({ data: { projectId: project.id, name: 'Рутина', code: 'T1', audienceId: max.id, creativeIds: ['g1'], path: [{ key: 'site:lp' }, { key: 'flows:den' }] } });
  const r = await call('POST', `/avatars/${max.id}/analyze`, {});
  assert.strictEqual(r.status, 202, JSON.stringify(r.json));
  const steps = r.json.data.runs[0].steps;
  assert.deepStrictEqual(steps.map((s) => s.column), ['ad', 'site:lp', 'flows:den', 'sale']);
  assert.ok(steps[1].text.includes('Рутина зʼїдає вечори') && !steps[1].text.includes('secret'), 'видно текст сторінки без скриптів');
  const sent = flowCalls[0];
  assert.ok(sent.brief.includes('Заявки губляться') && sent.brief.includes('Крок 4'));
  assert.strictEqual((await call('POST', '/avatar-callback', { token: 'чужий', result: {} })).status, 404);
  const result = { steps: steps.map((s) => ({ n: s.n, emotion: 'втома', mood: 'neutral', thought: `думка ${s.n}`, continues: s.n < 3 })), leftAt: 3, wouldPay: false, story: 'Не дійшла до оплати', advice: [{ where: 'сайт, перший екран', change: 'Додайте приклад' }] };
  assert.strictEqual((await call('POST', '/avatar-callback', { token: sent.token, result: `\`\`\`json\n${JSON.stringify(result)}\n\`\`\`` })).status, 200);
  assert.strictEqual((await call('POST', '/avatar-callback', { token: sent.token, result })).status, 404, 'ключ одноразовий');
});

test('карта: коментарі аватара стоять під своїми кроками, поруч коментар власника й порада; історія нижче', async () => {
  await db.proposal.create({ data: { projectId: project.id, externalId: 't1-site', target: 'site', title: 'T1: переписати перший екран', details: 'Бо не читають' } });
  await db.experiment.create({ data: { projectId: project.id, code: 'T1', title: 'Перша спроба', hypothesis: 'Біль про вечори зачепить', status: 'lost', conclusion: 'Не зачепив' } });
  assert.strictEqual((await call('POST', '/comments', { bundleId: bundle.id, column: 'site:lp', text: 'Мені не подобається заголовок' })).status, 201);
  const r = await call('GET', `/board?from=${today}&to=${today}`);
  assert.strictEqual(r.status, 200, JSON.stringify(r.json));
  const lane = r.json.data.lanes.find((l) => l.bundle.id === bundle.id);
  assert.deepStrictEqual(lane.columns.map((c) => c.key), ['ad', 'site:lp', 'flows:den', 'sale']);
  const under = (col) => lane.comments.filter((c) => c.column === col).map((c) => c.who).sort();
  assert.deepStrictEqual(under('site:lp'), ['ai', 'avatar', 'avatar', 'owner'], 'на сайті: думка аватара, його порада, пропозиція, власник');
  assert.ok(lane.comments.some((c) => c.who === 'avatar' && c.column === 'flows:den' && c.leaves), 'видно, де аватар пішов');
  assert.strictEqual(lane.history[0].conclusion, 'Не зачепив');
  assert.strictEqual(r.json.data.avatars.find((a) => a.id === avatarId).content.cold, 4);
});

test('продажі кількістю з коментарем видно в аналітиці й на карті', async () => {
  assert.strictEqual((await call('POST', '/analytics/sales', { bundleId: bundle.id, qty: 0 })).status, 400);
  assert.strictEqual((await call('POST', '/analytics/sales', { bundleId: bundle.id, qty: 2, amount: 3000, note: 'з Instagram', soldAt: today })).status, 201);
  const a = (await call('GET', `/analytics?from=${today}&to=${today}`)).json.data;
  const b = a.bundles.find((x) => x.id === bundle.id);
  assert.deepStrictEqual([b.sales, b.revenue, b.daily[0].sales], [2, 3000, 2]);
  assert.strictEqual(a.sales[0].note, 'з Instagram');
  const lane = (await call('GET', `/board?from=${today}&to=${today}`)).json.data.lanes.find((l) => l.bundle.id === bundle.id);
  assert.strictEqual(lane.metrics.sales, 2);
});

test('сторінка ділиться на блоки, кнопки видно', () => {
  const blocks = pageBlocks('<body><section><h1>Заголовок сторінки тут</h1><button>Купити зараз</button></section></body>');
  assert.ok(blocks[0].includes('[Кнопка: Купити зараз]'));
});
