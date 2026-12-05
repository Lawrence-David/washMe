import { useId, useState } from 'react';
import { api } from '../services/api.js';
import { useApi, useDebounced } from '../hooks/useApi.js';

const LIMIT = 20;

// Customer dropdown with a search box. Customers are paged on the server, so only the
// first matches are loaded; typing narrows them down. The chosen customer stays selectable
// while searching for others.
export default function CustomerPicker({ value, valueName, onChange, disabled }) {
  const labelId = useId();
  const [search, setSearch] = useState('');
  const [chosenName, setChosenName] = useState(valueName ?? '');
  const q = useDebounced(search.trim());
  const res = useApi(() => api.list('customers', { q, limit: LIMIT }), [q]);

  const found = res.data?.items ?? [];
  const keepChosen = value && !found.some((c) => c.id === value);
  const options = keepChosen ? [{ id: value, name: chosenName || 'Selected customer' }, ...found] : found;
  const more = res.data && res.data.total > found.length;

  let placeholder = 'Select customer';
  if (res.error) placeholder = 'Could not load customers';
  else if (!res.data) placeholder = 'Loading customers...';
  else if (!found.length) placeholder = q ? 'No customers match' : 'No customers yet';

  return (
    <div className="field">
      <span id={labelId}>Customer *</span>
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
        onChange={(e) => {
          setChosenName(options.find((c) => c.id === e.target.value)?.name ?? '');
          onChange(e.target.value);
        }}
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
      {res.data && !res.data.total && !q && (
        <small className="warning">Add the customer on the Customers page first.</small>
      )}
    </div>
  );
}
