// Щоденний звіт власнику: перегляд (JSON + готовий текст) і ручне надсилання в Telegram.
const express = require('express');
const asyncHandler = require('../middleware/asyncHandler');
const { buildReport, formatText, sendReport } = require('../services/dailyReport');
const { logAction } = require('../services/journal');
const { ValidationError } = require('@ads/errors');
const { RULES } = require('../lib/kindRules');

const router = express.Router();
const okDate = (d) => (d === undefined ? undefined : /^\d{4}-\d{2}-\d{2}$/.test(String(d)) ? String(d) : (() => { throw new ValidationError('Дата: РРРР-ММ-ДД'); })());

router.get('/report/daily', asyncHandler(async (req, res) => {
  const r = await buildReport(req.project, okDate(req.query.date));
  res.json({ ok: true, data: { report: r, text: formatText(r), rules: RULES } });
}));

router.post('/report/daily/send', asyncHandler(async (req, res) => {
  const r = await buildReport(req.project, okDate(req.body?.date));
  const via = await sendReport(r);
  await logAction(req.project.id, req.actor, 'daily_report', { target: r.date, after: { via, manual: true } });
  res.json({ ok: true, data: { sent: true, via } });
}));

module.exports = router;
