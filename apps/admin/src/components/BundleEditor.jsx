// Вікно «Зв'язка»: кому, що обіцяємо, яким шляхом ведемо, які креативи, скільки грошей і коли зупинити.
import { thumb } from '../lib/thumb';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { api } from '../api/client';

const COLS = [['draft', 'Чернетка', 'Ще не запускали'], ['test', 'Тест', 'Крутиться, збираємо дані'], ['works', 'Працює', 'Ціна продажу в межах цілі'], ['scale', 'Масштабуємо', 'Додаємо бюджет'], ['fails', 'Не працює', 'Закрито з підсумком']];
const TARGET_METRICS = [['saleCost', 'Вартість продажу, ₴'], ['cpc', 'Вартість переходу (кліку), ₴'], ['sales', 'Кількість продажів'], ['revenue', 'Дохід, ₴'], ['linkClicks', 'Кількість переходів']];
const KIND_RULES = {
  hypothesis: { label: 'Гіпотеза', short: 'Перевіряємо, чи це взагалі продає. Гроші малі, висновок за цифрами.', rules: ['Перед запуском записані: що перевіряємо, ціль (показники) і правило зупинки.', 'Бюджет тесту малий: до 300 грн на день на зв\'язку; не піднімаємо, поки нема висновку.', 'Висновок не раніше ~100 справжніх відвідувачів сторінки і 3–5 днів після останньої зміни.', 'Одна зміна за раз (реклама, або сторінка, або бот).', 'Холодну аудиторію ведемо на безкоштовний крок, а не на оплату.', 'Тест закривається лише з підсумком: працює (стає робочою воронкою) або не працює (в архів).'] },
  working: { label: 'Робоча воронка', short: 'Довела окупність. Не ламаємо, масштабуємо обережно, стежимо за втомою.', rules: ['Зміни лише через пропозицію «було → стане» і слово власника.', 'Бюджет піднімаємо кроками не більше +20% раз на 3 дні, після кожного кроку дивимось ціну продажу.', 'Нові креативи додаємо поруч зі старими, а не замість.', 'Щотижня перевірка втоми креативу і піксель на всьому шляху.', 'Стоп-сигнал: ціна продажу вища за ціль у 1,5 раза три дні поспіль.', 'Сторінку, бот і оголошення не міняємо одночасно.'] },
};
const EMPTY = { targets: [], name: '', code: '', hypothesis: '', audienceId: '', product: '', promise: '', angle: '', pathText: '', testBudgetUsd: '', stopRule: '', verdict: '', status: 'draft', kind: 'hypothesis', plannedAt: '' };

// Креативи групами за болем (порядок за кодом болю; без болю — в кінці).
function groupByPain(list) {
  const m = new Map();
  for (const c of list) { const k = c.pain ? c.pain.code : ''; if (!m.has(k)) m.set(k, { key: k || 'none', title: c.pain ? `${c.pain.title} — ${c.pain.persona}` : 'Біль не визначено', items: [] }); m.get(k).items.push(c); }
  return [...m.entries()].sort(([a], [b]) => (a ? 0 : 1) - (b ? 0 : 1) || a.localeCompare(b)).map(([, g]) => g);
}

export default function BundleEditor({ bundle, audiences, elements, onClose, onSaved }) {
  const [f, setF] = useState(() => (bundle ? { targets: (bundle.targets || []).map((t) => ({ metric: t.metric, value: String(t.value) })), name: bundle.name, code: bundle.code || '', hypothesis: bundle.hypothesis || '', audienceId: bundle.audience?.id || '', product: bundle.product || '', promise: bundle.promise || '', angle: bundle.angle || '', path: bundle.path || [], creativeIds: bundle.creativeIds || [], testBudgetUsd: bundle.testBudgetUsd ?? '', stopRule: bundle.stopRule?.text || '', verdict: bundle.verdict || '', status: bundle.status, kind: bundle.kind || 'hypothesis', plannedAt: bundle.plannedAt || '' } : { ...EMPTY, path: [] }));
  const [errs, setErrs] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [newAud, setNewAud] = useState('');
  const [auds, setAuds] = useState(audiences);
  const [confirmDel, setConfirmDel] = useState(false);
  const [library, setLibrary] = useState(null); // креативи з контент-платформи (null — ще вантажимо, [] — нема або не підключено)
  useEffect(() => { api.creatives().then((d) => setLibrary(d.creatives)).catch(() => setLibrary([])); }, []);
  const setGroup = (ids, on) => setF((cur) => { const rest = (cur.creativeIds || []).filter((x) => !ids.includes(x)); return { ...cur, creativeIds: on ? [...rest, ...ids] : rest }; });
  const toggleCreative = (id) => setF((cur) => ({ ...cur, creativeIds: (cur.creativeIds || []).includes(id) ? cur.creativeIds.filter((x) => x !== id) : [...(cur.creativeIds || []), id] }));
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setErrs({ ...errs, [k]: '' }); setError(''); };
  const closing = ['works', 'fails'].includes(f.status);

  async function addAudience() {
    if (!newAud.trim()) return;
    try { const a = await api.createAudience({ name: newAud }); setAuds([...auds, a]); setF({ ...f, audienceId: a.id }); setNewAud(''); } catch (e) { setError(e.message); }
  }
  const setPath = (i, patch) => setF({ ...f, path: f.path.map((p, j) => (j === i ? { ...p, ...patch } : p)) });

  async function save(e) {
    e.preventDefault();
    const er = {};
    if (!f.name.trim()) er.name = 'Введіть назву';
    if (f.code && !/^[A-Za-zА-Яа-яІіЇїЄєҐґ0-9-]{1,12}$/.test(f.code.trim())) er.code = 'До 12 літер, цифр або дефісів';
    if (f.testBudgetUsd !== '' && !(Number(f.testBudgetUsd) >= 0)) er.testBudgetUsd = 'Число від 0';
    if (closing && !f.verdict.trim()) er.verdict = 'Запишіть, що дізнались, — без цього тест не закривається';
    setErrs(er); if (Object.keys(er).length) return;
    setBusy(true); setError('');
    const body = { name: f.name, code: f.code, hypothesis: f.hypothesis, audienceId: f.audienceId || null, product: f.product, promise: f.promise, angle: f.angle, path: f.path, creativeIds: f.creativeIds || [], testBudgetUsd: f.testBudgetUsd === '' ? null : Number(f.testBudgetUsd), stopRule: { text: f.stopRule }, targets: (f.targets || []).filter((t) => t.metric && Number(String(t.value).replace(',', '.')) > 0), verdict: f.verdict, status: f.status, kind: f.kind, plannedAt: f.plannedAt || null };
    try { if (bundle) await api.patchBundle(bundle.id, body); else await api.createBundle(body); onSaved(); } catch (err) { setError(err.message); setBusy(false); }
  }
  async function setArchived(on) { setBusy(true); try { await api.patchBundle(bundle.id, { status: on ? 'archived' : 'draft' }); onSaved(); } catch (err) { setError(err.message); setBusy(false); } }
  async function remove() { setBusy(true); try { await api.deleteBundle(bundle.id); onSaved(); } catch (err) { setError(err.message); setBusy(false); } }

  return (
    <form onSubmit={save} className="card p-5 space-y-4 max-w-4xl">
      <div className="flex items-center gap-3"><h2 className="text-lg font-medium flex-1">{bundle ? 'Зв\'язка' : 'Нова зв\'язка'}</h2><button type="button" className="btn-ghost" onClick={onClose}>Закрити</button></div>
      <div className="rounded-lg border border-slate-700 bg-slate-950/60 p-3 space-y-2">
        <div className="flex flex-wrap items-center gap-3">
          <div><label className="lbl" htmlFor="b-kind">Вид</label><select id="b-kind" className="inp !w-auto" value={f.kind} onChange={set('kind')}><option value="hypothesis">Гіпотеза (перевіряємо)</option><option value="working">Робоча воронка (довела окупність)</option></select></div>
          <div><label className="lbl" htmlFor="b-plan">Тестуємо з дня</label><input id="b-plan" type="date" className="inp !w-auto" value={f.plannedAt} onChange={set('plannedAt')} /></div>
        </div>
        <div className="text-xs text-slate-300"><b>{KIND_RULES[f.kind].label}.</b> {KIND_RULES[f.kind].short}</div>
        <ul className="text-xs text-slate-400 list-disc pl-5 space-y-0.5">{KIND_RULES[f.kind].rules.map((r) => <li key={r}>{r}</li>)}</ul>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <div className="md:col-span-2"><label className="lbl" htmlFor="b-name">Назва</label><input id="b-name" className="inp" value={f.name} onChange={set('name')} placeholder="Лендінг → бот · рутина · власники бізнесу" />{errs.name && <p className="text-red-300 text-xs mt-1">{errs.name}</p>}</div>
        <div><label className="lbl" htmlFor="b-code">Код</label><input id="b-code" className="inp" value={f.code} onChange={set('code')} placeholder="A1" />{errs.code ? <p className="text-red-300 text-xs mt-1">{errs.code}</p> : <p className="text-xs text-slate-500 mt-1">Кампанія з «[{f.code || 'A1'}]» у назві потрапить у цю зв'язку.</p>}</div>
      </div>
      <div><label className="lbl" htmlFor="b-hyp">Що перевіряємо (одним реченням)</label><textarea id="b-hyp" rows={2} className="inp" value={f.hypothesis} onChange={set('hypothesis')} placeholder="Власники малого бізнесу відгукнуться на біль «усе роблю вручну» і куплять розбір за 1 500 грн" /></div>
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label className="lbl" htmlFor="b-aud">Аватар (для кого)</label>
          <select id="b-aud" className="inp" value={f.audienceId} onChange={set('audienceId')}><option value="">не вибрано</option>{auds.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
          <div className="flex gap-2 mt-2"><input className="inp" aria-label="Новий аватар" value={newAud} onChange={(e) => setNewAud(e.target.value)} placeholder="Новий аватар" /><button type="button" className="btn-ghost whitespace-nowrap" onClick={addAudience}>Додати</button></div>
        </div>
        <div><label className="lbl" htmlFor="b-prod">Продукт і ціна</label><input id="b-prod" className="inp" value={f.product} onChange={set('product')} placeholder="Розбір процесу, 1 500 грн" /></div>
        <div><label className="lbl" htmlFor="b-prom">Обіцянка</label><textarea id="b-prom" rows={2} className="inp" value={f.promise} onChange={set('promise')} placeholder="1 зустріч → план автоматизації" /></div>
        <div><label className="lbl" htmlFor="b-angle">Біль / кут креативів</label><textarea id="b-angle" rows={2} className="inp" value={f.angle} onChange={set('angle')} placeholder="Одна людина робить усе вручну" /></div>
      </div>
      <fieldset>
        <legend className="lbl">Креативи цієї зв'язки (з контент-платформи; ще не обовʼязково запущені в рекламі)</legend>
        {library === null ? <div className="text-sm text-slate-500">Завантажую…</div> : library.length === 0 ? <div className="text-sm text-slate-500">Креативів нема або контент-платформу не підключено. <Link className="text-brand-light hover:underline" to="/creatives">Замовити нові</Link></div> : (
          <div className="space-y-4">
            {groupByPain(library).map((g) => {
              const ids = g.items.map((c) => c.id); const all = ids.every((id) => (f.creativeIds || []).includes(id));
              return (
                <div key={g.key}>
                  <div className="flex items-center gap-2 mb-1.5"><span className="text-sm text-slate-200">{g.title}</span><span className="text-xs text-slate-500">{g.items.length}</span>
                    <button type="button" className="text-xs text-brand-light hover:underline ml-auto" onClick={() => setGroup(ids, !all)}>{all ? 'Зняти всю групу' : 'Додати всю групу'}</button></div>
                  <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))' }}>
                    {g.items.map((c) => {
                      const on = (f.creativeIds || []).includes(c.id);
                      return (
                        <button type="button" key={c.id} onClick={() => toggleCreative(c.id)} aria-pressed={on} title={c.hook || c.topic || ''} className={clsx('rounded-lg overflow-hidden border-2 text-left bg-slate-900', on ? 'border-brand' : 'border-slate-700 opacity-80 hover:opacity-100')}>
                          <div className="aspect-[4/5] bg-slate-950 flex items-center justify-center">{c.mediaUrl && c.mediaType === 'image' ? <img src={thumb(c.mediaUrl, 400)} alt="" loading="lazy" referrerPolicy="no-referrer" className="max-h-full max-w-full object-contain" /> : <span className="text-[11px] text-slate-500 px-1 text-center">{c.mediaType === 'video' ? 'відео' : 'без зображення'}</span>}</div>
                          <div className="px-1.5 py-1 text-[11px] text-slate-300 line-clamp-2">№{c.number} {c.hook || c.topic || ''}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <p className="text-xs text-slate-500 mt-1">Обрано: {(f.creativeIds || []).length}. Вибрані креативи зʼявляться в стовпчику «Реклама» на карті.</p>
      </fieldset>
      <fieldset>
        <legend className="lbl">Шлях (зліва направо)</legend>
        <div className="space-y-2">
          {f.path.map((p, i) => (
            <div key={i} className="flex gap-2 items-center">
              <span className="text-xs text-slate-500 w-5">{i + 1}.</span>
              <select aria-label={`Елемент ${i + 1}`} className="inp !w-64" value={p.key || ''} onChange={(e) => setPath(i, { key: e.target.value || null })}><option value="">без даних (лише опис)</option>{elements.map((el) => <option key={el.key} value={el.key}>{el.name}</option>)}</select>
              <input aria-label={`Опис кроку ${i + 1}`} className="inp" value={p.note || ''} onChange={(e) => setPath(i, { note: e.target.value })} placeholder="Що тут відбувається" />
              <button type="button" className="btn-ghost !px-2" onClick={() => setF({ ...f, path: f.path.filter((_, j) => j !== i) })} aria-label="Прибрати крок">✕</button>
            </div>
          ))}
          <button type="button" className="btn-ghost" onClick={() => setF({ ...f, path: [...f.path, { key: null, note: '' }] })}>Додати крок шляху</button>
        </div>
      </fieldset>
      <fieldset>
        <legend className="lbl">Цілі зв'язки (до 3 показників, з якими порівнюємо поточні цифри)</legend>
        <div className="space-y-2">
          {(f.targets || []).map((t, i) => (
            <div key={i} className="flex gap-2 items-center">
              <select aria-label={`Показник ${i + 1}`} className="inp !w-72" value={t.metric} onChange={(e) => setF({ ...f, targets: f.targets.map((x, j) => (j === i ? { ...x, metric: e.target.value } : x)) })}>{TARGET_METRICS.map(([k, label]) => <option key={k} value={k} disabled={f.targets.some((x, j) => j !== i && x.metric === k)}>{label}</option>)}</select>
              <input aria-label={`Ціль ${i + 1}`} className="inp !w-32" inputMode="decimal" value={t.value} onChange={(e) => setF({ ...f, targets: f.targets.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) })} placeholder="Ціль" />
              <button type="button" className="btn-ghost !px-2" onClick={() => setF({ ...f, targets: f.targets.filter((_, j) => j !== i) })} aria-label="Прибрати ціль">✕</button>
            </div>
          ))}
          {(f.targets || []).length < 3 && <button type="button" className="btn-ghost" onClick={() => setF({ ...f, targets: [...(f.targets || []), { metric: (TARGET_METRICS.find(([k]) => !(f.targets || []).some((x) => x.metric === k)) || TARGET_METRICS[0])[0], value: '' }] })}>Додати ціль</button>}
        </div>
      </fieldset>
      <div className="grid gap-4 md:grid-cols-3">
        <div><label className="lbl" htmlFor="b-bud">Бюджет тесту, доларів</label><input id="b-bud" className="inp" inputMode="decimal" value={f.testBudgetUsd} onChange={set('testBudgetUsd')} placeholder="30" />{errs.testBudgetUsd && <p className="text-red-300 text-xs mt-1">{errs.testBudgetUsd}</p>}</div>
        <div className="md:col-span-2"><label className="lbl" htmlFor="b-stop">Правило зупинки (задається до запуску)</label><input id="b-stop" className="inp" value={f.stopRule} onChange={set('stopRule')} placeholder="Стоп, якщо 40 заходів на лендінг не дали жодної заявки" /></div>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <div><label className="lbl" htmlFor="b-st">Стан</label><select id="b-st" className="inp" value={f.status} onChange={set('status')}>{COLS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select></div>
        <div className="md:col-span-2"><label className="lbl" htmlFor="b-ver">Підсумок: що дізнались</label><textarea id="b-ver" rows={2} className="inp" value={f.verdict} onChange={set('verdict')} placeholder="Заповнюється, коли тест закрито" />{errs.verdict && <p className="text-red-300 text-xs mt-1">{errs.verdict}</p>}</div>
      </div>
      {error && <div className="text-sm text-red-300">{error}</div>}
      <div className="flex flex-wrap gap-2 items-center">
        <button className="btn-primary" disabled={busy}>{busy ? 'Зберігаю…' : 'Зберегти'}</button>
        {bundle && <button type="button" className="btn-ghost" disabled={busy} onClick={() => setArchived(bundle.status !== 'archived')}>{bundle.status === 'archived' ? 'Повернути з архіву' : 'В архів'}</button>}
        {bundle && (confirmDel ? <><span className="text-xs text-amber-200 ml-auto">Видалити зв'язку назавжди? Оголошення в кабінеті не зміняться.</span><button type="button" className="btn-danger" onClick={remove} disabled={busy}>Так, видалити</button><button type="button" className="btn-ghost" onClick={() => setConfirmDel(false)}>Ні</button></> : <button type="button" className="btn-ghost ml-auto" onClick={() => setConfirmDel(true)}>Видалити</button>)}
      </div>
    </form>
  );
}
