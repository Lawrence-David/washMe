// Test helpers: start the real API on a random port against a throwaway database,
// and a tiny HTTP client that keeps the login cookie like a browser does.

import './setup';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import mongoose from 'mongoose';
import app from '../src/app';
import { connectDB } from '../src/config/db';
import { User } from '../src/models';
import type { Role } from '../src/models';
import { hashPassword } from '../src/utils/password';

export async function startApi() {
  await connectDB();
  const db = mongoose.connection.db!;
  // The database is wiped before the tests; never let that happen to real shop data
  if (!/test/i.test(db.databaseName)) {
    throw new Error(`Refusing to wipe database "${db.databaseName}": test database names must contain "test".`);
  }
  await db.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.createIndexes()));

  const server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const stop = async () => {
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  };
  return { base, stop };
}

export async function addUser(username: string, role: Role, password = 'test-password-1') {
  await User.create({ name: `${role} ${username}`, username, role, passwordHash: await hashPassword(password) });
  return { username, password };
}

export type Res = { status: number; body: any; headers: Headers };

export function client(base: string) {
  let cookie = '';
  const call = async (method: string, path: string, body?: unknown): Promise<Res> => {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (cookie) headers.Cookie = cookie;
    const res = await fetch(base + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const line of res.headers.getSetCookie()) {
      const pair = line.split(';')[0];
      cookie = pair.endsWith('=') ? '' : pair; // an empty value means the server cleared it
    }
    const text = await res.text();
    let parsed: unknown = text;
    try {
      parsed = JSON.parse(text);
    } catch {
      // not JSON (e.g. the frontend's index.html)
    }
    return { status: res.status, body: parsed, headers: res.headers };
  };
  return {
    get: (path: string) => call('GET', path),
    post: (path: string, body?: unknown) => call('POST', path, body ?? {}),
    put: (path: string, body: unknown) => call('PUT', path, body),
    del: (path: string) => call('DELETE', path),
    login: (user: { username: string; password: string }) => call('POST', '/api/auth/login', user),
    get cookie() {
      return cookie;
    },
    set cookie(value: string) {
      cookie = value;
    },
  };
}
