// «Продукти»: маркетингова картка кожного продукту й його лід-магніти. З цього беруть реклама, лендінги й контент-платформа.
import { useEffect, useState } from 'react';
import { api } from '../api/client';

const STATUS = { active: 'працює', draft: 'чернетка', paused: 'на паузі' };
const KIND = { quiz: 'квіз', pdf: 'PDF', bot: 'бот', table: 'таблиця', audit: 'аудит', other: 'інше' };

function Field({ id, label, hint, children }) {
  return (
    <div>
      <label className="lbl" htmlFor={id}>{label}</label>
      {children}
      {hint && <p className="text-xs text-slate-500 mt-1">{hint}</p>}
    </div>
  );
}

function Magnet({ m, onSaved, onDeleted }) {
  const [f, setF] = useState(m); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [ask, setAsk] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function save() {
    setBusy(true); setErr('');
    try { onSaved(await api.patchMagnet(m.id, { name: f.name, kind: f.kind, status: f.status, keyword: f.keyword || '', price: f.price || '', what: f.what || '', url: f.url || '', botFunnel: f.botFunnel || '', botUsername: f.botUsername || '', baseStartParam: f.baseStartParam || '', notes: f.notes || '' })); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  }
  async function remove() { setBusy(true); try { await api.deleteMagnet(m.id); onDeleted(m.id); } catch (e) { setErr(e.message); setBusy(false); } }
  return (
    <div className="rounded-lg border border-slate-700 p-3 space-y-2">
      <div className="grid gap-2 md:grid-cols-4">
        <Field id={`mn-${m.id}`} label="Назва"><input id={`mn-${m.id}`} className="inp" value={f.name || ''} onChange={set('name')} /></Field>
        <Field id={`mk-${m.id}`} label="Вид"><select id={`mk-${m.id}`} className="inp" value={f.kind} onChange={set('kind')}>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field id={`ms-${m.id}`} label="Стан"><select id={`ms-${m.id}`} className="inp" value={f.status} onChange={set('status')}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field id={`mp-${m.id}`} label="Ціна"><input id={`mp-${m.id}`} className="inp" value={f.price || ''} onChange={set('price')} placeholder="безкоштовно" /></Field>
      </div>
      <div className="grid gap-2 md:grid-cols-3">
        <Field id={`mw-${m.id}`} label="Слово-код у чаті"><input id={`mw-${m.id}`} className="inp" value={f.keyword || ''} onChange={set('keyword')} /></Field>
        <Field id={`mu-${m.id}`} label="Посилання"><input id={`mu-${m.id}`} className="inp" value={f.url || ''} onChange={set('url')} placeholder="https://…" /></Field>
        <Field id={`mf-${m.id}`} label="Воронка, що його видає"><input id={`mf-${m.id}`} className="inp" value={f.botFunnel || ''} onChange={set('botFunnel')} /></Field>
        <Field id={`mb-${m.id}`} label="Бот (username)"><input id={`mb-${m.id}`} className="inp" value={f.botUsername || ''} onChange={set('botUsername')} /></Field>
        <Field id={`ma-${m.id}`} label="Параметр посилання (start)"><input id={`ma-${m.id}`} className="inp" value={f.baseStartParam || ''} onChange={set('baseStartParam')} /></Field>
      </div>
      <Field id={`mt-${m.id}`} label="Що людина отримує"><textarea id={`mt-${m.id}`} className="inp min-h-[60px]" value={f.what || ''} onChange={set('what')} /></Field>
      <Field id={`mo-${m.id}`} label="Нотатка"><textarea id={`mo-${m.id}`} className="inp min-h-[44px]" value={f.notes || ''} onChange={set('notes')} /></Field>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-primary !py-1.5" disabled={busy} onClick={save}>Зберегти лід-магніт</button>
        {ask
          ? <><span className="text-sm">Видалити «{m.name}»? Це не відновити.</span><button type="button" className="btn-ghost !py-1.5 text-red-300" disabled={busy} onClick={remove}>Так, видалити</button><button type="button" className="btn-ghost !py-1.5" onClick={() => setAsk(false)}>Ні</button></>
          : <button type="button" className="btn-ghost !py-1.5" onClick={() => setAsk(true)}>Видалити</button>}
        {err && <span className="text-sm text-red-300">{err}</span>}
      </div>
    </div>
  );
}

function Product({ p, onChange }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ ...p, advantagesText: (p.advantages || []).join('\n') });
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(''); const [adding, setAdding] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function save() {
    setBusy(true); setMsg('');
    try {
      const r = await api.patchProduct(p.id, { name: f.name, code: f.code, status: f.status, serviceCode: f.serviceCode || '', price: f.price || '', summary: f.summary || '', audience: f.audience || '', pains: f.pains || '', transformation: f.transformation || '', priority: f.priority || null, utp: f.utp || '', advantages: f.advantagesText, landingUrl: f.landingUrl || '', presentationUrl: f.presentationUrl || '', notes: f.notes || '' });
      onChange({ ...p, ...r, avatarCount: p.avatarCount }); setMsg('Збережено');
    } catch (e) { setMsg(e.message); } finally { setBusy(false); }
  }
  async function addMagnet() {
    if (!adding.trim()) return;
    try { const m = await api.createMagnet(p.id, { name: adding.trim() }); onChange({ ...p, leadMagnets: [...p.leadMagnets, m] }); setAdding(''); } catch (e) { setMsg(e.message); }
  }
  return (
    <div className="card">
      <button type="button" className="w-full text-left p-4 flex flex-wrap items-center gap-3" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="text-base font-medium">{p.name}</span>
        <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-300">{STATUS[p.status] || p.status}</span>
        {p.price && <span className="text-sm text-slate-300">{p.price}</span>}
        <span className="text-xs text-slate-500">аватарів: {p.avatarCount ?? '—'} · лід-магнітів: {p.leadMagnets.length}</span>
        <span className="ml-auto text-slate-500">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className="p-4 pt-0 space-y-4">
          <div className="grid gap-3 md:grid-cols-4">
            <Field id={`pn-${p.id}`} label="Назва"><input id={`pn-${p.id}`} className="inp" value={f.name || ''} onChange={set('name')} /></Field>
            <Field id={`pc-${p.id}`} label="Код" hint="Латиниця, за ним продукт знаходять інші системи"><input id={`pc-${p.id}`} className="inp" value={f.code || ''} onChange={set('code')} /></Field>
            <Field id={`ps-${p.id}`} label="Стан"><select id={`ps-${p.id}`} className="inp" value={f.status} onChange={set('status')}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field id={`pp-${p.id}`} label="Ціна"><input id={`pp-${p.id}`} className="inp" value={f.price || ''} onChange={set('price')} placeholder="1 500 грн" /></Field>
          </div>
          <Field id={`pu-${p.id}`} label="УТП (унікальна пропозиція)" hint="Одне-два речення: чим цей продукт відрізняється й чому обирають саме його"><textarea id={`pu-${p.id}`} className="inp min-h-[70px]" value={f.utp || ''} onChange={set('utp')} /></Field>
          <Field id={`pa-${p.id}`} label="Переваги для реклами" hint="Кожна перевага з нового рядка. Лише те, що можна підтвердити"><textarea id={`pa-${p.id}`} className="inp min-h-[100px]" value={f.advantagesText} onChange={(e) => setF({ ...f, advantagesText: e.target.value })} /></Field>
          <Field id={`pm-${p.id}`} label="Що це і що людина отримує"><textarea id={`pm-${p.id}`} className="inp min-h-[90px]" value={f.summary || ''} onChange={set('summary')} /></Field>
          <Field id={`pau-${p.id}`} label="Для кого (аудиторія)"><textarea id={`pau-${p.id}`} className="inp min-h-[60px]" value={f.audience || ''} onChange={set('audience')} /></Field>
          <Field id={`ppa-${p.id}`} label="Болі, які закриває"><textarea id={`ppa-${p.id}`} className="inp min-h-[70px]" value={f.pains || ''} onChange={set('pains')} /></Field>
          <Field id={`ptr-${p.id}`} label="До і після (трансформація)"><textarea id={`ptr-${p.id}`} className="inp min-h-[70px]" value={f.transformation || ''} onChange={set('transformation')} /></Field>
          <div className="grid gap-3 md:grid-cols-3">
            <Field id={`pl-${p.id}`} label="Посилання на лендінг"><input id={`pl-${p.id}`} className="inp" value={f.landingUrl || ''} onChange={set('landingUrl')} placeholder="https://…" /></Field>
            <Field id={`pr-${p.id}`} label="Посилання на презентацію"><input id={`pr-${p.id}`} className="inp" value={f.presentationUrl || ''} onChange={set('presentationUrl')} placeholder="https://…" /></Field>
            <Field id={`pz-${p.id}`} label="Сервіс екосистеми" hint="Код із SSO (crm, flows, ads…), якщо це наш сервіс"><input id={`pz-${p.id}`} className="inp" value={f.serviceCode || ''} onChange={set('serviceCode')} /></Field>
          </div>
          <Field id={`po-${p.id}`} label="Нотатка"><textarea id={`po-${p.id}`} className="inp min-h-[60px]" value={f.notes || ''} onChange={set('notes')} /></Field>
          <div className="flex items-center gap-3"><button type="button" className="btn-primary" disabled={busy} onClick={save}>Зберегти продукт</button>{msg && <span className={msg === 'Збережено' ? 'text-sm text-emerald-300' : 'text-sm text-red-300'}>{msg}</span>}</div>

          <div className="pt-2 border-t border-slate-800 space-y-3">
            <h3 className="font-medium">Лід-магніти</h3>
            {p.leadMagnets.map((m) => <Magnet key={m.id} m={m} onSaved={(x) => onChange({ ...p, leadMagnets: p.leadMagnets.map((q) => (q.id === x.id ? x : q)) })} onDeleted={(id) => onChange({ ...p, leadMagnets: p.leadMagnets.filter((q) => q.id !== id) })} />)}
            <div className="flex gap-2"><input className="inp" aria-label="Назва нового лід-магніту" placeholder="Назва нового лід-магніту" value={adding} onChange={(e) => setAdding(e.target.value)} /><button type="button" className="btn-ghost" onClick={addMagnet}>Додати</button></div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ProductsPage() {
  const [data, setData] = useState(null); const [error, setError] = useState('');
  const [n, setN] = useState({ name: '', code: '' }); const [msg, setMsg] = useState(''); const [pushMsg, setPushMsg] = useState('');
  const load = () => api.products().then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);
  if (!data) return <div className="text-slate-500 text-sm">{error || 'Завантаження…'}</div>;
  const replace = (p) => setData({ ...data, products: data.products.map((x) => (x.id === p.id ? p : x)) });
  async function add(e) {
    e.preventDefault(); setMsg('');
    try { const p = await api.createProduct(n); setData({ ...data, products: [...data.products, p] }); setN({ name: '', code: '' }); } catch (x) { setMsg(x.message); }
  }
  async function push() {
    setPushMsg('Передаю…');
    try { const r = await api.syncProducts(); setPushMsg(r.errors.length ? `Передано ${r.pushed}. Не вдалося: ${r.errors.join('; ')}` : `Передано в контент-платформу: ${r.pushed}`); } catch (x) { setPushMsg(x.message); }
  }
  return (
    <div className="space-y-4 max-w-4xl">
      <div>
        <h1 className="text-lg font-medium">Продукти</h1>
        <p className="text-sm text-slate-400 mt-1">Тут живе все, що потрібно, щоб писати про продукт: УТП, переваги, лендінг, лід-магніти. З цього беруть реклама, лендінги й контент-платформа. Ціни й комісії партнерам лишаються в партнерському кабінеті.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3"><button type="button" className="btn-ghost" onClick={push}>Передати в контент-платформу</button>{pushMsg && <span className="text-sm text-slate-300">{pushMsg}</span>}<span className="text-xs text-slate-500">Зміни зберігаються й передаються самі; кнопка для повторної передачі.</span></div>
      {data.products.length === 0 && <div className="card p-4 text-sm text-slate-400">Продуктів ще нема. Додайте перший нижче.</div>}
      {data.products.map((p) => <Product key={p.id} p={p} onChange={replace} />)}
      <form className="card p-4 flex flex-wrap items-end gap-3" onSubmit={add}>
        <Field id="np-name" label="Новий продукт"><input id="np-name" className="inp" value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} placeholder="Назва" /></Field>
        <Field id="np-code" label="Код"><input id="np-code" className="inp" value={n.code} onChange={(e) => setN({ ...n, code: e.target.value })} placeholder="crm" /></Field>
        <button className="btn-primary" disabled={!n.name.trim() || !n.code.trim()}>Додати продукт</button>
        {msg && <span className="text-sm text-red-300">{msg}</span>}
      </form>
    </div>
  );
}
