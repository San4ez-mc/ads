// Відкриває посилання на зв'язку (/b/<токен>): перевіряє його на сервері, перемикає проєкт і веде на карту до цієї зв'язки.
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { useAuthStore } from '../stores/authStore';

export default function ShareOpenPage() {
  const { token } = useParams();
  const nav = useNavigate();
  const [error, setError] = useState('');
  useEffect(() => {
    api.resolveShare(token).then((d) => {
      useAuthStore.getState().setProject(d.projectId);
      window.dispatchEvent(new Event('project-changed'));
      nav(`/?bundle=${encodeURIComponent(d.bundleId)}`, { replace: true });
    }).catch((e) => setError(e.message));
  }, [token, nav]);
  return <div className="card p-6 text-sm text-slate-300">{error ? `Не вдалося відкрити посилання: ${error}` : 'Відкриваю зв\'язку…'}</div>;
}
