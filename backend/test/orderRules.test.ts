// The frontend keeps a copy of the order rules (frontend/src/constants/orderRules.js) so it
// only offers valid choices. This test tries every combination of status, payment and role
// against both copies and fails when they disagree. No database needed.
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as backend from '../src/utils/orderRules';
import { STATUSES, PAYMENTS, ROLES } from '../src/models';
import type { Status, Payment, Role } from '../src/models';

const frontendDir = path.resolve(__dirname, '../../frontend/src/constants');
const load = (file: string) => import(pathToFileURL(path.join(frontendDir, file)).href);

let frontend: {
  FLOW: string[];
  isLocked: (o: { status: Status; payment: Payment }) => boolean;
  statusOptions: (status: Status, role: Role) => string[];
  paymentOptions: (payment: Payment, nextStatus: Status, role: Role) => string[];
  finalStateError: (o: { status: Status; payment: Payment }) => string | null;
};
let values: { STATUSES: string[]; PAYMENTS: string[] };

before(async () => {
  frontend = await load('orderRules.js');
  values = await load('orderValues.js');
});

describe('frontend order rules match the backend', () => {
  it('has the same statuses, payments and normal flow', () => {
    assert.deepEqual(values.STATUSES, [...STATUSES]);
    assert.deepEqual(values.PAYMENTS, [...PAYMENTS]);
    assert.deepEqual(frontend.FLOW, backend.FLOW);
  });

  it('offers exactly the status changes the backend allows', () => {
    for (const role of ROLES)
      for (const from of STATUSES)
        for (const to of STATUSES) {
          const backendAllows = backend.statusChangeError(from, to, role) === null;
          const frontendOffers = frontend.statusOptions(from, role).includes(to);
          assert.equal(frontendOffers, backendAllows, `${role}: ${from} -> ${to}`);
        }
  });

  it('offers exactly the payment changes the backend allows', () => {
    for (const role of ROLES)
      for (const nextStatus of STATUSES)
        for (const from of PAYMENTS)
          for (const to of PAYMENTS) {
            const backendAllows = backend.paymentChangeError(from, to, nextStatus, role) === null;
            const frontendOffers = frontend.paymentOptions(from, nextStatus, role).includes(to);
            assert.equal(frontendOffers, backendAllows, `${role}: ${from} -> ${to} while saving as ${nextStatus}`);
          }
  });

  it('locks and checks final states the same way', () => {
    for (const status of STATUSES)
      for (const payment of PAYMENTS) {
        const order = { status, payment };
        assert.equal(frontend.isLocked(order), backend.isLocked(order), `isLocked ${status}/${payment}`);
        assert.equal(frontend.finalStateError(order), backend.finalStateError(order), `final ${status}/${payment}`);
      }
  });
});
