import { LayoutDashboard, ShoppingBag, Users, Layers, UserCog } from 'lucide-react';

import { STATUSES } from './orderValues.js';

export { STATUSES, PAYMENTS } from './orderValues.js';

// ownerOnly pages are hidden from staff (the API also refuses them)
export const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'orders', label: 'Orders', icon: ShoppingBag },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'services', label: 'Services', icon: Layers },
  { id: 'staff', label: 'Staff', icon: UserCog, ownerOnly: true },
];

export const PAGE_SIZE = 20;
export const REFRESH_MS = 30000; // reload data every 30s so staff see each other's changes

// Tabs on the Orders page. Finished orders leave "Active" and move to their own tab.
// Completed always means paid (an order can't be completed unpaid).
export const ORDER_TABS = [
  { id: 'active', label: 'Active', statuses: ['Pending', 'In Progress', 'Ready'], countKey: 'active' },
  { id: 'completed', label: 'Completed & Paid', statuses: ['Completed'], countKey: 'completed' },
  { id: 'cancelled', label: 'Cancelled', statuses: ['Cancelled'], countKey: 'cancelled' },
  { id: 'all', label: 'All', statuses: STATUSES, countKey: 'total' },
];

// The tab (other than "All") an order with this status is listed under
export const tabForStatus = (status) => ORDER_TABS.find((t) => t.id !== 'all' && t.statuses.includes(status));
