import { useState } from 'react';
import { Search, ChevronDown, X } from 'lucide-react';
import { api } from '../services/api.js';
import { useApi, useDebounced } from '../hooks/useApi.js';
import { ORDER_TABS, PAGE_SIZE } from '../constants';
import OrderTable from '../components/OrderTable.jsx';
import Pagination from '../components/Pagination.jsx';

const EMPTY_TEXT = {
  active: 'No active orders. New orders show up here until they are completed or cancelled.',
  completed: 'Completed orders show up here once they are paid and picked up.',
  cancelled: 'No cancelled orders.',
  all: 'Try adding an order.',
};

// Search, filters and paging all happen on the server, so this stays fast with thousands of orders.
// Tabs split the list so finished orders don't crowd the ones still being worked on.
export default function Orders(props) {
  const { version } = props;
  const [tabId, setTabId] = useState('active');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(''); // narrows the tab to one status
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const q = useDebounced(search.trim());

  const tab = ORDER_TABS.find((t) => t.id === tabId);
  const statuses = status ? [status] : tab.statuses;
  const res = useApi(
    () => api.list('orders', { page, limit: PAGE_SIZE, q, status: statuses.join(','), from, to }),
    [page, q, statuses.join(','), from, to, version],
  );
  const counts = useApi(() => api.orderStats(), [version]);
  const data = res.data;

  // If the last order on the last page left (deleted, completed...), show the new last page
  const shownPage = data ? Math.min(page, data.pages) : page;
  if (shownPage !== page) setPage(shownPage);

  // Every filter change starts again from page 1
  const change = (setter) => (value) => {
    setter(value);
    setPage(1);
  };
  const pickTab = (id) => {
    setTabId(id);
    setStatus('');
    setPage(1);
  };

  const filtered = q || status || from || to;
  const clear = () => {
    setSearch('');
    setStatus('');
    setFrom('');
    setTo('');
    setPage(1);
  };

  return (
    <section className="panel">
      <div className="ordertabs" role="tablist" aria-label="Order groups">
        {ORDER_TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={t.id === tabId}
            className={'ordertab' + (t.id === tabId ? ' selected' : '')}
            onClick={() => pickTab(t.id)}
          >
            {t.label}
            <span className="tabcount">{counts.data ? counts.data[t.countKey] : '–'}</span>
          </button>
        ))}
      </div>
      <div className="listtoolbar">
        <div className="search">
          <Search size={18} />
          <input
            value={search}
            onChange={(e) => change(setSearch)(e.target.value)}
            placeholder={`Search ${tab.id === 'all' ? 'all' : tab.label.toLowerCase()} orders...`}
            aria-label="Search orders"
          />
        </div>
        <div className="filters">
          {tab.statuses.length > 1 && (
            <div className="selectwrap">
              <select value={status} onChange={(e) => change(setStatus)(e.target.value)} aria-label="Filter by status">
                <option value="">{tab.id === 'all' ? 'All statuses' : `All ${tab.label.toLowerCase()}`}</option>
                {tab.statuses.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <ChevronDown size={15} />
            </div>
          )}
          <label className="datefilter">
            From{' '}
            <input type="date" value={from} max={to || undefined} onChange={(e) => change(setFrom)(e.target.value)} />
          </label>
          <label className="datefilter">
            To <input type="date" value={to} min={from || undefined} onChange={(e) => change(setTo)(e.target.value)} />
          </label>
          {filtered && (
            <button className="secondary" onClick={clear}>
              <X size={15} /> Clear
            </button>
          )}
        </div>
      </div>
      {res.error && <p className="warning listerror">{res.error}</p>}
      <OrderTable
        {...props}
        orders={data?.items ?? []}
        loading={!data && !res.error}
        emptyText={
          filtered
            ? `No ${tab.id === 'all' ? '' : tab.label.toLowerCase() + ' '}orders match these filters.` +
              (tab.id === 'all' ? '' : ' Try the All tab.')
            : EMPTY_TEXT[tab.id]
        }
      />
      {data && (
        <Pagination page={data.page} pages={data.pages} total={data.total} limit={data.limit} onPage={setPage} />
      )}
    </section>
  );
}
