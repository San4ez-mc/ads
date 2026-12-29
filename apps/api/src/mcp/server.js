// MCP Ads: керування картою, зв'язками, аватарами, продуктами й усіма сторінками з Claude.
// Це тонкий шар над тим самим API, що й адмінка: ті самі запобіжники, журнал і перевірки правил Meta.
// Гроші й кабінет Meta (/actions, /launches, ключі, ліміти) тут ЗАБОРОНЕНІ: вони лише з окремим «так» власника.
const crypto = require('node:crypto');
const { z } = require('zod');
const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { WebStandardStreamableHTTPServerTransport } = require('@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js');
const { db } = require('@ads/db');
const { publicUrl } = require('../lib/shareLink');

const PORT = () => Number(process.env.PORT || 4900);
const MAX_CHARS = 60000;

const eq = (a, b) => { const x = Buffer.from(String(a)); const y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

/** Шлях заборонений для MCP (гроші, кабінет Meta, ключі, ліміти). Перевіряється й тут, і в resolveProject. */
function mcpDenied(method, path) {
  const m = String(method).toUpperCase(); const p = String(path);
  if (/^\/(connections|actions)(\/|$)/.test(p)) return true;
  if (/^\/launches(\/|$)/.test(p) && m !== 'GET') return true;
  if (/^\/project(\/|$)/.test(p) && m !== 'GET') return true;
  return false;
}

async function projectOf(ref) {
  const r = String(ref || 'fineko');
  const p = await db.project.findFirst({ where: { OR: [{ id: r }, { slug: r }] } });
  if (!p) throw new Error(`Проєкт «${r}» не знайдено. Дивіться list_projects`);
  return p;
}

async function call(method, path, { project, query, body } = {}) {
  const p = await projectOf(project);
  const q = new URLSearchParams({ ...Object.fromEntries(Object.entries(query || {}).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => [k, String(v)])), projectId: p.id });
  const res = await fetch(`http://127.0.0.1:${PORT()}/api${path}?${q}`, {
    method, headers: { Authorization: `Bearer ${process.env.ADS_MCP_KEY}`, 'Content-Type': 'application/json' },
    body: body !== undefined && method !== 'GET' ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(120000),
  });
  const json = await res.json().catch(() => null);
  if (!json || json.ok === false) throw new Error(json?.error?.message || `HTTP ${res.status}`);
  return json.data;
}

const text = (data) => { let s = typeof data === 'string' ? data : JSON.stringify(data, null, 1); if (s.length > MAX_CHARS) s = `${s.slice(0, MAX_CHARS)}\n…обрізано (${s.length} знаків). Звузьте запит: query або period.`; return { content: [{ type: 'text', text: s }] }; };
/** Відповідь без обрізання: `at` (шлях через крапку, напр. bundles або lanes.0.ads), `pick` (які поля лишити в елементах),
 *  `limit`/`offset` (сторінки масиву). Без них великі відповіді не обрізаються, а повертається план: які поля і скільки в них елементів. */
function shape(data, { at, pick, limit, offset } = {}) {
  let cur = data;
  for (const k of String(at || '').split('.').filter(Boolean)) { if (cur === null || typeof cur !== 'object' || !(k in cur)) throw new Error(`У відповіді нема «${k}». Викличте без at, щоб побачити поля`); cur = cur[k]; }
  const keep = (x) => (pick && x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(String(pick).split(',').map((s) => s.trim()).filter(Boolean).map((k) => [k, x[k]])) : x);
  if (Array.isArray(cur)) {
    const o = Math.max(0, Number(offset) || 0); const n = Math.min(500, Math.max(1, Number(limit) || (pick ? 200 : 100)));
    return { total: cur.length, offset: o, limit: n, next: o + n < cur.length ? o + n : null, items: cur.slice(o, o + n).map(keep) };
  }
  if (JSON.stringify(cur).length <= MAX_CHARS) return pick ? keep(cur) : cur;
  if (cur && typeof cur === 'object') {
    return { note: 'Відповідь завелика. Візьміть потрібну частину: параметр at (напр. один із ключів нижче), limit, offset, pick (поля через кому).',
      keys: Object.fromEntries(Object.entries(cur).map(([k, v]) => [k, Array.isArray(v) ? `список, ${v.length} елементів` : v && typeof v === 'object' ? `об'єкт, ключів ${Object.keys(v).length}` : v])) };
  }
  return cur;
}
const fail = (e) => ({ isError: true, content: [{ type: 'text', text: `Помилка: ${e.message}` }] });

const base = {
  project: z.string().optional().describe('Проєкт: slug або id. За замовчуванням fineko. Дивіться list_projects'),
  id: z.string().optional().describe('Номер (id) сутності, якщо шлях його вимагає'),
  id2: z.string().optional().describe('Другий номер у шляху (наприклад, продаж клієнта)'),
  query: z.record(z.string(), z.string()).optional().describe('Параметри адреси, наприклад {from:"2026-12-01",to:"2026-12-24",kind:"..."}'),
  body: z.record(z.string(), z.any()).optional().describe('Тіло запиту (поля, як у відповідній формі адмінки)'),
  at: z.string().optional().describe('Лише для великих відповідей: частина відповіді за шляхом через крапку (напр. bundles). Без at завелика відповідь повертає перелік полів'),
  limit: z.coerce.number().optional().describe('Скільки елементів списку повернути (за замовчуванням 100, до 500)'),
  offset: z.coerce.number().optional().describe('З якого елемента списку починати (сторінки: next з попередньої відповіді)'),
  pick: z.string().optional().describe('Які поля лишити в кожному елементі, через кому (напр. id,code,name,spend)'),
};

// [назва, опис, метод, шлях]
const TOOLS = [
  // Карта й огляд
  ['get_board', 'Карта по зв\'язках: усі зв\'язки, колонки кроків, цифри, коментарі, аватари без зв\'язки. Параметри query: from,to,archived,kind', 'GET', '/board'],
  ['get_map', 'Дані карти (кроки, оголошення, цифри). query: from,to,bundle,product,audience,kind,all', 'GET', '/map'],
  ['get_map_plan', 'Карта-план: креативи, що вже запущені й що чекають. query як у get_map', 'GET', '/map/plan'],
  ['get_map_library', 'Полиця карти: креативи й групи, яких ще нема на карті', 'GET', '/map/library'],
  ['analyze_map', 'Підказки карти («Аналізувати»): де зливаються гроші, які площадки вимкнути. Лише читання', 'GET', '/map/analyze'],
  ['get_links', 'Усі посилання: лендінги, воронки, креативи, оголошення в Ads Manager по продуктах і аватарах', 'GET', '/links'],
  ['get_overview', 'Огляд проєкту: підключення, витрати, стан синхронізації', 'GET', '/overview'],
  ['get_analytics', 'Аналітика зв\'язок і продажів', 'GET', '/analytics'],
  ['list_ads', 'Оголошення з цифрами. query: from,to', 'GET', '/ads'],
  ['get_journal', 'Журнал дій у платформі', 'GET', '/journal'],
  ['get_daily_report', 'Денний звіт. query: date', 'GET', '/report/daily'],
  ['get_advice', 'Поради платформи', 'GET', '/advice'],
  ['list_sync_runs', 'Історія синхронізацій', 'GET', '/sync/runs'],
  // Зв'язки, аудиторії, кроки
  ['list_bundles', 'Усі зв\'язки', 'GET', '/bundles'],
  ['create_bundle', 'Створити зв\'язку. body: name, code, audienceId, product, promise, angle, hypothesis, path, stopRule, targets, creativeIds, status, kind', 'POST', '/bundles'],
  ['update_bundle', 'Змінити зв\'язку (id). body: будь-які поля зв\'язки, зокрема creativeIds, status, verdict', 'PATCH', '/bundles/:id'],
  ['delete_bundle', 'Видалити зв\'язку (id). Незворотно: спершу узгодьте з власником', 'DELETE', '/bundles/:id'],
  ['list_audiences', 'Аудиторії (аватари у платформі)', 'GET', '/audiences'],
  ['create_audience', 'Створити аудиторію. body: name, description тощо', 'POST', '/audiences'],
  ['update_audience', 'Змінити аудиторію (id)', 'PATCH', '/audiences/:id'],
  ['sync_audiences', 'Підтягнути аудиторії з кабінету', 'POST', '/audiences/sync'],
  ['list_elements', 'Елементи шляху: сайти, боти, кроки', 'GET', '/elements'],
  ['patch_step', 'Змінити крок елемента: id = номер елемента, id2 = ключ кроку. body: поля кроку', 'PATCH', '/elements/:id/steps/:id2'],
  // Аватари
  ['list_avatars', 'Аватари', 'GET', '/avatars'],
  ['create_avatar', 'Створити аватар. body: name, product, опис тощо', 'POST', '/avatars'],
  ['update_avatar', 'Змінити аватар (id)', 'PATCH', '/avatars/:id'],
  ['sync_avatars', 'Синхронізувати аватари з контент-платформою', 'POST', '/avatars/sync'],
  ['analyze_avatar', 'Пройти зв\'язку аватара й проаналізувати (id). body: {bundleId}', 'POST', '/avatars/:id/analyze'],
  ['avatar_profile', 'Скласти профіль аватара (id)', 'POST', '/avatars/:id/profile'],
  // Продукти й магніти
  ['list_products', 'Продукти', 'GET', '/products'],
  ['create_product', 'Створити продукт', 'POST', '/products'],
  ['update_product', 'Змінити продукт (id)', 'PATCH', '/products/:id'],
  ['sync_products', 'Синхронізувати продукти з контент-платформою', 'POST', '/products/sync'],
  ['create_lead_magnet', 'Додати лід-магніт до продукту (id = продукт)', 'POST', '/products/:id/lead-magnets'],
  ['update_lead_magnet', 'Змінити лід-магніт (id)', 'PATCH', '/lead-magnets/:id'],
  ['delete_lead_magnet', 'Видалити лід-магніт (id)', 'DELETE', '/lead-magnets/:id'],
  // Коментарі, продажі, нотатки
  ['add_comment', 'Коментар на карті. body: bundleId (або null), column, text', 'POST', '/comments'],
  ['update_comment', 'Змінити коментар (id)', 'PATCH', '/comments/:id'],
  ['delete_comment', 'Видалити коментар (id)', 'DELETE', '/comments/:id'],
  ['add_bundle_sale', 'Записати продаж зв\'язки. body: bundleId, qty, amount, note, soldAt', 'POST', '/analytics/sales'],
  ['delete_bundle_sale', 'Видалити запис продажу (id)', 'DELETE', '/analytics/sales/:id'],
  ['list_notes', 'Нотатки', 'GET', '/notes'],
  ['save_note', 'Зберегти нотатку', 'PUT', '/notes'],
  // Історія, пропозиції, клієнти
  ['list_experiments', 'Історія тестів', 'GET', '/experiments'],
  ['create_experiment', 'Записати тест в історію', 'POST', '/experiments'],
  ['update_experiment', 'Змінити запис історії (id)', 'PATCH', '/experiments/:id'],
  ['delete_experiment', 'Видалити запис історії (id)', 'DELETE', '/experiments/:id'],
  ['list_proposals', 'Пропозиції', 'GET', '/proposals'],
  ['create_proposal', 'Записати пропозицію', 'POST', '/proposals'],
  ['update_proposal', 'Змінити пропозицію (id): статус, нотатка', 'PATCH', '/proposals/:id'],
  ['list_clients', 'Клієнти (ручні позначки)', 'GET', '/clients'],
  ['create_client', 'Додати клієнта', 'POST', '/clients'],
  ['update_client', 'Змінити клієнта (id)', 'PATCH', '/clients/:id'],
  ['delete_client', 'Видалити клієнта (id)', 'DELETE', '/clients/:id'],
  ['add_client_sale', 'Додати продаж клієнту (id)', 'POST', '/clients/:id/sales'],
  ['delete_client_sale', 'Видалити продаж клієнта (id, id2)', 'DELETE', '/clients/:id/sales/:id2'],
  // Креативи, сайти, синхронізація
  ['list_creatives', 'Креативи з контент-платформи', 'GET', '/creatives'],
  ['order_creatives', 'Замовити нові креативи в контент-платформі. body: text, dryRun', 'POST', '/creatives/order'],
  ['list_sites', 'Сайти', 'GET', '/sites'],
  ['send_site_edit', 'Відправити правку сайту', 'POST', '/sites/edits'],
  ['run_sync', 'Запустити синхронізацію даних з кабінету (лише читання Meta)', 'POST', '/sync/run'],
  ['list_launches', 'Запуски кампаній (лише перегляд; запуск і увімкнення тут заборонені)', 'GET', '/launches'],
];

function buildServer() {
  const server = new McpServer({ name: 'fineko-ads', version: '1.0.0' });
  server.registerTool('list_projects', { description: 'Проєкти Ads (slug, id, назва)', inputSchema: {} }, async () => {
    try { return text((await db.project.findMany({ select: { id: true, slug: true, name: true } }))); } catch (e) { return fail(e); }
  });
  server.registerTool('bundle_share_link', { description: 'Захищене посилання на зв\'язку: відкриває карту саме на ній (після входу). id = номер зв\'язки або її код (KS1, I3…)', inputSchema: { project: base.project, id: z.string() } }, async ({ project, id }) => {
    try {
      const p = await projectOf(project);
      const b = await db.bundle.findFirst({ where: { projectId: p.id, OR: [{ id }, { code: id }] }, select: { id: true, code: true, name: true } });
      if (!b) throw new Error('Зв\'язку не знайдено');
      return text({ code: b.code, name: b.name, url: publicUrl(p.id, b.id) });
    } catch (e) { return fail(e); }
  });
  for (const [name, description, method, tpl] of TOOLS) {
    server.registerTool(name, { description, inputSchema: base }, async ({ project, id, id2, query, body, at, limit, offset, pick }) => {
      try {
        let path = tpl;
        if (path.includes(':id') && !id) throw new Error('Потрібен id');
        if (path.includes(':id2') && !id2) throw new Error('Потрібен id2');
        path = path.replace(':id2', encodeURIComponent(id2 || '')).replace(':id', encodeURIComponent(id || ''));
        if (mcpDenied(method, path)) throw new Error('Заборонено для MCP');
        const out = await call(method, path, { project, query, body: method === 'GET' ? undefined : (body || {}) });
        return text(method === 'GET' ? shape(out, { at, pick, limit, offset }) : out);
      } catch (e) { return fail(e); }
    });
  }
  server.registerTool('ads_api', {
    description: 'Запасний вихід: будь-який інший шлях API Ads (без /api). Заборонено: /actions, /connections, зміни /project, запуск і зміни /launches. Для всього іншого краще іменовані інструменти',
    inputSchema: { project: base.project, method: z.enum(['GET', 'POST', 'PATCH', 'PUT', 'DELETE']), path: z.string().describe('Наприклад /board'), query: base.query, body: base.body, at: base.at, limit: base.limit, offset: base.offset, pick: base.pick },
  }, async ({ project, method, path, query, body, at, limit, offset, pick }) => {
    try {
      if (!path.startsWith('/') || path.includes('..') || path.includes('?')) throw new Error('Шлях має починатися з / і без ? та ..');
      if (mcpDenied(method, path)) throw new Error('Заборонено для MCP');
      const out = await call(method, path, { project, query, body });
      return text(method === 'GET' ? shape(out, { at, pick, limit, offset }) : out);
    } catch (e) { return fail(e); }
  });
  return server;
}

/** Express-обробник /mcp (без стану: на кожен запит свій сервер). Вхід лише з ключем ADS_MCP_KEY. */
async function handle(req, res) {
  const key = process.env.ADS_MCP_KEY;
  const m = /^Bearer\s+(.+)$/i.exec(req.header('authorization') || '');
  // Другий вхід для власних конекторів Claude (вони не вміють заголовок): секрет у адресі /mcp/<секрет>, окремий ADS_MCP_URL_KEY (можна відкликати).
  const urlKey = process.env.ADS_MCP_URL_KEY;
  const byUrl = !!(req.params && req.params.secret && urlKey && urlKey.length >= 32 && eq(req.params.secret, urlKey));
  if (!key || key.length < 32 || (!byUrl && (!m || !eq(m[1].trim(), key)))) return res.status(401).json({ jsonrpc: '2.0', error: { code: -32001, message: 'Немає доступу' }, id: null });
  if (req.method !== 'POST') return res.status(405).json({ jsonrpc: '2.0', error: { code: -32000, message: 'Лише POST' }, id: null });
  const server = buildServer();
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  try {
    const headers = new Headers(); for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : String(v));
    const request = new Request(`http://127.0.0.1:${PORT()}/mcp`, { method: 'POST', headers, body: JSON.stringify(req.body ?? {}) });
    const out = await transport.handleRequest(request, { parsedBody: req.body });
    const buf = Buffer.from(await out.arrayBuffer());
    res.statusCode = out.status;
    res.setHeader('Content-Type', out.headers.get('content-type') || 'application/json');
    res.setHeader('Content-Length', String(buf.length));
    res.setHeader('Cache-Control', 'no-store');
    res.end(buf);
  } finally { await transport.close(); await server.close(); }
}

module.exports = { handle, mcpDenied, eq, TOOLS };
