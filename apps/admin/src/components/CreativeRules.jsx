// Індивідуальні правила й побажання до креативів: для проєкту й для кожного продукту.
// Зберігаються як нотатки (ключі rules:project і rules:<код продукту>) і додаються до кожного замовлення креативів.
// Загальні правила (перевірка Д2, формати) лежать у скілі fineko-ads-workflow, а не тут.
import { useEffect, useState } from 'react';
import { api } from '../api/client';

function Field({ id, label, hint, saved, onSaved }) {
  const [text, setText] = useState(saved || '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => { setText(saved || ''); }, [saved]);
  const dirty = text.trim() !== (saved || '').trim();
  async function save(e) {
    e.preventDefault(); setBusy(true); setMsg('');
    try { const r = await api.saveNote({ key: id, text }); onSaved(id, r.text); setMsg('Збережено'); } catch (err) { setMsg(err.message); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={save} className="space-y-1.5">
      <label className="lbl" htmlFor={`r-${id}`}>{label}</label>
      {hint && <p className="text-xs text-slate-500">{hint}</p>}
      <textarea id={`r-${id}`} rows={7} maxLength={4000} className="inp text-[13px] leading-relaxed" value={text} onChange={(e) => { setText(e.target.value); setMsg(''); }} />
      <div className="flex items-center gap-3 text-xs"><button className="btn-primary !py-1" disabled={busy || !dirty}>{busy ? 'Зберігаю…' : 'Зберегти'}</button>{msg && <span className={msg === 'Збережено' ? 'text-emerald-300' : 'text-red-300'}>{msg}</span>}<span className="text-slate-500 ml-auto">{text.length} / 4000</span></div>
    </form>
  );
}

export default function CreativeRules({ notes, onSaved }) {
  const [products, setProducts] = useState([]);
  const [code, setCode] = useState('');
  useEffect(() => { api.products().then((d) => { setProducts(d.products); if (d.products[0]) setCode(d.products[0].code); }).catch(() => {}); }, []);
  const cur = products.find((p) => p.code === code);
  return (
    <details className="card p-5 group">
      <summary className="cursor-pointer font-medium list-none flex items-center gap-2"><span className="text-slate-500 group-open:rotate-90 transition-transform">▸</span>Правила й побажання до креативів<span className="text-xs text-slate-500 font-normal">проєкту й кожного продукту; додаються до кожного замовлення</span></summary>
      <div className="mt-4 grid gap-6 md:grid-cols-2">
        <Field id="rules:project" label="Для всього проєкту" hint="Стиль, образи, що можна й що не можна саме в цьому проєкті." saved={notes['rules:project']} onSaved={onSaved} />
        <div className="space-y-3">
          <div><label className="lbl" htmlFor="r-prod">Продукт</label><select id="r-prod" className="inp" value={code} onChange={(e) => setCode(e.target.value)}>{products.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}</select></div>
          {cur && <Field key={cur.code} id={`rules:${cur.code}`} label={`Правила для «${cur.name}»`} hint="Що обов'язково, що заборонено, яка обіцянка, куди веде, приклади." saved={notes[`rules:${cur.code}`]} onSaved={onSaved} />}
        </div>
      </div>
    </details>
  );
}
