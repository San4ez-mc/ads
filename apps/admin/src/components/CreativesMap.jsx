// Карта креативів: усі креативи контент-платформи за аудиторіями й болями.
import { thumb } from '../lib/thumb';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ReactFlow, Background, Controls, MiniMap, Handle, Position } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { api } from '../api/client';
import { buildCreativeMap } from '../lib/mapLayout';

const hidden = { opacity: 0, width: 1, height: 1, border: 0 };

function AudienceNode({ data }) {
  return (
    <div className="h-full w-full rounded-2xl border border-brand/50 bg-brand/10 px-5 py-3 flex flex-col justify-center">
      <Handle type="source" position={Position.Right} style={hidden} />
      <div className="text-xs uppercase tracking-wide text-brand-light mb-1">Аудиторія</div>
      <div className="text-2xl font-medium leading-tight">{data.name || 'Біль не визначено'}</div>
      <div className="text-sm text-slate-400 mt-1">{data.pains} {data.pains === 1 ? 'біль' : 'болі'} · {data.count} креативів</div>
    </div>
  );
}

function PainNode({ data }) {
  const p = data.pain;
  return (
    <div className="h-full w-full rounded-2xl border border-slate-700 bg-slate-900/80 px-5 py-3 flex flex-col justify-center">
      <Handle type="target" position={Position.Left} style={hidden} />
      <Handle type="source" position={Position.Right} style={hidden} />
      <div className="text-xs uppercase tracking-wide text-slate-500 mb-1">Біль</div>
      <div className="text-lg font-medium leading-snug">{p ? p.title : 'Біль у тексті не визначено'}</div>
      {p && p.planned
        ? <div className="text-sm text-slate-400 mt-1">Креативів ще нема · <Link className="text-brand-light hover:underline" to={'/creatives?note=' + encodeURIComponent(p.orderNote || '')}>Замовити</Link></div>
        : <div className="text-sm text-slate-400 mt-1">{data.count} креативів · у воронках: {data.inFunnels}</div>}
    </div>
  );
}

function CreativeCardNode({ data }) {
  const c = data.c;
  return (
    <div className="h-full w-full rounded-xl overflow-hidden bg-slate-900 border border-slate-700 flex flex-col">
      <Handle type="target" position={Position.Left} style={hidden} />
      <div className="h-[240px] bg-slate-950 flex items-center justify-center shrink-0">
        {c.mediaUrl && c.mediaType === 'image' ? <img src={thumb(c.mediaUrl, 640)} alt="" loading="lazy" referrerPolicy="no-referrer" draggable={false} className="max-h-full max-w-full object-contain" /> : c.mediaUrl && c.mediaType === 'video' ? <video src={c.mediaUrl} muted playsInline preload="metadata" className="max-h-full max-w-full object-contain" /> : <div className="px-4 text-center text-sm text-slate-400">{c.mediaType === 'video' ? 'Відео' : 'Зображення ще створюється'}</div>}
      </div>
      <div className="p-2 flex-1 min-h-0 overflow-hidden">
        <div className="flex items-center gap-1.5"><span className="text-[11px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">№{c.number}</span>{c.mediaType === 'video' && <span className="text-[11px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">відео</span>}</div>
        <div className="text-xs text-slate-300 leading-snug mt-1 line-clamp-2">{c.hook || c.text}</div>
        <div className="mt-1 flex flex-wrap gap-1">{c.bundles.length ? c.bundles.map((b) => <span key={b.id} className="text-[11px] px-1.5 py-0.5 rounded bg-brand/20 text-brand-light">{b.code ? `[${b.code}]` : b.name}</span>) : <span className="text-[11px] text-slate-500">ще не в воронці</span>}</div>
      </div>
    </div>
  );
}

const nodeTypes = { audience: AudienceNode, pain: PainNode, crCard: CreativeCardNode };

export default function CreativesMap() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.creativeMap().then(setData).catch((e) => setError(e.message)); }, []);
  const { nodes, edges } = useMemo(() => (data ? buildCreativeMap(data) : { nodes: [], edges: [] }), [data]);
  if (error) return <div className="card p-6 text-sm text-slate-300">{error} <Link to="/connections" className="text-brand-light hover:underline ml-2">До підключень</Link></div>;
  if (!data) return <div className="text-slate-500 text-sm">Завантаження…</div>;
  const focus = nodes.filter((n) => n.position.y < 1000).map((n) => ({ id: n.id })); // на старті видно перші блоки повністю
  return (
    <div className="flex flex-col gap-3" style={{ height: 'calc(100vh - 150px)' }}>
      <div className="text-sm text-slate-400">Усього креативів: {data.total} · уже в воронках: {data.inFunnels}. Зліва аудиторія, далі її біль, праворуч креативи цього болю. Додати креатив у воронку: «Карта» → «Підібрати креативи» у потрібній звʼязці.</div>
      {data.groups.length === 0 ? <div className="card p-8 text-center text-slate-400 text-sm">Креативів ще нема. Замовте перші на сторінці «Креативи».</div> : (
        <div className="relative flex-1 rounded-xl overflow-hidden border border-slate-800">
          <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} colorMode="dark" fitView fitViewOptions={{ padding: 0.05, nodes: focus.length ? focus : undefined }} minZoom={0.03} maxZoom={2} nodesDraggable={false} nodesConnectable={false} elementsSelectable={false} proOptions={{ hideAttribution: true }}>
            <Background gap={32} color="#1e293b" />
            <Controls showInteractive={false} />
            <MiniMap pannable zoomable nodeColor={(n) => (n.type === 'audience' ? '#8b5cf6' : n.type === 'pain' ? '#64748b' : '#334155')} maskColor="rgba(2,6,23,.7)" />
          </ReactFlow>
        </div>
      )}
    </div>
  );
}
