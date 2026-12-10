// Кнопка дії в кабінеті: спершу перевірка запобіжників, потім явне підтвердження. Нічого не виконується одним кліком.
import { useState } from 'react';
import clsx from 'clsx';
import { api } from '../api/client';

export default function ActionButton({ action, onDone }) {
  const [state, setState] = useState('idle'); // idle | checking | confirm | running | done
  const [check, setCheck] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const payload = { kind: action.kind, adId: action.adId, adSetId: action.adSetId, dailyBudget: action.dailyBudget };

  async function start() {
    setState('checking'); setError(''); setResult(null);
    try { setCheck(await api.checkAction(payload)); setState('confirm'); } catch (e) { setError(e.message); setState('idle'); }
  }
  async function run() {
    setState('running'); setError('');
    try { const r = await api.runAction(payload); setResult(r); setState('done'); onDone && onDone(r); } catch (e) { setError(e.message); setState('confirm'); }
  }

  if (state === 'done' && result) {
    const tone = result.status === 'done' ? 'text-emerald-300' : result.status === 'dry_run' ? 'text-amber-200' : 'text-red-300';
    return <div className={clsx('mt-3 text-sm', tone)}>{result.message || (result.reasons || []).join(' ')}</div>;
  }
  return (
    <div className="mt-3">
      {state === 'idle' && <button className="btn-ghost" onClick={start}>{action.label}</button>}
      {state === 'checking' && <span className="text-sm text-slate-400">Перевіряю запобіжники…</span>}
      {(state === 'confirm' || state === 'running') && check && (
        <div className="rounded-lg border border-slate-700 p-3 space-y-2">
          {check.ok ? (
            <>
              <div className="text-sm">Запобіжники пропускають дію.{check.dryRun ? ' Зараз режим «проба»: у кабінеті нічого не зміниться, дію лише запишуть у журнал.' : ' Зміна відбудеться в рекламному кабінеті одразу.'}</div>
              {check.notes.map((n, i) => <div key={i} className="text-xs text-slate-400">{n}</div>)}
              <div className="flex gap-2">
                <button className="btn-primary" onClick={run} disabled={state === 'running'}>{state === 'running' ? 'Виконую…' : check.dryRun ? 'Записати як «зробив би»' : 'Підтвердити'}</button>
                <button className="btn-ghost" onClick={() => setState('idle')} disabled={state === 'running'}>Скасувати</button>
              </div>
            </>
          ) : (
            <>
              <div className="text-sm text-red-300">Запобіжники не дозволяють:</div>
              <ul className="text-sm text-slate-300 list-disc pl-5 space-y-1">{check.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
              <button className="btn-ghost" onClick={() => setState('idle')}>Зрозуміло</button>
            </>
          )}
        </div>
      )}
      {error && <div className="text-sm text-red-300 mt-2">{error}</div>}
    </div>
  );
}
