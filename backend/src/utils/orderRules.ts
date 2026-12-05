import type { Status, Payment } from '../models';

// The business rules for moving an order along. The frontend keeps a copy of these in
// frontend/src/constants/orderRules.js so it can show only valid choices. Keep both in sync.

// The normal path of an order. Steps may be skipped (e.g. a quick job going straight from
// Pending to Ready), but nobody, not even the owner, can move an order backwards.
export const FLOW: Status[] = ['Pending', 'In Progress', 'Ready', 'Completed'];

export const isClosed = (status: Status) => status === 'Completed' || status === 'Cancelled';

// Once money changed hands or the order is closed, what was ordered can't be edited
export const isLocked = (o: { status: Status; payment: Payment }) => o.payment !== 'Unpaid' || isClosed(o.status);

export function statusChangeError(from: Status, to: Status): string | null {
  if (from === to) return null;
  if (isClosed(from)) return 'Completed and cancelled orders are final.';
  if (to === 'Cancelled') return null;
  if (FLOW.indexOf(to) < FLOW.indexOf(from)) return 'Orders can only move forward.';
  return null;
}

// Payment also only moves forward: Unpaid -> Paid -> Refunded (a refund only when cancelling)
export function paymentChangeError(from: Payment, to: Payment, nextStatus: Status): string | null {
  if (from === to) return null;
  if (to === 'Refunded') {
    if (from !== 'Paid') return 'Only paid orders can be refunded.';
    if (nextStatus !== 'Cancelled') return 'Cancel the order to refund it.';
    return null;
  }
  if (from === 'Refunded') return 'A refunded order is final.';
  if (from === 'Paid') return 'A paid order cannot be marked unpaid.';
  return null;
}

// Checks the order as it would look after the change
export function finalStateError(next: { status: Status; payment: Payment }): string | null {
  if (next.status === 'Completed' && next.payment !== 'Paid') return 'Mark the order as paid before completing it.';
  if (next.payment === 'Refunded' && next.status !== 'Cancelled') return 'A refunded order must stay cancelled.';
  return null;
}
