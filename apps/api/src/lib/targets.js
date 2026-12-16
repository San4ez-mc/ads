// Цілі зв'язки: до 3 показників, які власник обирає й вписує вручну. Порівнюються з поточними цифрами зв'язки.
// better: low — чим менше, тим краще (вартості); high — чим більше, тим краще.
const CATALOG = {
  saleCost: { label: 'Вартість продажу', unit: '₴', better: 'low' },
  cpc: { label: 'Вартість переходу (кліку)', unit: '₴', better: 'low' },
  sales: { label: 'Кількість продажів', unit: '', better: 'high' },
  revenue: { label: 'Дохід', unit: '₴', better: 'high' },
  linkClicks: { label: 'Кількість переходів', unit: '', better: 'high' },
};

function parseTargets(input) {
  const seen = new Set();
  const out = [];
  for (const t of Array.isArray(input) ? input : []) {
    const metric = String(t?.metric || '');
    const value = Number(String(t?.value ?? '').replace(',', '.'));
    if (!CATALOG[metric] || seen.has(metric) || !(value > 0) || !Number.isFinite(value) || value > 1e9) continue;
    seen.add(metric);
    out.push({ metric, value: Math.round(value * 100) / 100 });
    if (out.length === 3) break;
  }
  return out;
}

// metrics: { spend, linkClicks, sales, revenue }. Поточне значення і стан: ok (досягнуто), behind (гірше за ціль), none (ще нема даних).
function evaluateTargets(stored, metrics) {
  const m = metrics || {};
  const cur = {
    saleCost: m.sales && m.spend ? m.spend / m.sales : null,
    cpc: m.linkClicks && m.spend ? m.spend / m.linkClicks : null,
    sales: m.sales || 0, revenue: m.revenue || 0, linkClicks: m.linkClicks || 0,
  };
  return parseTargets(stored).map((t) => {
    const c = CATALOG[t.metric];
    const current = cur[t.metric] === null || cur[t.metric] === undefined ? null : Math.round(cur[t.metric] * 100) / 100;
    let state = 'none';
    if (current !== null && (c.better === 'high' || current > 0)) state = (c.better === 'low' ? current <= t.value : current >= t.value) ? 'ok' : 'behind';
    if (c.better === 'high' && !current) state = 'behind';
    return { ...t, label: c.label, unit: c.unit, better: c.better, current, state };
  });
}

module.exports = { CATALOG, parseTargets, evaluateTargets };
