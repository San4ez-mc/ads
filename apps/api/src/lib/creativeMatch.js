// Пара «оголошення в кабінеті ↔ креатив контент-платформи». Усі креативи йдуть у Meta з контент-платформи,
// тож картинку й тексти беремо звідти: посилання там постійні, а посилання Meta на картинки живуть кілька днів.
// Порядок: 1) записано платформою (заміна, нове оголошення, «Запуск»); 2) основний текст починається з тексту
// оголошення; 3) однаковий заголовок. Нема збігу — null (не вгадуємо).
const { parseCreativeText } = require('../services/launch');

const norm = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * creatives — список із контент-платформи; launched — Map(id оголошення → id креативу) із «Запусків».
 * Повертає (ad) => { c, t } | null, де ad має externalId, content2PostId (або creativeKey), body, title.
 */
function makeMatcher(creatives, launched = new Map()) {
  const parsed = (creatives || []).map((c) => ({ c, t: parseCreativeText(c.text) }));
  const byId = new Map(parsed.map((x) => [x.c.id, x]));
  return (ad) => {
    const key = ad.content2PostId || (ad.creativeKey && !String(ad.creativeKey).startsWith('ad:') ? ad.creativeKey : null);
    const direct = key || launched.get(ad.externalId);
    if (direct && byId.has(direct)) return byId.get(direct);
    const body = norm(ad.body).slice(0, 80);
    if (body.length >= 30) {
      const same = parsed.find((x) => x.t && norm(x.t.primary).startsWith(body));
      if (same) return same;
    }
    const title = norm(ad.title);
    if (title.length >= 12) {
      const same = parsed.find((x) => x.t && norm(x.t.headline) === title);
      if (same) return same;
    }
    return null;
  };
}

module.exports = { makeMatcher, norm };
