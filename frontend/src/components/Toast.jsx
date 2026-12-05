import { useEffect } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';

// Short message in the corner ("Order saved") that hides itself after a few seconds.
// The region is always on the page so screen readers announce new messages.
export default function Toast({ toast, onDone }) {
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(onDone, toast.tone === 'error' ? 6000 : 3500);
    return () => clearTimeout(t);
  }, [toast, onDone]);

  return (
    <div className="toastregion" role="status" aria-live="polite">
      {toast && (
        <div className={'toast ' + (toast.tone ?? 'ok')} key={toast.id}>
          {toast.tone === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
          <span>{toast.text}</span>
          <button type="button" className="toastclose" onClick={onDone} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}
    </div>
  );
}
