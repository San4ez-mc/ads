// Надійний перехід до блоку на сторінці. Звичайний scrollIntoView із плавністю збивається, коли під час руху
// змінюється висота сторінки (довантажились зв'язки), тому після руху перевіряємо, де опинились, і доводимо.
const HEADER = 56;

export function jumpTo(id) {
  const top = () => { const el = document.getElementById(id); return el ? el.getBoundingClientRect().top + window.scrollY - HEADER : null; };
  const first = top();
  if (first === null) return false;
  window.scrollTo({ top: first, behavior: 'smooth' });
  setTimeout(() => { const t = top(); if (t !== null && Math.abs(t - window.scrollY) > 8) window.scrollTo({ top: t, behavior: 'auto' }); }, 800);
  return true;
}
