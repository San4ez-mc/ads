// Передача з конектора й пропозиції: повтор не створює дублів, неповні дані не затирають тексти, чуже відхиляється.
const test = require('node:test');
const assert = require('node:assert');
require('dotenv').config({ path: require('node:path').join(__dirname, '../../../.env') });
const { db } = require('@ads/db');
const { keyAllowed } = require('../src/lib/pageAccess');

let project; let api;

test.before(async () => {
  await db.project.deleteMany({ where: { slug: 'selftest-import' } });
  project = await db.project.create({ data: { name: 'Самоперевірка передачі', slug: 'selftest-import', apiKey: `ads_import_${Date.now()}` } });
  await db.connection.create({ data: { projectId: project.id, channel: 'meta', name: 'Кабінет', externalId: '111111', config: { paused: true }, status: 'error', lastError: 'API access blocked.' } });
  const express = require('express');
  const app = express(); app.use(express.json());
  app.use((req, res, next) => { req.project = project; req.actor = 'user:1'; next(); });
  app.use(require('../src/routes/imports'), require('../src/routes/proposals')); app.use(require('../src/middleware/errorHandler'));
  api = app.listen(0, '127.0.0.1'); await new Promise((r) => api.once('listening', r));
});

test.after(async () => { await db.project.deleteMany({ where: { slug: 'selftest-import' } }); api.closeAllConnections(); await new Promise((r) => api.close(r)); await db.$disconnect(); });

const call = (method, path, body) => fetch(`http://127.0.0.1:${api.address().port}${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then(async (r) => ({ status: r.status, json: await r.json() }));

const payload = {
  accountId: '111111',
  campaigns: [{ externalId: '200001', name: '[A1] Тест', effectiveStatus: 'PAUSED' }],
  adSets: [{ externalId: '300001', campaignExternalId: '200001', name: 'Група', dailyBudget: 200 }],
  ads: [{ externalId: '400001', campaignExternalId: '200001', adSetExternalId: '300001', name: 'Оголошення', body: 'Текст реклами' }],
  insights: [{ adExternalId: '400001', date: '2026-12-01', spend: 148.48, impressions: 6178, linkClicks: 126, actions: { landingViews: 78 } }],
};

test('передача з конектора: записує, повтор не дублює, неповні дані не затирають', async () => {
  const first = await call('POST', '/import/meta', payload);
  assert.strictEqual(first.status, 200, JSON.stringify(first.json));
  assert.strictEqual(first.json.data.saved, 1);
  const again = { ...payload, ads: [{ externalId: '400001', campaignExternalId: '200001', adSetExternalId: '300001', name: 'Оголошення' }] };
  await call('POST', '/import/meta', again);
  const ads = await db.ad.findMany({ where: { projectId: project.id }, include: { insights: true } });
  assert.strictEqual(ads.length, 1);
  assert.strictEqual(ads[0].body, 'Текст реклами');
  assert.strictEqual(ads[0].insights.length, 1);
  assert.strictEqual(Number(ads[0].insights[0].spend), 148.48);
  const conn = await db.connection.findFirst({ where: { projectId: project.id } });
  assert.ok(conn.status === 'ok' && conn.config.viaConnector && conn.config.paused);
  assert.strictEqual((await call('POST', '/import/meta', { ...payload, accountId: '999999' })).status, 400);
  assert.strictEqual((await call('POST', '/import/meta', { accountId: '111111', insights: [{ adExternalId: '400001', date: 'вчора' }] })).status, 400);
});

test('пропозиції: повтор оновлює й не повертає розглянуту в нові', async () => {
  const item = { externalId: 'a-1', target: 'flows', title: 'Заголовок', details: 'Що змінити' };
  assert.strictEqual((await call('POST', '/proposals', { items: [item] })).json.data.created, 1);
  const [row] = (await call('GET', '/proposals')).json.data.items;
  await call('PATCH', `/proposals/${row.id}`, { status: 'rejected' });
  await call('POST', '/proposals', { items: [{ ...item, details: 'Інакше' }] });
  const [after] = (await call('GET', '/proposals')).json.data.items;
  assert.ok(after.status === 'rejected' && after.details === 'Інакше');
  assert.strictEqual((await call('POST', '/proposals', { items: [{ ...item, target: 'x' }] })).status, 400);
  assert.ok(keyAllowed('POST', '/import/meta') && keyAllowed('POST', '/proposals') && !keyAllowed('PATCH', '/proposals/1') && !keyAllowed('POST', '/launches'));
});
