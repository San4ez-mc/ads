// Дерево вибору замість випадайки: продукт → аватар → зв'язка. Біля кожного пункту: витрачено, скільки реклам крутиться, скільки продажів.
// Натискання на продукт, аватара чи зв'язку звужує карту й таблиці під нею до цього пункту. Пошук діє і на карту, і на таблиці.
import { useState } from 'react';
import clsx from 'clsx';
import { fmt } from '../api/client';
import { buildTree } from '../lib/products';
import { Face } from './AvatarCard';

export function Stats({ s, className }) {
  return (
    <span className={clsx('tabular-nums whitespace-nowrap', className)}>
      <span title="Витрачено">{fmt.money(s.spend)}</span>
      <span className="text-slate-600"> · </span>
      <span title="Оголошень крутиться" className={s.active ? 'text-emerald-300' : undefined}>{s.active} акт.</span>
      <span className="text-slate-600"> · </span>
      <span title="Продажів" className={s.sales ? 'text-emerald-300' : undefined}>{s.sales} прод.</span>
    </span>
  );
}

export function SearchBox({ value, onChange, className }) {
  return (
    <div className={clsx('relative', className)}>
      <input type="search" aria-label="Пошук зв'язок" className="inp !py-1 !pr-7 w-full" placeholder="Пошук: код, назва, продукт, аватар" value={value} onChange={(e) => onChange(e.target.value)} />
      {value && <button type="button" aria-label="Очистити пошук" className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-100" onClick={() => onChange('')}>×</button>}
    </div>
  );
}

export default function BundleTree({ lanes, selected, onSelect, search, onSearch, onHide }) {
  const [closed, setClosed] = useState(() => new Set());
  const tree = buildTree(lanes, search);
  const toggle = (k) => setClosed((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const searching = !!search.trim();
  const row = (on) => clsx('w-full text-left rounded-md px-2 py-1.5 border-l-[3px] transition-colors', on ? 'bg-brand/20 border-brand' : 'border-transparent hover:bg-slate-800/70');
  return (
    <aside aria-label="Продукти, аватари, зв'язки" className="w-[300px] shrink-0 rounded-xl border border-slate-800 bg-slate-900/60 flex flex-col min-h-0">
      <div className="p-2 border-b border-slate-800 space-y-2">
        <div className="flex items-center gap-2">
          <SearchBox value={search} onChange={onSearch} className="flex-1" />
          {onHide && <button type="button" className="btn-ghost !py-1 !px-2 text-xs" title="Сховати список" aria-label="Сховати список" onClick={onHide}>◀</button>}
        </div>
        <button type="button" aria-pressed={!selected} className={row(!selected)} onClick={() => onSelect('')}>
          <div className="text-sm font-medium">Усі воронки</div>
          <Stats className="text-[11px] text-slate-400" s={{ spend: lanes.reduce((n, l) => n + (l.metrics?.spend || 0), 0), sales: lanes.reduce((n, l) => n + (l.metrics?.sales || 0), 0), active: lanes.flatMap((l) => l.ads || []).filter((a) => a.effectiveStatus === 'ACTIVE').length }} />
        </button>
      </div>
      <div className="overflow-y-auto flex-1 p-2 space-y-2">
        {tree.length === 0 && <div className="text-xs text-slate-400 px-2 py-4">Нічого не знайдено.</div>}
        {tree.map((p) => {
          const pk = `p:${p.product}`; const open = searching || !closed.has(pk); const pSel = selected === `product:${p.product}`;
          return (
            <div key={pk} className="rounded-lg border border-slate-800 overflow-hidden">
              <div className="flex items-stretch bg-slate-950/70">
                <button type="button" aria-expanded={open} aria-label={open ? 'Згорнути продукт' : 'Розгорнути продукт'} className="px-2 text-slate-400 hover:text-slate-100" onClick={() => toggle(pk)}>{open ? '▾' : '▸'}</button>
                <button type="button" aria-pressed={pSel} className={clsx(row(pSel), 'flex-1')} onClick={() => onSelect(`product:${p.product}`)}>
                  <div className="text-sm font-semibold text-violet-300 leading-tight">{p.product} <span className="font-normal text-slate-500">· {p.stats.count}</span></div>
                  <Stats className="text-[11px] text-slate-400" s={p.stats} />
                </button>
              </div>
              {open && p.avatars.map((a) => {
                const ak = `a:${p.product}:${a.id}`; const aOpen = searching || !closed.has(ak); const aSel = selected === `avatar:${a.id}`;
                return (
                  <div key={ak} className="border-t border-slate-800/80">
                    <div className="flex items-stretch">
                      <button type="button" aria-expanded={aOpen} aria-label={aOpen ? 'Згорнути аватара' : 'Розгорнути аватара'} className="pl-3 pr-1.5 text-slate-500 hover:text-slate-100" onClick={() => toggle(ak)}>{aOpen ? '▾' : '▸'}</button>
                      <button type="button" aria-pressed={aSel} disabled={a.id === 'none'} className={clsx(row(aSel), 'flex-1 flex items-center gap-2')} onClick={() => onSelect(`avatar:${a.id}`)}>
                        <Face avatar={a.audience || { name: '?' }} size={22} />
                        <span className="min-w-0"><span className="block text-[13px] leading-tight truncate" title={a.name}>{a.name}</span><Stats className="text-[11px] text-slate-500" s={a.stats} /></span>
                      </button>
                    </div>
                    {aOpen && a.lanes.map((l) => {
                      const b = l.bundle; const on = selected === b.id; const m = l.metrics;
                      const act = (l.ads || []).filter((x) => x.effectiveStatus === 'ACTIVE').length;
                      return (
                        <button key={b.id} type="button" aria-pressed={on} className={clsx(row(on), 'pl-9')} onClick={() => onSelect(b.id)}>
                          <div className="text-[13px] leading-tight truncate" title={b.name}>{b.code && <b className="text-slate-400">{b.code} </b>}{b.name}{b.status === 'archived' && <span className="ml-1 text-[10px] text-slate-500">(архів)</span>}<span className={clsx('ml-1 text-[10px] rounded px-1', b.kind === 'working' ? 'bg-emerald-900/60 text-emerald-300' : 'bg-amber-900/40 text-amber-300')}>{b.kind === 'working' ? 'робоча' : 'гіпотеза'}</span></div>
                          <Stats className="text-[11px] text-slate-500" s={{ spend: m.spend, sales: m.sales, active: act }} />
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </aside>
  );
}
