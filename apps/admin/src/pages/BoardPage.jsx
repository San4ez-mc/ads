// «Карта» — головний робочий екран. На кожну зв'язку: жива людина (аватар) → таблиця її шляху (реклама, сайт, бот,
// продаж) → під кожним кроком коментарі аватара, платформи й власника → нижче історія: що припускали і як перевірили.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import { api, fmt } from '../api/client';
import { useAuthStore } from '../stores/authStore';
import { COLOR } from '../lib/mapLayout';
import AvatarCard, { AvatarForm, Face } from '../components/AvatarCard';
import BundleEditor from '../components/BundleEditor';
import ActionButton from '../components/ActionButton';
import { EditAdModal } from '../components/MapActions';
import { ChangesBar, useChanges } from '../components/MapShelf';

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
const PERIODS = [[7, '7 днів'], [14, '14 днів'], [30, '30 днів'], [90, '90 днів']];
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
  const [all, setAll] = useState(false);
  // Спершу ваші, потім платформи, потім аватарів у порядку проходження; закриті — вниз.
  const rank = { owner: 0, ai: 1, avatar: 2 };
  const sorted = [...list].sort((a, b) => (a.done || a.status === 'done' ? 1 : 0) - (b.done || b.status === 'done' ? 1 : 0) || rank[a.who] - rank[b.who]);
  const shown = all ? sorted : sorted.slice(0, 5);
  return (
    <div className="space-y-1.5">
      <ul className="space-y-1.5">{shown.map((c) => <Comment key={c.id} c={c} canEdit={canEdit} reload={reload} />)}</ul>
      {sorted.length > 5 && <button type="button" className="text-xs text-brand-light hover:underline" onClick={() => setAll(!all)}>{all ? 'Показати менше' : `Ще ${sorted.length - 5}`}</button>}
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

function StepsCell({ col }) {
  const steps = [...(col.steps || [])].sort((a, b) => a.order - b.order).filter((s) => s.branch !== 'side');
  let prev = null;
  return (
    <div className="text-xs space-y-0.5">
      {col.note && <div className="text-slate-400 mb-1">{col.note}</div>}
      {steps.length ? steps.map((s) => {
        const pct = prev && s.people !== null ? Math.round((s.people / prev) * 100) : null;
        if (s.people) prev = s.people;
        return (
          <div key={s.key} className="flex gap-2 items-baseline">
            <span className="truncate flex-1" title={s.title}>{s.title}</span>
            <b className="tabular-nums">{s.people === null ? '—' : fmt.int(s.people)}</b>
            <span className="w-9 text-right text-slate-500 tabular-nums">{pct === null ? '' : `${pct}%`}</span>
          </div>
        );
      }) : <div className="text-slate-500">{col.type === 'note' ? 'Крок без підключених даних.' : 'Кроків ще нема.'}</div>}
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
    <div className="border-t border-slate-800 px-3 py-2">
      <h3 className="text-[11px] uppercase tracking-wide text-slate-500 mb-1">Історія: що припускали і як перевірили</h3>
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

function Lane({ lane, avatar, target, rights, reload, onEditAvatar, onEditBundle, onEditAd }) {
  const b = lane.bundle; const m = lane.metrics;
  const [label, cls] = STATUS[b.status] || STATUS.draft;
  const cols = lane.columns;
  const grid = { gridTemplateColumns: `repeat(${cols.length}, minmax(230px, 1fr))` };
  const unfinished = lane.walk.stories.filter((s) => s.story);
  return (
    <section id={`b-${b.id}`} className="card overflow-hidden" aria-label={`Зв'язка ${b.name}`}>
      {avatar ? <AvatarCard avatar={avatar} bundleId={b.id} canEdit={rights.edit} walking={lane.walk.running} onEdit={onEditAvatar} onChanged={reload} />
        : <div className="p-3 text-sm text-amber-200">У цієї зв'язки нема аватара: незрозуміло, для кого вона. {rights.edit && <button type="button" className="underline" onClick={onEditBundle}>Обрати</button>}</div>}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 border-t border-slate-800 bg-slate-950/50">
        {b.code && <span className="text-xs px-1.5 py-0.5 rounded bg-slate-800">{b.code}</span>}
        <h3 className="font-medium">{b.name}</h3>
        <span className={clsx('text-xs px-1.5 py-0.5 rounded', cls)}>{label}</span>
        <span className="text-xs text-slate-400">{m.hasAds ? `витрачено ${fmt.money(m.spend)} · переходів ${fmt.int(m.linkClicks)} · продажів ${m.sales}` : 'реклама ще не крутиться'}</span>
        {b.promise && <span className="text-xs text-slate-400 truncate max-w-[380px]" title={b.promise}>Обіцяємо: <span className="text-slate-200">{b.promise}</span></span>}
        {rights.edit && <button type="button" className="btn-ghost !py-1 text-xs ml-auto" onClick={onEditBundle}>Налаштувати зв'язку</button>}
      </div>

      {(lane.walk.error || lane.walk.warnings.length > 0) && <div className="px-3 py-1.5 text-xs text-amber-200 border-t border-slate-800">{[lane.walk.error, ...lane.walk.warnings].filter(Boolean).join(' ')}</div>}
      {unfinished.map((s) => (
        <div key={s.avatarId} className="px-3 py-2 border-t border-slate-800 bg-violet-950/20 text-[13px]">
          <b>{s.name} після проходження ({shortDate(s.date)}):</b> {s.story}
          <span className={s.wouldPay ? 'text-emerald-300' : 'text-rose-300'}> {s.wouldPay ? 'Заплатив(ла) б.' : `Не заплатив(ла) б${s.leftAt ? `, пішов(ла) на кроці «${s.leftAt}»` : ''}.`}</span>
        </div>
      ))}

      <div className="overflow-x-auto border-t border-slate-800">
        <div className="grid min-w-max" style={grid}>
          {cols.map((c, i) => (
            <div key={`h${c.key}`} className="px-3 py-1.5 border-r last:border-r-0 border-slate-800 bg-slate-800/60 text-sm font-medium truncate" title={c.domain || c.title}>
              {i + 1}. {c.type === 'site' ? 'Сайт: ' : c.type === 'flows' ? 'Бот: ' : ''}{c.title}
              {c.domain && <a className="ml-2 text-xs font-normal text-brand-light hover:underline" href={/^https?:/.test(c.domain) ? c.domain : `https://${c.domain}`} target="_blank" rel="noreferrer">відкрити</a>}
            </div>
          ))}
          {cols.map((c) => (
            <div key={`d${c.key}`} className="px-3 py-2 border-r last:border-r-0 border-slate-800 border-t max-w-[420px]">
              {c.type === 'ad' ? <AdCell lane={lane} canApprove={rights.approve} canEdit={rights.edit} onEditAd={onEditAd} onEditBundle={onEditBundle} />
                : c.type === 'sale' ? <SaleCell lane={lane} target={target} canEdit={rights.edit} reload={reload} />
                  : <StepsCell col={c} />}
            </div>
          ))}
          <div className="col-span-full px-3 py-1 border-t border-slate-800 bg-slate-950/50 text-[11px] uppercase tracking-wide text-slate-500" style={{ gridColumn: '1 / -1' }}>Коментарі та пропозиції</div>
          {cols.map((c) => (
            <div key={`c${c.key}`} data-column={c.key} className="px-2 py-2 border-r last:border-r-0 border-slate-800 border-t max-w-[420px]">
              <Comments list={lane.comments.filter((x) => x.column === c.key)} bundleId={b.id} column={c.key} canEdit={rights.edit} reload={reload} />
            </div>
          ))}
        </div>
      </div>
      <History lane={lane} />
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
  const [params, setParams] = useSearchParams();
  const who = params.get('avatar') || '';
  const [bundleEdit, setBundleEdit] = useState(null); // { bundle, audiences, elements }
  const [avatarEdit, setAvatarEdit] = useState(null); // 'new' | аватар
  const [ad, setAd] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState('');
  const { changes, setChanges } = useChanges();
  const latest = useRef(0);

  const load = useCallback(async () => {
    const n = ++latest.current;
    try { const d = await api.board(range(days)); if (n === latest.current) { setData(d); setError(''); } } catch (e) { if (n === latest.current) setError(e.message); }
  }, [days]);
  useEffect(() => { setData(null); load(); }, [load]);

  // Поки аватар «думає», оновлюємо карту самі.
  const busy = data && (data.avatars.some((a) => a.working.length) || data.lanes.some((l) => l.walk.running));
  useEffect(() => { if (!busy) return undefined; const t = setInterval(load, 6000); return () => clearInterval(t); }, [busy, load]);

  async function sync() {
    setSyncing(true); setSyncMsg('');
    try {
      const r = await api.syncAvatars();
      const sum = (k) => r.avatars.reduce((n, x) => n + (Array.isArray(x[k]) ? x[k].length : x[k] || 0), 0);
      const made = r.projects?.createdHere?.length || 0;
      setSyncMsg([`Синхронізовано. Сюди прийшло аватарів: ${sum('toAds')}, в контент-платформу пішло: ${sum('toContent')}, оновлено: ${sum('updatedHere') + sum('updatedThere')}.`, made ? `Нові проєкти: ${r.projects.createdHere.join(', ')} (перемикач угорі після оновлення сторінки).` : '', r.errors.join(' ')].filter(Boolean).join(' '));
      await load();
      if (made) await useAuthStore.getState().fetchMe();
    } catch (e) { setSyncMsg(e.message); } finally { setSyncing(false); }
  }

  async function editBundle(bundle) {
    try { const [a, e] = await Promise.all([api.audiences(), api.elements()]); setBundleEdit({ bundle, audiences: a.audiences, elements: e.elements }); } catch (e) { setError(e.message); }
  }

  const queue = (input, label) => {
    const slot = [input.kind.replace(/^(pause|resume)_ad$/, 'state'), input.adId || input.adSetId, input.kind === 'add_ad' ? input.creativeId : ''].join(':');
    setChanges((l) => [...l.filter((c) => c.slot !== slot), { key: `${slot}:${JSON.stringify(input)}`, slot, input, label }]);
  };

  if (!data) return <div className="text-slate-500 text-sm">{error || 'Завантаження…'}</div>;
  const byAvatar = new Map(data.avatars.map((a) => [a.id, a]));
  const lanes = who ? data.lanes.filter((l) => l.bundle.audience?.id === who) : data.lanes;
  const used = new Set(data.lanes.map((l) => l.bundle.audience?.id));
  const idle = data.avatars.filter((a) => !used.has(a.id) && (!who || a.id === who));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold mr-1">Карта</h1>
        <select aria-label="Період" className="inp !w-auto !py-1" value={days} onChange={(e) => setDays(Number(e.target.value))}>{PERIODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <Limits limits={data.limits} canEdit={can('settings')} reload={load} />
        {rights.edit && <button type="button" className="btn-ghost !py-1 text-xs ml-auto" onClick={sync} disabled={syncing}>{syncing ? 'Синхронізую…' : 'Синхронізувати з контент-платформою'}</button>}
        {rights.edit && <button type="button" className="btn-ghost !py-1 text-xs" onClick={() => setAvatarEdit('new')}>Новий аватар</button>}
        {rights.edit && <button type="button" className="btn-primary !py-1 text-xs" onClick={() => editBundle(null)}>Нова зв'язка</button>}
      </div>
      {syncMsg && <div role="status" className="text-sm text-slate-300">{syncMsg}</div>}
      {error && <div role="alert" className="text-sm text-red-300">{error}</div>}
      {data.contentError && <div className="text-sm text-amber-200">Контент-платформа не відповідає: {data.contentError}</div>}

      {data.avatars.length > 0 && (
        <nav aria-label="Аватари" className="flex gap-2 overflow-x-auto pb-1">
          <button type="button" aria-pressed={!who} className={clsx('shrink-0 rounded-lg border px-3 text-sm', !who ? 'border-brand bg-brand/15' : 'border-slate-800 bg-slate-900')} onClick={() => setParams({})}>Усі</button>
          {data.avatars.map((a) => {
            const mine = data.lanes.filter((l) => l.bundle.audience?.id === a.id);
            const sales = mine.reduce((n, l) => n + l.metrics.sales, 0); const spend = mine.reduce((n, l) => n + l.metrics.spend, 0);
            return (
              <button type="button" key={a.id} aria-pressed={who === a.id} className={clsx('shrink-0 flex items-center gap-2 rounded-lg border px-2 py-1 text-left', who === a.id ? 'border-brand bg-brand/15' : 'border-slate-800 bg-slate-900 hover:border-slate-600')} onClick={() => setParams({ avatar: a.id })}>
                <Face avatar={a} size={32} />
                <span className="leading-tight"><span className="block text-sm">{a.name}</span><span className="block text-[11px] text-slate-400">{mine.length ? `зв'язок ${mine.length} · ${fmt.money(spend)} · ${sales} прод.` : 'ще без реклами'}</span></span>
              </button>
            );
          })}
        </nav>
      )}

      <ChangesBar changes={changes} onRemove={(k) => setChanges((l) => l.filter((c) => c.key !== k))} onClear={() => setChanges([])} onApplied={load} />
      {data.general.length > 0 && <General items={data.general} canEdit={rights.edit} reload={load} />}

      {data.lanes.length === 0 && <div className="card p-6 text-center text-slate-400 text-sm">Зв'язок ще нема. Спершу «Синхронізувати з контент-платформою», щоб прийшли аватари, потім «Нова зв'язка».</div>}
      {lanes.map((l) => (
        <Lane key={l.bundle.id} lane={l} avatar={byAvatar.get(l.bundle.audience?.id)} target={data.target} rights={rights} reload={load}
          onEditAvatar={setAvatarEdit} onEditBundle={() => editBundle(l.bundle)} onEditAd={setAd} />
      ))}

      {idle.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm text-slate-400">Аватари без зв'язки: для них ще нема реклами</h2>
          {idle.map((a) => <div key={a.id} className="card"><AvatarCard avatar={a} canEdit={rights.edit} onEdit={setAvatarEdit} onChanged={load} /></div>)}
        </section>
      )}

      {bundleEdit && (
        <div className="fixed inset-0 z-40 bg-black/70 overflow-y-auto p-4">
          <div className="max-w-4xl mx-auto"><BundleEditor {...bundleEdit} onClose={() => setBundleEdit(null)} onSaved={() => { setBundleEdit(null); load(); }} /></div>
        </div>
      )}
      {avatarEdit && <AvatarForm avatar={avatarEdit === 'new' ? null : avatarEdit} onClose={() => setAvatarEdit(null)} onSaved={() => { setAvatarEdit(null); load(); }} />}
      {ad && <EditAdModal ad={ad} onClose={() => setAd(null)} onQueue={queue} />}
    </div>
  );
}
