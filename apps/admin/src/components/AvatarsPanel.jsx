import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { api } from '../api/client';

const clip = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const prio = (a) => String((a.profile && a.profile.priority) || '');
const prioKind = (p) => (/^перший/i.test(p) ? 'first' : /^далі/i.test(p) ? 'next' : /^другорядн/i.test(p) ? 'minor' : /^відкласти/i.test(p) ? 'later' : '');
const PRIO_CLS = { first: 'bg-emerald-500/15 text-emerald-300', next: 'bg-sky-500/15 text-sky-300', minor: 'bg-slate-500/20 text-slate-300', later: 'bg-amber-500/15 text-amber-300' };
const PRIO_LABEL = { first: 'починаємо з нього', next: 'далі', minor: 'другорядний', later: 'відкласти' };

// Розділи картки аватара: підпис і ключі профілю
const SECTIONS = [
  ['Хто це', [['niche', 'Ніша'], ['stage', 'Етап бізнесу'], ['team', 'Команда'], ['ownerRole', 'Роль власника'], ['decider', 'Хто вирішує'], ['family', 'Родина'], ['hobbies', 'Захоплення'], ['interests', 'Інтереси']]],
  ['Що його болить і чого він хоче', [['quote', 'Фраза, яку він каже'], ['motive', 'Що рухає'], ['trigger', 'Що штовхає купити'], ['ifNot', 'Якщо нічого не зробить']]],
  ['Як із ним говорити', [['hook', 'УТП (головна думка реклами)'], ['proof', 'Що його переконає'], ['format', 'Формат'], ['words', 'Його слова'], ['avoid', 'Чого не казати']]],
  ['Як він ухвалює рішення', [['decisionStyle', 'Стиль рішення'], ['moneyStyle', 'Гроші'], ['pastExperience', 'Минулий досвід'], ['ai', 'Ставлення до ШІ'], ['techLevel', 'Техрівень'], ['onlineHabits', 'Де сидить онлайн']]],
];

function Field({ label, value }) {
  if (!value) return null;
  return (
    <div className="py-2 border-b border-slate-800/70 last:border-0">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-sm text-slate-200 mt-0.5 whitespace-pre-line">{value}</div>
    </div>
  );
}

function Detail({ a, onClose }) {
  const p = a.profile || {};
  const pr = prioKind(prio(a));
  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-start justify-center p-3 sm:p-6 overflow-y-auto" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={a.name} className="card w-full max-w-3xl my-4 p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-white">{a.name}</h2>
            <div className="mt-1 flex flex-wrap gap-2 text-xs">
              {a.product && <span className="px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-300">{a.product}</span>}
              {pr && <span className={clsx('px-2 py-0.5 rounded-full', PRIO_CLS[pr])}>{prio(a)}</span>}
              {[a.age, a.gender, a.occupation].filter(Boolean).length > 0 && <span className="text-slate-400">{[a.age, a.gender, a.occupation].filter(Boolean).join(' · ')}</span>}
            </div>
          </div>
          <button className="btn-ghost" onClick={onClose} aria-label="Закрити">✕</button>
        </div>
        {p.hook && <div className="mt-4 rounded-xl border border-violet-500/30 bg-violet-500/10 p-3"><div className="text-xs text-violet-300">УТП для цього аватара</div><div className="text-sm text-white mt-1">{p.hook}</div></div>}
        {a.pains && <div className="mt-4"><div className="text-xs text-slate-500">Болі</div><div className="text-sm text-slate-200 mt-0.5 whitespace-pre-line">{a.pains}</div></div>}
        {a.goals && <div className="mt-3"><div className="text-xs text-slate-500">Цілі</div><div className="text-sm text-slate-200 mt-0.5 whitespace-pre-line">{a.goals}</div></div>}
        {a.objections && <div className="mt-3"><div className="text-xs text-slate-500">Заперечення</div><div className="text-sm text-slate-200 mt-0.5 whitespace-pre-line">{a.objections}</div></div>}
        {a.triggers && <div className="mt-3"><div className="text-xs text-slate-500">Що штовхає до покупки</div><div className="text-sm text-slate-200 mt-0.5 whitespace-pre-line">{a.triggers}</div></div>}
        {SECTIONS.map(([title, fields]) => {
          const rows = fields.filter(([k]) => p[k] && !(k === 'hook'));
          if (!rows.length) return null;
          return (
            <div key={title} className="mt-5">
              <h3 className="text-sm font-semibold text-slate-300 mb-1">{title}</h3>
              <div className="rounded-xl border border-slate-800 px-3">{rows.map(([k, l]) => <Field key={k} label={l} value={p[k]} />)}</div>
            </div>
          );
        })}
        {a.description && !a.pains && <div className="mt-4 text-sm text-slate-300 whitespace-pre-line">{a.description}</div>}
        <p className="mt-5 text-xs text-slate-500">Аватари поки редагуються через ШІ-помічника або в базі. Редактор на цій сторінці додамо окремо.</p>
      </div>
    </div>
  );
}

export default function AvatarsPanel({ productName }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);

  useEffect(() => {
    api.audiences().then((d) => setRows(d.audiences || [])).catch((e) => setError(e.message));
  }, []);

  const mine = useMemo(() => (rows || []).filter((a) => a.product === productName || String(a.product || '').startsWith(productName + ':')), [rows, productName]);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const order = { first: 0, next: 1, '': 2, minor: 3, later: 4 };
    return mine
      .filter((a) => !s || [a.name, a.pains, a.description, a.profile && a.profile.hook, a.profile && a.profile.niche].filter(Boolean).join(' ').toLowerCase().includes(s))
      .sort((x, y) => (order[prioKind(prio(x))] ?? 2) - (order[prioKind(prio(y))] ?? 2));
  }, [mine, q]);

  if (error) return <div role="alert" className="text-sm text-red-300">{error}</div>;
  if (!rows) return <div className="text-sm text-slate-400">Завантаження…</div>;

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-400">Хто наш покупець цього продукту, що його болить і яке УТП до нього працює. Натисніть картку, щоб побачити все. Всього: {mine.length}.</p>
      {mine.length > 4 && <input className="inp max-w-xs" placeholder="Пошук: імʼя, біль, УТП…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Пошук аватарів" />}
      {mine.length === 0 && <p className="text-sm text-slate-500">Аватарів для цього продукту ще нема.</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {list.map((a) => {
          const pr = prioKind(prio(a));
          return (
            <button key={a.id} type="button" onClick={() => setOpen(a)} className="card p-4 text-left hover:border-violet-500/50 transition focus:outline-none focus:ring-2 focus:ring-violet-500">
              <div className="flex items-start justify-between gap-2">
                <div className="font-medium text-white text-sm">{a.name}</div>
                {pr && <span className={clsx('shrink-0 px-2 py-0.5 rounded-full text-[11px]', PRIO_CLS[pr])}>{PRIO_LABEL[pr]}</span>}
              </div>
              {a.profile && a.profile.hook
                ? <div className="mt-2 text-sm text-violet-200">{clip(a.profile.hook, 190)}</div>
                : <div className="mt-2 text-xs text-slate-500">УТП ще не написано</div>}
              <div className="mt-2 text-xs text-slate-400">{clip(a.pains || a.description, 150)}</div>
            </button>
          );
        })}
      </div>
      {open && <Detail a={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
