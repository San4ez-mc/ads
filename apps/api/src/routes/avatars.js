// Аватари клієнтів: картки, синхронізація з контент-платформою, проходження шляху і всі їхні коментарі.
const express = require('express');
const { db } = require('@ads/db');
const { NotFoundError, ValidationError } = require('@ads/errors');
const asyncHandler = require('../middleware/asyncHandler');
const { ALL_FIELDS, LABELS, PROFILE_GROUPS, cleanProfile, publicAvatar, describe } = require('../lib/avatars');
const { syncEverything } = require('../services/avatarSync');
const runs = require('../services/avatarRuns');
const { logAction } = require('../services/journal');

const router = express.Router(); // у межах проєкту
const open = express.Router(); // без входу: відповідь воронки (одноразовий ключ) і портрет (адреса з випадковим ключем)

const publicRun = (r) => ({ id: r.id, audienceId: r.audienceId, bundleId: r.bundleId, task: r.task, status: r.status, steps: r.steps, result: r.result, warnings: r.warnings, error: r.error, createdAt: r.createdAt, finishedAt: r.finishedAt });

async function own(req) {
  const a = await db.audience.findFirst({ where: { id: req.params.id, projectId: req.project.id } });
  if (!a) throw new NotFoundError('Avatar', req.params.id);
  return a;
}

function fields(body) {
  const data = {};
  for (const k of ALL_FIELDS) {
    if (body[k] === undefined || k === 'photoUrl') continue;
    if (k === 'age') { const n = body.age === null || body.age === '' ? null : Number(body.age); if (n !== null && !(Number.isInteger(n) && n > 0 && n < 120)) throw new ValidationError('Вік — ціле число'); data.age = n; continue; }
    data[k] = String(body[k] || '').trim().slice(0, k === 'name' ? 160 : 4000) || null;
  }
  if (body.product !== undefined) data.product = String(body.product || '').trim().slice(0, 160) || null;
  if (body.profile !== undefined) data.profile = cleanProfile(body.profile);
  return data;
}

router.get('/avatars', asyncHandler(async (req, res) => {
  await runs.expireStale(req.project.id);
  const [auds, bundles, list, c2] = await Promise.all([
    db.audience.findMany({ where: { projectId: req.project.id }, orderBy: { createdAt: 'asc' } }),
    db.bundle.findMany({ where: { projectId: req.project.id }, select: { id: true, name: true, code: true, status: true, audienceId: true }, orderBy: { createdAt: 'asc' } }),
    db.avatarRun.findMany({ where: { projectId: req.project.id }, orderBy: { createdAt: 'desc' }, take: 300 }),
    db.connection.count({ where: { projectId: req.project.id, channel: 'content2', secretRead: { not: null } } }),
  ]);
  const avatars = auds.map((a) => {
    const mine = list.filter((r) => r.audienceId === a.id);
    const lastOther = mine.find((r) => r.task !== 'walk');
    return {
      ...publicAvatar(a),
      bundles: bundles.filter((b) => b.audienceId === a.id),
      walks: mine.filter((r) => r.task === 'walk').map(publicRun),
      working: mine.filter((r) => r.status === 'running').map((r) => r.task),
      lastError: lastOther?.status === 'error' ? lastOther.error : null,
    };
  });
  res.json({ ok: true, data: { avatars, bundles, labels: LABELS, profileGroups: PROFILE_GROUPS, contentConnected: c2 > 0 } });
}));

router.post('/avatars', asyncHandler(async (req, res) => {
  const data = fields(req.body || {});
  if (!data.name) throw new ValidationError('Як звати аватара?');
  const a = await db.audience.create({ data: { ...data, projectId: req.project.id, description: describe(data) || null, targeting: { countries: ['UA'] } } });
  await logAction(req.project.id, req.actor, 'avatar_created', { target: a.name });
  res.status(201).json({ ok: true, data: publicAvatar(a) });
}));

router.patch('/avatars/:id', asyncHandler(async (req, res) => {
  const cur = await own(req);
  const data = fields(req.body || {});
  if (data.name === null) throw new ValidationError('Імʼя не може бути порожнє');
  const a = await db.audience.update({ where: { id: cur.id }, data: { ...data, description: describe({ ...cur, ...data }) || cur.description } });
  await logAction(req.project.id, req.actor, 'avatar_changed', { target: a.name });
  res.json({ ok: true, data: publicAvatar(a) });
}));

router.post('/avatars/sync', asyncHandler(async (req, res) => {
  try {
    res.json({ ok: true, data: await syncEverything(req.project, req.actor, { allProjects: req.access?.role === 'superadmin' }) });
  } catch (e) {
    if (e.code === 'NOT_CONNECTED') throw new ValidationError(e.message);
    throw e;
  }
}));

// «Проаналізувати»: аватар проходить обрану зв'язку, а без вибору — всі свої.
router.post('/avatars/:id/analyze', asyncHandler(async (req, res) => {
  const a = await own(req);
  const wanted = req.body?.bundleId ? String(req.body.bundleId) : null;
  const bundles = await db.bundle.findMany({ where: { projectId: req.project.id, ...(wanted ? { id: wanted } : { audienceId: a.id }) }, orderBy: { createdAt: 'asc' }, take: 4 });
  if (!bundles.length) throw new ValidationError(wanted ? 'Зв\'язку не знайдено' : `${a.name} ще не стоїть у жодній зв'язці: оберіть зв'язку, яку пройти`);
  const started = []; const problems = [];
  for (const b of bundles) {
    try { started.push(publicRun(await runs.startWalk(req.project, a, b))); }
    catch (e) { if (bundles.length === 1) throw e; problems.push(e.message); }
  }
  if (!started.length) throw new ValidationError(problems.join(' '));
  await logAction(req.project.id, req.actor, 'avatar_walk', { target: a.name, after: { bundles: bundles.map((b) => b.name) } });
  res.status(202).json({ ok: true, data: { runs: started, problems } });
}));

router.post('/avatars/:id/profile', asyncHandler(async (req, res) => {
  const a = await own(req);
  res.status(202).json({ ok: true, data: publicRun(await runs.startProfile(req.project, a)) });
}));

router.post('/avatars/:id/portrait', asyncHandler(async (req, res) => {
  const a = await own(req);
  res.status(202).json({ ok: true, data: publicRun(await runs.startPortrait(req.project, a)) });
}));

// Власне фото замість намальованого.
router.post('/avatars/:id/photo', express.json({ limit: '1mb' }), asyncHandler(async (req, res) => {
  const a = await own(req);
  const m = /^data:image\/(?:png|jpe?g|webp);base64,(.+)$/i.exec(String(req.body?.dataUrl || ''));
  const buf = m ? Buffer.from(m[1], 'base64') : null;
  if (!buf || !runs.imageType(buf)) throw new ValidationError('Потрібна картинка PNG, JPG або WebP');
  const saved = await runs.savePhoto(a.id, buf);
  await logAction(req.project.id, req.actor, 'avatar_photo', { target: a.name });
  res.json({ ok: true, data: publicAvatar(saved) });
}));

open.post('/avatar-callback', express.json({ limit: '15mb' }), asyncHandler(async (req, res) => {
  const accepted = await runs.applyCallback(req.body || {});
  res.status(accepted ? 200 : 404).json(accepted ? { ok: true, data: {} } : { ok: false, error: { code: 'NOT_FOUND', message: 'Такого запиту нема' } });
}));

open.get('/avatar-photo/:id/:key', asyncHandler(async (req, res) => {
  const a = await db.audience.findUnique({ where: { id: req.params.id }, select: { photoData: true, photoKey: true } });
  if (!a?.photoData || a.photoKey !== req.params.key) throw new NotFoundError('Photo', req.params.id);
  const buf = Buffer.from(a.photoData);
  res.set({ 'Content-Type': runs.imageType(buf) || 'application/octet-stream', 'Cache-Control': 'public, max-age=31536000, immutable' }).send(buf);
}));

module.exports = router;
module.exports.open = open;
