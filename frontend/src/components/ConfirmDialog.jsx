import { useState } from 'react';
import Modal from './Modal.jsx';

// "Are you sure?" dialog in the app's own style (replaces the browser's confirm()).
// onConfirm may be async; if it fails, the error is shown here and the dialog stays open.
// tone: 'danger' (red button) or 'primary'. choices: optional radio options that must be picked
// first ([{ value, label, hint }]); the picked value is passed to onConfirm.
export default function ConfirmDialog({
  title,
  message,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  tone = 'danger',
  choices,
  onConfirm,
  onClose,
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [choice, setChoice] = useState('');

  async function confirm() {
    setBusy(true);
    setError('');
    try {
      await onConfirm(choice || undefined);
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
        {choices && (
          <fieldset className="choice">
            <legend className="visuallyhidden">Choose one</legend>
            {choices.map((c) => (
              <label key={c.value} className={choice === c.value ? 'picked' : ''}>
                <input
                  type="radio"
                  name="confirmchoice"
                  checked={choice === c.value}
                  onChange={() => setChoice(c.value)}
                />
                <span>
                  <b>{c.label}</b>
                  {c.hint && <small>{c.hint}</small>}
                </span>
              </label>
            ))}
          </fieldset>
        )}
        {error && (
          <p className="warning" role="alert">
            {error}
          </p>
        )}
        <div className="modalfooter">
          <button type="button" className="secondary" onClick={onClose} disabled={busy}>
            {cancelLabel}
          </button>
          {/* autoFocus: Enter confirms, Escape cancels. With choices, one must be picked first. */}
          <button
            type="button"
            className={'primary' + (tone === 'danger' ? ' danger' : '')}
            onClick={confirm}
            disabled={busy || (choices && !choice)}
            autoFocus={!choices}
          >
            {busy ? 'Working...' : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
