// Візуальна карта воронок — верх сторінки «Карта»: доріжка на кожну зв'язку (креативи → шлях → продаж),
// полиця креативів, «Аналізувати» з підказками і правки оголошень. Таблиці з аватарами й коментарями — під нею.
import { thumb } from '../lib/thumb';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ReactFlow, Background, Controls, MiniMap, Handle, Position, useStore } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import clsx from 'clsx';
import { api, fmt } from '../api/client';
import { buildPlanMap, COLOR, personColor } from '../lib/mapLayout';
import PersonFigure from './PersonFigure';
import { matchLane } from '../lib/products';
import { jumpTo } from '../lib/scroll';
import { EditAdModal, HintNode, HintList } from './MapActions';
import { CreativeShelf, ChangesBar, DRAG, useChanges } from './MapShelf';
import CreativeNote from './CreativeNote';
import AvatarInfo from './AvatarFull';
import { useAuthStore } from '../stores/authStore';

const EditBundleContext = createContext(() => {});
// «Вниз до деталей»: кожна сутність на карті має іконку, що веде до цієї зв'язки в списку під картою.
const JumpContext = createContext(() => {});
const bundleOfNode = (id) => String(id).split(':')[0];

function JumpButton({ id, className }) {
  const jump = useContext(JumpContext);
  return (
    <button type="button" title="Детальна статистика нижче" aria-label="До детальної статистики нижче" style={{ pointerEvents: 'all' }}
      className={clsx('nodrag nopan w-11 h-11 rounded-full bg-brand text-white text-2xl leading-none flex items-center justify-center shadow-lg hover:bg-brand-light', className)}
      onClick={(e) => { e.stopPropagation(); jump(bundleOfNode(id)); }}>↓</button>
  );
}

/** Обгортає вузол карти іконкою переходу вниз. */
const withJump = (Node) => function Jumpable(props) {
  return (
    <div className="relative h-full w-full">
      <Node {...props} />
      <JumpButton id={props.id} className="absolute top-2 right-2 z-10" />
    </div>
  );
};
// Напис на кнопці оголошення (Meta call_to_action_type) так, як його бачить людина в стрічці.
const CTA = { LEARN_MORE: 'Детальніше', SIGN_UP: 'Зареєструватися', SHOP_NOW: 'Купити', BOOK_TRAVEL: 'Забронювати', BOOK_NOW: 'Забронювати', CONTACT_US: 'Звʼязатися з нами', SEND_MESSAGE: 'Надіслати повідомлення', MESSAGE_PAGE: 'Надіслати повідомлення', GET_QUOTE: 'Дізнатися ціну', SUBSCRIBE: 'Підписатися', DOWNLOAD: 'Завантажити', APPLY_NOW: 'Подати заявку', GET_OFFER: 'Отримати пропозицію', ORDER_NOW: 'Замовити', WATCH_MORE: 'Дивитися більше', NO_BUTTON: 'без кнопки' };
const STATUS = { ACTIVE: 'крутиться', PAUSED: 'вимкнено', ADSET_PAUSED: 'групу вимкнено', CAMPAIGN_PAUSED: 'кампанію вимкнено', PENDING_REVIEW: 'на перевірці', DISAPPROVED: 'відхилено', WITH_ISSUES: 'є проблеми' };
const TYPE = { site: 'Сайт', flows: 'Бот (Flows)', calendar: 'Календар', instagram: 'Instagram', manual: 'Вручну' };
const zoomSel = (s) => s.transform[2];
const hidden = { opacity: 0, width: 1, height: 1, border: 0 };

function Chip({ v, children }) {
  return <span className="text-[11px] px-2 py-0.5 rounded-md whitespace-nowrap" style={{ background: `${COLOR[v]}26`, color: COLOR[v] }}>{children}</span>;
}

function AdNode({ data }) {
  const zoom = useStore(zoomSel);
  const a = data.ad; const img = a.creative.imageUrl || a.creative.thumbnailUrl;
  const far = zoom < 0.32;
  return (
    // Активне оголошення (крутиться в кабінеті) — зелена рамка, щоб його було видно серед вимкнених (08.12.2026, власник).
    <div className={clsx('h-full w-full rounded-xl overflow-hidden bg-slate-900 flex flex-col cursor-pointer transition-opacity', a.running ? 'border-4' : 'border-2', data.dim && 'opacity-30')} style={{ borderColor: data.picked ? '#c4b5fd' : a.running ? '#22c55e' : `${COLOR[a.verdict]}99`, boxShadow: a.running && !data.picked ? '0 0 18px #22c55e55' : undefined, pointerEvents: 'all' }} title={a.creative.body || a.name} {...dropProps(data.onReplace && ((c) => data.onReplace(a, c)))}>
      {far ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center p-4" style={{ background: `${COLOR[a.verdict]}22` }}>
          <div className="text-[44px] leading-tight font-medium" style={{ color: COLOR[a.verdict] }}>{a.saleCost ? fmt.money(a.saleCost) : fmt.money(a.spend)}</div>
          <div className="text-[30px] text-slate-300 mt-3">{a.saleCost ? `за продаж · продажів ${a.sales}` : `витрачено · продажів ${a.sales}`}</div>
          <div className="text-[26px] text-slate-400 mt-3 line-clamp-2">{a.name}</div>
        </div>
      ) : (
        <>
          <div className="flex-1 min-h-0 overflow-hidden bg-slate-950 flex items-center justify-center">
            {!img && a.creative.videoUrl ? <video src={`${a.creative.videoUrl}#t=0.5`} muted playsInline preload="metadata" className="max-h-full max-w-full object-contain" /> : img ? <img src={thumb(img, 640)} alt="" loading="lazy" referrerPolicy="no-referrer" draggable={false} className="max-h-full max-w-full object-contain" /> : <div className="px-6 text-center text-sm text-slate-400 leading-relaxed">{a.creative.body || 'Креатив без зображення'}</div>}
          </div>
          <div className="p-3 shrink-0 flex flex-col gap-2">
            <div className="flex items-start gap-2">
              <div className="text-sm font-medium leading-snug line-clamp-2 flex-1">{a.name}</div>
              <Chip v={a.verdict}>{a.verdictLabel}</Chip>
            </div>
            {(a.creative.title || a.creative.body || a.creative.cta) && (
              <div className="rounded-lg bg-slate-950/60 border border-slate-800 p-2 text-[11px] leading-snug" title={a.creative.body || ''}>
                {a.creative.title && <div className="text-slate-100 font-medium line-clamp-1">{a.creative.title}</div>}
                {a.creative.body && <div className="text-slate-400 line-clamp-3 mt-0.5 whitespace-pre-line">{a.creative.body}</div>}
                <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                  {a.creative.cta && <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-200">Кнопка: {CTA[a.creative.cta] || a.creative.cta}</span>}
                  {a.creative.content2 && <span className="text-slate-500">креатив №{a.creative.content2.number} з контент-платформи</span>}
                </div>
              </div>
            )}
            <div className="grid grid-cols-3 gap-x-2 text-[11px] text-slate-400 mt-auto">
              <div>Витрачено<div className="text-sm text-slate-100">{fmt.money(a.spend)}</div></div>
              <div>Переходи<div className="text-sm text-slate-100">{fmt.int(a.linkClicks)}{a.cpc ? <span className="text-[11px] text-slate-400"> · {Math.round(a.cpc)} грн</span> : null}</div></div>
              <div>Продаж<div className="text-sm" style={{ color: COLOR[a.verdict] }}>{a.sales ? `${a.sales} · ${fmt.money(a.saleCost)}` : '0'}</div>{a.upsellCount > 0 && <div className="text-[11px] text-violet-300">далі: {a.upsellCount} · {fmt.money(a.upsellRevenue)}</div>}</div>
            </div>
            <div className="text-[11px] leading-snug border-t border-slate-800 pt-2">
              <div className="line-clamp-2" title={a.audience?.text}><span className="text-slate-500">Кому: </span><span className="text-slate-300">{a.audience?.text || 'немає даних'}</span></div>
              <div className="line-clamp-2 mt-0.5" title={a.placements?.text}><span className="text-slate-500">Де: </span><span className="text-slate-300">{a.placements?.text || 'немає даних'}</span></div>
            </div>
            <div className="text-[11px] text-slate-500">{STATUS[a.effectiveStatus] || a.effectiveStatus || '—'}</div>
            {a.note && <div className="nodrag nopan" style={{ pointerEvents: 'all' }}><CreativeNote noteKey={a.note.key} text={a.note.text} compact /></div>}
            {data.onEdit && (
              <div className="flex gap-2">
                <button type="button" style={{ pointerEvents: 'all' }} className="nodrag nopan btn-primary !py-1.5 flex-1" onClick={(e) => { e.stopPropagation(); data.onEdit(a); }}>Внести правки</button>
                <button type="button" style={{ pointerEvents: 'all' }} className="nodrag nopan btn-ghost !py-1.5" onClick={(e) => { e.stopPropagation(); data.onToggle(a); }}>{a.effectiveStatus === 'ACTIVE' ? 'Вимкнути' : 'Увімкнути'}</button>
              </div>
            )}
          </div>
        </>
      )}
      <Handle type="target" position={Position.Left} style={hidden} />
      <Handle type="source" position={Position.Right} style={hidden} />
    </div>
  );
}

function CampaignNode({ data }) {
  const c = data.campaign;
  return (
    <div className="h-full w-full rounded-2xl border border-dashed border-slate-600 bg-slate-900/30">
      <div className="px-5 pt-3 cursor-pointer" title="Клік — показати шлях лише для цієї кампанії">
        <div className="text-xl font-medium truncate">{c.name}</div>
        <div className="text-sm text-slate-400 truncate">витрачено {fmt.money(c.spend)} · продажів {c.sales} · ціна продажу <span style={{ color: COLOR[c.verdict] }}>{fmt.money(c.saleCost)}</span></div>
      </div>
    </div>
  );
}

function SetLabel({ data }) {
  const about = [data.audience, data.placements].filter(Boolean).join(' | ');
  return (
    <div className="h-full w-full text-xs text-slate-400 leading-tight rounded" style={{ pointerEvents: 'all' }} {...dropProps(data.onAddToSet && ((c) => data.onAddToSet(data.setId, c)))}>
      <div className="truncate">Група: <span className="text-slate-200">{data.name}</span>{data.dailyBudget ? ` · ${data.dailyBudget} на день` : ''}{data.learning ? ' · навчається' : ''}</div>
      {about && <div className="truncate text-[10px]" title={about}>{about}</div>}
    </div>
  );
}

// Посилання з параметрами, за якими реклама веде на цей сайт: видно аватар (av), версію (v), біль (pain) і мітки реклами.
function LinkRow({ l }) {
  let params = []; try { params = [...new URL(l.url).searchParams.entries()]; } catch { /* не посилання */ }
  const main = params.filter(([k]) => ['av', 'v', 'pain'].includes(k)); const rest = params.length - main.length;
  const color = personColor(l.avatar);
  return (
    <div className="flex items-center gap-2 text-sm" title={l.url}>
      {l.avatar && <span className="shrink-0 font-semibold" style={{ color }}>{l.avatar}</span>}
      {main.length ? main.map(([k, v]) => <span key={k} className={clsx('shrink-0 rounded px-1.5 py-0.5', k === 'av' ? 'bg-violet-500/20 text-violet-200' : k === 'v' ? 'bg-amber-500/20 text-amber-200' : 'bg-slate-700 text-slate-200')}>{k}={v}</span>) : <span className="shrink-0 text-slate-500">без av і v</span>}
      {rest > 0 && <span className="shrink-0 text-slate-500">+{rest} міток</span>}
      <span className="min-w-0 flex-1 truncate text-slate-500">{l.url}</span>
      <button type="button" style={{ pointerEvents: 'all' }} className="nodrag nopan shrink-0 rounded border border-slate-600 px-2 text-slate-300 hover:bg-slate-800" onClick={(e) => { e.stopPropagation(); navigator.clipboard?.writeText(l.url); }}>копіювати</button>
    </div>
  );
}

function ElementNode({ data }) {
  const e = data.element;
  return (
    <div className="h-full w-full rounded-2xl border border-slate-700 bg-slate-900/40">
      <Handle type="target" position={Position.Left} style={hidden} />
      <Handle type="source" position={Position.Right} style={hidden} />
      <div className="px-5 pt-4"><span className="text-base text-brand-light mr-3">{TYPE[e.type] || e.type}</span><span className="text-2xl font-medium">{e.name}</span>{e.domain && <span className="text-base text-slate-500 ml-3">{e.domain}</span>}</div>
      {data.links?.length > 0 && <div className="px-5 pt-2 flex flex-col gap-1.5">{data.links.map((l) => <LinkRow key={`${l.avatar}|${l.url}`} l={l} />)}</div>}
    </div>
  );
}

function StepNode({ data }) {
  const s = data.step;
  return (
    <div className={clsx('h-full w-full rounded-2xl border-2 px-5 py-4 flex flex-col', s.isSale ? 'border-emerald-600 bg-emerald-950/50' : data.side ? 'border-dashed border-slate-700 bg-slate-900/60' : 'border-slate-600 bg-slate-900')}>
      <Handle type="target" position={Position.Left} style={hidden} />
      <div className="text-lg text-slate-300 truncate">{s.title}</div>
      <div className="text-5xl font-medium leading-tight mt-1">{data.people === null || data.people === undefined ? '—' : fmt.int(data.people)}{data.people !== null && data.people !== undefined && <span className="text-base text-slate-400 font-normal"> людей</span>}</div>
      <div className="text-base text-slate-400 mt-auto">
        {data.people === null || data.people === undefined ? (data.side ? 'бічний вихід · ще нема даних' : 'ще нема даних') : data.side ? (data.fromFirst !== null ? <>бічний вихід · {data.fromFirst}% від входу</> : 'бічний вихід') : data.fromPrev !== null ? <>{data.fromPrev}% від попереднього</> : 'вхід'}
        {s.isSale && data.amount ? <> · {fmt.money(data.amount)}</> : null}
      </div>
      <Handle type="source" position={Position.Right} style={hidden} />
    </div>
  );
}

function GhostNode({ data }) {
  let head; let text;
  if (data.unknown) { head = `${fmt.int(data.unknown)} людей`; text = 'Джерело невідоме: прийшли без номера оголошення'; }
  else if (data.nopath) { head = 'Шлях не визначено'; text = `${data.nopath} оголошень ведуть туди, звідки ще нема даних`; }
  else { head = String(data.ref).replace(/^flows:/, 'Бот: ').replace(/^calendar:/, 'Календар: ').replace(/^site:/, 'Сайт: '); text = 'Ще не підключено — кроки далі не видно'; }
  return (
    <div className="h-full w-full rounded-2xl border-2 border-dashed border-slate-600 bg-slate-900/60 px-5 py-4">
      <Handle type="target" position={Position.Left} style={hidden} />
      <div className="text-xl font-medium truncate">{head}</div>
      <div className="text-base text-slate-400 leading-snug mt-2">{text}</div>
      <Handle type="source" position={Position.Right} style={hidden} />
    </div>
  );
}

function SaleNode({ data }) {
  const tone = data.cost && data.target ? (data.cost <= data.target ? COLOR.good : data.cost <= data.target * 1.5 ? COLOR.pricey : COLOR.bad) : '#e2e8f0';
  return (
    <div className="h-full w-full rounded-3xl border-2 border-emerald-600 bg-emerald-950/60 p-6 flex flex-col">
      <Handle type="target" position={Position.Left} style={hidden} />
      <div className="text-xl text-emerald-200">Продаж</div>
      <div className="text-6xl font-medium leading-tight">{data.people === null || data.people === undefined ? '—' : fmt.int(data.people)}</div>
      <div className="text-lg text-slate-300">на {fmt.money(data.amount)}</div>
      <div className="mt-auto text-base text-slate-400">ціна продажу</div>
      <div className="text-4xl font-medium" style={{ color: tone }}>{fmt.money(data.cost)}</div>
      <div className="text-base text-slate-400">{data.target ? `ціль ${fmt.money(data.target)}` : 'ціль не задано'}</div>
    </div>
  );
}

const STATUS_NAME = { draft: 'чернетка', test: 'тест', works: 'працює', scale: 'масштабуємо', fails: 'не працює' };

/** Кнопка на самій карті: відкриває редактор зв'язки поверх сторінки. */
function EditBundle({ id, label }) {
  const open = useContext(EditBundleContext);
  return <button type="button" style={{ pointerEvents: 'all' }} className="nodrag nopan text-brand-light hover:underline" onClick={(e) => { e.stopPropagation(); open(id); }}>{label}</button>;
}

// Людина, для якої зв'язка: чоловічок із ім'ям зліва від креативів. Колір свій для кожного імені.
function PersonNode({ data }) {
  const color = personColor(data.name);
  return (
    <div className="relative h-full w-full rounded-2xl border bg-slate-900/80 flex flex-col items-center justify-center gap-1 px-3 pt-6 text-center" style={{ borderColor: color }}>
      <AvatarInfo avatar={data.avatar} />
      <div className="flex items-center gap-2">
        <PersonFigure person={data.person || { name: data.name, occupation: data.role }} width={44} height={66} />
        <span className="text-lg font-semibold text-slate-100 leading-tight text-left">{data.name}</span>
      </div>
      {data.role && <span className="text-xs text-slate-400 leading-snug line-clamp-2">{data.role}</span>}
      <span className="text-sm text-slate-300 mt-1">{data.hasAds ? <>Витрачено на нього: <b className="text-slate-50">{fmt.money(data.spend)}</b></> : 'Реклами ще нема'}</span>
      <Handle type="source" position={Position.Right} style={hidden} />
    </div>
  );
}

function LaneNode({ id, data }) {
  const { lane, target, metaConnected } = data; const b = lane.bundle; const m = lane.metrics;
  return (
    <div className="h-full w-full rounded-2xl border border-slate-700 bg-slate-900/70 px-5 py-3 flex items-center gap-4">
      <div className="min-w-0 flex-1 flex flex-col justify-center gap-1">
      <div className="flex items-center gap-3">
        {b.code && <span className="text-sm px-2 py-0.5 rounded bg-slate-800 text-slate-200">[{b.code}]</span>}
        <span className="text-2xl font-medium">{b.name}</span>
        <span className="text-sm px-2 py-0.5 rounded bg-brand/20 text-brand-light">{STATUS_NAME[b.status] || b.status}</span>
      </div>
      <div className="text-base text-slate-400 truncate">{b.hypothesis || b.promise || ''}</div>
      <div className="flex items-center gap-4 text-sm text-slate-400">
        {b.audience && <span>Аудиторія: <span className="text-slate-200">{b.audience.name}</span></span>}
        {m.hasAds
          ? <span className="text-base px-3 py-1 rounded-lg bg-slate-800 text-slate-100">Витрачено на воронку: <b className="text-lg">{fmt.money(m.spend)}</b> · продажів: <b className="text-lg">{m.sales}</b></span>
          : <span>{metaConnected ? 'Оголошень зв\'язки ще нема' : 'Цифри реклами зʼявляться після підключення кабінету'}</span>}
        <Link to={'/creatives?bundle=' + b.id} className="text-brand-light hover:underline ml-auto">Замовити креативи</Link>
        <EditBundle id={b.id} label="Редагувати зв'язку" />
      </div>
      </div>
      <JumpButton id={id} />
    </div>
  );
}

function PlannedNode({ data }) {
  const c = data.c; const img = c.mediaUrl;
  return (
    <div className="h-full w-full rounded-xl overflow-hidden bg-slate-900 border-2 border-dashed border-slate-600 flex flex-col">
      <div className="h-[300px] bg-slate-950 flex items-center justify-center shrink-0">
        {img && c.mediaType === 'image' ? <img src={thumb(img, 640)} alt="" loading="lazy" referrerPolicy="no-referrer" draggable={false} className="max-h-full max-w-full object-contain" /> : img && c.mediaType === 'video' ? <video src={img} muted playsInline preload="metadata" className="max-h-full max-w-full object-contain" /> : <div className="px-6 text-center text-sm text-slate-400">{c.mediaType === 'video' ? 'Відео' : 'Зображення ще створюється'}</div>}
      </div>
      <div className="p-3 flex-1 min-h-0">
        <div className="flex items-center gap-2"><span className="text-[11px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">№{c.number}</span><span className="text-[11px] text-slate-500">не запущено в рекламі</span></div>
        <div className="text-sm font-medium leading-snug mt-1 line-clamp-2">{c.hook || c.topic || 'Без заголовка'}</div>
      </div>
      <Handle type="target" position={Position.Left} style={hidden} />
      <Handle type="source" position={Position.Right} style={hidden} />
    </div>
  );
}

function AddCreativeNode({ data }) {
  return (
    <div className="h-full w-full rounded-xl border-2 border-dashed border-slate-600 bg-slate-900/40 p-5 flex flex-col items-center justify-center text-center gap-3">
      <Handle type="target" position={Position.Left} style={hidden} />
      <Handle type="source" position={Position.Right} style={hidden} />
      <div className="text-lg text-slate-300">Креативи ще не додано</div>
      <div className="text-sm text-slate-500">{data.content ? 'Оберіть готові з контент-платформи у зв\'язці або замовте нові.' : 'Підключіть контент-платформу, щоб підбирати креативи.'}</div>
      <div className="flex gap-3 text-sm"><Link className="text-brand-light hover:underline" to={'/creatives?bundle=' + data.bundleId}>Замовити</Link><EditBundle id={data.bundleId} label="Підібрати" /></div>
    </div>
  );
}

function NoteNode({ data }) {
  return (
    <div className="h-full w-full rounded-2xl border-2 border-dashed border-slate-600 bg-slate-900/40 px-5 py-4 flex flex-col justify-center">
      <Handle type="target" position={Position.Left} style={hidden} />
      <Handle type="source" position={Position.Right} style={hidden} />
      <div className="text-sm text-slate-500 mb-1">Крок без підключених даних</div>
      <div className="text-lg text-slate-200">{data.note || 'Без опису'}</div>
    </div>
  );
}

const nodeTypes = { hint: HintNode, ad: withJump(AdNode), campaign: CampaignNode, setLabel: SetLabel, element: withJump(ElementNode), step: withJump(StepNode), ghost: GhostNode, sale: withJump(SaleNode), lane: LaneNode, planned: PlannedNode, addCreative: withJump(AddCreativeNode), note: NoteNode, person: withJump(PersonNode) };

/** Приймає перетягнутий із полиці креатив. */
const dropProps = (onDrop) => (onDrop ? {
  onDragOver: (e) => { if (e.dataTransfer.types.includes(DRAG)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } },
  onDrop: (e) => { const raw = e.dataTransfer.getData(DRAG); if (!raw) return; e.preventDefault(); e.stopPropagation(); onDrop(JSON.parse(raw)); },
} : {});

/** «Аналізувати», вікно правок, полиця креативів і список змін — спільні для карти й таблиць під нею. */
export function useMapTools(query, reload) {
  const canApprove = useAuthStore((s) => s.can('approve'));
  const [advice, setAdvice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [edit, setEdit] = useState(null); // { ad, preset }
  const { changes, setChanges } = useChanges();
  const [shelf, setShelf] = useState(null);
  const loadShelf = useCallback(() => api.library().then(setShelf).catch((e) => setShelf({ items: [], adSets: [], error: e.message })), []);
  useEffect(() => { loadShelf(); }, [loadShelf]);
  // Та сама дія над тим самим обʼєктом замінює попередню, а не дублюється (нові оголошення — кожне окремо).
  const queue = useCallback((input, label, extra = {}) => {
    const key = [input.kind, input.adId || input.adSetId, input.kind === 'add_ad' ? input.creativeId : ''].join(':') + `:${JSON.stringify(input)}`;
    const slot = [input.kind.replace(/^(pause|resume)_ad$/, 'state'), input.adId || input.adSetId, input.kind === 'add_ad' ? input.creativeId : ''].join(':');
    setChanges((l) => [...l.filter((c) => c.slot !== slot), { key, slot, input, label, ...extra }]);
  }, [setChanges]);
  const key = JSON.stringify(query);
  useEffect(() => { setAdvice(null); setError(''); }, [key]);
  const analyze = async () => {
    setBusy(true); setError('');
    try { setAdvice(await api.analyze(query)); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const onEdit = useCallback((ad, action) => setEdit({ ad, preset: action && action.kind !== 'edit' ? action : null }), []);
  const onReplace = useCallback((ad, c) => queue({ kind: 'replace_creative', adId: ad.id, creativeId: c.id }, `Замінити креатив «${ad.name}» на №${c.number} «${c.headline}»`), [queue]);
  const onAddToSet = useCallback((set, c) => queue({ kind: 'add_ad', adSetId: set.id, creativeId: c.id }, `Нове оголошення в групі «${set.name}»: №${c.number} «${c.headline}»`, { needsLink: !set.hasLink }), [queue]);
  const onToggle = useCallback((ad) => { const on = ad.effectiveStatus === 'ACTIVE'; queue({ kind: on ? 'pause_ad' : 'resume_ad', adId: ad.id }, `${on ? 'Вимкнути' : 'Увімкнути'} «${ad.name}»`); }, [queue]);
  const handlers = useMemo(() => (canApprove ? { onEdit, onReplace, onToggle, onAddToSet: (setId, c) => { const set = shelf?.adSets.find((s) => s.id === setId); if (set) onAddToSet(set, c); } } : {}), [canApprove, onEdit, onReplace, onToggle, onAddToSet, shelf]);
  const count = advice ? [...Object.values(advice.ads), ...Object.values(advice.elements), advice.general].reduce((n, l) => n + l.length, 0) : 0;
  const button = <button className="btn-primary !py-1.5" disabled={busy} onClick={analyze}>{busy ? 'Аналізую…' : advice ? 'Аналізувати ще раз' : 'Аналізувати'}</button>;
  const summary = (error || advice) && (
    <div className="space-y-2">
      {error && <div className="text-sm text-red-300">{error}</div>}
      {advice && <div className="flex flex-wrap items-center gap-3 text-sm text-slate-300"><span>{count ? `Підказок: ${count}. Вони стоять під блоками на карті.` : 'Підказок немає: за цими цифрами все гаразд або даних ще замало.'}</span><button className="btn-ghost !py-1 !px-2 text-xs" onClick={() => setAdvice(null)}>Сховати</button></div>}
      {advice?.warnings.map((w) => <div key={w} className="text-sm text-amber-200">{w}</div>)}
      {advice?.general.length > 0 && <div className="max-w-[640px]"><HintList hints={advice.general} /></div>}
    </div>
  );
  const modal = edit && <EditAdModal ad={edit.ad} preset={edit.preset} onClose={() => setEdit(null)} onQueue={queue} />;
  const bar = <ChangesBar changes={changes} onRemove={(k) => setChanges((l) => l.filter((c) => c.key !== k))} onClear={() => setChanges([])} onApplied={() => { reload(); loadShelf(); }} />;
  const shelfPanel = <CreativeShelf data={shelf} onAdd={canApprove ? (c, set) => onAddToSet(set, c) : undefined} />;
  return { advice, handlers, button, summary, modal, bar, shelfPanel };
}

/**
 * Старт читається зліва направо: перша воронка стоїть від лівого краю на всю ширину.
 * Дрібніше 0.45 тексту вже не видно, тоді решту людина дотягує мишкою.
 */
function openReadable(flow, nodes, box) {
  const top = nodes.filter((n) => !n.parentId);
  if (!top.length || !box) return;
  const first = top[0].id.split(':')[0];
  const mine = top.filter((n) => n.id.startsWith(`${first}:`));
  const right = Math.max(...mine.map((n) => n.position.x + (n.style?.width || 300)));
  const left = Math.min(0, ...mine.map((n) => n.position.x));
  const zoom = Math.min(0.8, Math.max(0.45, (box.clientWidth - 48) / (right - left)));
  flow.setViewport({ x: 24 - left * zoom, y: 16, zoom });
}

function Spinner({ text, big = false }) {
  return (
    <div role="status" aria-live="polite" className={`flex items-center justify-center gap-3 text-slate-400 ${big ? 'h-64' : ''}`}>
      <span aria-hidden="true" className={`inline-block rounded-full border-2 border-slate-600 border-t-brand animate-spin ${big ? 'w-8 h-8' : 'w-4 h-4'}`} />
      <span className="text-sm">{text}</span>
    </div>
  );
}

export default function FunnelMap({ query, who, version, tools, bundleId, search = '', side, onEditBundle, onJump, controls, actions }) {
  const isLight = typeof document !== 'undefined' && document.documentElement.classList.contains('light');
  const [wheelZoom, setWheelZoom] = useState(() => { try { return localStorage.getItem('ads-wheel') === 'zoom'; } catch (e) { return false; } });
  const toggleWheel = () => setWheelZoom((v) => { try { localStorage.setItem('ads-wheel', v ? 'scroll' : 'zoom'); } catch (e) { /* без збереження */ } return !v; });
  const box = useRef(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const key = JSON.stringify(query);
  useEffect(() => { setError(''); setLoading(true); api.plan(JSON.parse(key)).then(setData).catch((e) => setError(e.message)).finally(() => setLoading(false)); }, [key, version]);
  // Вибраний під картою аватар звужує й карту до його зв'язок.
  const shown = useMemo(() => (data && (who || search.trim()) ? { ...data, lanes: data.lanes.filter((l) => (!who || l.bundle.audience?.id === who) && matchLane(l, search)) } : data), [data, who, search]);
  const { nodes, edges } = useMemo(() => (shown ? buildPlanMap(shown, tools.advice, tools.handlers) : { nodes: [], edges: [] }), [shown, tools.advice, tools.handlers]);
  if (error) return <div className="card p-6 text-red-300 text-sm">{error}</div>;
  if (!shown) return <div className="card"><Spinner big text="Завантажуємо карту…" /></div>;
  return (
    <EditBundleContext.Provider value={onEditBundle}>
      <JumpContext.Provider value={onJump || (() => jumpTo('under-map'))}>
      <section aria-label="Карта воронок" className="relative flex flex-col gap-2" style={{ height: 'calc(100vh - 100px)', minHeight: 560 }}>
        {loading && <div className="absolute right-3 top-3 z-20 rounded-full bg-slate-900/90 ring-1 ring-slate-700 px-3 py-1.5"><Spinner text="Оновлюємо карту…" /></div>}
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-lg font-semibold mr-1">Карта</h1>
          {controls}
          <span className="ml-auto flex flex-wrap items-center gap-2">
            {!shown.metaConnected && <Link to="/connections" className="text-xs text-amber-200 hover:underline">Кабінет не підключено</Link>}
            {actions}
            {tools.button}
            <button type="button" className="btn-ghost !py-1 text-xs" aria-pressed={wheelZoom} title={wheelZoom ? 'Колесо мишки зумить карту. Натисніть, щоб колесо гортало карту' : 'Колесо мишки гортає карту. Натисніть, щоб колесо зумило'} onClick={toggleWheel}>{wheelZoom ? '🔍 Колесо: зум' : '↕ Колесо: гортання'}</button>
          </span>
        </div>
        {tools.summary}
        {tools.bar}
        {tools.modal}
        <div className="flex gap-3 flex-1 min-h-0">
          {side}
          {tools.shelfPanel}
          {shown.lanes.length === 0 ? (
            <div className="card p-8 text-center flex-1 text-slate-400 text-sm">{who ? 'У цього аватара ще нема зв\'язок.' : 'Воронок ще нема. Натисніть «Нова зв\'язка»: аудиторія, обіцянка і шлях.'}</div>
          ) : (
            <div ref={box} className="relative flex-1 rounded-xl overflow-hidden border border-slate-800">
              <ReactFlow key={`${bundleId || who || 'all'}:${search}:${tools.advice ? 'hints' : 'plain'}`} nodes={nodes} edges={edges} nodeTypes={nodeTypes} colorMode={isLight ? 'light' : 'dark'} onInit={(flow) => openReadable(flow, nodes, box.current)} minZoom={0.03} maxZoom={2} panOnScroll={!wheelZoom} zoomOnScroll={wheelZoom} nodesDraggable={false} nodesConnectable={false} elementsSelectable={false} proOptions={{ hideAttribution: true }}>
                <Background variant="dots" gap={24} size={1.6} color={isLight ? '#cbd5e1' : '#1e293b'} />
                <Controls showInteractive={false} />
                <MiniMap pannable zoomable nodeColor={(n) => (n.type === 'sale' ? '#34d399' : n.type === 'lane' ? '#8b5cf6' : isLight ? '#cbd5e1' : '#334155')} maskColor={isLight ? 'rgba(241,245,249,.7)' : 'rgba(2,6,23,.7)'} />
              </ReactFlow>
            </div>
          )}
        </div>
        <button type="button" className="self-center text-xs text-brand-light hover:underline" onClick={() => jumpTo('under-map')}>Далі: зв'язки, кроки та коментарі ↓</button>
      </section>
      </JumpContext.Provider>
    </EditBundleContext.Provider>
  );
}
