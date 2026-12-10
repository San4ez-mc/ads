// Шлях клієнта очима аватара: оголошення → сторінки сайту → повідомлення бота. Беремо те, що справді бачить людина.
// Сторінка читається простим запитом без виконання скриптів: у статистику сайту, піксель і заявки нічого не потрапляє.
const { db } = require('@ads/db');
const c2 = require('../channels/content2');
const flows = require('../channels/flows');
const { decrypt, scrub } = require('../lib/secrets');
const { inBundle } = require('../routes/bundles');

const MAX_STEPS = 18;
const cut = (s, n) => (String(s || '').length > n ? `${String(s).slice(0, n)}…` : String(s || ''));

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', laquo: '«', raquo: '»', hellip: '…', rarr: '→', times: '×' };
const decode = (s) => s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
  if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ' '; }
  return ENTITIES[e.toLowerCase()] ?? ' ';
});

/** Видимий текст сторінки, поділений на блоки за секціями й заголовками. */
function pageBlocks(html) {
  const body = String(html).replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|svg|noscript|template|head)\b[\s\S]*?<\/\1>/gi, ' ');
  const parts = body.split(/(?=<section\b|<h1\b|<h2\b)/i);
  const blocks = [];
  for (const part of parts) {
    const text = decode(part
      .replace(/<(a|button)\b[^>]*>([\s\S]*?)<\/\1>/gi, (m, tag, inner) => { const t = inner.replace(/<[^>]+>/g, ' ').trim(); return t ? `\n[Кнопка: ${t}]\n` : ' '; })
      .replace(/<\/(p|div|li|h[1-6]|section|tr|br)>|<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, ' '))
      .replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
    if (text.length < 15) continue;
    const prev = blocks[blocks.length - 1];
    if (prev && prev.length + text.length < 450) blocks[blocks.length - 1] = `${prev}\n${text}`; else blocks.push(text);
  }
  return blocks;
}

/** Сторінки, що малюються скриптом (квіз): дістаємо українські фрази з коду сторінки. */
function scriptPhrases(html) {
  const found = [];
  for (const script of String(html).match(/<script\b[^>]*>[\s\S]*?<\/script>/gi) || []) {
    for (const m of script.matchAll(/(["'`])((?:(?!\1)[^\\\n]){12,200})\1/g)) if (/[а-яіїєґ]{3,}\s+[а-яіїєґ]/i.test(m[2])) found.push(m[2].replace(/<[^>]+>/g, ' ').trim());
  }
  return [...new Set(found)].slice(0, 40);
}

const privateHost = (h) => h === 'localhost' || /^[\d.]+$/.test(h) || h.includes(':') || h.endsWith('.local') || h.endsWith('.internal') || !h.includes('.');

async function fetchPage(url) {
  const u = new URL(url);
  const local = process.env.AVATAR_ALLOW_LOCAL === '1';
  if (!local && (u.protocol !== 'https:' || privateHost(u.hostname))) throw new Error('Адреса сторінки не схожа на публічний сайт');
  const res = await fetch(u, { headers: { 'User-Agent': 'FINEKO-Ads-avatar/1.0 (preview bot)' }, signal: AbortSignal.timeout(15000), redirect: 'follow' });
  if (!res.ok) throw new Error(`сторінка відповіла ${res.status}`);
  return (await res.text()).slice(0, 600000);
}

async function adSteps(project, bundle, warnings) {
  const ads = await db.ad.findMany({ where: { projectId: project.id }, include: { campaign: { select: { name: true } } }, orderBy: { extCreatedAt: 'desc' } });
  const mine = ads.filter((a) => inBundle(a.campaign.name, bundle.code));
  mine.sort((a, b) => (b.effectiveStatus === 'ACTIVE') - (a.effectiveStatus === 'ACTIVE'));
  const seen = new Set(); const steps = [];
  for (const a of mine) {
    const key = `${a.title}|${a.body}`;
    if (seen.has(key) || (!a.body && !a.title)) continue;
    seen.add(key);
    steps.push({ kind: 'ad', title: `Оголошення «${a.name}»`, text: [a.title && `Заголовок: ${a.title}`, a.body].filter(Boolean).join('\n'), image: a.imageUrl || a.thumbnailUrl || null, link: a.linkUrl || null });
    if (steps.length === 2) break;
  }
  const ids = Array.isArray(bundle.creativeIds) ? bundle.creativeIds : [];
  if (!steps.length && ids.length) {
    try {
      const conn = await db.connection.findFirst({ where: { projectId: project.id, channel: 'content2', secretRead: { not: null } } });
      if (conn) {
        const list = await c2.creatives(conn.externalId, decrypt(conn.secretRead), conn.config?.projectId || project.content2ProjectId, 200);
        for (const c of list.filter((x) => ids.includes(x.id)).slice(0, 2)) steps.push({ kind: 'ad', title: `Креатив №${c.number} (ще не запущений)`, text: [c.hook && `На картинці: ${c.hook}`, String(c.text || '').replace(/^Основний текст:\s*/i, '')].filter(Boolean).join('\n'), image: c.mediaType === 'image' ? c.mediaUrl : null });
      }
    } catch (e) { warnings.push(`Креативи з контент-платформи не завантажились: ${scrub(e.message)}`); }
  }
  if (!steps.length) warnings.push('У зв\'язці нема ні оголошень, ні креативів: аватар почав одразу з сайту чи бота.');
  return steps;
}

async function siteSteps(element, adLinks, warnings) {
  const domain = element.config?.domain;
  if (!domain) { warnings.push(`Сайт «${element.name}»: не знаю адреси, пропущено.`); return []; }
  const host = String(domain).replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  // Якщо оголошення веде на конкретну сторінку цього сайту (напр. квіз), показуємо саме її.
  let url = /^https?:\/\//.test(domain) ? domain : `https://${host}/`;
  for (const l of adLinks) { try { const u = new URL(l); if (u.hostname.replace(/^www\./, '') === host.replace(/^www\./, '')) { url = `${u.origin}${u.pathname}`; break; } } catch { /* криве посилання */ } }
  try {
    const html = await fetchPage(url);
    let blocks = pageBlocks(html);
    if (blocks.join('').length < 500) { const phrases = scriptPhrases(html); if (phrases.length) blocks = [...blocks, `Запитання й відповіді на сторінці:\n${phrases.join('\n')}`]; }
    if (!blocks.length) { warnings.push(`Сторінка ${url} порожня без скриптів: аватар її не побачив.`); return []; }
    // Не більше шести кроків на сторінку: перші блоки по одному, решту разом.
    if (blocks.length > 6) blocks = [...blocks.slice(0, 5), cut(blocks.slice(5).join('\n\n'), 1800)];
    return blocks.map((text, i) => ({ kind: 'site', title: i === 0 ? `Сайт ${host}: перший екран` : `Сайт ${host}: далі по сторінці (${i + 1})`, text: cut(text, 1800), link: url }));
  } catch (e) { warnings.push(`Сторінку ${url} відкрити не вдалось: ${e.message}`); return []; }
}

async function botSteps(project, element, warnings) {
  const conn = await db.connection.findFirst({ where: { projectId: project.id, channel: 'flows', secretRead: { not: null } } });
  if (!conn) { warnings.push('Боти Flows не підключені: тексти бота аватар не бачив.'); return []; }
  try {
    const [funnel] = await flows.fetchScript(conn.externalId, decrypt(conn.secretRead), [element.ref]);
    if (!funnel?.messages?.length) { warnings.push(`Бот «${element.name}»: не знайшов повідомлень.`); return []; }
    const show = (m) => [m.file && `[Файл: ${m.file}]`, m.text, m.buttons?.length && m.buttons.map((b) => `[Кнопка: ${b}]`).join(' ')].filter(Boolean).join('\n');
    const msgs = funnel.messages.filter((m) => m.kind !== 'pause');
    const first = msgs.slice(0, 6).map((m, i) => ({ kind: m.kind === 'payment' ? 'pay' : 'bot', title: `Бот «${funnel.name}»: ${m.kind === 'payment' ? 'оплата' : `повідомлення ${i + 1}`}`, text: cut(show(m), 900) }));
    // Оплату показуємо завжди, навіть якщо вона глибоко в боті.
    const pay = msgs.slice(6).find((m) => m.kind === 'payment');
    return pay ? [...first, { kind: 'pay', title: `Бот «${funnel.name}»: оплата`, text: cut(show(pay), 900) }] : first;
  } catch (e) { warnings.push(`Тексти бота «${element.name}» не завантажились: ${scrub(e.message)}`); return []; }
}

/** Кроки шляху зв'язки по порядку. */
async function buildSteps(project, bundle) {
  const warnings = [];
  const steps = (await adSteps(project, bundle, warnings)).map((s) => ({ ...s, column: 'ad' }));
  const adLinks = steps.map((s) => s.link).filter(Boolean);
  const elements = await db.element.findMany({ where: { projectId: project.id } });
  const byKey = new Map(elements.map((e) => [`${e.type}:${e.ref}`, e]));
  for (const [i, p] of (Array.isArray(bundle.path) ? bundle.path : []).entries()) {
    const el = p.key && byKey.get(p.key);
    const column = el ? p.key : `note:${i}`;
    let found = [];
    if (el?.type === 'site') found = await siteSteps(el, adLinks, warnings);
    else if (el?.type === 'flows') found = await botSteps(project, el, warnings);
    else if (p.note || el) found = [{ kind: 'other', title: el?.name || 'Наступний крок', text: p.note || el?.name }];
    steps.push(...found.map((s) => ({ ...s, column: s.kind === 'pay' ? 'sale' : column })));
  }
  return { steps: steps.slice(0, MAX_STEPS).map((s, i) => ({ n: i + 1, ...s })), warnings };
}

module.exports = { buildSteps, pageBlocks, scriptPhrases };
