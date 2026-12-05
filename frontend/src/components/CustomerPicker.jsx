import { useId, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { api } from '../services/api.js';
import { useApi, useDebounced } from '../hooks/useApi.js';

const LIMIT = 20;
const looksLikePhone = (text) => /^[\d\s()+-]+$/.test(text) && text.replace(/\D/g, '').length >= 3;

// Customer dropdown with a search box. Customers are paged on the server, so only the
// first matches are loaded; typing narrows them down. A new customer can be added right
// here, so a walk-in doesn't mean leaving the order to visit the Customers page.
export default function CustomerPicker({ value, valueName, onChange, disabled }) {
  const labelId = useId();
  const [search, setSearch] = useState('');
  const [chosen, setChosen] = useState(value ? { id: value, name: valueName ?? 'Selected customer' } : null);
  const [adding, setAdding] = useState(false);
  const q = useDebounced(search.trim());
  const res = useApi(() => api.list('customers', { q, limit: LIMIT }), [q]);

  const found = res.data?.items ?? [];
  const keepChosen = chosen && chosen.id === value && !found.some((c) => c.id === value);
  const options = keepChosen ? [chosen, ...found] : found;
  const more = res.data && res.data.total > found.length;
  const noMatch = res.data && !found.length;

  let placeholder = 'Select customer';
  if (res.error) placeholder = 'Could not load customers';
  else if (!res.data) placeholder = 'Loading customers...';
  else if (noMatch) placeholder = q ? 'No customers match' : 'No customers yet';

  function pick(customer) {
    setChosen(customer);
    onChange(customer.id);
  }

  function added(customer) {
    pick(customer);
    setAdding(false);
    setSearch('');
  }

  return (
    <div className="field">
      <div className="fieldhead">
        <span id={labelId}>Customer *</span>
        {!disabled && !adding && (
          <button type="button" className="linkbtn" onClick={() => setAdding(true)}>
            <UserPlus size={14} /> New customer
          </button>
        )}
      </div>

      {adding ? (
        <QuickAddCustomer
          // Start from what was typed in the search box
          initial={
            looksLikePhone(search.trim()) ? { name: '', phone: search.trim() } : { name: search.trim(), phone: '' }
          }
          onAdded={added}
          onUseExisting={added}
          onCancel={() => setAdding(false)}
        />
      ) : (
        <>
          {!disabled && (
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, phone or email..."
              aria-label="Search customers"
            />
          )}
          <select
            required
            aria-labelledby={labelId}
            value={value}
            disabled={disabled}
            onChange={(e) => pick(options.find((c) => c.id === e.target.value) ?? { id: '', name: '' })}
          >
            <option value="">{placeholder}</option>
            {options.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.phone ? ` · ${c.phone}` : ''}
              </option>
            ))}
          </select>
          {more && !disabled && (
            <small className="hint">
              Showing {found.length} of {res.data.total}. Type to find others.
            </small>
          )}
          {noMatch && !disabled && (
            <button type="button" className="secondary addmatch" onClick={() => setAdding(true)}>
              <UserPlus size={15} /> {q ? `Add “${q}” as a new customer` : 'Add the first customer'}
            </button>
          )}
        </>
      )}
    </div>
  );
}

// Small "new customer" form inside the order form. It is not a <form> of its own (forms can't be
// nested), so Enter is handled here instead of submitting the order.
function QuickAddCustomer({ initial, onAdded, onUseExisting, onCancel }) {
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState('');
  const [existing, setExisting] = useState(null); // a customer who already has this phone number
  const [busy, setBusy] = useState(false);

  async function add(allowSamePhone = false) {
    const body = { name: draft.name.trim(), phone: draft.phone.trim() };
    if (!body.name) return setError('Enter the customer name.');
    setBusy(true);
    setError('');
    try {
      onAdded(await api.create('customers', allowSamePhone ? { ...body, allowSamePhone } : body));
    } catch (err) {
      if (err.code === 'PHONE_IN_USE') setExisting(err.data.customer);
      else setError(err.message);
      setBusy(false);
    }
  }

  const onEnter = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault(); // don't submit the order
      add();
    }
  };
  const set = (key) => (e) => {
    setDraft({ ...draft, [key]: e.target.value });
    setExisting(null);
  };

  return (
    <div className="quickadd" role="group" aria-label="New customer">
      <input
        autoFocus
        value={draft.name}
        onChange={set('name')}
        onKeyDown={onEnter}
        placeholder="Full name, e.g. Juan Dela Cruz"
        aria-label="New customer name"
        maxLength={100}
      />
      <input
        value={draft.phone}
        onChange={set('phone')}
        onKeyDown={onEnter}
        placeholder="Phone, e.g. 0917 123 4567"
        aria-label="New customer phone"
        inputMode="tel"
        maxLength={30}
      />
      {existing ? (
        <div className="samephone" role="alert">
          <span>
            <b>{existing.name}</b> already has the phone number {existing.phone}. Is this the same person?
          </span>
          <div className="quickaddactions">
            <button type="button" className="primary" onClick={() => onUseExisting(existing)}>
              Use {existing.name}
            </button>
            <button type="button" className="secondary" onClick={() => add(true)} disabled={busy}>
              No, add a new customer
            </button>
          </div>
        </div>
      ) : (
        <div className="quickaddactions">
          <button type="button" className="secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="primary" onClick={() => add()} disabled={busy}>
            {busy ? 'Adding...' : 'Add customer'}
          </button>
        </div>
      )}
      {error && (
        <p className="warning" role="alert">
          {error}
        </p>
      )}
      {!existing && <small className="hint">More details (email) can be added later on the Customers page.</small>}
    </div>
  );
}
