import { useState } from 'react';
import { Search } from 'lucide-react';
import { api } from '../services/api.js';
import { useApi, useDebounced } from '../hooks/useApi.js';
import { PAGE_SIZE } from '../constants';
import Empty from '../components/Empty.jsx';
import RowActions from '../components/RowActions.jsx';
import Pagination from '../components/Pagination.jsx';

// Search and paging happen on the server, so this stays fast with thousands of customers
export default function Customers({ version, isOwner, open, remove }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const q = useDebounced(search.trim());

  const res = useApi(() => api.list('customers', { page, limit: PAGE_SIZE, q }), [page, q, version]);
  const data = res.data;
  // If the last customer on the last page was deleted, show the new last page
  const shownPage = data ? Math.min(page, data.pages) : page;
  if (shownPage !== page) setPage(shownPage);

  const customers = data?.items ?? [];

  return (
    <section className="panel">
      <div className="listtoolbar">
        <div className="search">
          <Search size={18} />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search name, phone or email..."
            aria-label="Search customers"
          />
        </div>
      </div>
      {res.error && <p className="warning listerror">{res.error}</p>}
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th>Customer name</th>
              <th>Phone number</th>
              <th>Email</th>
              <th>Orders</th>
              <th className="cellactions">Actions</th>
            </tr>
          </thead>
          <tbody>
            {customers.map((c) => (
              <tr key={c.id}>
                <td>
                  <div className="customername">
                    <span className="initial">{c.name[0]?.toUpperCase()}</span>
                    <strong>{c.name}</strong>
                  </div>
                </td>
                <td data-label="Phone">{c.phone || '—'}</td>
                <td data-label="Email">{c.email || '—'}</td>
                <td data-label="Orders">{c.orderCount ?? 0}</td>
                <td className="cellactions">
                  <RowActions
                    onEdit={() => open('customer', c)}
                    // Customers with orders are kept for the records
                    onDelete={isOwner && !c.orderCount ? () => remove('customers', c, c.name) : null}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!data && !res.error ? (
          <div className="empty">
            <span>Loading customers...</span>
          </div>
        ) : (
          customers.length === 0 && (
            <Empty text={q ? 'No customers match your search.' : 'Add a customer to get started.'} />
          )
        )}
      </div>
      {data && (
        <Pagination page={data.page} pages={data.pages} total={data.total} limit={data.limit} onPage={setPage} />
      )}
    </section>
  );
}
