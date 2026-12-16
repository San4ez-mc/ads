// Аватар — жива людина, для якої будується зв'язка: портрет, повний опис і кнопки «Проаналізувати», «Оживити опис», «Фото».
import { useRef, useState } from 'react';
import { api } from '../api/client';

export const FIELDS = [
  ['occupation', 'Чим займається'], ['bio', 'Хто це і як минає день'], ['habits', 'Звички'], ['emotions', 'Що відчуває'],
  ['pains', 'Що болить'], ['goals', 'Чого хоче'], ['objections', 'Чому може не купити'], ['triggers', 'Що змусить заплатити'], ['language', 'Як говорить'],
];

// Опис читається зліва направо: хто це → що в нього всередині → чи купить.
export const GROUPS = [
  ['Хто це', ['occupation', 'bio', 'habits', 'language']],
  ['Що в голові', ['emotions', 'pains', 'goals']],
  ['Купить чи ні', ['objections', 'triggers']],
];
// Деталізація людини для реклами. Має збігатися з apps/api/src/lib/avatars.js → PROFILE_GROUPS.
export const PROFILE_GROUPS = [
  ['Бізнес', [['niche', 'Напрям бізнесу'], ['stage', 'Масштаб і етап'], ['team', 'Команда'], ['ownerRole', 'Яку роль виконує власник']]],
  ['Людина поза роботою', [['hobbies', 'Хобі й вільний час'], ['family', 'Сімʼя й побут'], ['values', 'Що для нього важливо'], ['onlineHabits', 'Де проводить час онлайн'], ['trustSources', 'Кому вірить']]],
  ['Як приймає рішення', [['decisionStyle', 'Розбереться сам чи купить готове'], ['moneyStyle', 'Економить чи платить за спокій'], ['techLevel', 'Як із технологіями й ШІ'], ['ai', 'Ставлення до ШІ: що пробував, чи вірить, що зробить сам'], ['pastExperience', 'Що вже пробував, чим обпікся'], ['trigger', 'Що сталося, коли почав шукати'], ['ifNot', 'Що буде, якщо не купить'], ['proof', 'Чому вірить'], ['decider', 'Хто вирішує разом із ним']]],
  ['Як з ним говорити в рекламі', [['words', 'Його слова дослівно'], ['motive', 'Справжній мотив'], ['interests', 'Інтереси й сторінки, які читає'], ['format', 'Який формат терпить'], ['hook', 'Що його зачепить'], ['avoid', 'Чого не казати'], ['quote', 'Як сказав би своїми словами']]],
];
const PROFILE_TONE = { hook: 'border-l-2 border-emerald-500 pl-2', avoid: 'border-l-2 border-rose-500 pl-2' };
const TONE = { objections: 'border-l-2 border-rose-500 pl-2', triggers: 'border-l-2 border-emerald-500 pl-2' };

export function Face({ avatar, size = 40 }) {
  const style = { width: size, height: size };
  if (avatar?.photoUrl) return <img src={avatar.photoUrl} alt={avatar.name || ''} referrerPolicy="no-referrer" className="rounded-full object-cover bg-slate-800 shrink-0" style={style} />;
  return <span aria-hidden="true" className="rounded-full bg-violet-900/60 text-violet-100 flex items-center justify-center shrink-0 font-medium" style={{ ...style, fontSize: size * 0.42 }}>{(avatar?.name || '?').trim().charAt(0).toUpperCase()}</span>;
}

function ContentNote({ content }) {
  if (!content) return null;
  const { cold, warm, hot } = content; const total = cold + warm + hot + content.other;
  if (!total) return <div className="text-xs text-amber-200">У контент-плані (місяць назад і вперед) нема жодного поста для цієї людини: реклама стоїть сама.</div>;
  return (
    <div className="text-xs text-slate-400">
      Постів для цієї людини за місяць назад і вперед: холодним <b className="text-slate-200">{cold}</b> · теплим <b className="text-slate-200">{warm}</b> · гарячим <b className="text-slate-200">{hot}</b>
      {(!warm || !hot) && <span className="text-amber-200"> · бракує {[!warm && 'прогріву', !hot && 'постів перед покупкою'].filter(Boolean).join(' і ')}</span>}
    </div>
  );
}

export function AvatarForm({ avatar, onClose, onSaved }) {
  const [f, setF] = useState(() => ({ ...Object.fromEntries(['name', 'age', 'gender', 'product', ...FIELDS.map(([k]) => k)].map((k) => [k, avatar?.[k] ?? ''])), profile: { ...(avatar?.profile || {}) } }));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setError(''); };
  const setP = (k) => (e) => { setF({ ...f, profile: { ...f.profile, [k]: e.target.value } }); setError(''); };
  async function save(e) {
    e.preventDefault();
    if (!String(f.name).trim()) { setError('Як звати аватара?'); return; }
    setBusy(true);
    try { const r = avatar ? await api.patchAvatar(avatar.id, f) : await api.createAvatar(f); onSaved(r); } catch (err) { setError(err.message); setBusy(false); }
  }
  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-start justify-center overflow-y-auto p-4" onClick={onClose}>
      <form role="dialog" aria-modal="true" aria-label="Аватар" noValidate onSubmit={save} className="card w-full max-w-3xl p-4 space-y-3 my-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2"><h2 className="font-medium">{avatar ? `Аватар: ${avatar.name}` : 'Новий аватар'}</h2><button type="button" className="btn-ghost !py-1 text-xs ml-auto" onClick={onClose}>Закрити</button></div>
        <div className="grid gap-3 grid-cols-3">
          <label className="lbl">Імʼя<input className="inp mt-1" value={f.name} onChange={set('name')} /></label>
          <label className="lbl">Вік<input className="inp mt-1" inputMode="numeric" value={f.age} onChange={set('age')} /></label>
          <label className="lbl">Стать<input className="inp mt-1" value={f.gender} onChange={set('gender')} /></label>
        </div>
        <label className="lbl">Для якого продукту<input className="inp mt-1" value={f.product} onChange={set('product')} /></label>
        <div className="grid gap-3 md:grid-cols-2">
          {FIELDS.map(([k, label]) => <label key={k} className="lbl">{label}<textarea rows={3} className="inp mt-1" value={f[k]} onChange={set(k)} /></label>)}
        </div>
        {PROFILE_GROUPS.map(([title, list]) => (
          <fieldset key={title} className="space-y-2">
            <legend className="text-xs font-semibold text-violet-300 mb-1">{title}</legend>
            <div className="grid gap-3 md:grid-cols-2">
              {list.map(([k, label]) => <label key={k} className="lbl">{label}<textarea rows={2} className="inp mt-1" value={f.profile[k] || ''} onChange={setP(k)} /></label>)}
            </div>
          </fieldset>
        ))}
        {error && <div role="alert" className="text-sm text-red-300">{error}</div>}
        <button className="btn-primary" disabled={busy}>{busy ? 'Зберігаю…' : 'Зберегти'}</button>
      </form>
    </div>
  );
}

export default function AvatarCard({ avatar, bundleId, canEdit, walking, onEdit, onChanged }) {
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState('');
  const file = useRef(null);
  const run = async (name, fn, done) => {
    setBusy(name); setMsg('');
    try { await fn(); if (done) setMsg(done); await onChanged(); } catch (e) { setMsg(e.message); } finally { setBusy(''); }
  };
  const working = avatar.working || [];
  const upload = (e) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    // Зменшуємо в браузері: фото з телефона важить мегабайти, а на карті воно маленьке.
    run('photo', async () => {
      const img = await createImageBitmap(f);
      const side = Math.min(img.width, img.height); const c = document.createElement('canvas'); c.width = c.height = Math.min(768, side);
      c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, c.width, c.height);
      await api.avatarPhoto(avatar.id, c.toDataURL('image/jpeg', 0.85));
    });
  };
  const filled = FIELDS.filter(([k]) => avatar[k]);
  const label = Object.fromEntries(FIELDS);
  return (
    <div className="flex flex-col md:flex-row gap-3 p-3">
      <div className="shrink-0 flex md:flex-col items-center gap-2 md:w-32">
        {avatar.photoUrl
          ? <img src={avatar.photoUrl} alt={avatar.name} referrerPolicy="no-referrer" className="w-24 h-24 md:w-32 md:h-32 rounded-xl object-cover bg-slate-800" />
          : <div className="w-24 h-24 md:w-32 md:h-32 rounded-xl bg-violet-900/40 flex items-center justify-center text-center text-xs text-violet-200 p-2">{working.includes('portrait') ? 'Малюю портрет…' : 'Фото ще нема'}</div>}
        {canEdit && (
          <div className="flex flex-wrap justify-center gap-x-2 text-[11px]">
            <button type="button" className="text-brand-light hover:underline" disabled={!!busy || working.includes('portrait')} onClick={() => run('portrait', () => api.avatarPortrait(avatar.id), 'Портрет малюється, близько хвилини.')}>Намалювати</button>
            <button type="button" className="text-brand-light hover:underline" disabled={!!busy} onClick={() => file.current.click()}>Своє фото</button>
            <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={upload} aria-label={`Фото для ${avatar.name}`} />
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-base font-semibold">{avatar.name}</h3>
          <span className="text-sm text-slate-400">{[avatar.age && `${avatar.age} р.`, avatar.gender].filter(Boolean).join(' · ')}</span>
          {!avatar.linked && <span className="text-[11px] text-amber-200" title="Натисніть «Синхронізувати з контент-платформою»">ще нема в контент-платформі</span>}
          {canEdit && (
            <span className="flex flex-wrap gap-2 ml-auto">
              {bundleId && <button type="button" className="btn-primary !py-1 text-xs" disabled={!!busy || walking} onClick={() => run('walk', () => api.analyzeAvatar(avatar.id, { bundleId }), `${avatar.name} проходить зв'язку. Коментарі зʼявляться під кроками за 1–2 хвилини.`)}>{walking || busy === 'walk' ? 'Проходить зв\'язку…' : 'Проаналізувати'}</button>}
              {!avatar.complete && <button type="button" className="btn-ghost !py-1 text-xs" disabled={!!busy || working.includes('profile')} onClick={() => run('profile', () => api.avatarProfile(avatar.id), 'Дописую опис: звички, емоції, заперечення. Близько хвилини.')}>{working.includes('profile') ? 'Оживляю…' : 'Оживити опис'}</button>}
              <button type="button" className="btn-ghost !py-1 text-xs" onClick={() => onEdit(avatar)}>Редагувати</button>
            </span>
          )}
        </div>
        {filled.length ? (
          <div className="grid gap-3 md:grid-cols-3 pt-1">
            {GROUPS.map(([title, keys]) => (
              <div key={title} className="rounded-lg bg-slate-950/50 px-3 py-2">
                <h4 className="text-xs font-semibold text-violet-300 mb-1.5">{title}</h4>
                <dl className="space-y-1.5 text-[13px] leading-snug">
                  {keys.filter((k) => avatar[k]).map((k) => <div key={k} className={TONE[k]}><dt className="text-[11px] text-slate-400">{label[k]}</dt><dd className="whitespace-pre-wrap text-slate-100">{avatar[k]}</dd></div>)}
                </dl>
                {!keys.some((k) => avatar[k]) && <p className="text-xs text-slate-500">Ще не описано.</p>}
              </div>
            ))}
          </div>
        ) : <p className="text-sm text-slate-400 whitespace-pre-wrap">{avatar.description || 'Опису ще нема. Натисніть «Оживити опис»: зʼявляться звички, емоції й заперечення.'}</p>}
        {PROFILE_GROUPS.some(([, list]) => list.some(([k]) => avatar.profile?.[k])) && (
          <div className="grid gap-3 md:grid-cols-2 pt-1">
            {PROFILE_GROUPS.map(([title, list]) => list.some(([k]) => avatar.profile?.[k]) && (
              <div key={title} className="rounded-lg bg-slate-950/50 px-3 py-2">
                <h4 className="text-xs font-semibold text-violet-300 mb-1.5">{title}</h4>
                <dl className="space-y-1.5 text-[13px] leading-snug">
                  {list.filter(([k]) => avatar.profile[k]).map(([k, label]) => <div key={k} className={PROFILE_TONE[k]}><dt className="text-[11px] text-slate-400">{label}</dt><dd className="whitespace-pre-wrap text-slate-100">{avatar.profile[k]}</dd></div>)}
                </dl>
              </div>
            ))}
          </div>
        )}
        <ContentNote content={avatar.content} />
        {(msg || avatar.lastError) && <div role="status" className="text-xs text-amber-200">{msg || avatar.lastError}</div>}
      </div>
    </div>
  );
}
