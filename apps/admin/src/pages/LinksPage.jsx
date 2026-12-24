// «Посилання»: усе, що відкривають руками, по продуктах і аватарах. Один рядок = один аватар:
// лендінг, воронка, креатив, оголошення в Meta. Усе клікабельне, відкривається в новій вкладці.
import { thumb } from '../lib/thumb';
import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { api, fmt } from '../api/client';

const STATE = {
  live: ['крутиться', 'bg-emerald-100 text-emerald-800'],
  active: ['крутиться', 'bg-emerald-100 text-emerald-800'],
  draft: ['чернетка', 'bg-amber-100 text-amber-800'],
  paused: ['пауза', 'bg-slate-200 text-slate-700'],
};

function Ln({ href, children, title }) {
  if (!href) return <span className="text-slate-400">—</span>;
  return <a href={href} target="_blank" rel="noreferrer" title={title || href} className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-brand-light text-[13px] whitespace-nowrap">{children} ↗</a>;
}

function Row({ a }) {
  return (
    <tr className="border-t border-slate-800 align-top">
      <td className="px-2 py-2 w-20"><span className="font-semibold">{a.code}</span></td>
      <td className="px-2 py-2 min-w-[200px] text-[13px]">{a.title}</td>
      <td className="px-2 py-2"><Ln href={a.landing}>Лендінг</Ln></td>
      <td className="px-2 py-2">{a.funnel ? <Ln href={a.funnel.url}>{a.funnel.label}</Ln> : <span className="text-slate-400">—</span>}</td>
      <td className="px-2 py-2">
        {a.creative ? (
          <div className="flex items-center gap-2">
            {a.creative.imageUrl && <a href={a.creative.imageUrl} target="_blank" rel="noreferrer"><img src={thumb(a.creative.imageUrl, 160)} alt="" loading="lazy" className="w-12 h-12 object-cover rounded" /></a>}
            <div className="text-[13px]">№{a.creative.number}{a.creative.note && <div className="text-[11px] text-amber-700">{a.creative.note}</div>}</div>
          </div>
        ) : <span className="text-slate-400">—</span>}
      </td>
      <td className="px-2 py-2">
        {a.ads.length === 0 ? <span className="text-slate-400 text-[13px]">реклами нема</span> : (
          <ul className="space-y-1.5">
            {a.ads.map((x) => {
              const [label, cls] = STATE[x.state] || [x.state, 'bg-slate-200 text-slate-700'];
              return (
                <li key={x.id} className="flex flex-wrap items-center gap-1.5 text-[13px]">
                  <span className={clsx('px-1.5 py-0.5 rounded text-[11px]', cls)}>{label}</span>
                  <span className="text-slate-400">{x.kind}</span>
                  <Ln href={x.url} title="Відкрити оголошення в Ads Manager">оголошення</Ln>
                  <Ln href={x.campaignUrl} title="Відкрити кампанію в Ads Manager">кампанія</Ln>
                  {x.spend != null && <span className="text-slate-400">{fmt.money(x.spend)} · {x.clicks ?? 0} кліків</span>}
                  {x.note && <span className="text-[11px] text-amber-700">{x.note}</span>}
                </li>
              );
            })}
          </ul>
        )}
      </td>
    </tr>
  );
}

export default function LinksPage() { return <LinksPanel />; }

export function LinksPanel({ compact = false }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => { api.links().then(setData).catch((e) => setError(e.message)); }, []);
  if (error) return <div role="alert" className="text-red-600 text-sm">{error}</div>;
  if (!data) return <div className="text-slate-500 text-sm">Завантаження…</div>;
  const match = (a) => !q.trim() || `${a.code} ${a.title}`.toLowerCase().includes(q.trim().toLowerCase());
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        {!compact && <h1 className="text-lg font-semibold">Посилання</h1>}
        <input aria-label="Пошук" className="inp !w-64" placeholder="Знайти аватар (KS1, I3…)" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {data.products.map((p) => {
        const list = p.avatars.filter(match);
        if (!list.length) return null;
        return (
          <section key={p.key} className="card overflow-x-auto">
            <div className="px-3 py-2 border-b border-slate-800"><div className="font-semibold">{p.name}</div>{p.notes && <div className="text-xs text-slate-500">{p.notes}</div>}</div>
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-slate-500"><th className="px-2 py-1.5">Аватар</th><th className="px-2 py-1.5">Кому</th><th className="px-2 py-1.5">Лендінг</th><th className="px-2 py-1.5">Воронка</th><th className="px-2 py-1.5">Креатив</th><th className="px-2 py-1.5">Реклама</th></tr></thead>
              <tbody>{list.map((a) => <Row key={a.code} a={a} />)}</tbody>
            </table>
          </section>
        );
      })}
    </div>
  );
}
