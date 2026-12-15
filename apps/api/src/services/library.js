// Полиця креативів: усе з контент-платформи плюс те, що є в кабінеті без пари (завантажене прямо в Ads Manager).
// Звʼязок «креатив ↔ оголошення»: записаний платформою (заміна, нове оголошення, «Запуск»), а для старих — за збігом тексту.
const { db } = require('@ads/db');
const { contentCreatives, parseCreativeText } = require('./launch');
const { scrub } = require('../lib/secrets');
const { makeMatcher } = require('../lib/creativeMatch');
const { withPain } = require('../lib/pains');
const { inBundle } = require('../routes/bundles');

const SHOWN = ['ACTIVE', 'PAUSED', 'IN_PROCESS', 'PENDING_REVIEW', 'DISAPPROVED', 'WITH_ISSUES', 'CAMPAIGN_PAUSED', 'ADSET_PAUSED'];

async function library(project) {
  const [ads, launches, bundles, noteRows, audiences] = await Promise.all([
    db.ad.findMany({ where: { projectId: project.id, effectiveStatus: { in: SHOWN }, campaign: { effectiveStatus: { in: ['ACTIVE', 'IN_PROCESS', 'WITH_ISSUES'] } } }, include: { campaign: { select: { name: true } }, adSet: { select: { name: true } } } }),
    db.launch.findMany({ where: { projectId: project.id } }),
    db.bundle.findMany({ where: { projectId: project.id } }),
    db.creativeNote.findMany({ where: { projectId: project.id } }),
    db.audience.findMany({ where: { projectId: project.id }, select: { id: true, name: true } }),
  ]);
  const audName = new Map(audiences.map((a) => [a.id, a.name]));
  const notes = new Map(noteRows.map((n) => [n.key, n.text]));
  let creatives = []; let error = null;
  try { creatives = (await contentCreatives(project)).creatives; } catch (e) { error = scrub(e.message); }
  const byLaunch = new Map(launches.flatMap((l) => Object.entries(l.ids?.items || {}).filter(([, i]) => i.ad).map(([creativeId, i]) => [i.ad, creativeId])));
  const parsed = creatives.map((c) => ({ c, t: parseCreativeText(c.text) }));
  const match = makeMatcher(creatives, byLaunch);
  const matchOf = (a) => match(a)?.c.id || null;
  const view = (a) => ({ id: a.id, externalId: a.externalId, name: a.name, status: a.effectiveStatus, campaign: a.campaign.name, adSet: a.adSet.name });
  const inAds = new Map(); const loose = [];
  for (const a of ads) { const id = matchOf(a); if (id) inAds.set(id, [...(inAds.get(id) || []), view(a)]); else loose.push(a); }
  const usage = new Map();
  for (const b of bundles) for (const id of (Array.isArray(b.creativeIds) ? b.creativeIds : [])) usage.set(id, [...(usage.get(id) || []), b.code || b.name]);
  const avatarOf = (creativeId, adList, raw) => {
    const byIds = bundles.find((b) => audName.has(b.audienceId) && Array.isArray(b.creativeIds) && b.creativeIds.includes(creativeId));
    if (byIds) return audName.get(byIds.audienceId);
    for (const a of adList) { const b = bundles.find((x) => x.code && audName.has(x.audienceId) && inBundle(a.campaign, x.code)); if (b) return audName.get(b.audienceId); }
    return (raw && withPain(raw).pain?.persona) || null;
  };
  const items = [
    ...loose.map((a) => ({ id: `ad:${a.externalId}`, number: null, fromCabinet: true, headline: a.title || a.name, mediaUrl: a.imageUrl || a.thumbnailUrl, mediaType: 'image', problem: null, usable: false, bundles: [], ads: [view(a)], avatar: avatarOf(null, [view(a)], null) })),
    ...parsed.map(({ c, t }) => {
      const problem = c.violations?.length ? c.violations.join('; ') : c.status === 'draft' ? 'чернетка в контент-платформі' : !c.mediaUrl ? 'нема картинки' : null;
      return { id: c.id, number: c.number, fromCabinet: false, headline: t?.headline || c.hook || c.topic || 'без заголовка', mediaUrl: c.mediaUrl, mediaType: c.mediaType, problem, usable: !problem && c.mediaType === 'image', bundles: usage.get(c.id) || [], ads: inAds.get(c.id) || [], avatar: avatarOf(c.id, inAds.get(c.id) || [], c) };
    }),
  ];
  // Спершу те, що вже в рекламі, далі новіші.
  items.sort((x, y) => (y.ads.length ? 1 : 0) - (x.ads.length ? 1 : 0) || (y.number || 0) - (x.number || 0));
  const sets = await db.adSet.findMany({ where: { projectId: project.id, campaign: { effectiveStatus: 'ACTIVE' } }, include: { campaign: { select: { name: true, effectiveStatus: true, extCreatedAt: true } }, ads: { select: { linkUrl: true }, take: 1 } }, orderBy: { extCreatedAt: 'desc' }, take: 30 });
  for (const i of items) i.note = notes.get(i.id) || i.ads.map((a) => notes.get(`ad:${a.externalId}`)).find(Boolean) || '';
  return { items, error, adSets: sets.map((s) => ({ id: s.id, name: s.name, campaign: s.campaign.name, hasLink: !!s.ads[0]?.linkUrl })) };
}

module.exports = { library };
