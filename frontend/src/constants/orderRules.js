import { PAYMENTS } from './orderValues.js';

// Copy of the backend rules (backend/src/utils/orderRules.ts), used to show only valid
// choices. The backend still checks everything. Keep both files in sync:
// backend/test/orderRules.test.ts fails when they disagree.

export const FLOW = ['Pending', 'In Progress', 'Ready', 'Completed'];

export const isClosed = (status) => status === 'Completed' || status === 'Cancelled';

// Paid or closed orders can't change customer, service or weight
export const isLocked = (order) => order.payment !== 'Unpaid' || isClosed(order.status);

// Statuses an order that is currently `status` may move to (forward only, for everyone)
export function statusOptions(status) {
  if (isClosed(status)) return [status];
  return [...FLOW.slice(FLOW.indexOf(status)), 'Cancelled'];
}

// Payment values allowed next, given the current payment and the status being saved.
// Payment only moves forward: Unpaid -> Paid -> Refunded (a refund only when cancelling).
export function paymentOptions(payment, nextStatus) {
  const allowed = new Set([payment]);
  if (payment === 'Unpaid') allowed.add('Paid');
  if (payment === 'Paid' && nextStatus === 'Cancelled') allowed.add('Refunded');
  return PAYMENTS.filter((p) => allowed.has(p));
}

export function finalStateError({ status, payment }) {
  if (status === 'Completed' && payment !== 'Paid') return 'Mark the order as paid before completing it.';
  if (payment === 'Refunded' && status !== 'Cancelled') return 'A refunded order must stay cancelled.';
  return null;
}
