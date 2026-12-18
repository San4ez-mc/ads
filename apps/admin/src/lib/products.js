// Групування зв'язок за продуктом: «Розбір процесу, 1500 грн» і «Розбір процесу, 1500 грн (акція)» — один продукт.
export const productName = (p) => String(p || '').split(',')[0].trim() || 'Без продукту';

/** Цифри групи зв'язок: скільки витрачено, скільки оголошень крутиться, скільки продажів. */
export function laneStats(lanes) {
  const ads = lanes.flatMap((l) => l.ads || []);
  return { count: lanes.length, spend: lanes.reduce((s, l) => s + (l.metrics?.spend || 0), 0), sales: lanes.reduce((s, l) => s + (l.metrics?.sales || 0), 0), active: ads.filter((a) => a.effectiveStatus === 'ACTIVE').length };
}

/** Пошук за словами: код, назва, продукт, аватар, обіцянка. Порожній пошук пропускає все. */
export function matchLane(l, q) {
  const words = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const b = l.bundle;
  const text = [b.code, b.name, b.product, b.promise, b.audience?.name].filter(Boolean).join(' ').toLowerCase();
  return words.every((w) => text.includes(w));
}

/** Продукт → аватар → зв'язки, з цифрами на кожному рівні. */
export function buildTree(lanes, q) {
  return groupByProduct(lanes.filter((l) => matchLane(l, q)), (l) => l.bundle.product).map(([product, list]) => {
    const byAv = new Map();
    for (const l of list) {
      const id = l.bundle.audience?.id || 'none';
      if (!byAv.has(id)) byAv.set(id, { id, name: l.bundle.audience?.name || 'Без аватара', audience: l.bundle.audience || null, lanes: [] });
      byAv.get(id).lanes.push(l);
    }
    const avatars = [...byAv.values()].map((a) => ({ ...a, stats: laneStats(a.lanes) }));
    return { product, lanes: list, avatars, stats: laneStats(list) };
  });
}

/** Чи входить зв'язка у вибране в списку: '' (усі) | 'product:назва' | 'avatar:id' | id зв'язки. */
export function inSelection(l, sel) {
  if (!sel) return true;
  if (sel.startsWith('product:')) return productName(l.bundle.product) === sel.slice(8);
  if (sel.startsWith('avatar:')) return l.bundle.audience?.id === sel.slice(7);
  return l.bundle.id === sel;
}

/** [[назва продукту, [елементи]], …]: продукти в порядку першої появи, «Без продукту» останнім. */
export function groupByProduct(items, getProduct) {
  const map = new Map();
  for (const it of items) {
    const k = productName(getProduct(it));
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(it);
  }
  return [...map.entries()].sort((a, b) => (a[0] === 'Без продукту') - (b[0] === 'Без продукту'));
}
