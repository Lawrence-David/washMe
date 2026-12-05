import { Trash2 } from 'lucide-react';
import Badge from './Badge.jsx';
import Empty from './Empty.jsx';
import { peso } from '../utils/format.js';
import { statusChoices, paymentChoices, badgeClass } from '../constants/orderSteps.js';

// The order lists (Dashboard and Orders page). Clicking a row opens the order. The order code is
// also a button, so the keyboard can reach it. Only the owner gets an Actions column, for deleting.
// Status and Payment are dropdowns (only forward choices); changeOrder saves them, asking first
// for the ones that can't be taken back. `rowSave` is a change being saved, shown on its row
// straight away until the reloaded list has it.
export default function OrderTable({ orders, loading, isOwner, open, remove, changeOrder, rowSave, emptyText }) {
  const shown = (o) => (rowSave?.id === o.id && o.updatedAt === rowSave.from ? { ...o, ...rowSave.change } : o);
  const saving = (o) => rowSave?.id === o.id && !rowSave.done;

  return (
    <div className="tablewrap">
      <table>
        <thead>
          <tr>
            <th>Order ID</th>
            <th>Customer</th>
            <th>Service</th>
            <th>Amount</th>
            <th>Status</th>
            <th>Payment</th>
            {isOwner && (
              <th className="cellactions">
                <span className="visuallyhidden">Actions</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {orders.map((raw) => {
            const o = shown(raw);
            return (
              <tr
                key={o.id}
                className="clickrow"
                // Buttons and dropdowns do their own thing; anywhere else on the row opens the order
                onClick={(e) => !e.target.closest('button, select') && open('order', raw)}
              >
                <td>
                  <button type="button" className="rowlink" onClick={() => open('order', raw)}>
                    {o.code}
                  </button>
                  <small>{o.date}</small>
                </td>
                <td data-label="Customer">{o.customerName ?? 'Deleted customer'}</td>
                <td data-label="Service">
                  <span className="cellstack">
                    {o.serviceName ?? 'Deleted service'}
                    <small>
                      {o.weight} kg × {peso(o.price)}
                    </small>
                  </span>
                </td>
                <td data-label="Amount" className={'strong' + (o.payment === 'Refunded' ? ' refunded' : '')}>
                  {peso(o.weight * o.price)}
                </td>
                <td data-label="Status">
                  <CellSelect
                    value={o.status}
                    choices={statusChoices(o)}
                    disabled={saving(o)}
                    label={`Status of order ${o.code}`}
                    onChange={(status) => changeOrder(raw, { status })}
                  />
                </td>
                <td data-label="Payment">
                  <CellSelect
                    value={o.payment}
                    choices={paymentChoices(o)}
                    disabled={saving(o)}
                    label={`Payment of order ${o.code}`}
                    onChange={(payment) => changeOrder(raw, { payment })}
                  />
                </td>
                {isOwner && (
                  <td className="cellactions">
                    {/* Paid orders are kept for the records */}
                    {o.payment !== 'Paid' && (
                      <button
                        type="button"
                        className="iconbtn delete"
                        aria-label={`Delete order ${o.code}`}
                        title="Delete"
                        onClick={() => remove('orders', raw, `order ${o.code}`)}
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      {loading ? (
        <div className="empty">
          <span>Loading orders...</span>
        </div>
      ) : (
        orders.length === 0 && <Empty text={emptyText} />
      )}
    </div>
  );
}

// A badge-coloured dropdown. With nothing to choose (e.g. a completed order), it's a plain badge.
function CellSelect({ value, choices, disabled, label, onChange }) {
  if (!choices) return <Badge>{value}</Badge>;
  return (
    <select
      className={'cellselect ' + badgeClass(value)}
      // Controlled: if a confirm popup is cancelled, the dropdown stays on the saved value
      value={value}
      disabled={disabled}
      aria-label={label}
      onChange={(e) => e.target.value !== value && onChange(e.target.value)}
    >
      {choices.map((c) => (
        <option key={c.value} value={c.value} disabled={c.disabled}>
          {c.label}
        </option>
      ))}
    </select>
  );
}
