import { useEffect, useState } from 'react';
import { api, fmt } from '../api/client';

const TARGET = { ads: 'Реклама', site: 'Сайт', flows: 'Воронка', platform: 'Платформа' };
const STATUS = { new: 'Нова', accepted: 'Беремо', done: 'Зроблено', rejected: 'Відхилено' };

export default function ProposalsPage() {
  const [items, setItems] = useState(null);
  const [filter, setFilter] = useState('new');
  const [error, setError] = useState('');
  const load = () => api.proposals().then((d) => setItems(d.items)).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);
  const set = (id, status) => api.patchProposal(id, { status }).then(load).catch((e) => setError(e.message));
  if (!items) return <div className="text-slate-500 text-sm">{error || 'Завантаження…'}</div>;
  const shown = items.filter((i) => filter === 'all' || i.status === filter);
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <h1 className="text-lg font-medium">Пропозиції змін</h1>
        <select aria-label="Стан" className="inp !w-auto ml-auto" value={filter} onChange={(e) => setFilter(e.target.value)}>
          {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v} ({items.filter((i) => i.status === k).length})</option>)}
          <option value="all">Усі ({items.length})</option>
        </select>
      </div>
      {error && <div role="alert" className="text-sm text-amber-200">{error}</div>}
      {shown.length === 0 && <div className="card p-8 text-center text-slate-400 text-sm">Тут з'являються пропозиції після розбору цифр. Кнопки лише відмічають ваше рішення.</div>}
      {shown.map((i) => (
        <article key={i.id} className="card p-4 space-y-2">
          <div className="text-xs text-slate-400">{TARGET[i.target] || i.target} · важливість {i.priority} · {fmt.dt(i.createdAt)} · {STATUS[i.status]}</div>
          <h2 className="font-medium">{i.title}</h2>
          <p className="text-sm whitespace-pre-wrap break-words">{i.details}</p>
          {i.evidence && <p className="text-xs text-slate-400 whitespace-pre-wrap break-words">Цифри: {i.evidence}</p>}
          <div className="flex gap-2 flex-wrap">
            {Object.entries(STATUS).filter(([k]) => k !== i.status).map(([k, v]) => <button key={k} className="btn-ghost !px-2.5 !py-1.5 text-xs" onClick={() => set(i.id, k)}>{k === 'new' ? 'Повернути в нові' : v}</button>)}
          </div>
        </article>
      ))}
    </div>
  );
}
