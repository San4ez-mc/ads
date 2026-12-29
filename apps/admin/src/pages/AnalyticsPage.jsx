// «Аналітика»: цифри й конверсії по кожній зв'язці (таблиця, графіки по днях, воронка) і продажі, внесені кількістю.
import { useCallback, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { api, fmt } from '../api/client';
import { useAuthStore } from '../stores/authStore';

const PERIODS = [[7, '7 днів'], [14, '14 днів'], [30, '30 днів'], [90, '90 днів']];
const range = (days) => { const to = new Date(); const from = new Date(Date.now() - (days - 1) * 86400000); const f = (d) => d.toLocaleDateString('sv-SE'); return { from: f(from), to: f(to) }; };
const dm = (s) => `${s.slice(8, 10)}.${s.slice(5, 7)}`;
const today = () => new Date().toLocaleDateString('sv-SE');
const BAR = '#8b5cf6'; // один ряд на графік, тож один колір і без легенди

/** Стовпчики по днях. Наведення показує день і значення. */
function Bars({ title, data, value, format }) {
  const [at, setAt] = useState(null);
  const max = Math.max(...data.map(value), 0);
  const total = data.reduce((n, d) => n + value(d), 0);
  const shown = at === null ? null : data[at];
  return (
    <figure className="card p-3">
      <figcaption className="flex items-baseline gap-2 text-xs text-slate-400">
        <span>{title}</span>
        <span className="ml-auto text-slate-200 tabular-nums">{shown ? `${dm(shown.date)}: ${format(value(shown))}` : `разом ${format(total)}`}</span>
      </figcaption>
      {max ? (
        <>
          <div className="flex items-end gap-[2px] h-24 mt-2 border-b border-slate-700" role="img" aria-label={`${title} по днях, разом ${format(total)}`} onMouseLeave={() => setAt(null)}>
            {data.map((d, i) => (
              <div key={d.date} className="flex-1 h-full flex items-end" onMouseEnter={() => setAt(i)}>
                <div className="w-full rounded-t-md transition-opacity" style={{ height: value(d) ? `${Math.max(3, (value(d) / max) * 100)}%` : 0, background: BAR, opacity: at === null || at === i ? 1 : 0.45 }} />
              </div>
            ))}
          </div>
          <div className="flex justify-between text-[11px] text-slate-500 mt-1"><span>{dm(data[0].date)}</span><span>найбільше за день: {format(max)}</span><span>{dm(data[data.length - 1].date)}</span></div>
        </>
      ) : <div className="h-24 mt-2 flex flex-col items-center justify-center gap-1 text-xs text-slate-500"><span aria-hidden="true" className="text-xl opacity-60">📊</span>За цей час нічого</div>}
    </figure>
  );
}

/** Воронка: скільки людей на кожному кроці і який відсоток дійшов від попереднього. */
function Funnel({ steps }) {
  const max = Math.max(...steps.map((s) => s.people || 0), 0);
  return (
    <table className="w-full text-xs">
      <thead><tr className="text-left text-slate-500"><th className="font-normal py-1">Крок</th><th className="font-normal w-[40%]" /><th className="font-normal text-right">Людей</th><th className="font-normal text-right pl-3">Від попереднього</th></tr></thead>
      <tbody>
        {steps.map((s, i) => (
          <tr key={`${i}${s.title}`} className="border-t border-slate-800">
            <td className="py-1 pr-2">{s.title}</td>
            {/* Корінь, а не пряма частка: інакше поруч із тисячами показів решту кроків не видно. Точні числа праворуч. */}
            <td>{s.people ? <div className="h-2 rounded-r" style={{ width: `${Math.max(1, Math.sqrt(s.people / max) * 100)}%`, background: BAR }} /> : null}</td>
            <td className="text-right tabular-nums">{s.people === null ? '—' : fmt.int(s.people)}</td>
            <td className="text-right tabular-nums text-slate-400 pl-3">{s.fromPrev === null ? '' : `${String(s.fromPrev).replace('.', ',')}%`}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function AddSales({ bundles, selected, onSaved }) {
  const [f, setF] = useState({ bundleId: selected || '', qty: '1', amount: '', note: '', soldAt: today() });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (selected) setF((c) => ({ ...c, bundleId: selected })); }, [selected]);
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setError(''); };
  async function save(e) {
    e.preventDefault();
    if (!f.bundleId) { setError('Оберіть звʼязку'); return; }
    if (!(Number.isInteger(Number(f.qty)) && Number(f.qty) >= 1)) { setError('Кількість — ціле число від 1'); return; }
    setBusy(true);
    try { await api.addBundleSale({ ...f, qty: Number(f.qty) }); setF({ ...f, qty: '1', amount: '', note: '' }); await onSaved(); } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={save} noValidate className="flex flex-wrap items-end gap-2">
      <label className="lbl">Звʼязка<select className="inp !py-1 mt-1 !block !w-56" value={f.bundleId} onChange={set('bundleId')}><option value="">оберіть</option>{bundles.map((b) => <option key={b.id} value={b.id}>{b.code ? `${b.code} · ` : ''}{b.name}</option>)}</select></label>
      <label className="lbl">Скільки продажів<input className="inp !py-1 mt-1 !block !w-28" inputMode="numeric" value={f.qty} onChange={set('qty')} /></label>
      <label className="lbl">Сума разом, грн<input className="inp !py-1 mt-1 !block !w-28" inputMode="decimal" value={f.amount} onChange={set('amount')} /></label>
      <label className="lbl">Дата<input type="date" className="inp !py-1 mt-1 !block !w-36" value={f.soldAt} onChange={set('soldAt')} /></label>
      <label className="lbl flex-1 min-w-[180px]">Коментар<input className="inp !py-1 mt-1 !block" value={f.note} onChange={set('note')} placeholder="звідки клієнт, що купив" /></label>
      <button className="btn-primary !py-1" disabled={busy}>{busy ? 'Записую…' : 'Додати продажі'}</button>
      {error && <div role="alert" className="text-xs text-red-300 w-full">{error}</div>}
    </form>
  );
}

export default function AnalyticsPage() {
  const canEdit = useAuthStore((s) => s.can('bundles'));
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [picked, setPicked] = useState('');
  const latest = useRef(0);
  const load = useCallback(async () => {
    const n = ++latest.current;
    try { const d = await api.analytics(range(days)); if (n === latest.current) { setData(d); setError(''); } } catch (e) { if (n === latest.current) setError(e.message); }
  }, [days]);
  useEffect(() => { load(); }, [load]);
  if (!data) return <div className="text-slate-500 text-sm">{error || 'Завантаження…'}</div>;

  const list = data.bundles;
  const one = list.find((b) => b.id === picked);
  const scope = one ? [one] : list;
  const sum = (k) => scope.reduce((n, b) => n + (b[k] || 0), 0);
  const spend = sum('spend'); const sales = sum('sales'); const revenue = sum('revenue'); const clicks = sum('linkClicks');
  const daily = (scope[0]?.daily || []).map((d, i) => ({ date: d.date, spend: scope.reduce((n, b) => n + b.daily[i].spend, 0), clicks: scope.reduce((n, b) => n + b.daily[i].clicks, 0), sales: scope.reduce((n, b) => n + b.daily[i].sales, 0) }));
  const nameOf = (id) => { const b = list.find((x) => x.id === id); return b ? b.code || b.name : '—'; };
  const salesShown = data.sales.filter((s) => !one || s.bundleId === one.id);
  const tiles = [
    ['Витрачено', fmt.money(spend)], ['Переходів', fmt.int(clicks)], ['Продажів', fmt.int(sales)], ['Дохід', fmt.money(revenue)],
    ['Ціна клієнта', sales && spend ? fmt.money(spend / sales) : '—', data.target ? `ціль ${fmt.money(data.target)}` : ''],
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold mr-1">Аналітика</h1>
        <select aria-label="Період" className="inp !w-auto !py-1" value={days} onChange={(e) => setDays(Number(e.target.value))}>{PERIODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <select aria-label="Звʼязка" className="inp !w-auto !py-1 max-w-[280px]" value={picked} onChange={(e) => setPicked(e.target.value)}><option value="">Усі звʼязки</option>{list.map((b) => <option key={b.id} value={b.id}>{b.code ? `${b.code} · ` : ''}{b.name}</option>)}</select>
      </div>
      {error && <div role="alert" className="text-sm text-red-300">{error}</div>}

      <div className="grid gap-2 grid-cols-2 md:grid-cols-5">
        {tiles.map(([label, v, note]) => <div key={label} className="card px-4 py-3 min-h-[84px]"><div className="text-xs text-slate-400">{label}</div><div className="text-2xl font-bold tracking-tight tabular-nums mt-0.5">{v}</div><div className="text-xs text-slate-500 min-h-[1rem]">{note}</div></div>)}
      </div>

      {list.length === 0 ? <div className="card p-6 text-center text-sm text-slate-400">Звʼязок ще нема. Створіть першу на «Карті».</div> : (
        <>
          <div className="grid gap-2 md:grid-cols-3">
            <Bars title="Витрати на рекламу" data={daily} value={(d) => d.spend} format={fmt.money} />
            <Bars title="Переходи з реклами" data={daily} value={(d) => d.clicks} format={fmt.int} />
            <Bars title="Продажі, внесені вручну" data={daily} value={(d) => d.sales} format={fmt.int} />
          </div>

          <div className="card overflow-x-auto">
            <table className="w-full text-sm min-w-[860px] tabular-nums">
              <thead className="bg-slate-800/40"><tr className="text-left text-xs text-slate-400">{['Звʼязка', 'Аватар', 'Витрачено', 'Покази', 'Переходи', '% переходів', 'Ціна переходу', 'Бачить Meta / хаб', 'Продажі', 'Дохід', 'Ціна клієнта'].map((h, i) => <th key={h} className={clsx('font-normal px-3 py-2', i > 1 && 'text-right')}>{h}</th>)}</tr></thead>
              <tbody className="tabular-nums">
                {list.map((b) => (
                  <tr key={b.id} className={clsx('border-t border-slate-800 cursor-pointer hover:bg-slate-800/50 h-11', picked === b.id && 'bg-brand/10')} onClick={() => setPicked(picked === b.id ? '' : b.id)}>
                    <td className="px-3 py-1.5"><button type="button" className="text-left" aria-pressed={picked === b.id}>{b.code && <span className="code-badge mr-2">{b.code}</span>}{b.name}</button></td>
                    <td className="px-3 text-slate-400">{b.avatar || '—'}</td>
                    <td className="px-3 text-right">{fmt.money(b.spend)}</td>
                    <td className="px-3 text-right">{fmt.int(b.impressions)}</td>
                    <td className="px-3 text-right">{fmt.int(b.linkClicks)}</td>
                    <td className="px-3 text-right">{b.ctr === null ? '—' : `${String(b.ctr).replace('.', ',')}%`}</td>
                    <td className="px-3 text-right">{fmt.money2(b.cpc)}</td>
                    <td className="px-3 text-right" title="Переглядів сторінки: за даними Meta / за подіями на сайті (хаб). % — від кліків">{b.views && (b.views.meta !== null || b.views.hub !== null) ? `${b.views.meta ?? '—'} / ${b.views.hub ?? '—'}${b.views.hubOfClicks !== null ? ` (${String(b.views.hubOfClicks).replace('.', ',')}%)` : ''}` : '—'}</td>
                    <td className="px-3 text-right">{fmt.int(b.sales)}{b.manualSales ? <span className="text-slate-500 text-xs"> (вручну {b.manualSales})</span> : null}</td>
                    <td className="px-3 text-right">{fmt.money(b.revenue)}</td>
                    <td className={clsx('px-3 text-right', b.saleCost && data.target ? (b.saleCost <= data.target ? 'text-emerald-300' : 'text-red-300') : '')}>{fmt.money(b.saleCost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid gap-2 lg:grid-cols-2 items-start">
            {scope.map((b) => (
              <section key={b.id} className="card p-3">
                <h2 className="text-sm font-medium mb-1">Конверсії: {b.code ? `${b.code} · ` : ''}{b.name}</h2>
                <Funnel steps={b.funnel} />
              </section>
            ))}
          </div>
        </>
      )}

      <section className="card p-3 space-y-2">
        <h2 className="text-sm font-medium">Продажі, внесені вручну</h2>
        {canEdit && list.length > 0 && <AddSales bundles={list} selected={picked} onSaved={load} />}
        {salesShown.length === 0 ? <p className="text-xs text-slate-500">За цей час нічого не вносили.</p> : (
          <table className="w-full text-sm">
            <tbody>
              {salesShown.map((s) => (
                <tr key={s.id} className="border-t border-slate-800">
                  <td className="py-1 pr-3 w-16 text-slate-400">{dm(s.soldAt)}</td>
                  <td className="pr-3 w-20">{nameOf(s.bundleId)}</td>
                  <td className="pr-3 w-14 tabular-nums">+{s.qty}</td>
                  <td className="pr-3 w-28 tabular-nums">{s.amount ? fmt.money(s.amount) : '—'}</td>
                  <td className="text-slate-300">{s.note}</td>
                  <td className="text-right w-20">{canEdit && <button type="button" className="text-xs text-slate-400 hover:underline" onClick={() => api.deleteBundleSale(s.id).then(load).catch((e) => setError(e.message))}>Прибрати</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
