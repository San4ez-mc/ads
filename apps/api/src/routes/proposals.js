// Пропозиції змін: що пропонує розбір цифр для реклами, сайту, воронки чи платформи.
// Запис нічого не змінює: власник розбирає список і вирішує. Стан міняє лише людина.
const express = require('express');
const { db } = require('@ads/db');
const { NotFoundError, ValidationError } = require('@ads/errors');
const asyncHandler = require('../middleware/asyncHandler');
const { logAction } = require('../services/journal');

const router = express.Router();
const TARGETS = ['ads', 'site', 'flows', 'platform'];
const STATUSES = ['new', 'accepted', 'done', 'rejected'];

router.get('/proposals', asyncHandler(async (req, res) => {
  const where = { projectId: req.project.id, ...(STATUSES.includes(req.query.status) ? { status: req.query.status } : {}) };
  const items = await db.proposal.findMany({ where, orderBy: [{ createdAt: 'desc' }, { priority: 'asc' }], take: 300 });
  res.json({ ok: true, data: { items } });
}));

router.post('/proposals', asyncHandler(async (req, res) => {
  const items = req.body?.items;
  if (!Array.isArray(items) || !items.length || items.length > 50) throw new ValidationError('items: від 1 до 50 пропозицій');
  const clean = items.map((i) => {
    const externalId = String(i?.externalId || '').trim();
    const title = String(i?.title || '').trim();
    const details = String(i?.details || '').trim();
    if (!/^[A-Za-z0-9._-]{3,80}$/.test(externalId)) throw new ValidationError('externalId: латиниця, цифри, крапка, дефіс (3–80)');
    if (!TARGETS.includes(i.target)) throw new ValidationError(`target: ${TARGETS.join(', ')}`);
    if (!title || title.length > 200) throw new ValidationError('title: 1–200 знаків');
    if (!details || details.length > 6000) throw new ValidationError('details: 1–6000 знаків');
    const priority = Math.min(3, Math.max(1, Math.round(Number(i.priority) || 2)));
    return { externalId, target: i.target, title, details, evidence: i.evidence ? String(i.evidence).slice(0, 3000) : null, priority };
  });
  let created = 0;
  for (const { externalId, ...data } of clean) {
    const key = { projectId_externalId: { projectId: req.project.id, externalId } };
    if (!(await db.proposal.findUnique({ where: key }))) created += 1;
    // Повтор оновлює текст і цифри, але не повертає вже розглянуту пропозицію в «нові».
    await db.proposal.upsert({ where: key, update: data, create: { ...data, externalId, projectId: req.project.id } });
  }
  res.json({ ok: true, data: { created, updated: clean.length - created } });
}));

router.patch('/proposals/:id', asyncHandler(async (req, res) => {
  const cur = await db.proposal.findFirst({ where: { id: req.params.id, projectId: req.project.id } });
  if (!cur) throw new NotFoundError('Proposal', req.params.id);
  const status = String(req.body?.status || cur.status);
  if (!STATUSES.includes(status)) throw new ValidationError(`status: ${STATUSES.join(', ')}`);
  const note = req.body?.note === undefined ? cur.note : String(req.body.note).slice(0, 2000) || null;
  const item = await db.proposal.update({ where: { id: cur.id }, data: { status, note } });
  await logAction(req.project.id, req.actor, 'proposal_changed', { target: cur.title, before: { status: cur.status }, after: { status } });
  res.json({ ok: true, data: item });
}));

module.exports = router;
