// «Посилання»: усе, що власник відкриває руками, в одному місці — лендінг, воронка, креатив, оголошення в Meta,
// по продуктах і аватарах. Живий стан оголошення береться з бази; чернетки й адреси лендінгів — з lib/linkCatalog.js.
const express = require('express');
const asyncHandler = require('../middleware/asyncHandler');
const { adRows, period } = require('./ads');
const { PRODUCTS, adsManagerAd, adsManagerCampaign } = require('../lib/linkCatalog');

const router = express.Router();

router.get('/links', asyncHandler(async (req, res) => {
  let live = new Map();
  try { live = new Map((await adRows(req.project, period(req.query), { onlyActive: false })).map((a) => [String(a.externalId), a])); } catch { /* без живих цифр: лише каталог */ }
  const products = PRODUCTS.map((p) => ({
    key: p.key, name: p.name, notes: p.notes,
    avatars: p.avatars.map((a) => ({
      code: a.code, title: a.title, landing: a.landing, funnel: a.funnel,
      creative: a.creative ? { ...a.creative, imageUrl: a.creative.imageUrl || live.get(String(a.ads?.[0]?.id))?.creative?.imageUrl || null } : null,
      ads: (a.ads || []).map((x) => {
        const l = live.get(String(x.id));
        return {
          id: x.id, kind: x.kind, note: x.note || null, url: adsManagerAd(x.id), campaignUrl: adsManagerCampaign(x.campaignId),
          state: l ? (l.running ? 'live' : String(l.effectiveStatus || 'paused').toLowerCase()) : x.state,
          spend: l ? l.spend : null, clicks: l ? l.linkClicks : null, impressions: l ? l.impressions : null,
        };
      }),
    })),
  }));
  res.json({ ok: true, data: { products } });
}));

module.exports = router;
