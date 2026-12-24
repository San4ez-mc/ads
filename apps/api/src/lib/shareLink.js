// Посилання на конкретну зв'язку, яке важко вгадати: у ньому підпис (HMAC), зроблений ключем сервера.
// Підробити або вгадати адресу неможливо, а відкрити її все одно можна лише після входу через SSO й з правом на проєкт.
const crypto = require('node:crypto');

function key() {
  const hex = String(process.env.ADS_SECRET_KEY || '');
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error('ADS_SECRET_KEY не задано');
  return crypto.createHash('sha256').update(`${hex}:share-v1`).digest();
}
const sign = (projectId, bundleId) => crypto.createHmac('sha256', key()).update(`${projectId}|${bundleId}`).digest('base64url').slice(0, 22);

function makeToken(projectId, bundleId) { return `${projectId}~${bundleId}~${sign(projectId, bundleId)}`; }

function readToken(token) {
  const [projectId, bundleId, sig] = String(token || '').split('~');
  if (!projectId || !bundleId || !sig) return null;
  const want = sign(projectId, bundleId);
  const a = Buffer.from(sig); const b = Buffer.from(want);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return { projectId, bundleId };
}

const publicUrl = (projectId, bundleId) => `${process.env.PUBLIC_URL || 'https://ads.fineko.space'}/b/${makeToken(projectId, bundleId)}`;

module.exports = { makeToken, readToken, publicUrl };
