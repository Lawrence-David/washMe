import { Trash2 } from 'lucide-react';
import Badge from './Badge.jsx';
import Empty from './Empty.jsx';
import { peso } from '../utils/format.js';

// The order lists (Dashboard and Orders page). Clicking a row opens the order. The order code is
// also a button, so the keyboard can reach it. Only the owner gets an Actions column, for deleting.
export default function OrderTable({ orders, loading, isOwner, open, remove, emptyText }) {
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
          {orders.map((o) => (
            <tr
              key={o.id}
              className="clickrow"
              // The delete button does its own thing; anywhere else on the row opens the order
              onClick={(e) => !e.target.closest('button') && open('order', o)}
            >
              <td>
                <button type="button" className="rowlink" onClick={() => open('order', o)}>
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
                <Badge>{o.status}</Badge>
              </td>
              <td data-label="Payment">
                <Badge>{o.payment}</Badge>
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
                      onClick={() => remove('orders', o, `order ${o.code}`)}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </td>
              )}
            </tr>
          ))}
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
