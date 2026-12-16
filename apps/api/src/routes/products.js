// Продукти й лід-магніти: маркетингова картка, з якої беруть реклама, лендінги й контент-платформа.
// Ціни й комісії партнерам лишаються в партнерському кабінеті (це вітрина); тут усе, що потрібно, щоб писати про продукт.
const express = require('express');
const { db } = require('@ads/db');
const { NotFoundError, ValidationError } = require('@ads/errors');
const asyncHandler = require('../middleware/asyncHandler');
const { logAction } = require('../services/journal');
const { pushProducts, pushSoon } = require('../services/productSync');

const router = express.Router();

const STATUSES = ['active', 'draft', 'paused'];
const MAGNET_KINDS = ['quiz', 'pdf', 'bot', 'table', 'audit', 'other'];
const clip = (v, n) => String(v ?? '').trim().slice(0, n);
const orNull = (v, n) => clip(v, n) || null;
const url = (v) => { const s = clip(v, 500); if (!s) return null; if (!/^https?:\/\//i.test(s)) throw new ValidationError('Посилання має починатися з http:// або https://'); return s; };
const list = (v) => (Array.isArray(v) ? v : String(v ?? '').split('\n')).map((x) => clip(x, 600)).filter(Boolean).slice(0, 20);

function productData(b, create) {
  const d = {};
  if (create || b.name !== undefined) { d.name = clip(b.name, 160); if (!d.name) throw new ValidationError('Назва продукту обов\'язкова'); }
  if (create || b.code !== undefined) { d.code = clip(b.code, 40).toLowerCase().replace(/[^a-z0-9-]/g, ''); if (!d.code) throw new ValidationError('Код продукту: латиниця, цифри, дефіс'); }
  if (b.status !== undefined) { if (!STATUSES.includes(b.status)) throw new ValidationError('Невідомий стан продукту'); d.status = b.status; }
  if (b.serviceCode !== undefined) d.serviceCode = orNull(b.serviceCode, 40);
  if (b.price !== undefined) d.price = orNull(b.price, 160);
  if (b.summary !== undefined) d.summary = orNull(b.summary, 4000);
  if (b.audience !== undefined) d.audience = orNull(b.audience, 4000);
  if (b.pains !== undefined) d.pains = orNull(b.pains, 4000);
  if (b.transformation !== undefined) d.transformation = orNull(b.transformation, 4000);
  if (b.priority !== undefined) { const n = b.priority === null || b.priority === '' ? null : Number(b.priority); if (n !== null && !(Number.isInteger(n) && n > 0 && n < 100)) throw new ValidationError('Пріоритет — ціле число від 1'); d.priority = n; }
  if (b.utp !== undefined) d.utp = orNull(b.utp, 2000);
  if (b.advantages !== undefined) d.advantages = list(b.advantages);
  if (b.imageUrl !== undefined) d.imageUrl = url(b.imageUrl);
  if (b.landingUrl !== undefined) d.landingUrl = url(b.landingUrl);
  if (b.presentationUrl !== undefined) d.presentationUrl = url(b.presentationUrl);
  if (b.notes !== undefined) d.notes = orNull(b.notes, 4000);
  if (b.competitors !== undefined) d.competitors = (Array.isArray(b.competitors) ? b.competitors : []).slice(0, 20).map((c) => ({ name: clip(c?.name, 200), what: clip(c?.what, 1000), weakness: clip(c?.weakness, 1000), source: clip(c?.source, 300) })).filter((c) => c.name);
  return d;
}

function magnetData(b, create) {
  const d = {};
  if (create || b.name !== undefined) { d.name = clip(b.name, 160); if (!d.name) throw new ValidationError('Назва лід-магніту обов\'язкова'); }
  if (b.kind !== undefined) { if (!MAGNET_KINDS.includes(b.kind)) throw new ValidationError('Невідомий вид лід-магніту'); d.kind = b.kind; }
  if (b.status !== undefined) { if (!STATUSES.includes(b.status)) throw new ValidationError('Невідомий стан'); d.status = b.status; }
  if (b.keyword !== undefined) d.keyword = orNull(b.keyword, 60);
  if (b.price !== undefined) d.price = orNull(b.price, 80);
  if (b.what !== undefined) d.what = orNull(b.what, 2000);
  if (b.url !== undefined) d.url = url(b.url);
  if (b.botFunnel !== undefined) d.botFunnel = orNull(b.botFunnel, 120);
  if (b.botUsername !== undefined) d.botUsername = orNull(b.botUsername, 80);
  if (b.baseStartParam !== undefined) d.baseStartParam = orNull(b.baseStartParam, 120);
  if (b.notes !== undefined) d.notes = orNull(b.notes, 2000);
  return d;
}

const publicMagnet = (m) => ({ id: m.id, productId: m.productId, name: m.name, kind: m.kind, status: m.status, keyword: m.keyword, price: m.price, what: m.what, url: m.url, botFunnel: m.botFunnel, botUsername: m.botUsername, baseStartParam: m.baseStartParam, notes: m.notes });
const publicProduct = (p, avatarCount) => ({
  id: p.id, code: p.code, name: p.name, status: p.status, serviceCode: p.serviceCode, price: p.price, summary: p.summary, audience: p.audience, pains: p.pains, transformation: p.transformation, priority: p.priority, utp: p.utp,
  advantages: Array.isArray(p.advantages) ? p.advantages : [], imageUrl: p.imageUrl, landingUrl: p.landingUrl, presentationUrl: p.presentationUrl, notes: p.notes,
  competitors: Array.isArray(p.competitors) ? p.competitors : [], updatedAt: p.updatedAt, avatarCount,
  leadMagnets: (p.leadMagnets || []).map(publicMagnet),
});

router.get('/products', asyncHandler(async (req, res) => {
  const [products, avatars] = await Promise.all([
    db.product.findMany({ where: { projectId: req.project.id }, include: { leadMagnets: { orderBy: { sortOrder: 'asc' } } }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }),
    db.audience.findMany({ where: { projectId: req.project.id }, select: { product: true } }),
  ]);
  const count = (p) => avatars.filter((a) => a.product && (a.product === p.name || a.product.startsWith(`${p.name}:`))).length;
  res.json({ ok: true, data: { products: products.map((p) => publicProduct(p, count(p))), magnetKinds: MAGNET_KINDS } });
}));

// Передати всі продукти проєкту в контент-платформу (перше наповнення й ручна повторна передача).
router.post('/products/sync', asyncHandler(async (req, res) => {
  res.json({ ok: true, data: await pushProducts(req.project.id, req.actor) });
}));

router.post('/products', asyncHandler(async (req, res) => {
  const d = productData(req.body || {}, true);
  if (await db.product.findFirst({ where: { projectId: req.project.id, code: d.code } })) throw new ValidationError('Продукт із таким кодом уже є');
  const p = await db.product.create({ data: { ...d, projectId: req.project.id }, include: { leadMagnets: true } });
  await logAction(req.project.id, req.actor, 'product_created', { target: p.name });
  pushSoon(req.project.id, req.actor, p.id);
  res.json({ ok: true, data: publicProduct(p, 0) });
}));

async function ownProduct(req) {
  const p = await db.product.findFirst({ where: { id: req.params.id, projectId: req.project.id }, include: { leadMagnets: true } });
  if (!p) throw new NotFoundError('Product', req.params.id);
  return p;
}

router.patch('/products/:id', asyncHandler(async (req, res) => {
  const cur = await ownProduct(req);
  const d = productData(req.body || {}, false);
  if (d.code && d.code !== cur.code && await db.product.findFirst({ where: { projectId: req.project.id, code: d.code } })) throw new ValidationError('Продукт із таким кодом уже є');
  const p = await db.product.update({ where: { id: cur.id }, data: d, include: { leadMagnets: { orderBy: { sortOrder: 'asc' } } } });
  await logAction(req.project.id, req.actor, 'product_updated', { target: p.name, fields: Object.keys(d) });
  pushSoon(req.project.id, req.actor, p.id);
  res.json({ ok: true, data: publicProduct(p, null) });
}));

router.post('/products/:id/lead-magnets', asyncHandler(async (req, res) => {
  const p = await ownProduct(req);
  const m = await db.leadMagnet.create({ data: { ...magnetData(req.body || {}, true), productId: p.id, projectId: req.project.id, sortOrder: p.leadMagnets.length } });
  await logAction(req.project.id, req.actor, 'lead_magnet_created', { target: `${p.name}: ${m.name}` });
  pushSoon(req.project.id, req.actor, p.id);
  res.json({ ok: true, data: publicMagnet(m) });
}));

router.patch('/lead-magnets/:id', asyncHandler(async (req, res) => {
  const cur = await db.leadMagnet.findFirst({ where: { id: req.params.id, projectId: req.project.id } });
  if (!cur) throw new NotFoundError('LeadMagnet', req.params.id);
  const m = await db.leadMagnet.update({ where: { id: cur.id }, data: magnetData(req.body || {}, false) });
  await logAction(req.project.id, req.actor, 'lead_magnet_updated', { target: m.name });
  pushSoon(req.project.id, req.actor, m.productId);
  res.json({ ok: true, data: publicMagnet(m) });
}));

router.delete('/lead-magnets/:id', asyncHandler(async (req, res) => {
  const cur = await db.leadMagnet.findFirst({ where: { id: req.params.id, projectId: req.project.id } });
  if (!cur) throw new NotFoundError('LeadMagnet', req.params.id);
  await db.leadMagnet.delete({ where: { id: cur.id } });
  await logAction(req.project.id, req.actor, 'lead_magnet_deleted', { target: cur.name });
  res.json({ ok: true, data: { id: cur.id } });
}));

module.exports = router;
