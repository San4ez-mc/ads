// Групування зв'язок за продуктом: «Розбір процесу, 1500 грн» і «Розбір процесу, 1500 грн (акція)» — один продукт.
export const productName = (p) => String(p || '').split(',')[0].trim() || 'Без продукту';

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
