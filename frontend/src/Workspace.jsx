import { useCallback, useEffect, useState } from 'react';
import { Menu, Plus, Sparkles } from 'lucide-react';
import { api } from './services/api.js';
import { NAV, REFRESH_MS, tabForStatus } from './constants';
import { needsConfirm } from './constants/orderSteps.js';
import { peso } from './utils/format.js';
import Modal from './components/Modal.jsx';
import ConfirmDialog from './components/ConfirmDialog.jsx';
import Toast from './components/Toast.jsx';
import UserMenu from './components/UserMenu.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Orders from './pages/Orders.jsx';
import Customers from './pages/Customers.jsx';
import Services from './pages/Services.jsx';
import Staff from './pages/Staff.jsx';
import OrderForm from './components/forms/OrderForm.jsx';
import CustomerForm from './components/forms/CustomerForm.jsx';
import ServiceForm from './components/forms/ServiceForm.jsx';
import UserForm from './components/forms/UserForm.jsx';
import PasswordForm from './components/forms/PasswordForm.jsx';

const PAGE_INFO = {
  orders: { text: 'Track, organize and update laundry orders.', add: 'Order', modal: 'order' },
  customers: { text: 'Keep your customers close and their details handy.', add: 'Customer', modal: 'customer' },
  services: { text: 'Manage your laundry packages and pricing.', add: 'Service', modal: 'service', ownerOnly: true },
  staff: {
    text: 'Give each person their own login. Turn accounts off when someone leaves.',
    add: 'Staff',
    modal: 'user',
    ownerOnly: true,
  },
};

const MODAL_TITLES = {
  order: (item) => (item ? `Edit Order ${item.code}` : 'New Laundry Order'),
  customer: (item) => `${item ? 'Edit' : 'Add'} Customer`,
  service: (item) => `${item ? 'Edit' : 'Add'} Service`,
  user: (item) => (item ? `Edit ${item.name}` : 'Add Staff Account'),
  password: () => 'Change Password',
};

export default function Workspace({ user, onLogout, onUserChanged }) {
  const isOwner = user.role === 'owner';
  const nav = NAV.filter((n) => !n.ownerOnly || isOwner);

  const [page, setPage] = useState('dashboard');
  const [mobileNav, setMobileNav] = useState(false);
  const [services, setServices] = useState([]);
  const [listsLoading, setListsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [version, setVersion] = useState(0); // bumped to make pages reload their order data
  const [modal, setModal] = useState(null); // { type, item }
  const [confirming, setConfirming] = useState(null); // { title, message, onConfirm }
  const [toast, setToast] = useState(null); // { id, text, tone }

  const notify = useCallback((text, tone = 'ok') => setToast({ id: Date.now(), text, tone }), []);
  const hideToast = useCallback(() => setToast(null), []);

  const loadLists = useCallback(async () => {
    try {
      // Services are a short price list, so all of them are loaded (customers are paged per page)
      setServices(await api.list('services'));
      setLoadError('');
    } catch (err) {
      setLoadError(err.message);
    }
    setListsLoading(false);
  }, []);

  const refresh = useCallback(() => {
    loadLists();
    setVersion((v) => v + 1);
  }, [loadLists]);

  useEffect(() => {
    loadLists();
  }, [loadLists]);

  // Keep data fresh when several people use the app: reload every 30s and when the tab regains focus
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    const id = setInterval(tick, REFRESH_MS);
    window.addEventListener('focus', tick);
    return () => {
      clearInterval(id);
      window.removeEventListener('focus', tick);
    };
  }, [refresh]);

  const open = (type, item = null) => setModal({ type, item });
  const close = () => setModal(null);
  // result/before: the saved order and how it was before (OrderForm only)
  const saved = (result, before) => {
    const what = { order: 'Order', customer: 'Customer', service: 'Service', user: 'Staff account' }[modal?.type];
    setModal(null);
    refresh();
    const movedTo = result && before && tabForStatus(result.status) !== tabForStatus(before.status);
    if (movedTo)
      notify(`Order ${result.code} is ${result.status.toLowerCase()}. Moved to ${tabForStatus(result.status).label}.`);
    else if (what) notify(`${what} saved`);
  };

  function remove(resource, item, label) {
    setConfirming({
      title: `Delete ${label}?`,
      message: 'This cannot be undone.',
      onConfirm: async () => {
        await api.remove(resource, item.id); // an error stays in the dialog
        refresh();
        notify(`Deleted ${label}`);
      },
    });
  }

  // ---- Status / Payment dropdowns in the order lists ----
  // rowSave = { id, from, change, done }: the change shows on its row while it saves, until the
  // reloaded list has a newer version of the order (from = its updatedAt before the change).
  const [rowSave, setRowSave] = useState(null);

  async function saveRowChange(order, change) {
    setRowSave({ id: order.id, from: order.updatedAt, change, done: false });
    try {
      // version: refused (409) if someone else changed the order since this list was loaded
      const result = await api.update('orders', order.id, { ...change, version: order.updatedAt });
      setRowSave((s) => (s?.id === order.id ? { ...s, done: true } : s));
      refresh();
      const movedTo = tabForStatus(result.status) !== tabForStatus(order.status) && tabForStatus(result.status);
      if (movedTo) notify(`Order ${result.code} is ${result.status.toLowerCase()}. Moved to ${movedTo.label}.`);
      else notify(`Order ${result.code}: ${change.payment ? `marked ${result.payment.toLowerCase()}` : result.status}`);
    } catch (err) {
      setRowSave(null);
      refresh(); // the list reloads, so a "changed by someone else" row shows their change
      if (err.code === 'ORDER_CHANGED')
        throw new Error(`Someone else just changed ${order.code}, so nothing was saved. The list now shows it.`);
      throw err;
    }
  }

  // Routine steps (In Progress, Ready) save straight away. Completed, Cancelled and Paid can't be
  // taken back, so they ask first.
  function changeOrder(order, change) {
    const total = peso(order.weight * order.price);
    const save = (extra) => saveRowChange(order, { ...change, ...extra });
    const ask = (dialog) =>
      setConfirming({ tone: 'primary', cancelLabel: 'Not yet', onConfirm: () => save(), ...dialog });

    if (!needsConfirm(change)) {
      save().catch((err) => notify(`Couldn't update ${order.code}: ${err.message}`, 'error'));
    } else if (change.payment === 'Paid') {
      ask({
        title: `Mark ${order.code} paid?`,
        message: `${total} received from ${order.customerName ?? 'the customer'}. A paid order can't be set back to unpaid.`,
        confirmLabel: 'Mark paid',
      });
    } else if (change.status === 'Completed') {
      ask({
        title: `Complete ${order.code}?`,
        message: 'It moves to Completed & Paid and can’t be reopened.',
        confirmLabel: 'Complete order',
      });
    } else if (order.payment === 'Paid') {
      // Cancelling a paid order: decide what happens to the money in the same step
      ask({
        title: `Cancel ${order.code}?`,
        message: `A cancelled order can’t be reopened. This order was paid (${total}). What happens to the money?`,
        choices: [
          { value: 'Refunded', label: 'Refund the customer', hint: 'Not counted in the paid total' },
          { value: 'Paid', label: 'Keep the payment', hint: 'Still counted in the paid total' },
        ],
        tone: 'danger',
        confirmLabel: 'Cancel order',
        cancelLabel: 'Keep order',
        onConfirm: (payment) => save({ payment }),
      });
    } else {
      ask({
        title: `Cancel ${order.code}?`,
        message: 'A cancelled order can’t be reopened.',
        tone: 'danger',
        confirmLabel: 'Cancel order',
        cancelLabel: 'Keep order',
      });
    }
  }

  function navigate(to) {
    setPage(to);
    setMobileNav(false);
    window.scrollTo(0, 0); // a new page starts at the top
  }

  // Escape closes the slide-in menu on tablets and phones
  useEffect(() => {
    if (!mobileNav) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setMobileNav(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileNav]);

  const shared = {
    user,
    isOwner,
    services,
    version,
    open,
    remove,
    navigate,
    listsLoading,
    changeOrder,
    rowSave,
  };
  const info = PAGE_INFO[page];
  const current = nav.find((n) => n.id === page);

  return (
    <div className="app">
      <aside className={'sidebar ' + (mobileNav ? 'show' : '')}>
        <div className="brand">
          <img className="brandlogo" src="/brand/wash-me-ney-ney-logo.png" alt="Wash Me Ney Ney logo" />
          <div>
            <strong>
              wash me
              <br />
              ney ney<span className="branddot">.</span>
            </strong>
            <small>LAUNDRY MANAGEMENT</small>
          </div>
        </div>
        <p className="navlabel">WORKSPACE</p>
        <nav>
          {nav.map((n) => (
            <button
              key={n.id}
              className={'navitem ' + (page === n.id ? 'selected' : '')}
              onClick={() => navigate(n.id)}
            >
              <n.icon size={19} />
              {n.label}
              {page === n.id && <span className="navdot" />}
            </button>
          ))}
        </nav>
        <div className="sidebarbottom">
          <div className="tip">
            <Sparkles size={18} />
            <b>Fresh starts here!</b>
            <span>Keep your laundry business running smoothly.</span>
          </div>
        </div>
      </aside>
      {mobileNav && <button className="navbackdrop" onClick={() => setMobileNav(false)} aria-label="Close menu" />}

      <main className="main">
        <header className="topbar">
          <button className="iconbtn mobilemenu" onClick={() => setMobileNav(true)} aria-label="Open menu">
            <Menu size={21} />
          </button>
          <div className="breadcrumb">
            Workspace <span>/</span> <b>{current?.label}</b>
          </div>
          <div className="topright">
            <UserMenu user={user} onChangePassword={() => open('password')} onLogout={onLogout} />
          </div>
        </header>

        <div className="content">
          {loadError && (
            <div className="note">
              <span>
                <b>Couldn't load data:</b> {loadError}{' '}
                <button className="secondary" onClick={refresh}>
                  Retry
                </button>
              </span>
            </div>
          )}

          {page === 'dashboard' && <Dashboard {...shared} />}

          {info && (
            <>
              <section className="pagetitle">
                <div>
                  <p className="eyebrow">WASH ME NEY NEY / WORKSPACE</p>
                  <h1>{current?.label}</h1>
                  <p>{info.text}</p>
                </div>
                {(!info.ownerOnly || isOwner) && (
                  <button className="primary" onClick={() => open(info.modal)}>
                    <Plus size={17} /> Add {info.add}
                  </button>
                )}
              </section>
              {page === 'orders' && <Orders {...shared} />}
              {page === 'customers' && <Customers {...shared} />}
              {page === 'services' && <Services {...shared} />}
              {page === 'staff' && isOwner && <Staff {...shared} />}
            </>
          )}

          <footer>Made with care & bubbles 🫧 &nbsp;·&nbsp; Wash Me Ney Ney &nbsp;·&nbsp; Laundry Management</footer>
        </div>
      </main>

      {modal && (
        <Modal title={MODAL_TITLES[modal.type](modal.item)} onClose={close}>
          {modal.type === 'order' && (
            <OrderForm order={modal.item} services={services} onSaved={saved} onClose={close} />
          )}
          {modal.type === 'customer' && <CustomerForm item={modal.item} onSaved={saved} onClose={close} />}
          {modal.type === 'service' && <ServiceForm item={modal.item} onSaved={saved} onClose={close} />}
          {modal.type === 'user' && (
            <UserForm
              item={modal.item}
              me={user}
              onSaved={() => {
                if (modal.item?.id === user.id) onUserChanged();
                saved();
              }}
              onClose={close}
            />
          )}
          {modal.type === 'password' && <PasswordForm onClose={close} />}
        </Modal>
      )}
      {confirming && <ConfirmDialog {...confirming} onClose={() => setConfirming(null)} />}
      <Toast toast={toast} onDone={hideToast} />
    </div>
  );
}
