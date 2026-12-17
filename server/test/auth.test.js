import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const TEST_PORT = 8022;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'uptick-auth-test-'));

let serverProc;

async function waitForHealth() {
  for (let i = 0; i < 30; i += 1) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return;
    } catch {
      // Server still starting.
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Server did not become healthy in time.');
}

async function jsonReq(pathname, { method = 'GET', body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}${pathname}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

test.before(async () => {
  serverProc = spawn(process.execPath, ['src/index.js'], {
    cwd: path.resolve(import.meta.dirname, '..'),
    env: {
      ...process.env,
      PORT: String(TEST_PORT),
      UPTICK_DATA_DIR: tempDir,
      MONGODB_URI: '',
    },
    stdio: 'ignore',
  });
  await waitForHealth();
});

test.after(() => {
  if (serverProc && !serverProc.killed) serverProc.kill();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test('multi-user signup, clean space, isolation, login, and logout work for everybody', async () => {
  // 1. User A signs up -> gets clean uncustomized workspace
  const signupA = await jsonReq('/api/auth/signup', {
    method: 'POST',
    body: {
      name: 'Alice Chen',
      email: 'alice@example.com',
      password: 'password123',
    },
  });
  assert.equal(signupA.status, 201);
  assert.ok(signupA.data.token);
  assert.equal(signupA.data.user.workspaceName, "Alice's space");
  assert.equal(signupA.data.user.email, 'alice@example.com');
  assert.equal(signupA.data.user.passwordHash, undefined);

  // Duplicate email blocked
  const dupA = await jsonReq('/api/auth/signup', {
    method: 'POST',
    body: {
      name: 'Alice Two',
      email: 'ALICE@example.com',
      password: 'password123',
    },
  });
  assert.equal(dupA.status, 409);

  // User A workspace starts completely clean (0 entries, 0 goals)
  const wsA1 = await jsonReq('/api/workspace', { token: signupA.data.token });
  assert.equal(wsA1.status, 200);
  assert.deepEqual(wsA1.data.entries, []);
  assert.deepEqual(wsA1.data.goals, []);

  // User A creates an entry and a goal
  const entryA = await jsonReq('/api/entries', {
    method: 'POST',
    token: signupA.data.token,
    body: { text: 'Studied algorithms and went for a run.' },
  });
  assert.equal(entryA.status, 201);
  assert.equal(entryA.data.entry.text, 'Studied algorithms and went for a run.');

  const goalA = await jsonReq('/api/goals', {
    method: 'POST',
    token: signupA.data.token,
    body: { title: 'Run 5k' },
  });
  assert.equal(goalA.status, 201);

  // 2. User B signs up -> gets their own clean space, isolated from User A
  const signupB = await jsonReq('/api/auth/signup', {
    method: 'POST',
    body: {
      name: 'Bob Patel',
      email: 'bob@example.com',
      password: 'secret456',
      workspaceName: 'Focus Lab',
    },
  });
  assert.equal(signupB.status, 201);
  assert.equal(signupB.data.user.workspaceName, 'Focus Lab');

  const wsB = await jsonReq('/api/workspace', { token: signupB.data.token });
  assert.equal(wsB.status, 200);
  assert.equal(wsB.data.user.email, 'bob@example.com');
  assert.deepEqual(wsB.data.entries, []);
  assert.deepEqual(wsB.data.goals, []);

  // 3. User A logs out -> token is revoked server-side
  const logoutA = await jsonReq('/api/auth/logout', {
    method: 'POST',
    token: signupA.data.token,
  });
  assert.equal(logoutA.status, 200);

  const afterLogoutA = await jsonReq('/api/workspace', { token: signupA.data.token });
  assert.equal(afterLogoutA.status, 401);

  // User B's session is unaffected by User A logging out
  const wsBStillValid = await jsonReq('/api/auth/me', { token: signupB.data.token });
  assert.equal(wsBStillValid.status, 200);
  assert.equal(wsBStillValid.data.user.email, 'bob@example.com');

  // 4. Invalid login fails with 401
  const badLogin = await jsonReq('/api/auth/login', {
    method: 'POST',
    body: { email: 'alice@example.com', password: 'wrongpassword' },
  });
  assert.equal(badLogin.status, 401);

  // 5. Valid login succeeds and restores User A's own data
  const loginA = await jsonReq('/api/auth/login', {
    method: 'POST',
    body: { email: 'alice@example.com', password: 'password123' },
  });
  assert.equal(loginA.status, 200);
  assert.ok(loginA.data.token);

  const wsA2 = await jsonReq('/api/workspace', { token: loginA.data.token });
  assert.equal(wsA2.status, 200);
  assert.equal(wsA2.data.entries.length, 1);
  assert.equal(wsA2.data.goals.length, 1);
  assert.equal(wsA2.data.goals[0].title, 'Run 5k');
});
