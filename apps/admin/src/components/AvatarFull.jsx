// Повний опис людини у спливаючому вікні: з'являється при наведенні на значок «i» біля чоловічка на карті.
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FIELDS, GROUPS, PROFILE_GROUPS } from './AvatarCard';

const LABEL = Object.fromEntries(FIELDS);

function Block({ title, rows }) {
  if (!rows.length) return null;
  return (
    <div className="mb-3">
      <div className="text-xs uppercase tracking-wide text-brand-light mb-1">{title}</div>
      {rows.map(([label, text]) => (
        <div key={label} className="mb-1.5"><span className="text-slate-400">{label}: </span><span className="text-slate-100">{text}</span></div>
      ))}
    </div>
  );
}

export function AvatarFullText({ a }) {
  const profile = a.profile || {};
  return (
    <div className="text-sm leading-snug">
      <div className="text-base font-semibold text-slate-50">{a.name}{a.age ? `, ${a.age}` : ''}{a.gender ? ` · ${a.gender}` : ''}</div>
      {a.product && <div className="text-xs text-slate-400 mb-2">Продукт: {a.product}</div>}
      {!Object.keys(profile).length && !GROUPS.some(([, keys]) => keys.some((k) => a[k])) && <div className="text-slate-400">Опис ще не заповнено. Відкрийте людину в блоці «Аватари» нижче й натисніть «Оживити опис» або «Редагувати».</div>}
      {PROFILE_GROUPS.map(([title, list]) => <Block key={title} title={title} rows={list.filter(([k]) => profile[k]).map(([k, l]) => [l, profile[k]])} />)}
      {GROUPS.map(([title, keys]) => <Block key={title} title={title} rows={keys.filter((k) => a[k]).map((k) => [LABEL[k] || k, a[k]])} />)}
    </div>
  );
}

/** Значок «i»: при наведенні (або дотику) показує повний опис, його можна прокручувати мишею. */
export default function AvatarInfo({ avatar }) {
  const [pos, setPos] = useState(null);
  const timer = useRef(null);
  if (!avatar) return null;
  const open = (e) => {
    clearTimeout(timer.current);
    const r = e.currentTarget.getBoundingClientRect();
    const left = Math.min(r.right + 10, window.innerWidth - 460);
    setPos({ left: Math.max(8, left), top: Math.max(8, Math.min(r.top - 20, window.innerHeight - Math.min(560, window.innerHeight * 0.8) - 8)) });
  };
  const close = () => { timer.current = setTimeout(() => setPos(null), 180); };
  return (
    <>
      <button type="button" aria-label="Повний опис людини" style={{ pointerEvents: 'all' }} className="nodrag nopan absolute left-2 top-2 h-7 w-7 rounded-full border border-slate-500 bg-slate-800 text-slate-200 text-sm font-semibold hover:bg-brand hover:text-white"
        onMouseEnter={open} onMouseLeave={close} onFocus={open} onBlur={close} onClick={(e) => { e.stopPropagation(); pos ? setPos(null) : open(e); }}>i</button>
      {pos && createPortal(
        <div style={{ position: 'fixed', left: pos.left, top: pos.top, width: 440, maxHeight: '80vh', zIndex: 1000 }} className="overflow-y-auto rounded-xl border border-slate-600 bg-slate-950 p-4 shadow-2xl"
          onMouseEnter={() => clearTimeout(timer.current)} onMouseLeave={close}>
          <AvatarFullText a={avatar} />
        </div>, document.body)}
    </>
  );
}
