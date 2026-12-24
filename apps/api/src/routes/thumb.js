// Мініатюри креативів. Оригінали в контент-платформі важать кілька мегабайтів, а карта показує їх 56×70 пікселів.
// Тут картинка один раз стискається й лежить на диску; далі браузер бере кілька десятків кілобайтів.
// Без входу (картинка в <img> не несе cookie), тому дозволено лише адреси контент-платформи й лише з /uploads/ (захист від SSRF).
const express = require('express');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const asyncHandler = require('../middleware/asyncHandler');

const router = express.Router();
const ORIGIN = new URL(process.env.CONTENT2_ORIGIN || 'https://content2.fineko.space').origin;
const DIR = path.join(__dirname, '../../../../.cache/thumbs');
const MAX_BYTES = 25 * 1024 * 1024;
const inflight = new Map();
// Не більше 3 одночасних стискань, щоб відкриття карти з десятками нових картинок не навантажувало сервер.
let running = 0; const queue = [];
const slot = () => new Promise((ok) => { if (running < 3) { running += 1; ok(); } else queue.push(ok); });
const release = () => { const next = queue.shift(); if (next) next(); else running -= 1; };

async function build(url, w, file) {
  await slot();
  try { await buildNow(url, w, file); } finally { release(); }
}

async function buildNow(url, w, file) {
  const res = await fetch(url, { signal: AbortSignal.timeout(25000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_BYTES) throw new Error('завелика картинка');
  const sharp = require('sharp');
  const out = await sharp(buf, { failOn: 'none' }).rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: 72 }).toBuffer();
  await fs.mkdir(DIR, { recursive: true });
  await fs.writeFile(`${file}.tmp`, out); await fs.rename(`${file}.tmp`, file);
}

router.get('/thumb', asyncHandler(async (req, res) => {
  let u; try { u = new URL(String(req.query.u || '')); } catch { return res.status(400).end(); }
  if (u.origin !== ORIGIN || !u.pathname.startsWith('/uploads/')) return res.status(400).end();
  const w = Math.min(800, Math.max(64, Number(req.query.w) || 240));
  const file = path.join(DIR, `${crypto.createHash('sha1').update(`${u.href}|${w}`).digest('hex')}.webp`);
  try {
    const have = await fs.stat(file).then(() => true, () => false);
    if (!have) {
      const key = file; if (!inflight.has(key)) inflight.set(key, build(u.href, w, file).finally(() => inflight.delete(key)));
      await inflight.get(key);
    }
  } catch { return res.redirect(302, u.href); } // не вдалось стиснути: віддаємо оригінал, лише повільніше
  res.set('Cache-Control', 'public, max-age=31536000, immutable').type('image/webp');
  res.sendFile(file);
}));

module.exports = router;
