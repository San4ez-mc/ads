import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { api } from '../api/client';
import PersonFigure from './PersonFigure';

const clip = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const prio = (a) => String((a.profile && a.profile.priority) || '');
const prioKind = (p) => (/^перший/i.test(p) ? 'first' : /^далі/i.test(p) ? 'next' : /^другорядн/i.test(p) ? 'minor' : /^відкласти/i.test(p) ? 'later' : '');
const PRIO_CLS = { first: 'bg-emerald-500/15 text-emerald-300', next: 'bg-sky-500/15 text-sky-300', minor: 'bg-slate-500/20 text-slate-300', later: 'bg-amber-500/15 text-amber-300' };
const PRIO_LABEL = { first: 'починаємо з нього', next: 'далі', minor: 'другорядний', later: 'відкласти' };
const SOLV_CLS = { 'висока': 'bg-emerald-500/15 text-emerald-300', 'середня': 'bg-sky-500/15 text-sky-300', 'сумнівна': 'bg-amber-500/15 text-amber-300', 'не платить': 'bg-rose-500/15 text-rose-300', 'невідомо': 'bg-slate-500/20 text-slate-300' };
const solv = (a) => (a.profile && a.profile.solvency) || '';

// Картинка-образ аватара: емодзі за нішею й колір за іменем. Справжні портрети можна додати в photoUrl.
const ICONS = [
  [/одяг/, '👗'], [/косметик/, '💄'], [/спортив/, '🏋️'], [/меблі/, '🛋️'], [/дитячих товар/, '🧸'], [/автотовар/, '🚗'], [/аксесуар|гаджет/, '📱'], [/дропшип/, '📦'],
  [/нерухом/, '🏠'], [/школ/, '🎓'], [/будівел/, '🏗️'], [/оптов/, '🚚'], [/тендер/, '📑'], [/громадськ/, '🤝'], [/hr-/, '👥'], [/рекомендує/, '🗣️'],
  [/кераміка/, '🏺'], [/свічк/, '🕯️'], [/мафі/, '🎭'], [/кешфлоу/, '💰'], [/клубн|вечірки/, '🎧'], [/дитячі й сімейні/, '🎈'], [/кафе/, '☕'], [/рукоділ/, '🧶'],
  [/вдвох/, '💑'], [/переїх/, '🧳'], [/без дітей/, '🌿'], [/скучно/, '🌙'], [/весело й недорого/, '🎉'], [/вечір для себе/, '⏳'], [/біля дому/, '🏘️'], [/вийти в люди/, '🚶'],
  [/організатор/, '📣'], [/киянин/, '🏙️'], [/товарк/, '🛍️'], [/фінансов/, '📊'], [/керівник продаж/, '📞'], [/директор/, '💼'], [/власник/, '🧑‍💼'], [/контент/, '✍️'],
];
const COLORS = ['from-violet-600 to-indigo-500', 'from-emerald-600 to-teal-500', 'from-rose-600 to-orange-500', 'from-sky-600 to-cyan-500', 'from-amber-500 to-orange-600', 'from-fuchsia-600 to-pink-500', 'from-lime-600 to-emerald-500', 'from-blue-600 to-violet-500'];
function look(a) {
  const hay = `${a.name} ${(a.profile && a.profile.niche) || ''} ${a.occupation || ''} ${a.product || ''}`.toLowerCase();
  const icon = (ICONS.find(([re]) => re.test(hay)) || [null, '👤'])[1];
  let h = 0; for (const ch of a.name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return [COLORS[h % COLORS.length], icon];
}
function Face({ a, size = 'md' }) {
  const [g] = look(a);
  const lg = size === 'lg';
  const dim = lg ? 'w-16 h-24' : 'w-14 h-[84px]';
  if (a.photoUrl) return <img src={a.photoUrl} alt="" className={clsx('rounded-2xl object-cover shrink-0', dim)} />;
  return <div aria-hidden="true" className={clsx('shrink-0 rounded-2xl bg-gradient-to-br flex items-end justify-center select-none ring-1 ring-white/20 overflow-hidden pt-2', g, dim)}><PersonFigure person={a} width={lg ? 50 : 42} height={lg ? 76 : 64} /></div>;
}

// Довгий текст — на короткі пункти, щоб читалось
const bullets = (s) => String(s || '').split(/\n+|;\s+|(?<=[.!?])\s+(?=[А-ЯІЇЄҐA-Z«"])/).map((x) => x.trim().replace(/^[-•\d.\s]+/, '')).filter(Boolean);

function Block({ title, children, tone = '' }) {
  return (
    <section className={clsx('rounded-2xl p-4', tone || 'bg-slate-900/60 ring-1 ring-slate-800')}>
      <h3 className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-2">{title}</h3>
      {children}
    </section>
  );
}
function List({ text }) {
  const items = bullets(text);
  if (!items.length) return null;
  return <ul className="space-y-2">{items.map((t, i) => <li key={i} className="flex gap-2.5 text-[13px] leading-relaxed text-slate-100"><span className="mt-2 w-1.5 h-1.5 rounded-full bg-violet-400 shrink-0" aria-hidden="true" />{t}</li>)}</ul>;
}
function Facts({ rows }) {
  const r = rows.filter(([, v]) => v);
  if (!r.length) return null;
  return (
    <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-3">
      {r.map(([l, v]) => <div key={l}><dt className="text-xs text-slate-500">{l}</dt><dd className="text-[13px] leading-relaxed text-slate-100 mt-0.5">{v}</dd></div>)}
    </dl>
  );
}

function Detail({ a, onClose }) {
  const p = a.profile || {};
  const pr = prioKind(prio(a)); const sv = solv(a);
  useEffect(() => { const f = (e) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex justify-end" onClick={onClose}>
      <aside role="dialog" aria-modal="true" aria-label={a.name} className="h-full w-full max-w-[720px] bg-slate-950 border-l border-slate-800 overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <header className="sticky top-0 z-10 bg-slate-950/95 backdrop-blur border-b border-slate-800 px-5 py-4 flex items-center gap-4">
          <Face a={a} size="lg" />
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold text-white leading-snug">{a.name}</h2>
            <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
              {a.product && <span className="px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-300">{a.product}</span>}
              {pr && <span className={clsx('px-2 py-0.5 rounded-full', PRIO_CLS[pr])}>{prio(a)}</span>}
              {sv && <span className={clsx('px-2 py-0.5 rounded-full', SOLV_CLS[sv])}>платоспроможність: {sv}</span>}
            </div>
          </div>
          <button className="btn-ghost shrink-0" onClick={onClose} aria-label="Закрити">✕</button>
        </header>

        <div className="p-5 space-y-4">
          {p.hook && <Block title="УТП для цього аватара" tone="bg-violet-500/10 ring-1 ring-violet-500/40"><p className="text-[15px] leading-relaxed text-white">{p.hook}</p></Block>}
          {(p.cold || p.warm) && (
            <div className="grid md:grid-cols-2 gap-4">
              {[['cold', 'Холодна аудиторія', 'bg-sky-500/10 ring-1 ring-sky-500/30'], ['warm', 'Тепла аудиторія', 'bg-orange-500/10 ring-1 ring-orange-500/30']].map(([k2, t, tone]) => p[k2] && (
                <Block key={k2} title={t} tone={tone}>
                  <p className="text-sm font-medium text-white leading-snug">{p[k2].angle}</p>
                  <p className="mt-2 text-[13px] leading-relaxed text-slate-200">{p[k2].text}</p>
                  <p className="mt-3 text-xs text-slate-400">Куди ведемо</p>
                  <p className="text-sm text-slate-100">{p[k2].step}</p>
                </Block>
              ))}
            </div>
          )}
          {(sv || p.solvencyWhy) && <Block title="Чи заплатить"><p className="text-[13px] leading-relaxed text-slate-100"><b className="text-white">{sv ? sv[0].toUpperCase() + sv.slice(1) : ''}.</b> {p.solvencyWhy}</p></Block>}
          {p.quote && <blockquote className="border-l-4 border-violet-500/60 pl-4 py-1 text-sm italic leading-relaxed text-slate-200">{p.quote}</blockquote>}
          {a.pains && <Block title="Що його болить"><List text={a.pains} /></Block>}
          {Array.isArray(p.situational) && p.situational.length > 0 && <Block title="Ситуативні приводи: що сталось сьогодні чи вчора" tone="bg-amber-500/10 ring-1 ring-amber-500/30"><List text={p.situational.join('\n')} /></Block>}
          <div className="grid md:grid-cols-2 gap-4">
            {(a.triggers || p.trigger) && <Block title="Що штовхає купити"><List text={a.triggers || p.trigger} /></Block>}
            {a.objections && <Block title="Чому може не купити"><List text={a.objections} /></Block>}
          </div>
          {(a.goals || p.motive) && <Block title="Чого він хоче"><List text={[a.goals, p.motive].filter(Boolean).join('\n')} /></Block>}
          {(p.proof || p.format || p.words || p.avoid) && (
            <Block title="Як із ним говорити"><Facts rows={[['Що його переконає', p.proof], ['Формат', p.format], ['Його слова', p.words], ['Чого не казати', p.avoid]]} /></Block>
          )}
          <Block title="Хто це"><Facts rows={[['Ніша', p.niche], ['Етап бізнесу', p.stage], ['Команда', p.team], ['Роль', p.ownerRole], ['Хто вирішує', p.decider], ['Якщо нічого не зробить', p.ifNot]]} /></Block>
          {(p.decisionStyle || p.moneyStyle || p.pastExperience || p.ai || p.techLevel || p.onlineHabits) && (
            <Block title="Як ухвалює рішення"><Facts rows={[['Стиль рішення', p.decisionStyle], ['Гроші', p.moneyStyle], ['Минулий досвід', p.pastExperience], ['Ставлення до ШІ', p.ai], ['Техрівень', p.techLevel], ['Де сидить онлайн', p.onlineHabits]]} /></Block>
          )}
          {!a.pains && a.description && <Block title="Опис"><List text={a.description} /></Block>}
          <p className="text-xs text-slate-500 pb-6">Аватари поки редагуються через ШІ-помічника або в базі. Образ тимчасовий (за нішею); справжній портрет можна додати пізніше.</p>
        </div>
      </aside>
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
      <p className="text-sm text-slate-400">Хто купує цей продукт, що його болить і яке УТП до нього працює. Натисніть картку, щоб побачити все. Всього: {mine.length}.</p>
      {mine.length > 4 && <input className="inp max-w-xs" placeholder="Пошук: імʼя, біль, УТП…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Пошук аватарів" />}
      {mine.length === 0 && <p className="text-sm text-slate-500">Аватарів для цього продукту ще нема.</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {list.map((a) => {
          const pr = prioKind(prio(a)); const sv = solv(a);
          return (
            <button key={a.id} type="button" onClick={() => setOpen(a)} className="card p-4 text-left hover:border-violet-500/50 transition focus:outline-none focus:ring-2 focus:ring-violet-500">
              <div className="flex items-start gap-3">
                <Face a={a} />
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-white text-sm leading-snug">{a.name}</div>
                  <div className="mt-1 flex flex-wrap gap-1 text-[11px]">
                    {pr && <span className={clsx('px-2 py-0.5 rounded-full', PRIO_CLS[pr])}>{PRIO_LABEL[pr]}</span>}
                    {sv && <span className={clsx('px-2 py-0.5 rounded-full', SOLV_CLS[sv])}>платить: {sv}</span>}
                  </div>
                </div>
              </div>
              {a.profile && a.profile.hook
                ? <div className="mt-3 text-sm text-violet-200 leading-relaxed">{clip(a.profile.hook, 190)}</div>
                : <div className="mt-3 text-xs text-slate-500">УТП ще не написано</div>}
              <div className="mt-2 text-xs text-slate-400">{clip(a.pains || a.description, 150)}</div>
            </button>
          );
        })}
      </div>
      {open && <Detail a={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
