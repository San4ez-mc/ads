// «Карта» — головний робочий екран. Зверху візуальна карта воронок (components/FunnelMap). Під нею — короткий список
// зв'язок для порівняння і ОДНА вибрана: людина (аватар) → кроки рядками (крок, скільки людей, що заважає) → історія.
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import { api, fmt } from '../api/client';
import { groupByProduct } from '../lib/products';
import { jumpTo } from '../lib/scroll';
import { useAuthStore } from '../stores/authStore';
import { COLOR } from '../lib/mapLayout';
import AvatarCard, { AvatarForm, Face } from '../components/AvatarCard';
import BundleEditor from '../components/BundleEditor';
import ActionButton from '../components/ActionButton';
import FunnelMap, { useMapTools } from '../components/FunnelMap';

const STATUS = { draft: ['чернетка', 'bg-slate-800 text-slate-300'], test: ['тест', 'bg-sky-900/50 text-sky-200'], works: ['працює', 'bg-emerald-900/50 text-emerald-200'], scale: ['масштабуємо', 'bg-emerald-900/50 text-emerald-200'], fails: ['не працює', 'bg-red-900/50 text-red-200'] };
const TEST = { planned: 'заплановано', running: 'перевіряємо', won: 'спрацювало', lost: 'не спрацювало', stopped: 'зупинено' };
const WHO = {
  avatar: ['Аватар', 'border-violet-500 bg-violet-950/30'],
  ai: ['Платформа', 'border-sky-500 bg-sky-950/30'],
  owner: ['Ви', 'border-amber-500 bg-amber-950/30'],
};
const SEV = { high: ['важливо', 'text-red-300'], mid: ['варто', 'text-amber-300'] };
const MOOD = { good: '🙂', neutral: '😐', bad: '😠' };
const PROPOSAL = { new: 'нова', accepted: 'беремо', done: 'зроблено', rejected: 'відхилено' };
const PERIODS = [[1, 'Сьогодні'], [7, '7 днів'], [14, '14 днів'], [30, '30 днів'], [90, '90 днів']];
const range = (days) => { const to = new Date(); const from = new Date(Date.now() - (days - 1) * 86400000); const f = (d) => d.toLocaleDateString('sv-SE'); return { from: f(from), to: f(to) }; };
const shortDate = (s) => (s ? new Date(s).toLocaleDateString('uk-UA', { day: '2-digit', month: '2-digit' }) : '');

function Clamp({ text, lines = 4 }) {
  const [open, setOpen] = useState(false);
  const long = String(text || '').length > lines * 45;
  return (
    <>
      <div className={clsx('whitespace-pre-wrap break-words', !open && long && 'line-clamp-4')}>{text}</div>
      {long && <button type="button" className="text-[11px] text-slate-400 hover:underline" onClick={() => setOpen(!open)}>{open ? 'Згорнути' : 'Читати далі'}</button>}
    </>
  );
}

function Comment({ c, canEdit, reload, onAction }) {
  const [label, cls] = WHO[c.who];
  const [error, setError] = useState('');
  const run = async (fn) => { try { await fn(); await reload(); } catch (e) { setError(e.message); } };
  const link = 'text-[11px] text-slate-400 hover:text-slate-100 hover:underline';
  return (
    <li className={clsx('rounded-md border-l-[3px] px-2 py-1.5 text-[13px] leading-snug', cls, (c.done || c.status === 'done') && 'opacity-55')}>
      <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-0.5">
        {c.who === 'avatar' && <Face avatar={{ name: c.name, photoUrl: c.photoUrl }} size={18} />}
        <span className="text-slate-200">{c.who === 'avatar' ? c.name : label}</span>
        {c.who === 'avatar' && !c.advice && <span title={c.emotion || ''}>{MOOD[c.mood] || ''} {c.emotion}</span>}
        {c.advice && <span className="text-violet-300">радить</span>}
        {c.kind === 'rule' && <span className={SEV[c.severity]?.[1]}>{SEV[c.severity]?.[0] || 'за цифрами'}{c.preliminary ? ' · даних мало' : ''}</span>}
        {c.kind === 'proposal' && <span>пропозиція · {PROPOSAL[c.status]}</span>}
        <span className="ml-auto">{shortDate(c.date)}</span>
      </div>
      {c.who === 'avatar' && !c.advice && c.stepTitle && <div className="text-[11px] text-slate-500 truncate" title={c.stepTitle}>{c.stepTitle}</div>}
      {c.title && <div className="font-medium">{c.title}</div>}
      <Clamp text={c.text} />
      {c.objection && <div className="text-rose-200 mt-0.5">Заперечує: {c.objection}</div>}
      {c.leaves && <div className="text-red-300 font-medium mt-0.5">Тут пішов(ла) і не повернеться.</div>}
      {c.action && <ActionButton action={c.action} onDone={() => setTimeout(reload, 800)} />}
      {canEdit && c.kind === 'proposal' && (
        <div className="flex gap-3 mt-1">{[['accepted', 'Беремо'], ['done', 'Зроблено'], ['rejected', 'Відхилити']].filter(([k]) => k !== c.status).map(([k, v]) => <button key={k} type="button" className={link} onClick={() => run(() => api.patchProposal(c.proposalId, { status: k }))}>{v}</button>)}</div>
      )}
      {canEdit && c.kind === 'comment' && (
        <div className="flex gap-3 mt-1">
          <button type="button" className={link} onClick={() => run(() => api.patchComment(c.commentId, { done: !c.done }))}>{c.done ? 'Ще не зроблено' : 'Зроблено'}</button>
          <button type="button" className={link} onClick={() => run(() => api.deleteComment(c.commentId))}>Прибрати</button>
        </div>
      )}
      {onAction}
      {error && <div className="text-red-300 text-[11px]">{error}</div>}
    </li>
  );
}

function AddComment({ bundleId, column, reload }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  async function save(e) {
    e.preventDefault();
    if (!text.trim()) { setError('Напишіть коментар'); return; }
    try { await api.addComment({ bundleId, column, text }); setText(''); setOpen(false); await reload(); } catch (err) { setError(err.message); }
  }
  if (!open) return <button type="button" className="text-xs text-amber-200 hover:underline" onClick={() => setOpen(true)}>+ Мій коментар</button>;
  return (
    <form onSubmit={save} noValidate className="space-y-1">
      <textarea autoFocus rows={3} aria-label="Мій коментар" className="inp !text-[13px]" value={text} onChange={(e) => { setText(e.target.value); setError(''); }} />
      {error && <div className="text-red-300 text-[11px]">{error}</div>}
      <div className="flex gap-2"><button className="btn-primary !py-1 text-xs">Додати</button><button type="button" className="btn-ghost !py-1 text-xs" onClick={() => setOpen(false)}>Скасувати</button></div>
    </form>
  );
}

function Comments({ list, bundleId, column, canEdit, reload }) {
  const LIMIT = 2;
  const [all, setAll] = useState(false);
  // Спершу ваші, потім платформи, потім аватарів у порядку проходження; закриті — вниз.
  const rank = { owner: 0, ai: 1, avatar: 2 };
  const sorted = [...list].sort((a, b) => (a.done || a.status === 'done' ? 1 : 0) - (b.done || b.status === 'done' ? 1 : 0) || rank[a.who] - rank[b.who]);
  const shown = all ? sorted : sorted.slice(0, LIMIT);
  return (
    <div className="space-y-1.5">
      <ul className="space-y-1.5">{shown.map((c) => <Comment key={c.id} c={c} canEdit={canEdit} reload={reload} />)}</ul>
      {sorted.length > LIMIT && <button type="button" className="text-xs text-brand-light hover:underline" onClick={() => setAll(!all)}>{all ? 'Показати менше' : `Ще ${sorted.length - LIMIT}`}</button>}
      {canEdit && <div><AddComment bundleId={bundleId} column={column} reload={reload} /></div>}
    </div>
  );
}

function AdCell({ lane, canApprove, canEdit, onEditAd, onEditBundle }) {
  const [all, setAll] = useState(false);
  const live = [...lane.ads].sort((a, b) => (b.effectiveStatus === 'ACTIVE') - (a.effectiveStatus === 'ACTIVE') || b.spend - a.spend);
  const ads = all ? live : live.slice(0, 3);
  const planned = lane.creatives.slice(0, all ? 12 : 4);
  return (
    <div className="space-y-2">
      {ads.map((a) => {
        const img = a.creative.imageUrl || a.creative.thumbnailUrl; const on = a.effectiveStatus === 'ACTIVE';
        return (
          <div key={a.externalId} className="flex gap-2">
            {img ? <img src={img} alt="" loading="lazy" referrerPolicy="no-referrer" className="w-14 h-[70px] object-cover rounded bg-slate-800 shrink-0" /> : <div className="w-14 h-[70px] rounded bg-slate-800 shrink-0" />}
            <div className="min-w-0 text-xs leading-snug">
              <div className="truncate" title={a.creative.title || a.name}>{a.creative.title || a.name}</div>
              <div className="text-slate-400">{on ? <span className="text-emerald-300">крутиться</span> : 'вимкнене'} · {fmt.money(a.spend)}</div>
              <div className="text-slate-400">{fmt.int(a.linkClicks)} переходів{a.cpc ? ` по ${Math.round(a.cpc)} грн` : ''} · <span style={{ color: COLOR[a.verdict] }}>{a.sales} прод.</span></div>
              {canApprove && <button type="button" className="text-brand-light hover:underline" onClick={() => onEditAd(a)}>Бюджет, показ, площадки</button>}
            </div>
          </div>
        );
      })}
      {!lane.ads.length && (planned.length ? (
        <>
          <div className="flex flex-wrap gap-1">{planned.map((c) => (c.mediaUrl && c.mediaType === 'image' ? <img key={c.id} src={c.mediaUrl} alt={c.hook || ''} title={c.hook || ''} loading="lazy" referrerPolicy="no-referrer" className="w-14 h-[70px] object-cover rounded bg-slate-800" /> : <div key={c.id} title={c.hook || ''} className="w-14 h-[70px] rounded bg-slate-800 text-[10px] p-1 overflow-hidden">№{c.number}</div>))}</div>
          <div className="text-xs text-slate-400">Креативи готові, в рекламі ще не запущені.</div>
        </>
      ) : <div className="text-xs text-slate-400">Креативів ще нема.</div>)}
      {live.length > 3 && <button type="button" className="text-xs text-brand-light hover:underline" onClick={() => setAll(!all)}>{all ? 'Показати менше' : `Всі оголошення: ${live.length}`}</button>}
      {canEdit && (
        <div className="flex flex-wrap gap-x-3 text-xs">
          <button type="button" className="text-brand-light hover:underline" onClick={onEditBundle}>Підібрати креативи</button>
          <Link className="text-brand-light hover:underline" to={`/creatives?bundle=${lane.bundle.id}`}>Замовити нові</Link>
          {canApprove && <Link className="text-brand-light hover:underline" to="/launch">Створити рекламу</Link>}
        </div>
      )}
    </div>
  );
}

const mainSteps = (col) => [...(col.steps || [])].sort((a, b) => a.order - b.order).filter((s) => s.branch !== 'side');

/** Крок, на якому відсіюється найбільша частка людей. Менше 20 людей на вході — ще не висновок. */
function worstStep(cols) {
  let worst = null;
  for (const col of cols) {
    let prev = null;
    for (const s of mainSteps(col)) {
      if (prev >= 20 && s.people !== null) { const pct = s.people / prev; if (!worst || pct < worst.pct) worst = { key: `${col.key}:${s.key}`, pct }; }
      if (s.people) prev = s.people;
    }
  }
  return worst?.key;
}

function StepsCell({ col, worst }) {
  const steps = mainSteps(col);
  if (!steps.length) return <div className="text-sm text-slate-500">{col.type === 'note' ? 'Дані не підключені' : 'Кроків ще нема'}</div>;
  if (steps.every((s) => s.people === null)) return <div className="text-sm text-slate-500">Даних ще нема</div>;
  let prev = null;
  return (
    <div className="space-y-1">
      {steps.map((s) => {
        const pct = prev && s.people !== null ? Math.round((s.people / prev) * 100) : null;
        if (s.people) prev = s.people;
        const bad = worst === `${col.key}:${s.key}`;
        return (
          <div key={s.key} className={clsx('flex gap-2 items-baseline text-[13px]', bad && 'text-red-300')}>
            <span className="truncate flex-1" title={s.title}>{s.title}</span>
            <b className="tabular-nums text-base">{s.people === null ? '—' : fmt.int(s.people)}</b>
            <span className={clsx('w-10 text-right text-xs tabular-nums', !bad && 'text-slate-500')}>{pct === null ? '' : `${pct}%`}</span>
          </div>
        );
      })}
      {steps.some((s) => worst === `${col.key}:${s.key}`) && <div className="text-xs text-red-300">Тут губимо найбільше</div>}
    </div>
  );
}

function SaleCell({ lane, target, canEdit, reload }) {
  const m = lane.metrics;
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ qty: '1', amount: '', note: '' });
  const [error, setError] = useState('');
  async function save(e) {
    e.preventDefault();
    try { await api.addBundleSale({ bundleId: lane.bundle.id, qty: Number(f.qty), amount: f.amount, note: f.note, soldAt: new Date().toLocaleDateString('sv-SE') }); setOpen(false); setF({ qty: '1', amount: '', note: '' }); await reload(); } catch (err) { setError(err.message); }
  }
  return (
    <div className="text-xs space-y-1">
      <div className="text-2xl font-semibold leading-none">{m.sales}<span className="text-xs font-normal text-slate-400"> продажів на {fmt.money(m.revenue)}</span></div>
      <div>Ціна клієнта: <b style={{ color: COLOR[m.state] }}>{m.saleCost ? fmt.money(m.saleCost) : '—'}</b>{target ? <span className="text-slate-500"> · ціль {fmt.money(target)}</span> : null}</div>
      {(lane.targets || []).map((t) => <div key={t.metric} className="text-slate-400">{t.label}: <b style={{ color: t.state === 'ok' ? '#34d399' : t.state === 'behind' ? '#fbbf24' : undefined }}>{t.current === null ? '—' : t.current}</b> <span className="text-slate-500">· ціль {t.better === 'low' ? 'не більше' : 'не менше'} {t.value}{t.unit ? ' ' + t.unit : ''}</span></div>)}
      {lane.bundle.product && <div className="text-slate-400">{lane.bundle.product}</div>}
      {lane.sales.map((s) => <div key={s.id} className="text-slate-400">{shortDate(s.soldAt)}: +{s.qty}{s.note ? ` — ${s.note}` : ''}</div>)}
      {canEdit && (open ? (
        <form onSubmit={save} noValidate className="space-y-1 pt-1">
          <div className="flex gap-1"><input aria-label="Скільки продажів" className="inp !py-1 !w-16" inputMode="numeric" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} /><input aria-label="Сума разом, грн" placeholder="сума, грн" className="inp !py-1" inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></div>
          <input aria-label="Коментар до продажу" placeholder="коментар" className="inp !py-1" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
          {error && <div className="text-red-300">{error}</div>}
          <div className="flex gap-2"><button className="btn-primary !py-1 text-xs">Записати</button><button type="button" className="btn-ghost !py-1 text-xs" onClick={() => setOpen(false)}>Скасувати</button></div>
        </form>
      ) : <button type="button" className="text-brand-light hover:underline" onClick={() => { setError(''); setOpen(true); }}>+ Додати продажі</button>)}
    </div>
  );
}

function History({ lane }) {
  const b = lane.bundle;
  const rows = lane.history;
  return (
    <div className="border-t border-slate-700 px-4 py-2">
      <h3 className="text-xs font-semibold text-slate-300 mb-1">Історія: що припускали і як перевірили</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-xs min-w-[640px]">
          <thead><tr className="text-left text-slate-500"><th className="font-normal py-1 pr-3 w-[34%]">Гіпотеза</th><th className="font-normal pr-3 w-[30%]">Як перевіряли</th><th className="font-normal pr-3 w-[12%]">Стан</th><th className="font-normal">Що вийшло</th></tr></thead>
          <tbody className="align-top">
            <tr className="border-t border-slate-800">
              <td className="py-1 pr-3">{b.hypothesis || <span className="text-amber-200">Гіпотезу не записано</span>}</td>
              <td className="pr-3 text-slate-400">{[b.testBudgetUsd !== null && `бюджет $${b.testBudgetUsd}`, b.stopRule?.text && `стоп: ${b.stopRule.text}`].filter(Boolean).join(' · ') || 'зараз'}</td>
              <td className="pr-3">{STATUS[b.status]?.[0]}</td>
              <td className="text-slate-300">{b.verdict || '—'}</td>
            </tr>
            {rows.map((x) => (
              <tr key={x.id} className="border-t border-slate-800">
                <td className="py-1 pr-3"><span className="text-slate-500">{x.code} </span>{x.hypothesis || x.title}</td>
                <td className="pr-3 text-slate-400">{[x.changed, x.creative, x.from && `${shortDate(x.from)}–${x.to ? shortDate(x.to) : 'зараз'}`, x.budgetUah && fmt.money(x.budgetUah)].filter(Boolean).join(' · ') || '—'}</td>
                <td className="pr-3">{TEST[x.status]}</td>
                <td className="text-slate-300">{x.result?.spend !== undefined && <div className="text-slate-400">витрачено {fmt.money(x.result.spend)}, переходів {fmt.int(x.result.linkClicks)}, клієнтів {fmt.int(x.result.clients || 0)}</div>}{x.conclusion || (x.result ? '' : '—')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Список для порівняння: одна зв'язка — один рядок, цифри стоять стовпчиками. Натискання відкриває її нижче. */
function BundleList({ lanes, avatars, selected, onSelect }) {
  const [all, setAll] = useState(false);
  const spent = lanes.filter((l) => l.metrics.spend > 0 || l.metrics.sales > 0);
  const shown = all || !spent.length ? lanes : lanes.filter((l) => spent.includes(l) || l.bundle.id === selected);
  const rest = lanes.length - shown.length;
  return (
    <div className="rounded-xl border border-slate-700 bg-slate-900 overflow-x-auto">
      <table className="w-full text-sm min-w-[720px]">
        <thead>
          <tr className="text-xs text-slate-400 text-right">
            <th className="text-left font-normal px-4 py-2">Зв'язка і для кого</th>
            {['Витрачено', 'Переходи', 'Продажі', 'Ціна клієнта'].map((h) => <th key={h} className="font-normal px-4 w-[120px]">{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {groupByProduct(shown, (l) => l.bundle.product).map(([product, list]) => (
            <Fragment key={product}>
              <tr className="border-t border-slate-700 bg-slate-950/60"><td colSpan={5} className="text-left px-4 py-1.5 text-xs font-semibold text-violet-300">{product} <span className="font-normal text-slate-500">· зв'язок: {list.length}</span></td></tr>
              {list.map((l) => {
            const b = l.bundle; const m = l.metrics; const a = avatars.get(b.audience?.id); const on = b.id === selected;
            const [label, cls] = STATUS[b.status] || STATUS.draft;
            return (
              <tr key={b.id} onClick={() => onSelect(b.id)} className={clsx('border-t border-slate-800 text-right tabular-nums cursor-pointer', on ? 'bg-brand/15' : 'hover:bg-slate-800/60')}>
                <td className={clsx('text-left px-4 py-2 border-l-4', on ? 'border-brand' : 'border-transparent')}>
                  <button type="button" aria-pressed={on} className="text-left flex items-center gap-2">
                    <Face avatar={a || { name: '?' }} size={28} />
                    <span className="leading-tight">
                      <span className="block font-medium">{b.code ? `${b.code} · ` : ''}{b.name} <span className={clsx('ml-1 text-[11px] px-1.5 py-0.5 rounded font-normal', cls)}>{label}</span></span>
                      <span className="block text-xs text-slate-400">{a?.name || 'аватара не вибрано'}</span>
                    </span>
                  </button>
                </td>
                <td className="px-4">{m.hasAds ? fmt.money(m.spend) : '—'}</td>
                <td className="px-4">{m.hasAds ? fmt.int(m.linkClicks) : '—'}</td>
                <td className="px-4" style={m.sales ? { color: '#34d399' } : undefined}>{m.sales}</td>
                <td className="px-4" style={m.saleCost ? { color: COLOR[m.state] } : undefined}>{m.saleCost ? fmt.money(m.saleCost) : '—'}</td>
              </tr>
            );
              })}
            </Fragment>
          ))}
        </tbody>
      </table>
      {(rest > 0 || all) && <button type="button" className="w-full text-left px-4 py-2 border-t border-slate-800 text-xs text-slate-400 hover:text-slate-100" onClick={() => setAll(!all)}>{all ? 'Лише ті, де є витрати чи продажі' : `Ще ${rest} без витрат — показати`}</button>}
    </div>
  );
}

/** Людина одним рядком: хто це і що заважає купити. Повний опис — за кнопкою. */
function Person({ avatar, bundleId, canEdit, walking, onEdit, onChanged }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const short = avatar.objections || avatar.pains || avatar.description || 'Опису ще нема';
  const walk = async () => { setError(''); try { await api.analyzeAvatar(avatar.id, { bundleId }); await onChanged(); } catch (e) { setError(e.message); } };
  return (
    <div className="border-t border-slate-800">
      <div className="flex flex-wrap items-center gap-3 px-4 py-3">
        <Face avatar={avatar} size={44} />
        <div className="min-w-[220px] flex-1">
          <div className="font-semibold">{avatar.name}</div>
          {avatar.profile?.niche && <div className="text-[13px] text-slate-300 line-clamp-1">{[avatar.profile.niche, avatar.profile.team, avatar.profile.ownerRole].filter(Boolean).join(' · ')}</div>}
          {!open && <div className="text-[13px] text-slate-400 line-clamp-2">{short}</div>}
          {error && <div role="alert" className="text-xs text-red-300">{error}</div>}
        </div>
        <button type="button" className="btn-ghost !py-1 text-xs" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Сховати опис' : 'Весь опис'}</button>
        {canEdit && !open && bundleId && <button type="button" className="btn-primary !py-1 text-xs" disabled={walking} onClick={walk}>{walking ? 'Проходить зв\'язку…' : 'Проаналізувати'}</button>}
      </div>
      {open && <AvatarCard avatar={avatar} bundleId={bundleId} canEdit={canEdit} walking={walking} onEdit={onEdit} onChanged={onChanged} />}
    </div>
  );
}

/** Аватари одного продукту без зв'язки: згорнуто, усередині кожен одним рядком. */
function IdleGroup({ product, list, canEdit, onEdit, onChanged }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="card overflow-hidden">
      <button type="button" aria-expanded={open} className="w-full text-left px-4 py-2 text-sm font-semibold text-violet-300 hover:bg-slate-800/60" onClick={() => setOpen(!open)}>
        {open ? '▾' : '▸'} {product} <span className="font-normal text-slate-500">· аватарів: {list.length}</span>
      </button>
      {open && list.map((a) => <Person key={a.id} avatar={a} canEdit={canEdit} onEdit={onEdit} onChanged={onChanged} />)}
    </div>
  );
}

const ROW = 'grid gap-x-5 gap-y-2 px-4 py-4 border-t border-slate-800 lg:grid-cols-[220px_320px_minmax(0,1fr)]';

function Lane({ lane, avatar, target, rights, reload, onEditAvatar, onEditBundle, onEditAd }) {
  const b = lane.bundle; const m = lane.metrics;
  const [label, cls] = STATUS[b.status] || STATUS.draft;
  const [history, setHistory] = useState(false);
  const [ads, setAds] = useState(false);
  const stories = lane.walk.stories.filter((s) => s.story);
  const worst = worstStep(lane.columns);
  return (
    <section id={`b-${b.id}`} className="rounded-xl border border-slate-700 bg-slate-900 overflow-hidden" aria-label={`Зв'язка ${b.name}`}>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
        <div className="min-w-[260px] flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">{b.code ? `${b.code} · ` : ''}{b.name}</h2>
            <span className={clsx('text-xs px-1.5 py-0.5 rounded', cls)}>{label}</span>
          </div>
          {b.promise && <div className="text-sm text-slate-400">Обіцяємо: <span className="text-slate-200">{b.promise}</span></div>}
        </div>
        {rights.edit && <button type="button" className="btn-ghost !py-1 text-xs" onClick={onEditBundle}>Налаштувати</button>}
      </header>

      {avatar ? <Person avatar={avatar} bundleId={b.id} canEdit={rights.edit} walking={lane.walk.running} onEdit={onEditAvatar} onChanged={reload} />
        : <div className="px-4 py-3 border-t border-slate-800 text-sm text-amber-200">У цієї зв'язки нема аватара: незрозуміло, для кого вона. {rights.edit && <button type="button" className="underline" onClick={onEditBundle}>Обрати</button>}</div>}

      {(lane.walk.error || lane.walk.warnings.length > 0) && <div className="px-4 py-1.5 text-xs text-amber-200 border-t border-slate-800">{[lane.walk.error, ...lane.walk.warnings].filter(Boolean).join(' ')}</div>}
      {stories.map((s) => (
        <div key={s.avatarId} className={clsx('mx-4 mb-3 rounded-lg border px-3 py-2 text-[13px] leading-relaxed', s.wouldPay ? 'border-emerald-800 bg-emerald-950/30' : 'border-rose-800 bg-rose-950/30')}>
          <div className={clsx('font-semibold text-sm', s.wouldPay ? 'text-emerald-300' : 'text-rose-300')}>
            {s.wouldPay ? 'Аватар заплатив(ла) б' : `Аватар не заплатив(ла) б${s.leftAt ? `, пішов(ла) на кроці «${s.leftAt}»` : ''}`}
            <span className="ml-2 font-normal text-xs text-slate-400">{s.name}, {shortDate(s.date)}</span>
          </div>
          <Clamp text={s.story} />
        </div>
      ))}

      <div className="hidden lg:grid gap-x-5 px-4 py-1.5 border-t border-slate-700 bg-slate-800/40 text-xs text-slate-400 lg:grid-cols-[220px_320px_minmax(0,1fr)]"><span>Крок</span><span>Скільки людей</span><span>Що заважає і що зробити</span></div>
      {lane.columns.map((c, i) => (
        <div key={c.key} className={ROW}>
          <div className="min-w-0">
            <div className="flex items-start gap-2 font-semibold text-sm">
              <span className="inline-flex shrink-0 items-center justify-center w-5 h-5 rounded-full bg-brand/25 text-brand-light text-xs">{i + 1}</span>
              <span>{c.type === 'site' ? 'Сайт: ' : c.type === 'flows' ? 'Бот: ' : ''}{c.title}</span>
            </div>
            {c.domain && <a className="ml-7 text-xs text-brand-light hover:underline" href={/^https?:/.test(c.domain) ? c.domain : `https://${c.domain}`} target="_blank" rel="noreferrer">відкрити</a>}
          </div>
          <div className="min-w-0">
            {c.type === 'ad' ? (
              <div className="space-y-2">
                <div><span className="text-2xl font-semibold tabular-nums">{m.hasAds ? fmt.int(m.linkClicks) : '—'}</span><span className="text-xs text-slate-400"> {m.hasAds ? `переходів за ${fmt.money(m.spend)}` : 'реклама ще не крутиться'}</span></div>
                <button type="button" className="text-xs text-brand-light hover:underline" aria-expanded={ads} onClick={() => setAds(!ads)}>{ads ? 'Сховати оголошення' : lane.ads.length ? `Оголошення: ${lane.ads.length}` : 'Креативи'}</button>
                {ads && <AdCell lane={lane} canApprove={rights.approve} canEdit={rights.edit} onEditAd={onEditAd} onEditBundle={onEditBundle} />}
              </div>
            ) : c.type === 'sale' ? <SaleCell lane={lane} target={target} canEdit={rights.edit} reload={reload} />
              : <StepsCell col={c} worst={worst} />}
          </div>
          <div className="min-w-0" data-column={c.key}>
            <Comments list={lane.comments.filter((x) => x.column === c.key)} bundleId={b.id} column={c.key} canEdit={rights.edit} reload={reload} />
          </div>
        </div>
      ))}

      <button type="button" className="w-full text-left px-4 py-2 border-t border-slate-700 text-sm text-slate-300 hover:bg-slate-800/40" aria-expanded={history} onClick={() => setHistory(!history)}>
        {history ? '▾' : '▸'} Історія: що припускали і як перевірили
      </button>
      {history && <History lane={lane} />}
    </section>
  );
}

/** Гроші проєкту одним рядком: денний ліміт, курс, режим «проба». Підняти ліміт може лише суперадмін — це перевіряє сервер. */
function Limits({ limits, canEdit, reload }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(null);
  const [error, setError] = useState('');
  async function save(e) {
    e.preventDefault();
    try { await api.patchProject({ dailyLimitUsd: Number(f.dailyLimitUsd), usdRate: Number(f.usdRate), dryRun: f.dryRun }); setOpen(false); await reload(); window.dispatchEvent(new Event('project-changed')); } catch (err) { setError(err.message); }
  }
  return (
    <div className="relative">
      <button type="button" className="btn-ghost !py-1 text-xs" aria-expanded={open} onClick={() => { setF({ ...limits }); setError(''); setOpen(!open); }}>
        Ліміт ${limits.dailyLimitUsd} на день{limits.dryRun ? ' · режим «проба»' : ''}
      </button>
      {open && (
        <form onSubmit={save} noValidate className="absolute z-20 top-full mt-1 left-0 card p-3 w-64 space-y-2 shadow-xl">
          <label className="lbl">Денний ліміт реклами, доларів<input disabled={!canEdit} className="inp mt-1" inputMode="decimal" value={f.dailyLimitUsd} onChange={(e) => setF({ ...f, dailyLimitUsd: e.target.value })} /></label>
          <label className="lbl">Курс долара, грн<input disabled={!canEdit} className="inp mt-1" inputMode="decimal" value={f.usdRate} onChange={(e) => setF({ ...f, usdRate: e.target.value })} /></label>
          <label className="flex gap-2 text-sm items-start"><input disabled={!canEdit} type="checkbox" className="mt-1" checked={f.dryRun} onChange={(e) => setF({ ...f, dryRun: e.target.checked })} />Режим «проба»: у кабінеті нічого не змінюється</label>
          {error && <div className="text-xs text-red-300">{error}</div>}
          {canEdit ? <button className="btn-primary !py-1 text-xs">Зберегти</button> : <div className="text-xs text-slate-500">Змінювати може лише власник.</div>}
          <Link to="/settings" className="block text-xs text-brand-light hover:underline">Інші налаштування</Link>
        </form>
      )}
    </div>
  );
}

function General({ items, canEdit, reload }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="card">
      <button type="button" className="w-full flex items-center gap-2 px-3 py-2 text-sm text-left" aria-expanded={open} onClick={() => setOpen(!open)}>
        <b>Загальне по проєкту</b><span className="text-slate-400">поради й пропозиції, що не стосуються однієї зв'язки: {items.length}</span>
        <span className="ml-auto text-slate-500">{open ? 'Згорнути' : 'Показати'}</span>
      </button>
      {open && (
        <div className="px-3 pb-3 space-y-2">
          <ul className="grid gap-1.5 md:grid-cols-2 xl:grid-cols-3 items-start">{items.map((c) => <Comment key={c.id} c={c} canEdit={canEdit} reload={reload} />)}</ul>
          {canEdit && <AddComment bundleId={null} column="general" reload={reload} />}
        </div>
      )}
    </section>
  );
}

export default function BoardPage() {
  const can = useAuthStore((s) => s.can);
  const rights = { edit: can('bundles'), approve: can('approve') };
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [params] = useSearchParams();
  const [picked, setPicked] = useState(() => params.get('bundle') || '');
  const [bundleEdit, setBundleEdit] = useState(null); // { bundle, audiences, elements }
  const [avatarEdit, setAvatarEdit] = useState(null); // 'new' | аватар
  const [bundleId, setBundleId] = useState(() => params.get('bundle') || '');
  const pickOnMap = (id) => { setBundleId(id); if (id && !id.startsWith('product:')) setPicked(id); };
  const [version, setVersion] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [showIdle, setShowIdle] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [syncMsg, setSyncMsg] = useState('');
  const latest = useRef(0);

  const load = useCallback(async () => {
    const n = ++latest.current;
    try { const d = await api.board({ ...range(days), archived: showArchived ? '1' : undefined }); if (n === latest.current) { setData(d); setError(''); } } catch (e) { if (n === latest.current) setError(e.message); }
  }, [days, showArchived]);
  useEffect(() => { setData(null); load(); }, [load]);
  // Після змін оновлюємо і карту вгорі, і таблиці під нею.
  const refresh = useCallback(() => { setVersion((v) => v + 1); return load(); }, [load]);
  const byProduct = bundleId.startsWith('product:');
  const mapQuery = { ...range(days), archived: showArchived ? '1' : undefined, bundle: bundleId && !byProduct ? bundleId : undefined, product: byProduct ? bundleId.slice(8) : undefined };
  const tools = useMapTools(mapQuery, refresh);

  // Поки аватар «думає», оновлюємо карту самі.
  const busy = data && (data.avatars.some((a) => a.working.length) || data.lanes.some((l) => l.walk.running));
  useEffect(() => { if (!busy) return undefined; const t = setInterval(load, 6000); return () => clearInterval(t); }, [busy, load]);

  async function sync() {
    setSyncing(true); setSyncMsg('');
    try {
      const r = await api.syncAvatars();
      const sum = (k) => r.avatars.reduce((n, x) => n + (Array.isArray(x[k]) ? x[k].length : x[k] || 0), 0);
      setSyncMsg([`Синхронізовано. Сюди прийшло аватарів: ${sum('toAds')}, в контент-платформу пішло: ${sum('toContent')}, оновлено: ${sum('updatedHere') + sum('updatedThere')}.`, r.projects?.linked?.length ? `Звʼязано проєкти: ${r.projects.linked.join(', ')}.` : '', r.errors.join(' ')].filter(Boolean).join(' '));
      await load();
    } catch (e) { setSyncMsg(e.message); } finally { setSyncing(false); }
  }

  async function editBundle(bundle) {
    try { const [a, e] = await Promise.all([api.audiences(), api.elements()]); setBundleEdit({ bundle, audiences: a.audiences, elements: e.elements }); } catch (e) { setError(e.message); }
  }

  if (!data) return error ? <div role="alert" className="text-red-300 text-sm">{error}</div> : <div role="status" aria-live="polite" className="flex items-center justify-center gap-3 h-64 text-slate-400"><span aria-hidden="true" className="inline-block w-8 h-8 rounded-full border-2 border-slate-600 border-t-brand animate-spin" /><span className="text-sm">Завантажуємо карту…</span></div>;
  const byAvatar = new Map(data.avatars.map((a) => [a.id, a]));
  const current = data.lanes.find((l) => l.bundle.id === picked) || data.lanes[0];
  const used = new Set(data.lanes.map((l) => l.bundle.audience?.id));
  const idle = data.avatars.filter((a) => !used.has(a.id));

  return (
    <div className="space-y-3">
      {syncMsg && <div role="status" className="text-sm text-slate-300">{syncMsg}</div>}
      {error && <div role="alert" className="text-sm text-red-300">{error}</div>}
      {data.contentError && <div className="text-sm text-amber-200">Контент-платформа не відповідає: {data.contentError}</div>}

      <FunnelMap query={mapQuery} who="" version={version} tools={tools} bundles={data.lanes.map((l) => l.bundle)} bundleId={bundleId} onBundle={pickOnMap} onJump={(id) => { setPicked(id); setTimeout(() => jumpTo(`b-${id}`), 120); }}
        onEditBundle={(id) => { const l = data.lanes.find((x) => x.bundle.id === id); if (l) editBundle(l.bundle); }}
        controls={<>
          <select aria-label="Період" className="inp !w-auto !py-1" value={days} onChange={(e) => setDays(Number(e.target.value))}>{PERIODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <label className="flex items-center gap-1.5 text-xs text-slate-300"><input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />Архів</label>
          <Limits limits={data.limits} canEdit={can('settings')} reload={refresh} />
        </>}
        actions={rights.edit && <button type="button" className="btn-ghost !py-1.5" onClick={() => editBundle(null)}>Нова зв'язка</button>} />

      <div id="under-map" className="pt-5 border-t border-slate-800 flex flex-wrap items-center gap-2 scroll-mt-14">
        <h2 className="text-lg font-semibold mr-2">Зв'язки</h2>
        {rights.edit && <button type="button" className="btn-ghost !py-1 text-xs ml-auto" onClick={sync} disabled={syncing}>{syncing ? 'Синхронізую…' : 'Синхронізувати з контент-платформою'}</button>}
        {rights.edit && <button type="button" className="btn-ghost !py-1 text-xs" onClick={() => setAvatarEdit('new')}>Новий аватар</button>}
      </div>
      {data.lanes.length === 0 && <div className="card p-6 text-center text-slate-400 text-sm">Зв'язок ще нема. Спершу «Синхронізувати з контент-платформою», щоб прийшли аватари, потім «Нова зв'язка».</div>}
      {current && (
        <>
          <BundleList lanes={data.lanes} avatars={byAvatar} selected={current.bundle.id} onSelect={setPicked} />
          <Lane key={current.bundle.id} lane={current} avatar={byAvatar.get(current.bundle.audience?.id)} target={data.target} rights={rights} reload={load}
            onEditAvatar={setAvatarEdit} onEditBundle={() => editBundle(current.bundle)} onEditAd={tools.handlers.onEdit} />
        </>
      )}

      {data.general.length > 0 && <General items={data.general} canEdit={rights.edit} reload={load} />}

      {idle.length > 0 && (
        <section className="space-y-2">
          <button type="button" className="text-sm text-slate-300 hover:underline" aria-expanded={showIdle} onClick={() => setShowIdle(!showIdle)}>
            {showIdle ? '▾' : '▸'} Аватари без зв'язки: {idle.length}, за продуктами. Для них ще нема реклами
          </button>
          {showIdle && groupByProduct(idle, (a) => a.product).map(([product, list]) => <IdleGroup key={product} product={product} list={list} canEdit={rights.edit} onEdit={setAvatarEdit} onChanged={load} />)}
        </section>
      )}

      {bundleEdit && (
        <div className="fixed inset-0 z-40 bg-black/70 overflow-y-auto p-4">
          <div className="max-w-4xl mx-auto"><BundleEditor {...bundleEdit} onClose={() => setBundleEdit(null)} onSaved={() => { setBundleEdit(null); refresh(); }} /></div>
        </div>
      )}
      {avatarEdit && <AvatarForm avatar={avatarEdit === 'new' ? null : avatarEdit} onClose={() => setAvatarEdit(null)} onSaved={() => { setAvatarEdit(null); load(); }} />}
    </div>
  );
}
