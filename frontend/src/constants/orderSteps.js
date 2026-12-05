import { isClosed, statusOptions } from './orderRules.js';

// Choices for the Status / Payment dropdowns in the order lists. Built from the same rules as the
// order form, so nothing that goes backwards is ever offered. null = no dropdown, just the badge.

export function statusChoices(order) {
  if (isClosed(order.status)) return null; // Completed and Cancelled are final
  const unpaid = order.payment !== 'Paid';
  return statusOptions(order.status).map((s) => ({
    value: s,
    // Listed but greyed out, so it's clear why it can't be picked yet
    disabled: s === 'Completed' && unpaid,
    label: s === 'Completed' && unpaid ? 'Completed (pay first)' : s,
  }));
}

export function paymentChoices(order) {
  if (order.payment !== 'Unpaid' || isClosed(order.status)) return null; // Paid/Refunded are final here
  return [
    { value: 'Unpaid', label: 'Unpaid' },
    { value: 'Paid', label: 'Paid' },
  ];
}

// Changes that can't be taken back and matter most ask "are you sure?" first.
// Routine steps (In Progress, Ready) are saved straight away.
export const needsConfirm = (change) =>
  change.status === 'Completed' || change.status === 'Cancelled' || change.payment === 'Paid';

// Badge colour class for a value, e.g. "In Progress" -> "badge-in-progress"
export const badgeClass = (value) => 'badge-' + String(value).toLowerCase().replaceAll(' ', '-');
