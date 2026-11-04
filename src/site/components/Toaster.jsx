import { useEffect, useState } from 'react';

const SHOW_FOR = 4500;

/* Plain status lines at the bottom of the page. The 3D desk reports load
   failures through `toast()` in ../actions.js. */
export default function Toaster() {
  const [toasts, setToasts] = useState([]);
  useEffect(() => {
    const timers = new Map();
    const onToast = (event) => {
      const { id, message } = event.detail;
      setToasts((list) => [...list.slice(-2), { id, message }]);
      timers.set(id, setTimeout(() => {
        timers.delete(id);
        setToasts((list) => list.filter((t) => t.id !== id));
      }, SHOW_FOR));
    };
    window.addEventListener('site:toast', onToast);
    return () => {
      window.removeEventListener('site:toast', onToast);
      timers.forEach(clearTimeout);
    };
  }, []);
  if (!toasts.length) return null;
  return (
    <div className="toaster" role="status" aria-live="polite" data-desk-skip="">
      {toasts.map((t) => <p key={t.id} className="toast">{t.message}</p>)}
    </div>
  );
}
