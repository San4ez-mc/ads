// Звернення до «мозку» аватара (воронка Flows ads-avatar). Запит іде туди, відповідь вертається на /api/avatar-callback
// з одноразовим ключем. Ключів ШІ платформа реклами не тримає: вони у воронці.
const crypto = require('node:crypto');
const { db } = require('@ads/db');
const { ValidationError } = require('@ads/errors');
const logger = require('@ads/logger');
const { scrub } = require('../lib/secrets');
const { cardText, describe, filled, TEXT_FIELDS } = require('../lib/avatars');
const { buildSteps } = require('./walkSteps');

const STALE_MS = 10 * 60 * 1000;
const DAY_LIMIT = 60; // запобіжник витрат на ШІ: звернень на проєкт за добу
const flowUrl = () => process.env.AVATAR_FLOW_URL || 'https://flows.fineko.space/webhook/bot/ads-avatar';
const baseUrl = () => String(process.env.ADMIN_BASE_URL || 'https://ads.fineko.space').replace(/\/+$/, '');

/** Запуски, що не дочекались відповіді, позначаємо помилкою, щоб кнопка не «крутилась» вічно. */
async function expireStale(projectId) {
  await db.avatarRun.updateMany({ where: { projectId, status: 'running', createdAt: { lt: new Date(Date.now() - STALE_MS) } }, data: { status: 'error', error: 'Воронка не відповіла за 10 хвилин. Спробуйте ще раз.', finishedAt: new Date() } });
}

async function guard(project, audienceId, task, bundleId) {
  await expireStale(project.id);
  const busy = await db.avatarRun.findFirst({ where: { audienceId, task, bundleId: bundleId || null, status: 'running' } });
  if (busy) throw new ValidationError('Аватар уже це робить, зачекайте хвилину');
  const today = await db.avatarRun.count({ where: { projectId: project.id, createdAt: { gt: new Date(Date.now() - 86400000) } } });
  if (today >= DAY_LIMIT) throw new ValidationError(`За добу вже ${DAY_LIMIT} звернень до ШІ. Спробуйте завтра`);
}

async function send(run, brief) {
  try {
    const res = await fetch(flowUrl(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ task: run.task, brief, callbackUrl: `${baseUrl()}/api/avatar-callback`, token: run.token }), signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  } catch (e) {
    await db.avatarRun.update({ where: { id: run.id }, data: { status: 'error', error: scrub(`Воронка Flows недоступна: ${e.message}`), finishedAt: new Date() } });
  }
  return db.avatarRun.findUnique({ where: { id: run.id } });
}

const create = (project, audience, task, extra = {}) => db.avatarRun.create({ data: { projectId: project.id, audienceId: audience.id, task, token: crypto.randomBytes(24).toString('hex'), ...extra } });

/** Аватар проходить зв'язку. */
async function startWalk(project, audience, bundle) {
  await guard(project, audience.id, 'walk', bundle.id);
  const { steps, warnings } = await buildSteps(project, bundle);
  if (!steps.length) throw new ValidationError(`Нема чого проходити: у зв'язці «${bundle.name}» немає ні креативів, ні сторінки, ні бота. ${warnings.join(' ')}`.trim());
  const run = await create(project, audience, 'walk', { bundleId: bundle.id, steps, warnings });
  const brief = [
    '=== ТИ ===', cardText(audience),
    '=== ЩО ТОБІ ПРОПОНУЮТЬ ===', [bundle.product && `Продукт: ${bundle.product}`, bundle.promise && `Обіцянка: ${bundle.promise}`].filter(Boolean).join('\n') || 'невідомо, дізнаєшся з кроків',
    `=== КРОКИ (${steps.length}) ===`,
    ...steps.map((s) => `--- Крок ${s.n}. ${s.title}${s.image ? ' (з картинкою, тексту на ній ти не бачиш повністю)' : ''}\n${s.text}`),
  ].join('\n\n');
  return send(run, brief);
}

/** Домалювати живу картку. */
async function startProfile(project, audience) {
  await guard(project, audience.id, 'profile');
  const bundles = await db.bundle.findMany({ where: { audienceId: audience.id }, select: { product: true, promise: true, angle: true } });
  const offer = bundles.map((b) => [b.product, b.promise, b.angle].filter(Boolean).join('. ')).filter(Boolean).join('\n') || 'автоматизація бізнес-процесів для власників малого бізнесу';
  const run = await create(project, audience, 'profile');
  return send(run, `=== ЩО ВЖЕ ВІДОМО ===\n\n${cardText(audience)}\n\n=== ЩО МИ ЇЙ ПРОДАЄМО ===\n\n${offer}`);
}

async function startPortrait(project, audience, prompt) {
  await guard(project, audience.id, 'portrait');
  const run = await create(project, audience, 'portrait');
  const base = prompt || [audience.gender === 'чоловік' ? 'Ukrainian man' : audience.gender === 'жінка' ? 'Ukrainian woman' : 'Ukrainian person', audience.age && `${audience.age} years old`, audience.occupation && `works as: ${audience.occupation}`].filter(Boolean).join(', ');
  return send(run, `Candid photorealistic portrait, natural light, real skin texture, slightly tired but alive expression, shot on a phone, no text, no logos. ${base}`.replace(/\s+/g, ' ').slice(0, 900));
}

/** Модель інколи вертає JSON рядком чи в ```-обгортці. */
function parseResult(raw) {
  if (raw && typeof raw === 'object') return raw;
  const s = String(raw || '');
  const a = s.indexOf('{'); const b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}

const str = (v, max) => String(Array.isArray(v) ? v.join('\n') : v ?? '').trim().slice(0, max);

function normalizeWalk(r, total) {
  const steps = (Array.isArray(r.steps) ? r.steps : []).map((s) => ({
    n: Number(s.n), emotion: str(s.emotion, 60), mood: ['good', 'neutral', 'bad'].includes(s.mood) ? s.mood : 'neutral',
    thought: str(s.thought, 900), objection: str(s.objection, 500), continues: s.continues !== false,
  })).filter((s) => s.n >= 1 && s.n <= total && s.thought);
  if (!steps.length) return null;
  const leftAt = Number(r.leftAt) >= 1 && Number(r.leftAt) <= total ? Number(r.leftAt) : null;
  return {
    steps, leftAt, wouldPay: r.wouldPay === true, story: str(r.story, 1500),
    advice: (Array.isArray(r.advice) ? r.advice : []).map((a) => ({ where: str(a?.where, 160), change: str(a?.change ?? a, 800) })).filter((a) => a.change).slice(0, 8),
  };
}

const photoPath = (id, key) => `${baseUrl()}/api/avatar-photo/${id}/${key}`;

async function savePhoto(audienceId, buffer) {
  const key = crypto.randomBytes(12).toString('hex');
  return db.audience.update({ where: { id: audienceId }, data: { photoData: buffer, photoKey: key, photoUrl: photoPath(audienceId, key) } });
}

/** Розпізнає лише PNG, JPEG і WebP. */
function imageType(buf) {
  if (buf.length > 12 && buf.subarray(0, 4).toString('hex') === '89504e47') return 'image/png';
  if (buf.length > 3 && buf.subarray(0, 3).toString('hex') === 'ffd8ff') return 'image/jpeg';
  if (buf.length > 12 && buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  return null;
}

const fail = (run, error) => db.avatarRun.update({ where: { id: run.id }, data: { status: 'error', error, finishedAt: new Date() } });

/** Відповідь воронки. Ключ одноразовий: після відповіді запуск уже не «running», повтор нічого не змінить. */
async function applyCallback({ token, result, imageBase64 }) {
  const run = token ? await db.avatarRun.findUnique({ where: { token: String(token) }, include: { audience: true } }) : null;
  if (!run || run.status !== 'running') return false;
  if (run.task === 'portrait') {
    const buf = Buffer.from(String(imageBase64 || ''), 'base64');
    if (!imageType(buf)) { await fail(run, 'Картинка не намалювалась (можливо, закінчився баланс генерації)'); return true; }
    await savePhoto(run.audienceId, buf);
    await db.avatarRun.update({ where: { id: run.id }, data: { status: 'done', finishedAt: new Date() } });
    return true;
  }
  const parsed = parseResult(result);
  if (run.task === 'walk') {
    const walk = parsed && normalizeWalk(parsed, run.steps.length);
    if (!walk) { await fail(run, 'ШІ відповів не за формою. Натисніть ще раз.'); return true; }
    await db.avatarRun.update({ where: { id: run.id }, data: { status: 'done', result: walk, finishedAt: new Date() } });
    return true;
  }
  if (!parsed) { await fail(run, 'ШІ відповів не за формою. Натисніть ще раз.'); return true; }
  // Картка: дописуємо лише порожнє, написане людиною не чіпаємо.
  const a = run.audience; const data = {};
  for (const k of TEXT_FIELDS) if (k !== 'photoUrl' && !filled(a[k]) && filled(parsed[k])) data[k] = str(parsed[k], 4000);
  if (!a.age && Number(parsed.age) > 15 && Number(parsed.age) < 90) data.age = Math.round(Number(parsed.age));
  if (Object.keys(data).length) await db.audience.update({ where: { id: a.id }, data: { ...data, description: describe({ ...a, ...data }) || a.description } });
  await db.avatarRun.update({ where: { id: run.id }, data: { status: 'done', result: { filled: Object.keys(data) }, finishedAt: new Date() } });
  if (!a.photoUrl) {
    const project = await db.project.findUnique({ where: { id: run.projectId } });
    await startPortrait(project, { ...a, ...data }, str(parsed.portraitPrompt, 700)).catch((e) => logger.warn?.(`portrait: ${e.message}`));
  }
  return true;
}

module.exports = { startWalk, startProfile, startPortrait, applyCallback, expireStale, savePhoto, imageType, parseResult };
