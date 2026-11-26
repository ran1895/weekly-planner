import { useEffect } from 'react';
import { usePlanner } from '../state/store';

export function Toast() {
  const toast = usePlanner((s) => s.toast);
  const clearToast = usePlanner((s) => s.clearToast);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(clearToast, 3600);
    return () => window.clearTimeout(timer);
  }, [toast, clearToast]);

  if (!toast) return null;

  return (
    <div className="toast" role="status" aria-live="polite" key={toast.id}>
      {toast.text}
    </div>
  );
}
