// Перевірки посилань роботами Meta: не люди, у підрахунках не беруть участі.
// Що видно в даних сайтів (06–07.12.2026, одразу після публікації оголошень):
// 1. Адреса, з якої «прийшли», рівно `http://m.facebook.com`: без скісної риски в кінці й по http.
//    Люди з Facebook приходять з `http://m.facebook.com/`, `https://facebook.com/` тощо — зі скісною рискою.
// 2. Пачка: 7+ різних переходів на той самий сайт за 2 хвилини (за звичайного потоку буває 1–2).
//    Так ловляться й роботи з іншою адресою (напр. `https://www.facebook.com/` у тій самій пачці).

const BOT_REFERRERS = new Set(['http://m.facebook.com']);
const BURST_WINDOW_MS = 120 * 1000;
const BURST_MIN = 7;

const isBotReferrer = (ref) => BOT_REFERRERS.has(String(ref || '').trim());

/**
 * Переходи, що лежать у пачці: щонайменше `min` різних переходів одного сайту у вікні `windowMs`.
 * clicks: [{ clickId, site, ts }] → Set(clickId)
 */
function burstClickIds(clicks, { windowMs = BURST_WINDOW_MS, min = BURST_MIN } = {}) {
  const out = new Set();
  const bySite = new Map();
  for (const c of clicks || []) {
    if (!c || !c.clickId) continue;
    const k = c.site || '';
    if (!bySite.has(k)) bySite.set(k, []);
    bySite.get(k).push({ id: c.clickId, t: new Date(c.ts).getTime() });
  }
  for (const list of bySite.values()) {
    list.sort((a, b) => a.t - b.t);
    let lo = 0;
    for (let hi = 0; hi < list.length; hi += 1) {
      while (list[hi].t - list[lo].t > windowMs) lo += 1;
      if (hi - lo + 1 >= min) for (let i = lo; i <= hi; i += 1) out.add(list[i].id);
    }
  }
  return out;
}

module.exports = { isBotReferrer, burstClickIds, BURST_MIN, BURST_WINDOW_MS };
