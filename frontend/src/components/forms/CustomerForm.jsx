import { useState } from 'react';
import { api } from '../../services/api.js';
import Field from '../Field.jsx';
import FormFooter from '../FormFooter.jsx';

export default function CustomerForm({ item, onSaved, onClose }) {
  const [form, setForm] = useState({ name: item?.name ?? '', phone: item?.phone ?? '', email: item?.email ?? '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [existing, setExisting] = useState(null); // another customer with this phone number
  const set = (key) => (e) => {
    setForm({ ...form, [key]: e.target.value });
    if (key === 'phone') setExisting(null);
  };

  async function save(e, allowSamePhone = false) {
    e.preventDefault();
    setError('');
    const body = { name: form.name.trim(), phone: form.phone.trim(), email: form.email.trim() };
    if (allowSamePhone) body.allowSamePhone = true;
    if (!body.name) return setError('Enter the customer name.');
    setSaving(true);
    try {
      if (item) await api.update('customers', item.id, body);
      else await api.create('customers', body);
      onSaved();
    } catch (err) {
      if (err.code === 'PHONE_IN_USE') setExisting(err.data.customer);
      else setError(err.message);
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="modalform">
      <Field label="Full name *">
        <input required autoFocus value={form.name} onChange={set('name')} placeholder="Juan Dela Cruz" />
      </Field>
      <Field label="Phone number">
        <input value={form.phone} onChange={set('phone')} placeholder="09XX XXX XXXX" />
      </Field>
      <Field label="Email address">
        <input type="email" value={form.email} onChange={set('email')} placeholder="name@example.com" />
      </Field>
      {existing && (
        <div className="samephone" role="alert">
          <span>
            <b>{existing.name}</b> already has the phone number {existing.phone}. If they are different people (for
            example family sharing a phone), save anyway.
          </span>
          <div className="quickaddactions">
            <button type="button" className="secondary" onClick={(e) => save(e, true)} disabled={saving}>
              Save anyway
            </button>
          </div>
        </div>
      )}
      {error && (
        <p className="warning" role="alert">
          {error}
        </p>
      )}
      <FormFooter onClose={onClose} saving={saving} label={item ? 'Save changes' : 'Create customer'} />
    </form>
  );
}
