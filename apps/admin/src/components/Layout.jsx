import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import clsx from 'clsx';
import { useAuthStore } from '../stores/authStore';
import { api, fmt } from '../api/client';

const ThemeIcon = () => (
  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 3v18" /><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" /></svg>
);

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
  // Групи за частотою роботи (UX-правила: до 7 пунктів у групі): щоденне — у рядку, решта — у двох групах.
  const GROUPS = [
    { label: 'Щодня', paths: ['/', '/analytics', '/ads', '/creatives'], inline: true },
    { label: 'Каталог', paths: ['/products', '/links', '/sites', '/history'] },
    { label: 'Система', paths: ['/connections', '/report', '/journal', '/settings'] },
  ].map((g) => ({ ...g, items: g.paths.map((p) => items.find((n) => n.to === p)).filter(Boolean) })).filter((g) => g.items.length);
  const [openGroup, setOpenGroup] = useState('');
  const loc = useLocation();
  useEffect(() => { const again = () => useAuthStore.getState().fetchMe(); window.addEventListener('project-changed', again); return () => window.removeEventListener('project-changed', again); }, []);
  const project = currentProject();
  // Якщо дані реклами не оновлюються, про це видно на кожній сторінці: інакше старі витрати читаються як теперішні.
  const [stale, setStale] = useState(null);
  useEffect(() => { api.overview().then((d) => setStale(d.connections.find((c) => c.channel === 'meta' && (c.viaConnector ? c.status !== 'ok' || Date.now() - new Date(c.lastSyncAt).getTime() > 36 * 3600000 : c.paused || c.status !== 'ok')) || null)).catch(() => {}); }, [currentProjectId]);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => { setOpenGroup(''); setMenuOpen(false); }, [loc.pathname]);
  useEffect(() => { const esc = (e) => { if (e.key === 'Escape') { setOpenGroup(''); setMenuOpen(false); } }; window.addEventListener('keydown', esc); return () => window.removeEventListener('keydown', esc); }, []);
  const toggleTheme = () => { const on = document.documentElement.classList.toggle('light'); try { localStorage.setItem('ads-theme', on ? 'light' : 'dark'); } catch (e) { /* без збереження */ } };
  const tab = (isActive) => clsx('px-3 py-1.5 rounded-lg text-sm whitespace-nowrap transition-colors font-medium', isActive ? 'nav-active' : 'text-slate-300 hover:text-slate-50 hover:bg-slate-800');
  const projectSelect = (
    <select aria-label="Проєкт" className="inp !w-auto max-w-[170px] !rounded-full !py-1 !pl-3 !pr-7 font-medium cursor-pointer" value={currentProjectId || ''} onChange={(e) => { if (e.target.value === 'new') { setCreating(true); return; } setProject(e.target.value); window.location.reload(); }}>
      {projects.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
      {role === 'superadmin' && <option value="new">+ Новий проєкт…</option>}
    </select>
  );
  return (
    <div className="min-h-screen flex flex-col">
      <header className="app-header sticky top-0 z-30">
        <div className="max-w-[1500px] mx-auto px-3 sm:px-4 h-12 flex items-center gap-3">
          <div className="flex items-center gap-2 whitespace-nowrap">
            <img src="/favicon.svg" alt="" className="w-7 h-7 rounded-lg" />
            <span className="font-semibold tracking-tight text-slate-50">FINEKO Ads</span>
          </div>
          {/* Ширший екран: щоденні вкладки в рядку, решта в двох групах. Нав без overflow, інакше випадне меню обрізається. */}
          <nav className="hidden lg:flex items-center gap-1" aria-label="Розділи">
            {GROUPS.map((g) => g.inline ? g.items.map((n) => <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => tab(isActive)}>{n.label}</NavLink>) : (
              <div key={g.label} className="relative">
                <button type="button" aria-haspopup="menu" aria-expanded={openGroup === g.label} onClick={() => setOpenGroup(openGroup === g.label ? '' : g.label)} className={tab(g.items.some((n) => loc.pathname.startsWith(n.to)))}>{g.label} <span aria-hidden="true">▾</span></button>
                {openGroup === g.label && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setOpenGroup('')} />
                    <div role="menu" className="absolute left-0 top-full mt-2 z-50 min-w-[200px] card p-2 shadow-xl">
                      {g.items.map((n) => <NavLink key={n.to} to={n.to} role="menuitem" className={({ isActive }) => clsx('block px-3 py-2 rounded-lg text-sm whitespace-nowrap', isActive ? 'nav-active' : 'text-slate-200 hover:bg-slate-800')}>{n.label}</NavLink>)}
                    </div>
                  </>
                )}
              </div>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {project?.dryRun && <span className="hidden sm:inline text-xs px-2 py-1 rounded-md bg-amber-900/40 text-amber-200 whitespace-nowrap" title="Дії лише записуються в журнал, у кабінеті нічого не змінюється">Режим «проба»</span>}
            {projectSelect}
            <span className="text-xs text-slate-400 hidden xl:inline">{user?.email}</span>
            <button type="button" className="btn-ghost !px-3 !py-1.5 text-xs hidden lg:inline-flex" aria-label="Змінити тему: світла чи темна" title="Світла / Темна" onClick={toggleTheme}><ThemeIcon />Світла / Темна</button>
            <button className="btn-ghost !px-2.5 !py-1.5 text-xs hidden lg:inline-flex" onClick={logout}>Вийти</button>
            <button type="button" className="btn-ghost !px-3 !py-1.5 lg:hidden min-w-[44px]" aria-label="Меню" aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)}><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">{menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}</svg></button>
          </div>
        </div>
      </header>
      {/* Телефон і вузький екран: усі розділи в одному списку, великі зони дотику. */}
      {menuOpen && (
        <div className="lg:hidden fixed inset-x-0 top-12 bottom-0 z-20 bg-slate-950 overflow-y-auto" role="dialog" aria-label="Меню розділів">
          <nav className="p-4 space-y-4" aria-label="Розділи">
            {GROUPS.map((g) => (
              <div key={g.label} className="space-y-1">
                <div className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-400">{g.label}</div>
                {g.items.map((n) => <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => clsx('flex items-center min-h-[48px] px-4 rounded-xl text-base font-medium', isActive ? 'nav-active' : 'text-slate-100 bg-slate-900 border border-slate-800')}>{n.label}</NavLink>)}
              </div>
            ))}
          </nav>
          <div className="p-3 pt-1 flex gap-2">
            <button type="button" className="btn-ghost flex-1 !py-3" onClick={toggleTheme}><ThemeIcon />Світла / Темна</button>
            <button type="button" className="btn-ghost flex-1 !py-3" onClick={logout}>Вийти</button>
          </div>
          {user?.email && <p className="px-4 pb-6 text-xs text-slate-400">{user.email}</p>}
        </div>
      )}
      {creating && <NewProject onClose={() => setCreating(false)} />}
      {stale && <div role="status" className="bg-amber-900/40 text-amber-100 text-sm text-center px-4 py-2">Дані реклами не оновлюються ({stale.viaConnector ? 'передача з конектора не приходила понад добу' : stale.paused ? 'звернення до Meta призупинені' : 'помилка підключення'}). Витрати й переходи — станом на {fmt.dt(stale.lastSyncAt)}.</div>}
      <main className="flex-1 max-w-[1500px] w-full mx-auto px-4 sm:px-6 py-6"><Outlet /></main>
    </div>
  );
}
