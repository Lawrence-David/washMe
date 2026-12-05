# Wash Me Ney Ney 🫧

Laundry shop management app: React + Vite frontend with an Express + MongoDB (TypeScript) backend.

```
washMe/ (repo root)
├── package.json            convenience scripts (install:all, dev:backend, test, build, start ...)
├── Dockerfile              one production image: API + built frontend
├── .github/workflows/      CI: build + API tests on every pull request
├── frontend/               React + Vite app
│   ├── public/brand/       logo + BRAND-COLORS.md
│   └── src/
│       ├── pages/          Login, Dashboard, Orders, Customers, Services, Staff
│       ├── components/     Modal, OrderTable, UserMenu, Pagination, forms/ ...
│       ├── constants/      navigation, orderValues.js (statuses), orderRules.js (copy of the backend rules)
│       ├── hooks/          useApi (load data), useDebounced
│       ├── services/       API client (sends the login cookie)
│       ├── styles/         main.css
│       ├── utils/          formatting helpers
│       ├── App.jsx         shows Login or the Workspace
│       └── Workspace.jsx   sidebar, top bar, pages, modals
└── backend/                Express + MongoDB API
    ├── test/               API tests (node:test, real MongoDB test database)
    └── src/
        ├── config/         env parsing/validation, database connection
        ├── models/         Mongoose models (User, Session, Customer, Service, Order, Counter)
        ├── validators/     zod schemas for request params/query/bodies
        ├── middleware/     auth (login + roles), validate, security (helmet/CORS/rate limits), errors
        ├── controllers/    request handlers
        ├── routes/         URL routes (validation + controller wiring)
        ├── utils/          orderRules, orderCode, password hashing, shop date
        ├── scripts/        seed.ts sample data, createUser.ts
        ├── app.ts          Express app setup (also serves frontend/dist when it is built)
        └── server.ts       entry point (DB connect + listen)
```

## Quick start

You need Node.js 20.19+ (`.nvmrc` says 22) and a running MongoDB (local or Atlas).

```bash
npm run install:all
cp backend/.env.example backend/.env      # adjust MONGODB_URI / CORS_ORIGIN if needed
npm run seed             # sample data + dev logins from SEED_* in backend/.env
npm run dev:backend      # http://localhost:4000
npm run dev:frontend     # open http://localhost:5173 (second terminal); it forwards /api to the backend
```

`npm run seed -- --reset` replaces customers, services and orders (logins are kept).

### Logins

- **Development:** `npm run seed` creates an owner and a staff login from the `SEED_*` values in `backend/.env`.
- **Real shop / production:** the seed refuses to run. Create the first owner once:
  ```bash
  npm run create-user -- --username ana --name "Ana Cruz" --role owner
  ```
  The password is asked for (typing is hidden). After that, the owner adds staff from the **Staff** page.
- There is no public sign-up. Forgotten passwords are reset by the owner on the Staff page.

### Upgrading an existing database (old statuses)

Order statuses Washing, Drying and Folding were merged into **In Progress**. On a database that has older orders, run once:

```bash
npm run migrate-statuses -- --dry-run   # shows how many orders would change
npm run migrate-statuses                # moves them to In Progress (safe to run again)
```

Each moved order gets a "Status update" line in its activity log. The API prints a warning at startup while any old statuses remain.

## Tests

```bash
npm test
```

Runs the API tests in `backend/test/` against the real app and a throwaway MongoDB database
(`TEST_MONGODB_URI`, default `mongodb://127.0.0.1:27017/wash-me-ney-ney-test`; the name must contain "test" because it is wiped first).
They cover login/logout, roles, every order rule below, paging/search and two people editing the same order.
`backend/test/orderRules.test.ts` also checks that the frontend's copy of the order rules matches the backend.
Run `npm run build` first to also test that the backend serves the frontend.

GitHub Actions (`.github/workflows/ci.yml`) runs the build, the tests and a Docker image build on every pull request and every push to `main`.
When you change an order rule, add a test for it.

## Code style

```bash
npm run lint           # ESLint, backend + frontend
npm run format         # Prettier rewrites the files
npm run format:check   # what CI runs
```

Styles live in `frontend/src/styles/main.css` (Prettier formats it too). Colours and sizes are variables at the top of the file. Grey text should use `--muted` or darker so it stays readable; tables turn into labelled cards on phones through each cell's `data-label`.

Editors pick up `.editorconfig` and `.prettierrc.json`. Line endings are LF for everyone (`.gitattributes`).
The commit that formatted everything is listed in `.git-blame-ignore-revs`; run
`git config blame.ignoreRevsFile .git-blame-ignore-revs` once so `git blame` skips it.

## Roles

| | Staff | Owner |
|---|---|---|
| Add / edit customers, create orders | ✓ | ✓ |
| Move orders forward, mark paid, cancel (refund or keep payment) | ✓ | ✓ |
| Add / change services and prices | | ✓ |
| Delete customers (with no orders) and services | | ✓ |
| Manage staff accounts | | ✓ |

## Order rules

Rules live in `backend/src/utils/orderRules.ts` (enforced) and `frontend/src/constants/orderRules.js` (so the UI only offers valid choices). Keep the two in sync; a test fails when they disagree.

- New orders always start **Pending**. Payment can be Unpaid, or Paid if the customer pays upfront.
- Status moves forward: Pending → In Progress → Ready → Completed (plus Cancelled). Steps may be skipped, but nobody (owner included) can move an order back.
- Upgrading a database from the old statuses (Washing / Drying / Folding)? Run `npm run migrate-statuses` once (see below).
- **Completed** requires **Paid**. Completed and Cancelled are final.
- The Orders page has tabs: **Active** (Pending, In Progress, Ready), **Completed & Paid**, **Cancelled** and **All**. A completed or cancelled order leaves Active and moves to its tab. The dashboard lists active orders only.
- In the order lists, Status and Payment are dropdowns that only offer allowed choices. Routine steps save straight away; **Completed**, **Cancelled** and **Paid** ask first, since they can't be taken back. Clicking a row opens the order.
- Cancelling a **paid** order needs a decision: **Refunded** (removed from the paid total) or keep **Paid**.
- Payment also only moves forward: Unpaid → Paid → Refunded. A paid order can never be marked unpaid.
- Once an order is paid or closed, its customer, service and weight are locked.
- Every change is logged in the order's activity history (who, what, when).
- If someone else saved an order while you had it open, your save is refused (`409 ORDER_CHANGED`) instead of overwriting their change; the form offers **Load latest**. `PUT /orders/:id` takes the `updatedAt` it was opened with as `version`.
- Orders are never deleted, by anyone. A mistaken or unwanted order is **cancelled**, so it stays in the records with its history. Order codes come from a counter and are never reused.
- A new customer can be added right from the order form (**New customer** next to the customer picker), so a walk-in doesn't mean leaving the order.
- Order dates use `APP_TIMEZONE` (default Asia/Manila), not the server's time zone.
- Each order keeps the price per kg it was created with, even if the service price changes later.

## Customer rules

- A phone number already used by another customer stops the save and names that customer (`409 PHONE_IN_USE`), because the same person is easily added twice. The form offers **Use {name}** or saving anyway; family members may share a phone. Send `allowSamePhone: true` to save anyway.
- Phones are compared by their digits, so `0917 123 4567` and `09171234567` match. Numbers under 7 digits aren't checked. Editing a customer only checks a changed phone.
- Searching customers by phone ignores spaces and dashes.

## API (all under `/api`; health check at `/health`)

Everything except `/auth/login` and `/auth/logout` needs a logged-in session cookie.

| Resource | Routes |
|---|---|
| auth | `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `PUT /auth/password` |
| customers | `GET /customers?page&limit&q` (paged, A-Z, `q` matches name/phone/email, each with `orderCount`), `POST /customers` (`409 PHONE_IN_USE` unless `allowSamePhone`), `GET/PUT/DELETE /customers/:id` |
| services | `GET/POST /services`, `GET/PUT/DELETE /services/:id` |
| orders | `GET /orders?page&limit&status&q&customerId&from&to` (paged; `status` may list several, comma-separated), `GET /orders/stats`, `POST /orders`, `GET/PUT /orders/:id` (no DELETE; orders include `customerName` / `serviceName`) |
| users | `GET/POST /users`, `PUT /users/:id` (owner only) |

## Backend security & validation

- Logins: passwords hashed with scrypt; sessions are random tokens in an `httpOnly`, `SameSite=Lax` cookie (`Secure` in production); only a hash of the token is stored, and sessions expire after `SESSION_DAYS`.
- Logging out, turning an account off, or resetting a password ends the affected sessions on the server.
- Every `:id` must be a valid ObjectId; request params, queries and bodies are validated with zod. Unknown fields are rejected.
- `helmet` security headers, CORS restricted to `CORS_ORIGIN`, 10 KB body limit.
- Rate limiting: failed logins 10 / 15 min per IP; 600 requests and 200 changes / 15 min **per user** (so staff sharing one Wi-Fi don't share a limit). Set `TRUST_PROXY` when deployed behind a proxy.
- Mongoose `sanitizeFilter` against NoSQL operator injection; errors never leak internals.
- Environment variables are validated at startup.

## Deploy

The backend serves the built frontend itself, so the app and the API live on **one address**.
That matters: the login cookie is `SameSite=Lax`, and browsers drop it when the page and the API are on different sites.

### Option A: one Node host (Render, Railway, a VPS ...)

1. Create a MongoDB database (e.g. MongoDB Atlas free tier) and copy its connection string.
2. Build command: `npm run install:all && npm run build`. Start command: `npm start`.
3. Environment variables:

   | Variable | Value |
   |---|---|
   | `NODE_ENV` | `production` (turns on the HTTPS-only cookie and turns off the seed script) |
   | `MONGODB_URI` | your Atlas / MongoDB connection string |
   | `CORS_ORIGIN` | the app's public address, e.g. `https://washmeneyney.onrender.com` |
   | `TRUST_PROXY` | `1` on Render / Railway / Heroku / behind Nginx (one proxy in front); `0` when nothing is in front |
   | `APP_TIMEZONE` | `Asia/Manila` (default) |
   | `SESSION_DAYS` | how long a login lasts, default `7` |
   | `PORT` | usually set by the host; default `4000` |

   Leave `VITE_API_URL` unset.
4. Open a shell on the host once and create the owner: `npm run create-user -- --username <name> --role owner`.
5. Upgrading a database that has old Washing/Drying/Folding orders? Run `npm run migrate-statuses` once.

### Option B: Docker

```bash
docker build -t wash-me-ney-ney .
docker run -p 4000:4000 -e MONGODB_URI="mongodb+srv://..." -e CORS_ORIGIN=https://your-shop.example -e TRUST_PROXY=1 wash-me-ney-ney
```

The image runs compiled JavaScript, so inside the container the scripts are:

```bash
node backend/dist/scripts/createUser.js --username <name> --role owner
node backend/dist/scripts/migrateStatuses.js
```

### Frontend and API on different sites (not recommended)

If the frontend must be hosted separately (e.g. Vercel/Netlify), make the host forward `/api/*` to the API
(a rewrite/proxy rule) so the browser still sees one site. Only if that is impossible, build the frontend with
`VITE_API_URL=https://your-api.example/api` and put both on subdomains of one domain you own
(`app.example.com` + `api.example.com` count as the same site); two unrelated domains like `*.vercel.app` and
`*.onrender.com` will not keep anyone logged in.

## Limitations

No payment processing (payments are recorded, not collected). Services are not paged (a shop has a short price list).
