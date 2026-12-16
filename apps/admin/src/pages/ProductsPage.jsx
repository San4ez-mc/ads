// «Продукти»: картка кожного продукту (УТП, переваги, для кого, лід-магніти, конкуренти). З неї беруть реклама, лендінги й контент-платформа.
import { useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';
import AvatarsPanel from '../components/AvatarsPanel';

const STATUS = { active: 'працює', draft: 'чернетка', paused: 'на паузі' };
const STATUS_CLS = { active: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30', draft: 'bg-amber-500/15 text-amber-300 ring-amber-500/30', paused: 'bg-slate-500/20 text-slate-300 ring-slate-500/30' };
const KIND = { quiz: 'квіз', pdf: 'PDF', bot: 'бот', table: 'таблиця', audit: 'аудит', other: 'інше' };
const KIND_ICON = { quiz: '❓', pdf: '📄', bot: '🤖', table: '📊', audit: '🔎', other: '🎁' };

// Обкладинка без завантаження файлу: колір і значок за кодом продукту. Власну картинку можна вставити посиланням.
const LOOK = {
  consult: ['from-violet-600 to-indigo-700', '🧭'], 'seller-instagram': ['from-pink-600 to-orange-500', '📸'], 'seller-experts': ['from-sky-600 to-cyan-500', '🎓'],
  crm: ['from-emerald-600 to-teal-500', '🧾'], content: ['from-amber-500 to-rose-500', '✍️'], flows: ['from-indigo-600 to-blue-500', '🔀'],
  beauty: ['from-fuchsia-600 to-pink-500', '💅'], finance: ['from-green-600 to-lime-500', '💰'], ads: ['from-purple-600 to-violet-500', '📈'], kiro: ['from-orange-500 to-red-500', '📍'],
};
const look = (code) => LOOK[code] || ['from-slate-600 to-slate-700', '📦'];

// Що має бути заповнено, щоб про продукт можна було писати рекламу.
const CHECKS = [
  ['price', 'ціна'], ['summary', 'що це'], ['utp', 'УТП'], ['advantages', 'переваги'], ['audience', 'для кого'], ['pains', 'болі'], ['transformation', 'до і після'], ['landingUrl', 'лендінг'],
];
const has = (p, k) => (Array.isArray(p[k]) ? p[k].length > 0 : !!String(p[k] || '').trim());
const missing = (p) => CHECKS.filter(([k]) => !has(p, k)).map(([, n]) => n);
const clip = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };

function Cover({ p, className = '', big = false }) {
  const [g, icon] = look(p.code);
  if (p.imageUrl) return <div className={`relative overflow-hidden ${className}`}><img src={p.imageUrl} alt="" className="absolute inset-0 w-full h-full object-cover" /></div>;
  return (
    <div className={`relative overflow-hidden bg-gradient-to-br ${g} ${className}`}>
      <div className="absolute inset-0 opacity-30" style={{ backgroundImage: 'radial-gradient(rgba(255,255,255,.35) 1px, transparent 1px)', backgroundSize: '18px 18px' }} aria-hidden="true" />
      <div className="absolute -left-10 -top-16 w-64 h-64 rounded-full bg-white/15 blur-3xl" aria-hidden="true" />
      <div className="absolute right-10 -bottom-20 w-72 h-72 rounded-full bg-black/25 blur-3xl" aria-hidden="true" />
      <div className={`absolute left-4 top-3 select-none rounded-2xl bg-black/25 ring-1 ring-white/30 backdrop-blur flex items-center justify-center ${big ? 'w-16 h-16 text-4xl' : 'w-11 h-11 text-2xl'}`} aria-hidden="true">{icon}</div>
    </div>
  );
}

function Pill({ status }) {
  return <span className={`text-[11px] px-2 py-0.5 rounded-full ring-1 whitespace-nowrap ${STATUS_CLS[status] || STATUS_CLS.paused}`}>{STATUS[status] || status}</span>;
}

function Field({ id, label, hint, children }) {
  return (
    <div>
      <label className="lbl" htmlFor={id}>{label}</label>
      {children}
      {hint && <p className="text-xs text-slate-500 mt-1">{hint}</p>}
    </div>
  );
}

function Section({ title, hint, children }) {
  return (
    <section className="card p-4 space-y-3">
      <div><h3 className="font-medium text-slate-100">{title}</h3>{hint && <p className="text-xs text-slate-500 mt-0.5">{hint}</p>}</div>
      {children}
    </section>
  );
}

/* ───────────────────────── Список продуктів ───────────────────────── */

function ProductCard({ p, onOpen }) {
  const miss = missing(p); const done = CHECKS.length - miss.length; const pct = Math.round((done / CHECKS.length) * 100);
  return (
    <button type="button" onClick={onOpen} className="card text-left overflow-hidden hover:border-brand/60 hover:-translate-y-0.5 transition group flex flex-col" aria-label={`Відкрити продукт ${p.name}`}>
      <Cover p={p} className="h-24" />
      <div className="p-4 flex-1 flex flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <h2 className="font-semibold text-slate-100 leading-snug group-hover:text-brand-light">{p.name}</h2>
          <Pill status={p.status} />
        </div>
        {p.price ? <div className="text-xs text-emerald-300 bg-emerald-500/10 rounded-md px-2 py-1">{clip(p.price, 90)}</div> : <div className="text-xs text-slate-500 bg-slate-800/60 rounded-md px-2 py-1">ціну ще не вказано</div>}
        <p className="text-sm text-slate-400 flex-1">{clip(p.utp || p.summary, 150) || 'Опису ще нема.'}</p>
        <div className="flex flex-wrap gap-1.5 text-[11px] text-slate-300">
          <span className="bg-slate-800 rounded-full px-2 py-0.5">👥 аватарів: {p.avatarCount ?? 0}</span>
          <span className="bg-slate-800 rounded-full px-2 py-0.5">🎁 лід-магнітів: {p.leadMagnets.length}</span>
          <span className="bg-slate-800 rounded-full px-2 py-0.5">⚔️ конкурентів: {p.competitors.length}</span>
        </div>
        <div title={miss.length ? `Не вистачає: ${miss.join(', ')}` : 'Усе заповнено'}>
          <div className="flex justify-between text-[11px] text-slate-500 mb-1"><span>Заповнено {done} з {CHECKS.length}</span>{miss.length > 0 && <span className="truncate ml-2">бракує: {miss.slice(0, 3).join(', ')}{miss.length > 3 ? '…' : ''}</span>}</div>
          <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden"><div className={`h-full rounded-full ${pct === 100 ? 'bg-emerald-400' : 'bg-brand'}`} style={{ width: `${pct}%` }} /></div>
        </div>
      </div>
    </button>
  );
}

/* ───────────────────────── Лід-магніти ───────────────────────── */

function Magnet({ m, onSaved, onDeleted }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(m); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [ask, setAsk] = useState(false); const [ok, setOk] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function save() {
    setBusy(true); setErr(''); setOk('');
    try { onSaved(await api.patchMagnet(m.id, { name: f.name, kind: f.kind, status: f.status, keyword: f.keyword || '', price: f.price || '', what: f.what || '', url: f.url || '', botFunnel: f.botFunnel || '', botUsername: f.botUsername || '', baseStartParam: f.baseStartParam || '', notes: f.notes || '' })); setOk('Збережено'); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  }
  async function remove() { setBusy(true); try { await api.deleteMagnet(m.id); onDeleted(m.id); } catch (e) { setErr(e.message); setBusy(false); } }
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/40">
      <button type="button" className="w-full text-left p-3 flex items-center gap-3" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="text-xl" aria-hidden="true">{KIND_ICON[m.kind] || '🎁'}</span>
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-medium text-slate-100 truncate">{m.name}</span>
          <span className="block text-xs text-slate-500 truncate">{KIND[m.kind] || m.kind}{m.price ? ` · ${m.price}` : ''}{m.keyword ? ` · слово ${m.keyword}` : ''}</span>
        </span>
        <Pill status={m.status} />
        <span className="text-slate-500 text-xs">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className="p-3 pt-0 space-y-3">
          <div className="grid gap-3 md:grid-cols-4">
            <Field id={`mn-${m.id}`} label="Назва"><input id={`mn-${m.id}`} className="inp" value={f.name || ''} onChange={set('name')} /></Field>
            <Field id={`mk-${m.id}`} label="Вид"><select id={`mk-${m.id}`} className="inp" value={f.kind} onChange={set('kind')}>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field id={`ms-${m.id}`} label="Стан"><select id={`ms-${m.id}`} className="inp" value={f.status} onChange={set('status')}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field id={`mp-${m.id}`} label="Ціна"><input id={`mp-${m.id}`} className="inp" value={f.price || ''} onChange={set('price')} placeholder="безкоштовно" /></Field>
          </div>
          <Field id={`mt-${m.id}`} label="Що людина отримує"><textarea id={`mt-${m.id}`} className="inp min-h-[70px]" value={f.what || ''} onChange={set('what')} /></Field>
          <div className="grid gap-3 md:grid-cols-3">
            <Field id={`mw-${m.id}`} label="Слово-код у чаті"><input id={`mw-${m.id}`} className="inp" value={f.keyword || ''} onChange={set('keyword')} /></Field>
            <Field id={`mu-${m.id}`} label="Посилання"><input id={`mu-${m.id}`} className="inp" value={f.url || ''} onChange={set('url')} placeholder="https://…" /></Field>
            <Field id={`mf-${m.id}`} label="Воронка, що його видає"><input id={`mf-${m.id}`} className="inp" value={f.botFunnel || ''} onChange={set('botFunnel')} /></Field>
            <Field id={`mb-${m.id}`} label="Бот (username)"><input id={`mb-${m.id}`} className="inp" value={f.botUsername || ''} onChange={set('botUsername')} /></Field>
            <Field id={`ma-${m.id}`} label="Параметр посилання (start)"><input id={`ma-${m.id}`} className="inp" value={f.baseStartParam || ''} onChange={set('baseStartParam')} /></Field>
          </div>
          <Field id={`mo-${m.id}`} label="Нотатка"><textarea id={`mo-${m.id}`} className="inp min-h-[48px]" value={f.notes || ''} onChange={set('notes')} /></Field>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn-primary" disabled={busy} onClick={save}>Зберегти лід-магніт</button>
            {ask
              ? <><span className="text-sm text-slate-300">Видалити «{m.name}»? Це не відновити.</span><button type="button" className="btn-danger" disabled={busy} onClick={remove}>Так, видалити</button><button type="button" className="btn-ghost" onClick={() => setAsk(false)}>Ні</button></>
              : <button type="button" className="btn-ghost" onClick={() => setAsk(true)}>Видалити</button>}
            {ok && <span className="text-sm text-emerald-300">{ok}</span>}{err && <span className="text-sm text-red-300">{err}</span>}
          </div>
        </div>
      )}
    </div>
  );
}

/* ───────────────────────── Картка продукту ───────────────────────── */

const TABS = [['main', 'Головне'], ['who', 'Для кого'], ['avatars', 'Аватари'], ['magnets', 'Лід-магніти'], ['rivals', 'Конкуренти'], ['more', 'Посилання й налаштування']];

function ProductView({ p, onChange, onBack }) {
  const [tab, setTab] = useState('main');
  const toForm = (x) => ({ ...x, advantages: [...(x.advantages || [])], competitors: (x.competitors || []).map((c) => ({ ...c })) });
  const [f, setF] = useState(toForm(p));
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(''); const [adding, setAdding] = useState('');
  const key = (x) => JSON.stringify([x.name, x.code, x.status, x.serviceCode || '', x.price || '', x.summary || '', x.audience || '', x.pains || '', x.transformation || '', x.priority || null, x.utp || '', x.advantages || [], x.imageUrl || '', x.landingUrl || '', x.presentationUrl || '', x.notes || '', x.competitors || []]);
  const dirty = useMemo(() => key(f) !== key(p), [f, p]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const miss = missing(f);

  async function save() {
    setBusy(true); setMsg('');
    try {
      const r = await api.patchProduct(p.id, {
        name: f.name, code: f.code, status: f.status, serviceCode: f.serviceCode || '', price: f.price || '', summary: f.summary || '', audience: f.audience || '', pains: f.pains || '',
        transformation: f.transformation || '', priority: f.priority || null, utp: f.utp || '', advantages: f.advantages.filter((x) => x.trim()), imageUrl: f.imageUrl || '',
        landingUrl: f.landingUrl || '', presentationUrl: f.presentationUrl || '', notes: f.notes || '', competitors: f.competitors.filter((c) => (c.name || '').trim()),
      });
      const next = { ...p, ...r, avatarCount: p.avatarCount };
      onChange(next); setF(toForm(next)); setMsg('Збережено');
    } catch (e) { setMsg(e.message); } finally { setBusy(false); }
  }
  async function addMagnet() {
    if (!adding.trim()) return;
    try { const m = await api.createMagnet(p.id, { name: adding.trim() }); onChange({ ...p, leadMagnets: [...p.leadMagnets, m] }); setAdding(''); } catch (e) { setMsg(e.message); }
  }
  const setAdv = (i, v) => setF({ ...f, advantages: f.advantages.map((x, j) => (j === i ? v : x)) });
  const setRival = (i, k, v) => setF({ ...f, competitors: f.competitors.map((c, j) => (j === i ? { ...c, [k]: v } : c)) });

  return (
    <div className="space-y-4 max-w-[1280px] mx-auto">
      <div className="card overflow-hidden">
        <Cover p={f} className="h-28" big />
        <div className="p-4 flex flex-wrap items-start gap-3">
          <button type="button" className="btn-ghost !px-2.5" onClick={onBack} aria-label="Назад до всіх продуктів">← Усі продукти</button>
          <div className="flex-1 min-w-[220px]">
            <h1 className="text-xl font-semibold text-slate-100">{f.name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2"><Pill status={f.status} />{f.price && <span className="text-xs text-emerald-300">{clip(f.price, 120)}</span>}</div>
          </div>
          <div className="text-xs text-slate-400 text-right">👥 аватарів: {p.avatarCount ?? 0}<br />🎁 лід-магнітів: {p.leadMagnets.length}</div>
        </div>
        {miss.length > 0 && <div className="px-4 pb-3 text-xs text-amber-300">Щоб про продукт можна було писати рекламу, не вистачає: {miss.join(', ')}.</div>}
      </div>

      <div role="tablist" aria-label="Розділи картки" className="flex flex-wrap gap-1 border-b border-slate-800">
        {TABS.map(([k, n]) => (
          <button key={k} role="tab" aria-selected={tab === k} type="button" onClick={() => setTab(k)}
            className={`px-3.5 py-2 text-sm rounded-t-lg -mb-px border-b-2 ${tab === k ? 'border-brand text-brand-light font-medium' : 'border-transparent text-slate-400 hover:text-slate-200'}`}>
            {n}{k === 'avatars' ? ` (${p.avatarCount ?? 0})` : k === 'magnets' ? ` (${p.leadMagnets.length})` : k === 'rivals' ? ` (${f.competitors.length})` : ''}
          </button>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px] items-start">
      <div className="space-y-4 min-w-0">
      {tab === 'main' && (
        <div className="space-y-4">
          <Section title="Ціна" hint="Як її називаємо людині. Умови (підключення, підтримка) пишіть тут же.">
            <textarea aria-label="Ціна" className="inp min-h-[60px]" value={f.price || ''} onChange={set('price')} />
          </Section>
          <Section title="УТП: чим цей продукт відрізняється" hint="Одне-два речення: чому обирають саме його. Це головна думка для реклами.">
            <textarea aria-label="УТП" className="inp min-h-[90px]" value={f.utp || ''} onChange={set('utp')} />
          </Section>
          <Section title="Переваги для реклами" hint="Кожна перевага окремим пунктом. Лише те, що можна підтвердити.">
            <ul className="space-y-2">
              {f.advantages.map((a, i) => (
                <li key={i} className="flex gap-2 items-start">
                  <span className="mt-2 text-brand-light" aria-hidden="true">✓</span>
                  <textarea aria-label={`Перевага ${i + 1}`} className="inp min-h-[44px]" value={a} onChange={(e) => setAdv(i, e.target.value)} />
                  <button type="button" className="btn-ghost !px-2.5" aria-label={`Прибрати перевагу ${i + 1}`} onClick={() => setF({ ...f, advantages: f.advantages.filter((_, j) => j !== i) })}>✕</button>
                </li>
              ))}
            </ul>
            <button type="button" className="btn-ghost" onClick={() => setF({ ...f, advantages: [...f.advantages, ''] })}>+ Додати перевагу</button>
          </Section>
          <Section title="Що це і що людина отримує">
            <textarea aria-label="Що це і що людина отримує" className="inp min-h-[110px]" value={f.summary || ''} onChange={set('summary')} />
          </Section>
        </div>
      )}

      {tab === 'who' && (
        <div className="space-y-4">
          <Section title="Для кого" hint="Хто ця людина, у якому вона бізнесі чи ситуації."><textarea aria-label="Для кого" className="inp min-h-[100px]" value={f.audience || ''} onChange={set('audience')} /></Section>
          <Section title="Болі, які закриває" hint="Що в неї болить словами самої людини."><textarea aria-label="Болі" className="inp min-h-[110px]" value={f.pains || ''} onChange={set('pains')} /></Section>
          <Section title="До і після" hint="Як було й як стало."><textarea aria-label="До і після" className="inp min-h-[100px]" value={f.transformation || ''} onChange={set('transformation')} /></Section>
          <p className="text-xs text-slate-500">Конкретні люди й їхні тексти (аватари) ведуться окремо від картки продукту. Тут загальна картина продукту.</p>
        </div>
      )}

      {tab === 'avatars' && <AvatarsPanel productName={p.name} />}

      {tab === 'magnets' && (
        <Section title="Лід-магніти" hint="Що людина отримує безкоштовно чи дешево, щоб почати спілкування. Розгорніть, щоб відредагувати.">
          <div className="space-y-2">
            {p.leadMagnets.length === 0 && <p className="text-sm text-slate-500">Лід-магнітів ще нема.</p>}
            {p.leadMagnets.map((m) => <Magnet key={m.id} m={m} onSaved={(x) => onChange({ ...p, leadMagnets: p.leadMagnets.map((q) => (q.id === x.id ? x : q)) })} onDeleted={(id) => onChange({ ...p, leadMagnets: p.leadMagnets.filter((q) => q.id !== id) })} />)}
          </div>
          <div className="flex gap-2 pt-1"><input className="inp" aria-label="Назва нового лід-магніту" placeholder="Назва нового лід-магніту" value={adding} onChange={(e) => setAdding(e.target.value)} /><button type="button" className="btn-primary" onClick={addMagnet}>Додати</button></div>
        </Section>
      )}

      {tab === 'rivals' && (
        <Section title="Конкуренти й альтернативи" hint="Чим людина може замінити цей продукт і чим ви кращі. Позначайте, звідки відомості, і що ще треба перевірити.">
          <div className="space-y-3">
            {f.competitors.length === 0 && <p className="text-sm text-slate-500">Поки нікого не записано.</p>}
            {f.competitors.map((c, i) => (
              <div key={i} className="rounded-xl border border-slate-800 bg-slate-950/40 p-3 space-y-2">
                <div className="flex gap-2">
                  <input aria-label={`Назва конкурента ${i + 1}`} className="inp font-medium" value={c.name || ''} onChange={(e) => setRival(i, 'name', e.target.value)} placeholder="Хто це" />
                  <button type="button" className="btn-ghost !px-2.5" aria-label={`Прибрати конкурента ${i + 1}`} onClick={() => setF({ ...f, competitors: f.competitors.filter((_, j) => j !== i) })}>✕</button>
                </div>
                <div className="grid gap-2 md:grid-cols-2">
                  <Field id={`cw-${i}`} label="Що пропонує"><textarea id={`cw-${i}`} className="inp min-h-[70px]" value={c.what || ''} onChange={(e) => setRival(i, 'what', e.target.value)} /></Field>
                  <Field id={`cx-${i}`} label="Чим ми кращі, де вони слабші"><textarea id={`cx-${i}`} className="inp min-h-[70px]" value={c.weakness || ''} onChange={(e) => setRival(i, 'weakness', e.target.value)} /></Field>
                </div>
                <Field id={`cs-${i}`} label="Звідки відомості"><input id={`cs-${i}`} className="inp" value={c.source || ''} onChange={(e) => setRival(i, 'source', e.target.value)} placeholder="сайт, зі слів власника, гіпотеза…" /></Field>
              </div>
            ))}
          </div>
          <button type="button" className="btn-ghost" onClick={() => setF({ ...f, competitors: [...f.competitors, { name: '', what: '', weakness: '', source: '' }] })}>+ Додати конкурента</button>
        </Section>
      )}

      {tab === 'more' && (
        <div className="space-y-4">
          <Section title="Посилання">
            <div className="grid gap-3 md:grid-cols-2">
              <Field id="f-landing" label="Лендінг"><input id="f-landing" className="inp" value={f.landingUrl || ''} onChange={set('landingUrl')} placeholder="https://…" /></Field>
              <Field id="f-pres" label="Презентація"><input id="f-pres" className="inp" value={f.presentationUrl || ''} onChange={set('presentationUrl')} placeholder="https://…" /></Field>
              <Field id="f-img" label="Картинка продукту" hint="Посилання на зображення. Без нього показується кольорова обкладинка."><input id="f-img" className="inp" value={f.imageUrl || ''} onChange={set('imageUrl')} placeholder="https://…" /></Field>
            </div>
          </Section>
          <Section title="Налаштування">
            <div className="grid gap-3 md:grid-cols-4">
              <Field id="f-name" label="Назва"><input id="f-name" className="inp" value={f.name || ''} onChange={set('name')} /></Field>
              <Field id="f-code" label="Код" hint="Латиниця; за ним продукт знаходять інші системи"><input id="f-code" className="inp" value={f.code || ''} onChange={set('code')} /></Field>
              <Field id="f-status" label="Стан"><select id="f-status" className="inp" value={f.status} onChange={set('status')}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
              <Field id="f-prio" label="Пріоритет" hint="1 — головний"><input id="f-prio" type="number" min="1" className="inp" value={f.priority || ''} onChange={(e) => setF({ ...f, priority: e.target.value ? Number(e.target.value) : null })} /></Field>
              <Field id="f-svc" label="Сервіс екосистеми" hint="Код із SSO, якщо це наш сервіс"><input id="f-svc" className="inp" value={f.serviceCode || ''} onChange={set('serviceCode')} /></Field>
            </div>
          </Section>
          <Section title="Нотатки" hint="Рішення, невідоме, що перевірити."><textarea aria-label="Нотатки" className="inp min-h-[140px]" value={f.notes || ''} onChange={set('notes')} /></Section>
        </div>
      )}

      </div>
      <aside className="space-y-4 xl:sticky xl:top-14" aria-label="Зведення по продукту">
        <div className="card p-4 space-y-3">
          <h3 className="font-medium text-slate-100">Готовність до реклами</h3>
          <ul className="space-y-1.5 text-sm">
            {CHECKS.map(([k, n]) => (
              <li key={k} className={`flex items-center gap-2 ${has(f, k) ? 'text-slate-300' : 'text-amber-300'}`}>
                <span aria-hidden="true">{has(f, k) ? '✅' : '⬜'}</span><span>{n}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="card p-4 space-y-2 text-sm">
          <h3 className="font-medium text-slate-100">Посилання</h3>
          {f.landingUrl ? <a className="block text-brand-light hover:underline break-all" href={f.landingUrl} target="_blank" rel="noreferrer">🌐 Лендінг</a> : <p className="text-slate-500">Лендінгу ще нема</p>}
          {f.presentationUrl ? <a className="block text-brand-light hover:underline break-all" href={f.presentationUrl} target="_blank" rel="noreferrer">📑 Презентація</a> : <p className="text-slate-500">Презентації ще нема</p>}
        </div>
        <div className="card p-4 space-y-1.5 text-sm text-slate-300">
          <h3 className="font-medium text-slate-100 mb-1">Склад картки</h3>
          <p>✓ Переваг: {f.advantages.length}</p>
          <p>🎁 Лід-магнітів: {p.leadMagnets.length}</p>
          <p>⚔️ Конкурентів: {f.competitors.length}</p>
          <p>👥 Аватарів: {p.avatarCount ?? 0}</p>
        </div>
      </aside>
      </div>

      <div className="sticky bottom-3 z-10">
        <div className="card p-3 flex flex-wrap items-center gap-3 shadow-xl shadow-black/40 bg-slate-900/95 backdrop-blur">
          <button type="button" className="btn-primary" disabled={busy || !dirty} onClick={save}>{busy ? 'Зберігаю…' : 'Зберегти зміни'}</button>
          {dirty ? <span className="text-sm text-amber-300">Є незбережені зміни</span> : msg ? <span className={`text-sm ${msg === 'Збережено' ? 'text-emerald-300' : 'text-red-300'}`}>{msg}</span> : <span className="text-sm text-slate-500">Усе збережено</span>}
          {dirty && msg && msg !== 'Збережено' && <span className="text-sm text-red-300">{msg}</span>}
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── Сторінка ───────────────────────── */

export default function ProductsPage() {
  const [data, setData] = useState(null); const [error, setError] = useState('');
  const [open, setOpen] = useState(() => decodeURIComponent((window.location.hash || '').replace(/^#/, '')));
  const [n, setN] = useState({ name: '', code: '' }); const [msg, setMsg] = useState(''); const [pushMsg, setPushMsg] = useState(''); const [adding, setAdding] = useState(false);
  const [q, setQ] = useState('');
  const load = () => api.products().then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);
  const go = (code) => { setOpen(code); window.history.replaceState(null, '', code ? `#${encodeURIComponent(code)}` : window.location.pathname); window.scrollTo({ top: 0 }); };

  if (!data) return <div className="text-slate-500 text-sm">{error || 'Завантаження…'}</div>;
  const replace = (p) => setData({ ...data, products: data.products.map((x) => (x.id === p.id ? p : x)) });
  const current = open ? data.products.find((p) => p.code === open) : null;

  async function add(e) {
    e.preventDefault(); setMsg('');
    try { const p = await api.createProduct(n); setData({ ...data, products: [...data.products, p] }); setN({ name: '', code: '' }); setAdding(false); go(p.code); } catch (x) { setMsg(x.message); }
  }
  async function push() {
    setPushMsg('Передаю…');
    try { const r = await api.syncProducts(); setPushMsg(r.errors.length ? `Передано ${r.pushed}. Не вдалося: ${r.errors.join('; ')}` : `Передано в контент-платформу: ${r.pushed}`); } catch (x) { setPushMsg(x.message); }
  }

  if (current) return <ProductView key={current.id} p={current} onChange={replace} onBack={() => go('')} />;

  const list = data.products.filter((p) => !q.trim() || `${p.name} ${p.code}`.toLowerCase().includes(q.trim().toLowerCase()));
  const totalMagnets = data.products.reduce((s, p) => s + p.leadMagnets.length, 0);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-3 justify-between">
        <div className="max-w-2xl">
          <h1 className="text-xl font-semibold">Продукти</h1>
          <p className="text-sm text-slate-400 mt-1">Тут живе все, що потрібно, щоб писати про продукт: чим він відрізняється, переваги, для кого, лід-магніти, конкуренти. З цього беруть реклама, лендінги й контент-платформа. Відкрийте картку, щоб її відредагувати.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input className="inp !w-48" aria-label="Знайти продукт" placeholder="Знайти продукт…" value={q} onChange={(e) => setQ(e.target.value)} />
          <button type="button" className="btn-primary" onClick={() => setAdding(!adding)}>+ Новий продукт</button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 text-xs text-slate-300">
        <span className="bg-slate-900 border border-slate-800 rounded-full px-3 py-1">Продуктів: {data.products.length}</span>
        <span className="bg-slate-900 border border-slate-800 rounded-full px-3 py-1">Лід-магнітів: {totalMagnets}</span>
        <span className="bg-slate-900 border border-slate-800 rounded-full px-3 py-1">Працюють: {data.products.filter((p) => p.status === 'active').length}</span>
      </div>

      {adding && (
        <form className="card p-4 flex flex-wrap items-end gap-3" onSubmit={add}>
          <Field id="np-name" label="Назва"><input id="np-name" className="inp" value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} placeholder="Назва продукту" /></Field>
          <Field id="np-code" label="Код (латиниця)"><input id="np-code" className="inp" value={n.code} onChange={(e) => setN({ ...n, code: e.target.value })} placeholder="crm" /></Field>
          <button className="btn-primary" disabled={!n.name.trim() || !n.code.trim()}>Створити й відкрити</button>
          {msg && <span className="text-sm text-red-300">{msg}</span>}
        </form>
      )}

      {data.products.length === 0 && <div className="card p-6 text-sm text-slate-400">Продуктів ще нема. Додайте перший.</div>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((p) => <ProductCard key={p.id} p={p} onOpen={() => go(p.code)} />)}
      </div>
      {data.products.length > 0 && list.length === 0 && <p className="text-sm text-slate-500">Нічого не знайдено.</p>}

      <div className="card p-3 flex flex-wrap items-center gap-3 text-sm">
        <span className="text-slate-300">Контент-платформа отримує продукти автоматично після кожного збереження.</span>
        <button type="button" className="btn-ghost" onClick={push}>Передати все ще раз</button>
        {pushMsg && <span className="text-slate-300">{pushMsg}</span>}
      </div>
    </div>
  );
}
