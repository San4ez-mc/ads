// Відкриття посилання на зв'язку: перевіряє підпис і право людини на проєкт, повертає куди перейти.
const express = require('express');
const { db } = require('@ads/db');
const { ForbiddenError, NotFoundError } = require('@ads/errors');
const asyncHandler = require('../middleware/asyncHandler');
const { sessionIdentity } = require('../middleware/resolveProject');
const { readToken, publicUrl } = require('../lib/shareLink');

const open = express.Router(); const scoped = express.Router();

open.get('/share/resolve', asyncHandler(async (req, res) => {
  const { identity, perms } = await sessionIdentity(req);
  const t = readToken(req.query.token);
  if (!t) throw new NotFoundError('Посилання', 'недійсне');
  const allowed = perms.role === 'superadmin' || (perms.role === 'user' && (perms.projectIds || []).includes(t.projectId));
  if (!allowed) throw new ForbiddenError('Немає доступу до цього проєкту');
  const bundle = await db.bundle.findFirst({ where: { id: t.bundleId, projectId: t.projectId }, select: { id: true } });
  if (!bundle) throw new NotFoundError('Зв\'язка', t.bundleId);
  res.json({ ok: true, data: { projectId: t.projectId, bundleId: t.bundleId } });
}));

/** Посилання для людини, що вже в проєкті (кнопка «Копіювати посилання» на зв'язці). */
scoped.get('/bundles/:id/share', asyncHandler(async (req, res) => {
  const bundle = await db.bundle.findFirst({ where: { id: req.params.id, projectId: req.project.id }, select: { id: true } });
  if (!bundle) throw new NotFoundError('Зв\'язка', req.params.id);
  res.json({ ok: true, data: { url: publicUrl(req.project.id, bundle.id) } });
}));

module.exports = { open, scoped };
