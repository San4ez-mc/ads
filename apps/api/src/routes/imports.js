// Передача даних реклами з конектора Meta (Claude за розкладом), коли власний ключ Meta не працює.
// Лише запис статистики й структури в базу платформи: у рекламному кабінеті нічого не змінюється.
const express = require('express');
const { db } = require('@ads/db');
const { ValidationError } = require('@ads/errors');
const asyncHandler = require('../middleware/asyncHandler');
const { withRun, saveStructure, saveInsights } = require('../services/sync');

const router = express.Router();
const ID = /^\d{5,25}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX = 2000;

const list = (v, name) => {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.length > MAX) throw new ValidationError(`${name}: очікується список до ${MAX} рядків`);
  return v;
};
const ids = (row, fields, name) => { for (const f of fields) if (!ID.test(String(row?.[f] || ''))) throw new ValidationError(`${name}: поле ${f} — номер із кабінету`); };
const num = (v, name) => { const n = Number(v ?? 0); if (!Number.isFinite(n) || n < 0) throw new ValidationError(`${name}: невід'ємне число`); return n; };

router.post('/import/meta', asyncHandler(async (req, res) => {
  const b = req.body || {};
  const accountId = String(b.accountId || '').replace(/^act_/, '');
  const conn = await db.connection.findFirst({ where: { projectId: req.project.id, channel: 'meta', externalId: accountId } });
  if (!conn) throw new ValidationError('Такий рекламний кабінет у проєкті не підключений');
  const s = { campaigns: list(b.campaigns, 'campaigns'), adSets: list(b.adSets, 'adSets'), ads: list(b.ads, 'ads') };
  s.campaigns.forEach((c) => ids(c, ['externalId'], 'campaigns'));
  s.adSets.forEach((c) => ids(c, ['externalId', 'campaignExternalId'], 'adSets'));
  s.ads.forEach((c) => ids(c, ['externalId', 'campaignExternalId', 'adSetExternalId'], 'ads'));
  const rows = list(b.insights, 'insights').map((r) => {
    ids(r, ['adExternalId'], 'insights');
    if (!DAY.test(String(r.date || ''))) throw new ValidationError('insights: date у вигляді РРРР-ММ-ДД');
    const actions = {};
    for (const [k, v] of Object.entries(r.actions || {})) actions[k] = num(v, `actions.${k}`);
    return { adExternalId: String(r.adExternalId), date: r.date, spend: num(r.spend, 'spend'), currency: String(r.currency || conn.config?.check?.currency || 'UAH'), impressions: Math.round(num(r.impressions, 'impressions')), reach: Math.round(num(r.reach, 'reach')), clicks: Math.round(num(r.clicks, 'clicks')), linkClicks: Math.round(num(r.linkClicks, 'linkClicks')), frequency: r.frequency ? num(r.frequency, 'frequency') : null, actions };
  });
  // Кампанії, що вже належать іншому проєкту (напр. KIRO), у цей проєкт не повертаються: структура й цифри лишаються там, де власник їх розмістив.
  const owned = await db.campaign.findMany({ where: { projectId: { not: req.project.id }, externalId: { in: s.campaigns.map((c) => String(c.externalId)) } }, select: { externalId: true } });
  if (owned.length) {
    const skip = new Set(owned.map((c) => c.externalId));
    s.campaigns = s.campaigns.filter((c) => !skip.has(String(c.externalId)));
    s.adSets = s.adSets.filter((c) => !skip.has(String(c.campaignExternalId)));
    const gone = new Set(s.ads.filter((c) => skip.has(String(c.campaignExternalId))).map((c) => String(c.externalId)));
    s.ads = s.ads.filter((c) => !skip.has(String(c.campaignExternalId)));
    for (let i = rows.length - 1; i >= 0; i -= 1) if (gone.has(rows[i].adExternalId)) rows.splice(i, 1);
  }
  if (!s.campaigns.length && !s.ads.length && !rows.length) {
    if (owned.length) return res.json({ ok: true, data: { skippedOtherProject: owned.length } });
    throw new ValidationError('Нема що передавати');
  }
  const result = await withRun(req.project.id, conn.id, 'meta_import', async () => {
    const structure = await saveStructure(conn, s);
    const insights = await saveInsights(conn, rows);
    return { ...structure, ...insights };
  });
  if (!result.ok) throw new ValidationError(result.error);
  const fresh = await db.connection.findUnique({ where: { id: conn.id } });
  await db.connection.update({ where: { id: conn.id }, data: { config: { ...(fresh.config || {}), viaConnector: true } } });
  res.json({ ok: true, data: result.stats });
}));

module.exports = router;
