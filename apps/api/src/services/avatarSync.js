// «Синхронізувати з контент-платформою»: ті самі проєкти і ті самі аватари з обох боків.
// Нічого не видаляє. Порожнє не затирає заповнене (lib/avatars.js → merge).
const crypto = require('node:crypto');
const { db } = require('@ads/db');
const c2 = require('../channels/content2');
const { decrypt, scrub } = require('../lib/secrets');
const { merge, describe, ALL_FIELDS } = require('../lib/avatars');
const { logAction } = require('./journal');

const norm = (s) => String(s || '').trim().toLowerCase();
const c2IdOf = (project, conn) => conn?.config?.projectId || project.content2ProjectId || null;

async function connectionOf(projectId) {
  return db.connection.findFirst({ where: { projectId, channel: 'content2', secretRead: { not: null } } });
}

/** Підключення контент-платформи для нового проєкту: той самий ключ, інший номер проєкту. */
async function ensureConnection(project, c2ProjectId, base) {
  const cur = await connectionOf(project.id);
  if (cur) return cur;
  return db.connection.create({ data: { projectId: project.id, channel: 'content2', name: 'Контент-платформа', externalId: base.externalId, secretRead: base.secretRead, config: { projectId: c2ProjectId }, status: 'ok', lastCheckAt: new Date() } });
}

/** Проєкти: чого нема тут — створюємо тут, чого нема там — створюємо там. */
async function syncProjects(base, baseC2Id, actor) {
  const url = base.externalId; const key = decrypt(base.secretRead);
  const remote = await c2.projects(url, key);
  const local = await db.project.findMany({ orderBy: { createdAt: 'asc' } });
  const conns = await db.connection.findMany({ where: { channel: 'content2' } });
  const linkOf = new Map(local.map((p) => [p.id, c2IdOf(p, conns.find((c) => c.projectId === p.id))]));
  const taken = new Set([...linkOf.values()].filter(Boolean));
  const out = { linked: [], createdHere: [], createdThere: [], errors: [] };

  for (const r of remote) {
    if (taken.has(r.id)) continue;
    const same = local.find((p) => !linkOf.get(p.id) && norm(p.name) === norm(r.name));
    if (same) {
      await db.project.update({ where: { id: same.id }, data: { content2ProjectId: r.id } });
      await ensureConnection(same, r.id, base);
      linkOf.set(same.id, r.id); out.linked.push(same.name);
    } else {
      const slug = `c2-${crypto.randomBytes(4).toString('hex')}`;
      // Новий проєкт отримує стандартні запобіжники: режим «проба», самостійність 0, ліміт 10 доларів.
      const p = await db.project.create({ data: { name: r.name, slug, apiKey: `ads_${crypto.randomBytes(24).toString('hex')}`, content2ProjectId: r.id } });
      await ensureConnection(p, r.id, base);
      await logAction(p.id, actor, 'project_created', { after: { name: r.name, from: 'content2' } });
      out.createdHere.push(r.name);
    }
    taken.add(r.id);
  }

  const remoteIds = new Set(remote.map((r) => r.id));
  for (const p of local) {
    const id = linkOf.get(p.id);
    if (id && remoteIds.has(id)) { await ensureConnection(p, id, base); continue; }
    if (id) continue; // прив'язаний до вимкненого проєкту: не чіпаємо
    try {
      const made = await c2.createProject(url, key, p.name, baseC2Id);
      await db.project.update({ where: { id: p.id }, data: { content2ProjectId: made.id } });
      await ensureConnection(p, made.id, base);
      (made.created ? out.createdThere : out.linked).push(p.name);
    } catch (e) { out.errors.push(`${p.name}: ${scrub(e.message)}`); }
  }
  return out;
}

const clean = (obj) => Object.fromEntries(Object.entries(obj).filter(([k]) => ALL_FIELDS.includes(k)));

/** Аватари одного проєкту в обидва боки. */
async function syncAvatars(project, actor) {
  const conn = await connectionOf(project.id);
  const pid = c2IdOf(project, conn);
  if (!conn || !pid) return null;
  const url = conn.externalId; const key = decrypt(conn.secretRead);
  const personas = await c2.personas(url, key, pid);
  const auds = await db.audience.findMany({ where: { projectId: project.id } });
  const stats = { project: project.name, toAds: [], toContent: [], updatedHere: [], updatedThere: [] };
  const used = new Set();

  for (const p of personas) {
    let mine = auds.find((a) => a.content2PersonaId === p.id) || auds.find((a) => !a.content2PersonaId && !used.has(a.id) && norm(a.name) === norm(p.name));
    if (!mine) {
      const data = clean(p);
      await db.audience.create({ data: { ...data, name: p.name, projectId: project.id, content2PersonaId: p.id, description: describe(p) || null, targeting: { countries: ['UA'] } } });
      stats.toAds.push(p.name);
      continue;
    }
    used.add(mine.id);
    const { pull, push } = merge(mine, p);
    if (Object.keys(push).length) { await c2.upsertPersona(url, key, pid, { ...push, name: push.name || pull.name || mine.name, personaId: p.id }); stats.updatedThere.push(mine.name); }
    if (Object.keys(pull).length || !mine.content2PersonaId) {
      const next = { ...mine, ...pull };
      await db.audience.update({ where: { id: mine.id }, data: { ...pull, content2PersonaId: p.id, description: describe(next) || mine.description } });
      if (Object.keys(pull).length) stats.updatedHere.push(next.name);
    }
  }

  const remoteIds = new Set(personas.map((p) => p.id));
  for (const a of auds) {
    if (used.has(a.id) || (a.content2PersonaId && remoteIds.has(a.content2PersonaId))) continue;
    const body = Object.fromEntries(ALL_FIELDS.filter((k) => a[k] !== null && a[k] !== undefined).map((k) => [k, a[k]]));
    // Стара аудиторія без окремих полів: її опис лягає в «Болі».
    if (!a.pains && a.description) body.pains = a.description;
    const r = await c2.upsertPersona(url, key, pid, body);
    await db.audience.update({ where: { id: a.id }, data: { content2PersonaId: r.id, pains: a.pains || a.description || null } });
    stats.toContent.push(a.name);
  }
  return stats;
}

/**
 * @param {object} project поточний проєкт (з нього беремо ключ контент-платформи)
 * @param {{ allProjects: boolean }} opts власник синхронізує все; інші — лише свій проєкт
 */
async function syncEverything(project, actor, { allProjects }) {
  const base = await connectionOf(project.id);
  if (!base) throw Object.assign(new Error('Контент-платформу ще не підключено: «Підключення» → «Додати контент-платформу»'), { code: 'NOT_CONNECTED' });
  let projects = null;
  if (allProjects) projects = await syncProjects(base, c2IdOf(project, base), actor);
  const targets = allProjects ? await db.project.findMany({ orderBy: { createdAt: 'asc' } }) : [project];
  const avatars = []; const errors = [...(projects?.errors || [])];
  for (const t of targets) {
    try { const s = await syncAvatars(t, actor); if (s) avatars.push(s); }
    catch (e) { errors.push(`${t.name}: ${scrub(e.message)}`); }
  }
  await logAction(project.id, actor, 'avatars_sync', { after: { projects, avatars, errors } });
  return { projects, avatars, errors };
}

module.exports = { syncEverything, syncAvatars };
