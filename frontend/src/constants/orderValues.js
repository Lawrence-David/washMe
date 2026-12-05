// Order statuses and payment values. Kept free of UI imports so the backend tests can
// load this file and check it against the backend (backend/test/orderRules.test.ts).
export const STATUSES = ['Pending', 'In Progress', 'Ready', 'Completed', 'Cancelled'];
export const PAYMENTS = ['Unpaid', 'Paid', 'Refunded'];
