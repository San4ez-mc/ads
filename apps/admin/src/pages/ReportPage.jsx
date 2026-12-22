// Щоденний звіт власнику: що тестували сьогодні, що тестуємо завтра, ціль і результат по кожній гіпотезі.
// Тут його видно так, як він піде в Telegram (щодня о 21:00), і можна надіслати зараз.
import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { api } from '../api/client';

const STATE = { ok: ['досягли', 'text-emerald-300'], behind: ['не досягли', 'text-red-300'], none: ['рано судити', 'text-amber-300'] };

function Hyp({ h, planned }) {
  const [word, cls] = STATE[h.status] || ['', ''];
  return (
    <li className="rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-sm space-y-1">
      <div className="font-medium">{h.code && <span className="text-slate-400">{h.code} · </span>}{h.name}{planned && <span className="ml-2 text-xs text-slate-400">({h.startNote})</span>}</div>
      <div className="text-slate-300"><span className="text-slate-500">Ціль: </span>{h.goal}</div>
      {!planned && <div className="text-slate-300"><span className="text-slate-500">Результат: </span>{h.results}</div>}
      {!planned && <div><span className="text-slate-500">Підсумок: </span><b className={clsx(cls)}>{word}</b>{h.verdictLine && <span className="text-slate-400"> {h.verdictLine.replace(/^[^.]*\.?\s?/, '')}</span>}</div>}
    </li>
  );
}

export default function ReportPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [rules, setRules] = useState(false);
  useEffect(() => { api.dailyReport().then(setData).catch((e) => setError(e.message)); }, []);
  async function send() {
    setBusy(true); setMsg(''); setError('');
    try { const r = await api.sendDailyReport(); setMsg(r.via === 'flows' ? 'Надіслано через воронку Flows.' : 'Надіслано в Telegram.'); } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  if (!data) return <div className="text-slate-500 text-sm">{error || 'Завантаження…'}</div>;
  const r = data.report;
  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-lg font-medium flex-1">Щоденний звіт · {r.date}</h1>
        <button type="button" className="btn-ghost" onClick={() => setRules(!rules)}>{rules ? 'Сховати правила' : 'Правила роботи'}</button>
        <button type="button" className="btn-primary" onClick={send} disabled={busy}>{busy ? 'Надсилаю…' : 'Надіслати мені в Telegram зараз'}</button>
      </div>
      {msg && <div role="status" className="text-sm text-emerald-300">{msg}</div>}
      {error && <div role="alert" className="text-sm text-red-300">{error}</div>}
      <p className="text-xs text-slate-500">Звіт сам іде в Telegram щодня о 21:00 за Києвом. Гіпотеза потрапляє в нього, якщо вона в тесті або сьогодні витрачала гроші. Тестування на завтра береться з поля «Тестуємо з дня» у зв'язці.</p>
      {rules && (
        <div className="grid gap-3 md:grid-cols-2">
          {Object.entries(data.rules).map(([k, v]) => (
            <div key={k} className="card p-4 text-sm space-y-2"><div className="font-medium">{v.label}</div><div className="text-slate-400 text-xs">{v.short}</div><ul className="list-disc pl-5 text-xs text-slate-300 space-y-1">{v.rules.map((x) => <li key={x}>{x}</li>)}</ul></div>
          ))}
        </div>
      )}
      <section className="space-y-2"><h2 className="font-medium">Тестували сьогодні</h2>{r.hypothesesToday.length ? <ul className="space-y-2">{r.hypothesesToday.map((h) => <Hyp key={h.code || h.name} h={h} />)}</ul> : <div className="text-sm text-slate-500">Жодної гіпотези не крутилось.</div>}</section>
      <section className="space-y-2"><h2 className="font-medium">Тестуємо завтра</h2>{r.hypothesesPlanned.length ? <ul className="space-y-2">{r.hypothesesPlanned.map((h) => <Hyp key={`${h.code || h.name}-p`} h={h} planned />)}</ul> : <div className="text-sm text-slate-500">Нічого не заплановано. Задайте в зв'язці дату «Тестуємо з дня».</div>}</section>
      {r.working.length > 0 && <section className="space-y-2"><h2 className="font-medium">Робочі воронки</h2><ul className="text-sm text-slate-300 space-y-1">{r.working.map((w) => <li key={w.code || w.name}><b>{w.code}</b> {w.name}: {w.line}</li>)}</ul></section>}
      <section className="card p-4"><div className="text-xs text-slate-500 mb-1">Так це побачить Telegram:</div><pre className="whitespace-pre-wrap text-xs text-slate-300">{data.text}</pre></section>
    </div>
  );
}
