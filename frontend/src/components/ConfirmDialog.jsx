import { useState } from 'react';
import Modal from './Modal.jsx';

// "Are you sure?" dialog in the app's own style (replaces the browser's confirm()).
// onConfirm may be async; if it fails, the error is shown here and the dialog stays open.
export default function ConfirmDialog({ title, message, confirmLabel = 'Delete', onConfirm, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function confirm() {
    setBusy(true);
    setError('');
    try {
      await onConfirm();
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal title={title} onClose={busy ? () => {} : onClose}>
      <div className="modalform">
        <p className="confirmtext">{message}</p>
        {error && (
          <p className="warning" role="alert">
            {error}
          </p>
        )}
        <div className="modalfooter">
          <button type="button" className="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          {/* autoFocus: Enter confirms, Escape cancels */}
          <button type="button" className="primary danger" onClick={confirm} disabled={busy} autoFocus>
            {busy ? 'Working...' : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
