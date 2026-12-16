// Продукти Ads → контент-платформа (дзеркало). Ads є джерелом: контент-платформа лише отримує.
// Нічого там не видаляє; помилки не ламають збереження картки, а повертаються текстом.
const { db } = require('@ads/db');
const c2 = require('../channels/content2');
const { decrypt, scrub } = require('../lib/secrets');
const { logAction } = require('./journal');

const ADS_URL = 'https://ads.fineko.space/products';

async function target(projectId) {
  const project = await db.project.findUnique({ where: { id: projectId } });
  const conn = await db.connection.findFirst({ where: { projectId, channel: 'content2', secretRead: { not: null } } });
  const pid = conn?.config?.projectId || project?.content2ProjectId || null;
  if (!conn || !pid) return null;
  return { url: conn.externalId, key: decrypt(conn.secretRead), pid };
}

const payload = (p) => ({
  adsProductId: p.id, adsUrl: `${ADS_URL}#${p.code}`, code: p.code, name: p.name, isActive: p.status === 'active', price: p.price, description: p.summary,
  audience: p.audience, pains: p.pains, transformation: p.transformation, benefits: (Array.isArray(p.advantages) ? p.advantages : []).join('\n'), priority: p.priority,
  utp: p.utp, landingUrl: p.landingUrl, presentationUrl: p.presentationUrl,
  leadMagnets: (p.leadMagnets || []).map((m) => ({ adsMagnetId: m.id, name: m.name, kind: m.kind, isActive: m.status === 'active', description: m.what, url: m.url, funnelSlug: m.botFunnel, botUsername: m.botUsername, baseStartParam: m.baseStartParam })),
});

/** Передати один продукт (productId) або всі продукти проєкту. Повертає { pushed, errors }. */
async function pushProducts(projectId, actor, productId) {
  const t = await target(projectId);
  if (!t) return { pushed: 0, errors: ['Контент-платформу для цього проєкту не підключено'] };
  const rows = await db.product.findMany({ where: { projectId, ...(productId ? { id: productId } : {}) }, include: { leadMagnets: { orderBy: { sortOrder: 'asc' } } }, orderBy: { sortOrder: 'asc' } });
  const out = { pushed: 0, errors: [] };
  for (const p of rows) {
    try { await c2.upsertProduct(t.url, t.key, t.pid, payload(p)); out.pushed += 1; }
    catch (e) { out.errors.push(`${p.name}: ${scrub(e.message)}`); }
  }
  if (!productId) await logAction(projectId, actor, 'products_pushed', { after: out });
  return out;
}

/** Після збереження картки: у фоні, без впливу на відповідь. */
function pushSoon(projectId, actor, productId) {
  pushProducts(projectId, actor, productId).catch(() => {});
}

module.exports = { pushProducts, pushSoon };
