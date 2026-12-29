import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import clsx from 'clsx';
import { useAuthStore } from '../stores/authStore';
import { api, fmt } from '../api/client';

const NAV = [
  { to: '/', label: 'Карта', page: 'map', end: true },
  { to: '/analytics', label: 'Аналітика', page: 'map' },
  { to: '/products', label: 'Продукти', page: 'map' },
  { to: '/links', label: 'Посилання', page: 'map' },
  { to: '/creatives', label: 'Креативи', page: 'creatives' },
  { to: '/history', label: 'Журнал гіпотез', page: 'ads' },
  { to: '/sites', label: 'Сайти', page: 'ads' },
  { to: '/ads', label: 'Оголошення', page: 'ads' },
  { to: '/connections', label: 'Підключення', page: 'connections' },
  { to: '/report', label: 'Звіт', page: 'map' },
  { to: '/journal', label: 'Журнал', page: 'journal' },
  { to: '/settings', label: 'Налаштування', page: 'settings' },
];

// Окремий проєкт на кожен напрям (FINEKO, KIRO): свої аватари, зв'язки, гроші. Новий створює лише власник.
function NewProject({ onClose }) {
  const { setProject } = useAuthStore();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  async function save(e) {
    e.preventDefault();
    if (!name.trim()) { setError('Введіть назву'); return; }
    try { const p = await api.createProject({ name }); setProject(p.id); window.location.assign('/'); } catch (err) { setError(err.message); }
  }
  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-start justify-center p-4" onClick={onClose}>
      <form role="dialog" aria-modal="true" aria-label="Новий проєкт" noValidate onSubmit={save} className="card p-4 w-full max-w-sm mt-16 space-y-2" onClick={(e) => e.stopPropagation()}>
        <label className="lbl">Назва проєкту<input autoFocus className="inp mt-1" value={name} onChange={(e) => { setName(e.target.value); setError(''); }} placeholder="KIRO" /></label>
        <p className="text-xs text-slate-500">Почне з режимом «проба» і лімітом 10 доларів на день. Кнопка «Синхронізувати» на карті звʼяже його з контент-платформою.</p>
        {error && <div role="alert" className="text-sm text-red-300">{error}</div>}
        <div className="flex gap-2"><button className="btn-primary">Створити</button><button type="button" className="btn-ghost" onClick={onClose}>Скасувати</button></div>
      </form>
    </div>
  );
}

export default function Layout() {
  const role = useAuthStore((s) => s.role);
  const [creating, setCreating] = useState(false);
  const { user, projects, currentProjectId, setProject, logout, can, currentProject } = useAuthStore();
  const items = NAV.filter((n) => can(n.page));
  // Часті сторінки — у рядку, рідкі (підключення, журнал, налаштування…) — у меню «Ще»: без смуги прокрутки.
  const RARE = ['/sites', '/connections', '/report', '/journal', '/settings'];
  const main = items.filter((n) => !RARE.includes(n.to));
  const more = items.filter((n) => RARE.includes(n.to));
  const [moreOpen, setMoreOpen] = useState(false);
  const loc = useLocation();
  const moreActive = more.some((n) => loc.pathname.startsWith(n.to));
  useEffect(() => { const again = () => useAuthStore.getState().fetchMe(); window.addEventListener('project-changed', again); return () => window.removeEventListener('project-changed', again); }, []);
  const project = currentProject();
  // Якщо дані реклами не оновлюються, про це видно на кожній сторінці: інакше старі витрати читаються як теперішні.
  const [stale, setStale] = useState(null);
  useEffect(() => { api.overview().then((d) => setStale(d.connections.find((c) => c.channel === 'meta' && (c.viaConnector ? c.status !== 'ok' || Date.now() - new Date(c.lastSyncAt).getTime() > 36 * 3600000 : c.paused || c.status !== 'ok')) || null)).catch(() => {}); }, [currentProjectId]);
  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-slate-800 bg-slate-900/70 backdrop-blur sticky top-0 z-30">
        <div className="max-w-[1500px] mx-auto px-4 h-11 flex items-center gap-4">
          <div className="flex items-center gap-2 whitespace-nowrap">
            <img src="/favicon.svg" alt="" className="w-6 h-6 rounded-md" />
            <span className="font-semibold tracking-tight">FINEKO Ads</span>
          </div>
          <nav className="flex items-center gap-0.5 no-scrollbar">
            {main.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => clsx('px-3 py-1.5 rounded-lg text-sm whitespace-nowrap transition-colors font-medium', isActive ? 'bg-brand/15 text-brand-light shadow-[inset_0_-2px_0_0_#8b5cf6]' : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800')}>
                {n.label}
              </NavLink>
            ))}
            {more.length > 0 && (
              <div className="relative">
                <button type="button" aria-haspopup="menu" aria-expanded={moreOpen} onClick={() => setMoreOpen((v) => !v)} className={clsx('px-3 py-1.5 rounded-lg text-sm whitespace-nowrap transition-colors font-medium', moreActive ? 'bg-brand/15 text-brand-light shadow-[inset_0_-2px_0_0_#8b5cf6]' : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800')}>Ще ▾</button>
                {moreOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setMoreOpen(false)} />
                    <div role="menu" className="absolute left-0 top-full mt-1 z-50 min-w-[180px] card p-1 shadow-lg">
                      {more.map((n) => (
                        <NavLink key={n.to} to={n.to} role="menuitem" onClick={() => setMoreOpen(false)} className={({ isActive }) => clsx('block px-3 py-2 rounded-lg text-sm whitespace-nowrap', isActive ? 'bg-brand/15 text-brand-light' : 'text-slate-300 hover:bg-slate-800')}>{n.label}</NavLink>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            {project?.dryRun && <span className="text-xs px-2 py-1 rounded-md bg-amber-900/40 text-amber-200 whitespace-nowrap" title="Дії лише записуються в журнал, у кабінеті нічого не змінюється">Режим «проба»</span>}
            <select aria-label="Проєкт" className="inp !w-auto max-w-[200px] !rounded-full !py-1 !pl-3 !pr-7 font-medium cursor-pointer" value={currentProjectId || ''} onChange={(e) => { if (e.target.value === 'new') { setCreating(true); return; } setProject(e.target.value); window.location.reload(); }}>
              {projects.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              {role === 'superadmin' && <option value="new">+ Новий проєкт…</option>}
            </select>
            <span className="text-xs text-slate-500 hidden lg:inline">{user?.email}</span>
            <button type="button" className="btn-ghost !px-2.5 !py-1.5 text-xs" aria-label="Змінити тему: світла чи темна" title="Світла / темна тема" onClick={() => { const on = document.documentElement.classList.toggle('light'); try { localStorage.setItem('ads-theme', on ? 'light' : 'dark'); } catch (e) { /* без збереження */ } }}>◐</button>
            <button className="btn-ghost !px-2.5 !py-1.5 text-xs" onClick={logout}>Вийти</button>
          </div>
        </div>
      </header>
      {creating && <NewProject onClose={() => setCreating(false)} />}
      {stale && <div role="status" className="bg-amber-900/40 text-amber-100 text-sm text-center px-4 py-2">Дані реклами не оновлюються ({stale.viaConnector ? 'передача з конектора не приходила понад добу' : stale.paused ? 'звернення до Meta призупинені' : 'помилка підключення'}). Витрати й переходи — станом на {fmt.dt(stale.lastSyncAt)}.</div>}
      <main className="flex-1 max-w-[1500px] w-full mx-auto px-3 py-3"><Outlet /></main>
    </div>
  );
}
