// API tests: run the real Express app against a throwaway MongoDB database.
//   npm test              (from the repo root or backend/)
// Needs a running MongoDB. Uses TEST_MONGODB_URI, default mongodb://127.0.0.1:27017/wash-me-ney-ney-test
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { startApi, addUser, client } from './helpers';

let api: Awaited<ReturnType<typeof startApi>>;
let owner: ReturnType<typeof client>;
let staff: ReturnType<typeof client>;
let customerId: string;
let serviceId: string;

const STAFF = { username: 'staff1', password: 'staff-password-1' };
const OWNER = { username: 'owner1', password: 'owner-password-1' };

before(async () => {
  api = await startApi();
  await addUser(OWNER.username, 'owner', OWNER.password);
  await addUser(STAFF.username, 'staff', STAFF.password);
  owner = client(api.base);
  staff = client(api.base);
  assert.equal((await owner.login(OWNER)).status, 200);
  assert.equal((await staff.login(STAFF)).status, 200);

  const service = await owner.post('/api/services', { name: 'Wash & Fold', price: 50 });
  assert.equal(service.status, 201, JSON.stringify(service.body));
  serviceId = service.body.id;
  const customer = await staff.post('/api/customers', { name: 'Juan Dela Cruz', phone: '0917 123 4567' });
  assert.equal(customer.status, 201, JSON.stringify(customer.body));
  customerId = customer.body.id;
});

after(async () => {
  await api?.stop();
});

const newOrder = async (payment: 'Unpaid' | 'Paid' = 'Unpaid', weight = 2) => {
  const res = await staff.post('/api/orders', { customerId, serviceId, weight, payment });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body;
};

describe('login and logout', () => {
  it('blocks the API without a login', async () => {
    assert.equal((await client(api.base).get('/api/orders')).status, 401);
  });

  it('rejects a wrong password and an unknown user with the same message', async () => {
    const wrong = await client(api.base).login({ ...OWNER, password: 'nope-nope-nope' });
    const unknown = await client(api.base).login({ username: 'nobody', password: 'whatever-1' });
    assert.equal(wrong.status, 401);
    assert.equal(unknown.status, 401);
    assert.equal(wrong.body.error, unknown.body.error);
  });

  it('rejects login payloads with query operators (NoSQL injection)', async () => {
    const res = await client(api.base).login({ username: { $ne: '' }, password: { $ne: '' } } as any);
    assert.equal(res.status, 400);
  });

  it('sets an httpOnly cookie and never returns the password hash', async () => {
    const c = client(api.base);
    const res = await c.login(STAFF);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('set-cookie') ?? '', /HttpOnly/i);
    assert.equal(res.body.passwordHash, undefined);
    const me = await c.get('/api/auth/me');
    assert.equal(me.status, 200);
    assert.equal(me.body.username, STAFF.username);
    assert.equal(me.body.passwordHash, undefined);
  });

  it('logout ends the session on the server, not just in the browser', async () => {
    const c = client(api.base);
    await c.login(STAFF);
    const stolen = c.cookie;
    assert.equal((await c.post('/api/auth/logout')).status, 200);
    c.cookie = stolen; // reuse the old cookie as if someone had copied it
    assert.equal((await c.get('/api/auth/me')).status, 401);
  });

  it('turning an account off logs it out and blocks new logins', async () => {
    const creds = await addUser('temp1', 'staff', 'temp-password-1');
    const c = client(api.base);
    await c.login(creds);
    const users = await owner.get('/api/users');
    const temp = users.body.find((u: any) => u.username === 'temp1');
    assert.equal((await owner.put(`/api/users/${temp.id}`, { active: false })).status, 200);
    assert.equal((await c.get('/api/orders')).status, 401);
    assert.equal((await client(api.base).login(creds)).status, 403);
  });
});

describe('roles', () => {
  it('staff cannot manage services, staff accounts or delete orders', async () => {
    assert.equal((await staff.post('/api/services', { name: 'Dry Clean', price: 99 })).status, 403);
    assert.equal((await staff.get('/api/users')).status, 403);
    const order = await newOrder();
    assert.equal((await staff.del(`/api/orders/${order.id}`)).status, 403);
  });

  it('the owner cannot turn off their own account', async () => {
    const me = await owner.get('/api/auth/me');
    assert.equal((await owner.put(`/api/users/${me.body.id}`, { active: false })).status, 400);
  });
});

describe('order rules', () => {
  it('new orders start Pending, keep the price per kg and log who created them', async () => {
    const order = await newOrder();
    assert.equal(order.status, 'Pending');
    assert.equal(order.price, 50);
    assert.match(order.code, /^WMNN-\d+$/);
    assert.equal(order.history[0].action, 'created');
    assert.equal(order.history[0].byName, 'staff staff1');
  });

  it('rejects unknown fields and bad ids', async () => {
    const order = await newOrder();
    assert.equal((await staff.put(`/api/orders/${order.id}`, { price: 1 })).status, 400);
    assert.equal((await staff.get('/api/orders/not-an-id')).status, 400);
  });

  it('orders move forward only, for staff and the owner alike', async () => {
    const { id } = await newOrder();
    assert.equal((await staff.put(`/api/orders/${id}`, { status: 'In Progress' })).status, 200);
    assert.equal((await staff.put(`/api/orders/${id}`, { status: 'Ready' })).status, 200);
    assert.equal((await staff.put(`/api/orders/${id}`, { status: 'In Progress' })).status, 400);
    assert.equal((await owner.put(`/api/orders/${id}`, { status: 'In Progress' })).status, 400);
  });

  it('an order must be paid before it is completed', async () => {
    const { id } = await newOrder();
    assert.equal((await staff.put(`/api/orders/${id}`, { status: 'Completed' })).status, 400);
    const done = await staff.put(`/api/orders/${id}`, { status: 'Completed', payment: 'Paid' });
    assert.equal(done.status, 200);
    assert.ok(done.body.completedAt);
    assert.ok(done.body.paidAt);
  });

  it('completed and cancelled orders are final', async () => {
    const done = await newOrder('Paid');
    await staff.put(`/api/orders/${done.id}`, { status: 'Completed' });
    assert.equal((await staff.put(`/api/orders/${done.id}`, { status: 'Ready' })).status, 400);
    assert.equal((await owner.put(`/api/orders/${done.id}`, { status: 'Ready' })).status, 400);
    const cancelled = await newOrder();
    await staff.put(`/api/orders/${cancelled.id}`, { status: 'Cancelled' });
    assert.equal((await owner.put(`/api/orders/${cancelled.id}`, { status: 'Pending' })).status, 400);
  });

  it('cancelling a paid order needs a refund-or-keep decision', async () => {
    const { id } = await newOrder('Paid');
    const ask = await staff.put(`/api/orders/${id}`, { status: 'Cancelled' });
    assert.equal(ask.status, 400);
    assert.equal(ask.body.code, 'PAYMENT_DECISION_REQUIRED');
    const refunded = await staff.put(`/api/orders/${id}`, { status: 'Cancelled', payment: 'Refunded' });
    assert.equal(refunded.status, 200);
    assert.equal(refunded.body.payment, 'Refunded');
  });

  it('a paid order cannot be refunded without cancelling it', async () => {
    const { id } = await newOrder('Paid');
    assert.equal((await staff.put(`/api/orders/${id}`, { payment: 'Refunded' })).status, 400);
  });

  it('a paid order can never go back to unpaid', async () => {
    const { id } = await newOrder('Paid');
    assert.equal((await staff.put(`/api/orders/${id}`, { payment: 'Unpaid' })).status, 400);
    assert.equal((await owner.put(`/api/orders/${id}`, { payment: 'Unpaid' })).status, 400);
  });

  it('locks customer, service and weight once the order is paid', async () => {
    const unpaid = await newOrder();
    assert.equal((await staff.put(`/api/orders/${unpaid.id}`, { weight: 3 })).status, 200);
    const paid = await newOrder('Paid');
    assert.equal((await staff.put(`/api/orders/${paid.id}`, { weight: 3 })).status, 400);
  });

  it('logs every change in the order history', async () => {
    const { id } = await newOrder();
    await staff.put(`/api/orders/${id}`, { weight: 4 });
    await staff.put(`/api/orders/${id}`, { status: 'Ready', payment: 'Paid' });
    const order = await staff.get(`/api/orders/${id}`);
    const actions = order.body.history.map((h: any) => `${h.action}:${h.from}->${h.to}`);
    assert.deepEqual(actions, [
      'created:->Pending',
      'weight:2 kg->4 kg',
      'status:Pending->Ready',
      'payment:Unpaid->Paid',
    ]);
  });

  it('paid orders cannot be deleted, and deleted order codes are never reused', async () => {
    const paid = await newOrder('Paid');
    assert.equal((await owner.del(`/api/orders/${paid.id}`)).status, 409);

    const last = await newOrder();
    assert.equal((await owner.del(`/api/orders/${last.id}`)).status, 200);
    const next = await newOrder();
    const num = (code: string) => Number(code.split('-')[1]);
    assert.equal(num(next.code), num(last.code) + 1);
  });
});

describe('order list and dashboard numbers', () => {
  it('pages, filters and searches orders', async () => {
    const page = await staff.get('/api/orders?limit=2&page=1');
    assert.equal(page.status, 200);
    assert.equal(page.body.items.length, 2);
    assert.ok(page.body.total > 2);
    assert.equal(page.body.items[0].history, undefined); // history is left out of the list

    const ready = await staff.get('/api/orders?status=Ready&limit=100');
    assert.ok(ready.body.items.every((o: any) => o.status === 'Ready'));

    const byName = await staff.get('/api/orders?q=dela%20cruz&limit=1');
    assert.equal(byName.body.total, page.body.total);
    assert.equal((await staff.get('/api/orders?q=nobody-matches-this')).body.total, 0);
  });

  it('revenue counts paid orders only (refunds are excluded)', async () => {
    const all = await owner.get('/api/orders?limit=100');
    const expected = all.body.items
      .filter((o: any) => o.payment === 'Paid')
      .reduce((sum: number, o: any) => sum + o.weight * o.price, 0);
    const stats = await staff.get('/api/orders/stats');
    assert.equal(stats.status, 200);
    assert.equal(stats.body.total, all.body.total);
    assert.equal(stats.body.revenue, Math.round(expected * 100) / 100);
  });
});

// Runs when the frontend has been built (npm run build), as it is in CI
const builtFrontend = existsSync(path.resolve(__dirname, '../../frontend/dist/index.html'));

describe('one site for the app and the API', { skip: !builtFrontend && 'frontend not built' }, () => {
  it('serves the app on page addresses, so a refresh on /orders works', async () => {
    for (const page of ['/', '/orders']) {
      const res = await client(api.base).get(page);
      assert.equal(res.status, 200);
      assert.match(String(res.body), /<div id="root">/);
    }
  });

  it('serves its own files and API to its own address, even with an Origin header', async () => {
    const page = await fetch(api.base + '/', { headers: { Origin: api.base } });
    assert.equal(page.status, 200);
    const asset = (await page.text()).match(/src="(\/assets\/[^"]+\.js)"/)![1];
    assert.equal((await fetch(api.base + asset, { headers: { Origin: api.base } })).status, 200);
    const login = await fetch(api.base + '/api/auth/login', {
      method: 'POST',
      headers: { Origin: api.base, 'Content-Type': 'application/json' },
      body: JSON.stringify(STAFF),
    });
    assert.equal(login.status, 200);
  });

  it('still refuses other sites that are not in CORS_ORIGIN', async () => {
    const res = await fetch(api.base + '/api/auth/me', { headers: { Origin: 'https://evil.example' } });
    assert.equal(res.status, 403);
  });

  it('still answers unknown API paths with a JSON 404', async () => {
    const res = await owner.get('/api/nope');
    assert.equal(res.status, 404);
    assert.equal(typeof res.body, 'object');
  });
});

describe('customers list', () => {
  it('is paged, sorted by name and searchable by name, phone or email', async () => {
    for (const name of ['zara Lim', 'Ana Reyes', 'ben Cruz']) {
      assert.equal(
        (await staff.post('/api/customers', { name, email: `${name.split(' ')[0]}@mail.test` })).status,
        201,
      );
    }
    const first = await staff.get('/api/customers?limit=2');
    assert.equal(first.status, 200);
    assert.equal(first.body.total, 4);
    assert.equal(first.body.pages, 2);
    assert.deepEqual(
      first.body.items.map((c: any) => c.name),
      ['Ana Reyes', 'ben Cruz'], // A-Z, ignoring upper/lower case
    );
    assert.equal(typeof first.body.items[0].orderCount, 'number');

    assert.deepEqual(
      (await staff.get('/api/customers?q=cruz')).body.items.map((c: any) => c.name),
      ['ben Cruz', 'Juan Dela Cruz'],
    );
    assert.equal((await staff.get('/api/customers?q=0917')).body.items[0].name, 'Juan Dela Cruz');
    assert.equal((await staff.get('/api/customers?q=zara@mail')).body.total, 1);
    assert.equal((await staff.get('/api/customers?q=.*')).body.total, 0); // regex characters are plain text
  });

  it('counts each customer’s orders', async () => {
    const juan = (await staff.get('/api/customers?q=juan')).body.items[0];
    const orders = await staff.get(`/api/orders?customerId=${juan.id}&limit=1`);
    assert.equal(juan.orderCount, orders.body.total);
  });
});

describe('orders come with names', () => {
  it('includes the customer and service name in the list and in one order', async () => {
    const order = await newOrder();
    assert.equal(order.customerName, 'Juan Dela Cruz');
    assert.equal(order.serviceName, 'Wash & Fold');
    const list = await staff.get('/api/orders?limit=1');
    assert.equal(list.body.items[0].customerName, 'Juan Dela Cruz');
    assert.equal((await staff.get(`/api/orders/${order.id}`)).body.serviceName, 'Wash & Fold');
  });
});

describe('two people editing the same order', () => {
  it('refuses a save made from an out-of-date copy', async () => {
    const order = await newOrder();
    // Both open the order; the owner saves first
    const ownerSave = await owner.put(`/api/orders/${order.id}`, { weight: 5, version: order.updatedAt });
    assert.equal(ownerSave.status, 200);
    // Staff still has the old copy open
    const staffSave = await staff.put(`/api/orders/${order.id}`, { weight: 3, version: order.updatedAt });
    assert.equal(staffSave.status, 409);
    assert.equal(staffSave.body.code, 'ORDER_CHANGED');
    assert.equal((await staff.get(`/api/orders/${order.id}`)).body.weight, 5);
    // After loading the latest copy the save goes through
    assert.equal(
      (await staff.put(`/api/orders/${order.id}`, { weight: 3, version: ownerSave.body.updatedAt })).status,
      200,
    );
  });

  it('needs a real change besides the version', async () => {
    const order = await newOrder();
    assert.equal((await staff.put(`/api/orders/${order.id}`, { version: order.updatedAt })).status, 400);
  });
});

describe('order tabs', () => {
  it('filters by several statuses at once (the Active tab)', async () => {
    const active = await staff.get('/api/orders?status=Pending,In%20Progress,Ready&limit=100');
    assert.equal(active.status, 200);
    assert.ok(active.body.items.length > 0);
    assert.ok(active.body.items.every((o: any) => ['Pending', 'In Progress', 'Ready'].includes(o.status)));
    assert.equal((await staff.get('/api/orders?status=Pending,Nope')).status, 400);
  });

  it('counts active, completed and cancelled orders for the tab labels', async () => {
    const stats = (await staff.get('/api/orders/stats')).body;
    const count = async (status: string) => (await staff.get(`/api/orders?status=${status}&limit=1`)).body.total;
    assert.equal(stats.active, await count('Pending,In%20Progress,Ready'));
    assert.equal(stats.completed, await count('Completed'));
    assert.equal(stats.cancelled, await count('Cancelled'));
    assert.equal(stats.active + stats.completed + stats.cancelled, stats.total);
  });
});

describe('adding a customer whose phone number is already used', () => {
  it('stops and names the existing customer, ignoring spaces and dashes', async () => {
    const res = await staff.post('/api/customers', { name: 'Juan D. Cruz', phone: '0917-1234567' });
    assert.equal(res.status, 409);
    assert.equal(res.body.code, 'PHONE_IN_USE');
    assert.equal(res.body.customer.name, 'Juan Dela Cruz');
  });

  it('saves anyway when asked (family members can share a phone)', async () => {
    const res = await staff.post('/api/customers', {
      name: 'Rosa Dela Cruz',
      phone: '09171234567',
      allowSamePhone: true,
    });
    assert.equal(res.status, 201);
  });

  it('checks edits too, but not against the customer being edited', async () => {
    const ana = (await staff.get('/api/customers?q=ana%20reyes')).body.items[0];
    assert.equal((await staff.put(`/api/customers/${ana.id}`, { name: ana.name, phone: '0917 123 4567' })).status, 409);
    const juan = (await staff.get('/api/customers?q=juan')).body.items[0];
    assert.equal((await staff.put(`/api/customers/${juan.id}`, { name: juan.name, phone: juan.phone })).status, 200);
  });

  it('ignores short numbers and finds phones typed without spaces', async () => {
    assert.equal((await staff.post('/api/customers', { name: 'Short One', phone: '123' })).status, 201);
    assert.equal((await staff.post('/api/customers', { name: 'Short Two', phone: '123' })).status, 201);
    const found = await staff.get('/api/customers?q=09171234567');
    assert.ok(found.body.items.some((c: any) => c.name === 'Juan Dela Cruz'));
  });
});
