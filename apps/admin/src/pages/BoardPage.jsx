// «Карта» — головний робочий екран. Зверху візуальна карта воронок (components/FunnelMap). Під нею — короткий список
// зв'язок для порівняння і ОДНА вибрана: людина (аватар) → кроки рядками (крок, скільки людей, що заважає) → історія.
import { thumb } from '../lib/thumb';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import { api, fmt } from '../api/client';
import { groupByProduct, buildTree, productName, inSelection, matchLane } from '../lib/products';
import BundleTree, { Stats, SearchBox } from '../components/BundleTree';
import { jumpTo } from '../lib/scroll';
import { useAuthStore } from '../stores/authStore';
import { COLOR } from '../lib/mapLayout';
import AvatarCard, { AvatarForm, Face } from '../components/AvatarCard';
import BundleEditor from '../components/BundleEditor';
import ActionButton from '../components/ActionButton';
import FunnelMap, { useMapTools } from '../components/FunnelMap';
import { LinksPanel } from './LinksPage';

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

/** Копіює захищене посилання саме на цю зв'язку (з підписом, вгадати не можна; відкривається після входу). */
function CopyLink({ bundleId }) {
  const [msg, setMsg] = useState('');
  const copy = async () => {
    try { const { url } = await api.bundleShare(bundleId); await navigator.clipboard.writeText(url); setMsg('Скопійовано'); } catch (e) { setMsg('Не вдалося'); }
    setTimeout(() => setMsg(''), 2000);
  };
  return <button type="button" className="btn-ghost !py-1 text-xs" title="Посилання саме на цю зв'язку" onClick={copy}>{msg || '🔗 Посилання'}</button>;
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
            {img ? <img src={thumb(img, 160)} alt="" loading="lazy" referrerPolicy="no-referrer" className="w-14 h-[70px] object-cover rounded bg-slate-800 shrink-0" /> : <div className="w-14 h-[70px] rounded bg-slate-800 shrink-0" />}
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
          <div className="flex flex-wrap gap-1">{planned.map((c) => (c.mediaUrl && c.mediaType === 'image' ? <img key={c.id} src={thumb(c.mediaUrl, 160)} alt={c.hook || ''} title={c.hook || ''} loading="lazy" referrerPolicy="no-referrer" className="w-14 h-[70px] object-cover rounded bg-slate-800" /> : <div key={c.id} title={c.hook || ''} className="w-14 h-[70px] rounded bg-slate-800 text-[10px] p-1 overflow-hidden">№{c.number}</div>))}</div>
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
        <CopyLink bundleId={b.id} />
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

/** Назва зв'язки з олівцем: змінюється тут же, без відкривання редактора. */
function RenameInline({ bundle, reload }) {
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState(bundle.name);
  const [error, setError] = useState('');
  async function save(e) {
    e.preventDefault();
    if (!name.trim() || name.trim() === bundle.name) { setEdit(false); return; }
    try { await api.patchBundle(bundle.id, { name: name.trim() }); setEdit(false); await reload(); } catch (err) { setError(err.message); }
  }
  if (!edit) return <button type="button" className="text-xs text-slate-400 hover:text-slate-100" title="Змінити назву" onClick={() => { setName(bundle.name); setError(''); setEdit(true); }}>✎ назва</button>;
  return (
    <form onSubmit={save} className="flex items-center gap-1 flex-1 min-w-[260px]">
      <input aria-label="Нова назва зв'язки" autoFocus className="inp !py-0.5 text-sm flex-1" value={name} onChange={(e) => setName(e.target.value)} />
      <button className="btn-primary !py-0.5 !px-2 text-xs">Зберегти</button>
      <button type="button" className="btn-ghost !py-0.5 !px-2 text-xs" onClick={() => setEdit(false)}>Ні</button>
      {error && <span className="text-xs text-red-300">{error}</span>}
    </form>
  );
}

/**
 * Таблиці під картою: продукт → аватар → зв'язка. Усе згорнуто, відкривається за натисканням, тому сторінка не важка:
 * повний розбір зв'язки (кроки, коментарі, історія) малюється лише коли її відкрито.
 */
function Groups({ lanes, selected, focusId, search, avatars, rights, reload, refresh, onEditAvatar, onEditBundle, onEditAd, target }) {
  const [open, setOpen] = useState(() => new Set());
  const searching = !!search.trim();
  const toggle = (k) => setOpen((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const tree = buildTree(lanes, '');
  // Вибір у дереві або перехід з карти відкриває потрібну гілку.
  useEffect(() => {
    const keys = [];
    const add = (l, bundle) => { const p = productName(l.bundle.product); keys.push(`p:${p}`, `a:${p}:${l.bundle.audience?.id || 'none'}`); if (bundle) keys.push(`b:${l.bundle.id}`); };
    if (selected && !selected.startsWith('product:') && !selected.startsWith('avatar:')) { const l = lanes.find((x) => x.bundle.id === selected); if (l) add(l, true); }
    else if (selected) lanes.forEach((l) => add(l, false));
    if (focusId) { const l = lanes.find((x) => x.bundle.id === focusId); if (l) add(l, true); }
    if (keys.length) setOpen((s) => new Set([...s, ...keys]));
  }, [selected, focusId]); // eslint-disable-line react-hooks/exhaustive-deps
  const archive = async (b, on) => { try { await api.patchBundle(b.id, { status: on ? 'archived' : 'draft' }); await refresh(); } catch (e) { window.alert(e.message); } };
  const archiveAll = async (list) => {
    if (!window.confirm(`Заархівувати всі зв'язки цього продукту: ${list.length}? Їх можна повернути з архіву.`)) return;
    try { for (const l of list) await api.patchBundle(l.bundle.id, { status: 'archived' }); await refresh(); } catch (e) { window.alert(e.message); }
  };
  if (!tree.length) return <div className="card p-6 text-center text-slate-400 text-sm">{searching ? 'За цим пошуком зв\'язок нема.' : 'Тут зв\'язок нема.'}</div>;
  return (
    <div className="space-y-4">
      {tree.map((p) => {
        const pk = `p:${p.product}`; const pOpen = searching || open.has(pk);
        return (
          <section key={pk} className="rounded-xl border-2 border-violet-900/70 overflow-hidden" aria-label={`Продукт ${p.product}`}>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 bg-violet-950/40 px-4 py-2.5">
              <button type="button" aria-expanded={pOpen} className="flex items-center gap-2 text-left flex-1 min-w-[240px]" onClick={() => toggle(pk)}>
                <span className="text-slate-400">{pOpen ? '▾' : '▸'}</span>
                <span className="text-base font-semibold text-violet-200">{p.product}</span>
                <span className="text-xs text-slate-500">аватарів: {p.avatars.length} · зв'язок: {p.stats.count}</span>
              </button>
              <Stats className="text-sm text-slate-300" s={p.stats} />
              {rights.edit && <button type="button" className="text-xs text-slate-400 hover:text-slate-100" onClick={() => archiveAll(p.lanes)}>В архів усе</button>}
            </div>
            {pOpen && p.avatars.map((a) => {
              const ak = `a:${p.product}:${a.id}`; const aOpen = searching || open.has(ak); const av = avatars.get(a.id);
              return (
                <div key={ak} className="border-t border-slate-700">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 bg-slate-900 px-4 py-2 pl-6">
                    <button type="button" aria-expanded={aOpen} className="flex items-center gap-2 text-left flex-1 min-w-[220px]" onClick={() => toggle(ak)}>
                      <span className="text-slate-500">{aOpen ? '▾' : '▸'}</span>
                      <Face avatar={av || a.audience || { name: '?' }} size={26} />
                      <span className="font-medium">{a.name}</span>
                      <span className="text-xs text-slate-500">зв'язок: {a.lanes.length}</span>
                    </button>
                    <Stats className="text-xs text-slate-400" s={a.stats} />
                    {rights.edit && av && <button type="button" className="text-xs text-slate-400 hover:text-slate-100" onClick={() => onEditAvatar(av)}>Аватар: змінити</button>}
                  </div>
                  {aOpen && (
                    <div className="space-y-3 p-3 pl-6 bg-slate-950/40">
                      {a.lanes.map((l) => {
                        const b = l.bundle; const bk = `b:${b.id}`; const bOpen = open.has(bk); const st = STATUS[b.status] || STATUS.draft;
                        const act = (l.ads || []).filter((x) => x.effectiveStatus === 'ACTIVE').length;
                        return (
                          <div key={bk} id={bOpen ? undefined : `b-${b.id}`} className={clsx('rounded-lg border border-slate-700 border-l-4 overflow-hidden', b.status === 'archived' ? 'border-l-slate-600 opacity-70' : 'border-l-brand')}>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 bg-slate-900">
                              <button type="button" aria-expanded={bOpen} className="flex items-center gap-2 text-left min-w-[240px] flex-1" onClick={() => toggle(bk)}>
                                <span className="text-slate-500">{bOpen ? '▾' : '▸'}</span>
                                <span className="font-medium">{b.code && <b className="text-slate-400">{b.code} · </b>}{b.name}</span>
                                <span className={clsx('text-[11px] px-1.5 py-0.5 rounded', st[1])}>{st[0]}</span>
                              </button>
                              <Stats className="text-xs text-slate-300" s={{ spend: l.metrics.spend, sales: l.metrics.sales, active: act }} />
                              {rights.edit && (
                                <span className="flex items-center gap-3">
                                  <RenameInline bundle={b} reload={refresh} />
                                  <button type="button" className="text-xs text-slate-400 hover:text-slate-100" onClick={() => onEditBundle(b)}>Налаштувати</button>
                                  <button type="button" className="text-xs text-slate-400 hover:text-slate-100" onClick={() => archive(b, b.status !== 'archived')}>{b.status === 'archived' ? 'Повернути з архіву' : 'В архів'}</button>
                                </span>
                              )}
                            </div>
                            {bOpen && <Lane lane={l} avatar={av} target={target} rights={rights} reload={reload} onEditAvatar={onEditAvatar} onEditBundle={() => onEditBundle(b)} onEditAd={onEditAd} />}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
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

// Перемикач «Усі / Робочі воронки / Гіпотези»: у робочих і гіпотез різні правила (див. «Правила» в зв'язці).
function KindSwitch({ kind, onPick, lanes }) {
  const n = (k) => lanes.filter((l) => (l.bundle.kind || 'hypothesis') === k).length;
  const items = [['', 'Усі', lanes.length], ['working', 'Робочі воронки', n('working')], ['hypothesis', 'Гіпотези', n('hypothesis')]];
  return (
    <div role="group" aria-label="Вид зв'язок" className="inline-flex rounded-lg border border-slate-700 overflow-hidden text-xs">
      {items.map(([k, label, count]) => (
        <button key={k || 'all'} type="button" aria-pressed={kind === k} onClick={() => onPick(k)} className={clsx('px-2.5 py-1', kind === k ? 'bg-brand text-white' : 'bg-slate-900 text-slate-300 hover:bg-slate-800')}>{label}{kind ? '' : ` · ${count}`}</button>
      ))}
    </div>
  );
}

/**
 * «Що робити зараз»: стан одним поглядом, ключові цифри і до 4 дій, які випливають із цифр.
 * Рахується з тих самих даних, що й таблиці нижче; нічого не змінює сам.
 */
function NowPanel({ data, days, onPick }) {
  const [showActive, setShowActive] = useState(false);
  const lanes = data.lanes.filter((l) => l.bundle.status !== 'archived');
  const sum = (f) => lanes.reduce((n, l) => n + (Number(f(l)) || 0), 0);
  const spend = sum((l) => l.metrics.spend);
  const clicks = sum((l) => l.metrics.linkClicks);
  const sales = sum((l) => l.metrics.sales);
  const revenue = sum((l) => l.metrics.revenue);
  const active = sum((l) => (l.ads || []).filter((a) => a.effectiveStatus === 'ACTIVE').length);
  const limit = data.limits?.dailyLimitUsd;
  const rate = data.limits?.usdRate || 0;
  const actions = [];
  // 1) Крутяться гроші без жодного продажу: найдорожчі зв'язки
  lanes.filter((l) => l.metrics.hasAds && l.metrics.sales === 0 && l.metrics.spend >= 300 && (l.ads || []).some((a) => a.effectiveStatus === 'ACTIVE'))
    .sort((a, b) => b.metrics.spend - a.metrics.spend).slice(0, 2)
    .forEach((l) => actions.push({ tone: 'red', id: l.bundle.id, title: `${l.bundle.code ? l.bundle.code + ' · ' : ''}${l.bundle.name}: ${fmt.money(l.metrics.spend)} витрачено, продажів нема`, hint: 'Подивіться, на якому кроці люди відпадають, і вирішіть: правити чи зупиняти.' }));
  // 2) Без аватара — незрозуміло, для кого
  const noAvatar = lanes.filter((l) => !l.bundle.audience?.id);
  if (noAvatar.length) actions.push({ tone: 'amber', id: noAvatar[0].bundle.id, title: `Зв'язок без аватара: ${noAvatar.length}`, hint: 'Оберіть, для якої людини зв\'язка, інакше не зрозуміло, кому говоримо.' });
  // 3) Є продажі: працює, масштабувати
  lanes.filter((l) => l.metrics.sales > 0).sort((a, b) => b.metrics.sales - a.metrics.sales).slice(0, 1)
    .forEach((l) => actions.push({ tone: 'green', id: l.bundle.id, title: `${l.bundle.code ? l.bundle.code + ' · ' : ''}${l.bundle.name}: продажів ${l.metrics.sales}`, hint: 'Єдина зв\'язка з продажами. Перевірте ціну клієнта і лише потім думайте про бюджет.' }));
  // 4) Креативи готові, реклами нема
  const ready = lanes.filter((l) => !l.metrics.hasAds && (l.creatives || []).length);
  if (ready.length) actions.push({ tone: 'sky', id: ready[0].bundle.id, title: `Креативи готові, реклама ще не запущена: ${ready.length}`, hint: 'Запуск лише після перевірки зв\'язки і вашого «так».' });
  const tones = { red: 'border-red-500/60 bg-red-500/10', amber: 'border-amber-500/60 bg-amber-500/10', green: 'border-emerald-500/60 bg-emerald-500/10', sky: 'border-sky-500/60 bg-sky-500/10' };
  const dots = { red: 'bg-red-400', amber: 'bg-amber-400', green: 'bg-emerald-400', sky: 'bg-sky-400' };
  const label = days === 1 ? 'сьогодні' : `за ${days} дн.`;
  const kpi = [
    ['Витрачено', fmt.money(spend), limit ? `ліміт $${limit}/день${rate ? ` ≈ ${fmt.money(limit * rate)}` : ''}` : label, '/analytics'],
    ['Переходів', fmt.int(clicks), clicks ? `${fmt.money(spend / clicks)} за перехід` : label, '/analytics'],
    ['Продажів', fmt.int(sales), sales ? `на ${fmt.money(revenue)}` : 'поки жодного', '/analytics'],
    ['Оголошень крутиться', fmt.int(active), data.limits?.dryRun ? 'режим «проба»' : 'натисніть, щоб побачити', 'active'],
  ];
  const activeAds = lanes.flatMap((l) => (l.ads || []).filter((a) => a.effectiveStatus === 'ACTIVE').map((a) => ({ a, l }))).sort((x, y) => y.a.spend - x.a.spend);
  return (
    <section aria-label="Що робити зараз" className="card p-4 space-y-3">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h2 className="text-lg font-semibold">Що робити зараз</h2>
        <span className="text-xs text-slate-400">цифри {label}, без архіву</span>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {kpi.map(([t, v, s, to]) => {
          const cls = 'block w-full text-left rounded-lg border border-slate-700 bg-slate-900/60 px-3 py-2 hover:border-brand hover:bg-slate-800/60 transition-colors';
          const inner = (<><div className="text-xs text-slate-400">{t} <span aria-hidden="true">›</span></div><div className="text-2xl font-semibold tabular-nums leading-tight">{v}</div><div className="text-xs text-slate-500">{s}</div></>);
          return to === 'active'
            ? <button key={t} type="button" className={clsx(cls, showActive && 'border-brand')} aria-expanded={showActive} onClick={() => setShowActive(!showActive)}>{inner}</button>
            : <Link key={t} to={to} className={cls}>{inner}</Link>;
        })}
      </div>
      {showActive && (
        <div className="rounded-lg border border-slate-700 divide-y divide-slate-800">
          {activeAds.length === 0 && <div className="p-3 text-sm text-slate-400">Зараз жодне оголошення не крутиться.</div>}
          {activeAds.map(({ a, l }) => {
            const img = a.creative.imageUrl || a.creative.thumbnailUrl;
            return (
              <div key={a.externalId} className="flex gap-3 items-center p-2">
                {img ? <img src={thumb(img, 160)} alt="" loading="lazy" referrerPolicy="no-referrer" className="w-12 h-[60px] object-cover rounded bg-slate-800 shrink-0" /> : <div className="w-12 h-[60px] rounded bg-slate-800 shrink-0" />}
                <div className="min-w-0 flex-1 text-sm">
                  <div className="truncate font-medium">{a.creative.title || a.name}</div>
                  <button type="button" className="text-xs text-brand-light hover:underline" onClick={() => { onPick(l.bundle.id); setTimeout(() => jumpTo(`b-${l.bundle.id}`), 250); }}>{l.bundle.code ? `${l.bundle.code} · ` : ''}{l.bundle.name}</button>
                </div>
                <div className="text-xs text-right tabular-nums text-slate-300 shrink-0">{fmt.money(a.spend)}<br />{fmt.int(a.linkClicks)} перех. · {a.sales} прод.</div>
              </div>
            );
          })}
          <div className="p-2 text-right"><Link to="/ads" className="text-xs text-brand-light hover:underline">Усі оголошення з деталями →</Link></div>
        </div>
      )}
      {actions.length ? (
        <ul className="grid gap-2 md:grid-cols-2">
          {actions.slice(0, 4).map((a, i) => (
            <li key={i}>
              <button type="button" onClick={() => { onPick(a.id); setTimeout(() => jumpTo(`b-${a.id}`), 250); }} className={clsx('w-full text-left rounded-lg border-l-4 border px-3 py-2 hover:brightness-110', tones[a.tone])}>
                <div className="flex items-center gap-2 text-sm font-medium"><span className={clsx('w-2 h-2 rounded-full shrink-0', dots[a.tone])} />{a.title}</div>
                <div className="text-xs text-slate-400 mt-0.5">{a.hint}</div>
              </button>
            </li>
          ))}
        </ul>
      ) : <div className="text-sm text-slate-400">Термінового нічого немає: цифри в нормі або даних ще замало.</div>}
    </section>
  );
}

export default function BoardPage() {
  const can = useAuthStore((s) => s.can);
  const rights = { edit: can('bundles'), approve: can('approve') };
  const [days, setDays] = useState(30);
  const [showLinks, setShowLinks] = useState(() => { try { return localStorage.getItem('ads-links-open') !== '0'; } catch (e) { return true; } });
  const toggleLinks = () => setShowLinks((v) => { try { localStorage.setItem('ads-links-open', v ? '0' : '1'); } catch (e) { /* без збереження */ } return !v; });
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [params] = useSearchParams();
  const [focusId, setFocusId] = useState(() => params.get('bundle') || '');
  const [search, setSearch] = useState('');
  const [showTree, setShowTree] = useState(() => localStorage.getItem('ads.tree') !== 'off');
  const toggleTree = () => setShowTree((v) => { localStorage.setItem('ads.tree', v ? 'off' : 'on'); return !v; });
  const [bundleEdit, setBundleEdit] = useState(null); // { bundle, audiences, elements }
  const [avatarEdit, setAvatarEdit] = useState(null); // 'new' | аватар
  const [bundleId, setBundleId] = useState(() => params.get('bundle') || '');
  const pickOnMap = (id) => { setBundleId(id); setFocusId(id && !id.startsWith('product:') && !id.startsWith('avatar:') ? id : ''); };
  const [version, setVersion] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [showIdle, setShowIdle] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [kind, setKind] = useState(() => localStorage.getItem('ads.kind') || ''); // '' | working | hypothesis
  const pickKind = (k) => { localStorage.setItem('ads.kind', k); setKind(k); setBundleId(''); setFocusId(''); };
  const [syncMsg, setSyncMsg] = useState('');
  const latest = useRef(0);

  const load = useCallback(async () => {
    const n = ++latest.current;
    try { const d = await api.board({ ...range(days), archived: showArchived ? '1' : undefined, kind: kind || undefined }); if (n === latest.current) { setData(d); setError(''); } } catch (e) { if (n === latest.current) setError(e.message); }
  }, [days, showArchived, kind]);
  useEffect(() => { setData(null); load(); }, [load]);
  // Після змін оновлюємо і карту вгорі, і таблиці під нею.
  const refresh = useCallback(() => { setVersion((v) => v + 1); return load(); }, [load]);
  const byProduct = bundleId.startsWith('product:');
  const byAvatarSel = bundleId.startsWith('avatar:');
  const mapQuery = { ...range(days), archived: showArchived ? '1' : undefined, kind: kind || undefined, bundle: bundleId && !byProduct && !byAvatarSel ? bundleId : undefined, product: byProduct ? bundleId.slice(8) : undefined, audience: byAvatarSel ? bundleId.slice(7) : undefined };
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
  const visible = data.lanes.filter((l) => inSelection(l, bundleId) && matchLane(l, search));
  const used = new Set(data.lanes.map((l) => l.bundle.audience?.id));
  const idle = data.avatars.filter((a) => !used.has(a.id));

  return (
    <div className="space-y-3">
      {syncMsg && <div role="status" className="text-sm text-slate-300">{syncMsg}</div>}
      {error && <div role="alert" className="text-sm text-red-300">{error}</div>}
      {data.contentError && <div className="text-sm text-amber-200">Контент-платформа не відповідає: {data.contentError}</div>}
      <NowPanel data={data} days={days} onPick={pickOnMap} />

      <FunnelMap query={mapQuery} who="" version={version} tools={tools} bundleId={bundleId} search={search} side={showTree ? <BundleTree lanes={data.lanes} selected={bundleId} onSelect={pickOnMap} search={search} onSearch={setSearch} onHide={toggleTree} /> : null} onJump={(id) => { setFocusId(id); setTimeout(() => jumpTo(`b-${id}`), 200); }}
        onEditBundle={(id) => { const l = data.lanes.find((x) => x.bundle.id === id); if (l) editBundle(l.bundle); }}
        controls={<>
          <KindSwitch kind={kind} onPick={pickKind} lanes={data.lanes} /><button type="button" className="btn-ghost !py-1 text-xs" aria-pressed={showTree} onClick={toggleTree}>{showTree ? '◀ Сховати список' : '▶ Список зв\'язок'}</button>
          <select aria-label="Період" className="inp !w-auto !py-1" value={days} onChange={(e) => setDays(Number(e.target.value))}>{PERIODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <label className="flex items-center gap-1.5 text-xs text-slate-300"><input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />Архів</label>
          <button type="button" className="btn-ghost !py-1 text-xs" onClick={() => { if (!showLinks) toggleLinks(); setTimeout(() => jumpTo('map-links'), 150); }}>Посилання ↓</button>
          <Limits limits={data.limits} canEdit={can('settings')} reload={refresh} />
        </>}
        actions={rights.edit && <button type="button" className="btn-ghost !py-1.5" onClick={() => editBundle(null)}>Нова зв'язка</button>} />

      <section id="map-links" className="scroll-mt-14 space-y-2 pt-3">
        <button type="button" className="text-lg font-semibold hover:underline" aria-expanded={showLinks} onClick={toggleLinks}>{showLinks ? '▾' : '▸'} Посилання: лендінги, воронки, креативи, реклама</button>
        {showLinks && <LinksPanel compact />}
      </section>

      <div id="under-map" className="pt-5 border-t border-slate-800 flex flex-wrap items-center gap-2 scroll-mt-14">
        <h2 className="text-lg font-semibold mr-2">Зв'язки</h2>
        {rights.edit && <button type="button" className="btn-ghost !py-1 text-xs ml-auto" onClick={sync} disabled={syncing}>{syncing ? 'Синхронізую…' : 'Синхронізувати з контент-платформою'}</button>}
        {rights.edit && <button type="button" className="btn-ghost !py-1 text-xs" onClick={() => setAvatarEdit('new')}>Новий аватар</button>}
      </div>
      {data.lanes.length === 0 && <div className="card p-6 text-center text-slate-400 text-sm">Зв'язок ще нема. Спершу «Синхронізувати з контент-платформою», щоб прийшли аватари, потім «Нова зв'язка».</div>}
      {data.lanes.length > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-3 text-sm text-slate-300">
            <SearchBox value={search} onChange={setSearch} className="w-72" />
            <span className="text-slate-500">Показано зв'язок: {visible.length} із {data.lanes.length}{bundleId ? ' (вибране в списку зліва)' : ''}</span>
            {bundleId && <button type="button" className="text-xs text-brand-light hover:underline" onClick={() => pickOnMap('')}>Показати всі</button>}
          </div>
          <Groups lanes={visible} selected={bundleId} focusId={focusId} search={search} avatars={byAvatar} rights={rights} target={data.target} reload={load} refresh={refresh}
            onEditAvatar={setAvatarEdit} onEditBundle={editBundle} onEditAd={tools.handlers.onEdit} />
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
