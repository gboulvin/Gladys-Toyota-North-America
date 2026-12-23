import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ToyotaAuth,
  ToyotaAuthError,
  decodeJwtPayload,
  fillCallbacks,
} from '../src/toyota/auth.js';
import { CODE, GUID, createFakeToyota, fakeJwt } from './helpers/fakeToyota.js';

test('decodeJwtPayload reads the claims of the id token', () => {
  assert.deepEqual(decodeJwtPayload(fakeJwt({ sub: 'abc', email: 'a@b.c' })), {
    sub: 'abc',
    email: 'a@b.c',
  });
  assert.throws(() => decodeJwtPayload('nope'), ToyotaAuthError);
});

test('fillCallbacks stops at the one-time code prompt when no code is known', () => {
  const step = {
    callbacks: [
      {
        type: 'PasswordCallback',
        output: [{ value: 'One Time Password' }],
        input: [{ value: '' }],
      },
    ],
  };
  assert.equal(fillCallbacks(step, { username: 'u', password: 'p', code: null }), true);
  assert.equal(fillCallbacks(step, { username: 'u', password: 'p', code: '42' }), false);
  assert.equal(step.callbacks[0].input[0].value, '42');
});

test('fillCallbacks reports an invalid code', () => {
  const step = {
    callbacks: [{ type: 'TextOutputCallback', output: [{ value: 'Invalid OTP' }], input: [] }],
  };
  assert.throws(() => fillCallbacks(step, {}), { code: 'invalid_code' });
});

test('sign-in in two steps: credentials, then the verification code', async () => {
  const toyota = createFakeToyota();
  const sessions = [];
  const auth = new ToyotaAuth({ fetch: toyota.fetch, onSession: (s) => sessions.push(s) });

  assert.deepEqual(await auth.startLogin('jane@example.com', 'secret'), { codeRequired: true });
  assert.equal(auth.isLoggedIn(), false);
  assert.equal(auth.hasPendingCode(), true);

  await auth.verifyCode(` ${CODE} `);
  assert.equal(auth.isLoggedIn(), true);
  assert.equal(auth.getGuid(), GUID);
  assert.equal(auth.getEmail(), 'jane@example.com');
  assert.equal(await auth.getAccessToken(), 'access-1');
  assert.equal(sessions.length, 1, 'the new session is handed over to be persisted');
  assert.equal(sessions[0].refresh_token, 'refresh-1');
  assert.equal(sessions[0].device_id, auth.getDeviceId());
});

test('an account without a code prompt is signed in at step 1', async () => {
  const toyota = createFakeToyota({ requireCode: false });
  const auth = new ToyotaAuth({ fetch: toyota.fetch });
  assert.deepEqual(await auth.startLogin('jane@example.com', 'secret'), { codeRequired: false });
  assert.equal(auth.isLoggedIn(), true);
});

test('wrong credentials and wrong codes are reported as such', async () => {
  const toyota = createFakeToyota();
  const auth = new ToyotaAuth({ fetch: toyota.fetch });
  await assert.rejects(auth.startLogin('jane@example.com', 'wrong'), {
    code: 'invalid_credentials',
  });

  await auth.startLogin('jane@example.com', 'secret');
  await assert.rejects(auth.verifyCode('000000'), { code: 'invalid_credentials' });
  await assert.rejects(auth.verifyCode(CODE), { code: 'no_pending_login' });
  await assert.rejects(auth.startLogin('', ''), { code: 'missing_credentials' });
});

test('an expired access token is refreshed, a refused refresh asks to sign in again', async () => {
  const toyota = createFakeToyota();
  const auth = new ToyotaAuth({ fetch: toyota.fetch });
  await auth.startLogin('jane@example.com', 'secret');
  await auth.verifyCode(CODE);

  auth.session.expires_at = Date.now() - 1000;
  assert.equal(await auth.getAccessToken(), 'access-2');
  assert.equal(auth.session.refresh_token, 'refresh-2');

  auth.session.expires_at = Date.now() - 1000;
  toyota.rejectTokenRefresh = true;
  await assert.rejects(auth.getAccessToken(), { code: 'session_expired' });
});

test('a saved session is reused without signing in', async () => {
  const toyota = createFakeToyota();
  const first = new ToyotaAuth({ fetch: toyota.fetch });
  await first.startLogin('jane@example.com', 'secret');
  await first.verifyCode(CODE);

  const restored = new ToyotaAuth({ fetch: toyota.fetch, session: first.session });
  assert.equal(restored.isLoggedIn(), true);
  assert.equal(restored.getDeviceId(), first.getDeviceId(), 'the device id is kept');
  assert.equal(await restored.getAccessToken(), 'access-1');
});

test('the password and the code are never sent anywhere but the sign-in endpoint', async () => {
  const toyota = createFakeToyota();
  const auth = new ToyotaAuth({ fetch: toyota.fetch });
  await auth.startLogin('jane@example.com', 'secret');
  await auth.verifyCode(CODE);
  for (const request of toyota.requests) {
    if (!request.url.endsWith('/authenticate')) {
      assert.ok(
        !String(request.body ?? '').includes('secret'),
        `password leaked to ${request.url}`,
      );
      assert.ok(!request.url.includes('secret'));
    }
  }
});

test('every sign-in request carries a deadline, so a silent server cannot block the integration', async () => {
  const toyota = createFakeToyota();
  const auth = new ToyotaAuth({ fetch: toyota.fetch });
  await auth.startLogin('jane@example.com', 'secret');
  await auth.verifyCode(CODE);
  assert.ok(toyota.requests.length >= 3, 'authenticate, authorize and token requests');
  for (const request of toyota.requests) {
    assert.ok(request.signal instanceof AbortSignal, `${request.method} ${request.url}`);
  }
});
