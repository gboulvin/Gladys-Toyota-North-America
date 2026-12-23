// -----------------------------------------------------------------------------
// Toyota North America account authentication (Toyota app / ForgeRock).
//
// The Toyota app signs in through a ForgeRock "callbacks" tree: every POST to
// the authenticate endpoint answers a list of callbacks (user name, password,
// one-time code...) that the client fills in and posts back, until the server
// answers a `tokenId`. That session cookie is then traded for an OAuth2
// authorization code, and the code for the tokens.
//
// Since 2024 the tree asks a one-time code sent by email or SMS. Gladys has no
// interactive multi-step form, so the flow is split in two manifest actions:
//   1. startLogin(): walks the tree with the username/password and stops at
//      the one-time code prompt (the code is sent to the user at that point);
//      the pending callbacks are kept in memory;
//   2. verifyCode(code): resumes the tree with the code and gets the tokens.
// An account the tree does not ask a code for is signed in at step 1.
//
// Only the refresh token is long-lived: it is persisted (src/session.js) so a
// restart of the container does not ask for a new code.
// -----------------------------------------------------------------------------

import { randomBytes } from 'node:crypto';

const LOGIN_BASE = 'https://login.toyotadriverslogin.com';
export const AUTHENTICATE_URL = `${LOGIN_BASE}/json/realms/root/realms/tmna-native/authenticate`;
export const AUTHORIZE_URL = `${LOGIN_BASE}/oauth2/realms/root/realms/tmna-native/authorize`;
export const ACCESS_TOKEN_URL = `${LOGIN_BASE}/oauth2/realms/root/realms/tmna-native/access_token`;

const CLIENT_ID = 'oneappsdkclient';
const REDIRECT_URI = 'com.toyota.oneapp:/oauth2Callback';
const MAX_TREE_STEPS = 15;
// Refresh the access token a bit before it really expires.
const EXPIRY_MARGIN_MS = 60 * 1000;
// Deadline of every sign-in request: `fetch` alone waits up to 5 minutes for a
// silent server.
const REQUEST_TIMEOUT_MS = 15_000;

export class ToyotaAuthError extends Error {
  constructor(message, code = 'auth_failed') {
    super(message);
    this.name = 'ToyotaAuthError';
    this.code = code;
  }
}

/**
 * Decode the payload of a JWT, without checking its signature: the token
 * comes straight from the Toyota server over TLS, and only its `sub` (the
 * account GUID the API wants in a header) and `email` are read.
 */
export function decodeJwtPayload(token) {
  const part = String(token ?? '').split('.')[1];
  if (!part) {
    throw new ToyotaAuthError('Malformed id_token', 'bad_token');
  }
  return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
}

/**
 * Fill in the callbacks of one ForgeRock step. Returns `true` when the step
 * asks the one-time code and none was given (the caller must stop there).
 */
export function fillCallbacks(step, { username, password, code }) {
  for (const callback of step.callbacks ?? []) {
    const prompt = callback.output?.[0]?.value ?? '';
    switch (callback.type) {
      case 'NameCallback':
        if (prompt === 'User Name') {
          callback.input[0].value = username;
        } else if (prompt === 'ui_locales') {
          callback.input[0].value = 'en-US';
        }
        break;
      case 'PasswordCallback':
        if (prompt === 'One Time Password') {
          if (!code) {
            return true;
          }
          callback.input[0].value = code;
        } else {
          callback.input[0].value = password;
        }
        break;
      case 'ChoiceCallback':
        // Sign-in method: 0 = Toyota account (not Google, Facebook, Apple).
        callback.input[0].value = 0;
        break;
      case 'ConfirmationCallback':
        // 0 = verify the code (1 would ask a new one).
        callback.input[0].value = 0;
        break;
      case 'TextOutputCallback':
        if (/invalid otp/i.test(prompt)) {
          throw new ToyotaAuthError('Invalid verification code', 'invalid_code');
        }
        break;
      default:
        // HiddenValueCallback (device print...) and the others pass through.
        break;
    }
  }
  return false;
}

export class ToyotaAuth {
  /**
   * @param {object} options
   * @param {typeof fetch} [options.fetch] injectable for the tests
   * @param {object} [options.session] persisted session (tokens + device id)
   * @param {(session: object) => Promise<void>|void} [options.onSession] called
   *   with the new session each time the tokens change (to persist them)
   */
  constructor({ fetch: fetchImpl = globalThis.fetch, session = null, onSession } = {}) {
    this.fetch = fetchImpl;
    this.onSession = onSession;
    this.session = session ? { ...session } : null;
    this.deviceId = session?.device_id ?? randomBytes(32).toString('hex');
    this.pendingStep = null;
    this.refreshing = null;
  }

  /** Every sign-in request, with a deadline. */
  send(url, options) {
    return this.fetch(url, { ...options, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  }

  isLoggedIn() {
    return Boolean(this.session?.refresh_token);
  }

  hasPendingCode() {
    return this.pendingStep !== null;
  }

  getDeviceId() {
    return this.deviceId;
  }

  /**
   * Step 1: walk the sign-in tree with the credentials. Resolves
   * `{ codeRequired: true }` when the server sent a one-time code, or
   * `{ codeRequired: false }` when the account is signed in already.
   */
  async startLogin(username, password) {
    if (!username || !password) {
      throw new ToyotaAuthError('Username and password are required', 'missing_credentials');
    }
    this.pendingStep = null;
    this.credentials = { username, password };
    const result = await this.walkTree({}, { username, password, code: null });
    if (result.pending) {
      this.pendingStep = result.pending;
      return { codeRequired: true };
    }
    await this.finishLogin(result.tokenId);
    return { codeRequired: false };
  }

  /**
   * Step 2: resume the tree with the one-time code the user received.
   */
  async verifyCode(code) {
    if (!this.pendingStep) {
      throw new ToyotaAuthError('No sign-in in progress: send a code first', 'no_pending_login');
    }
    const cleaned = String(code ?? '').trim();
    if (!cleaned) {
      throw new ToyotaAuthError('The verification code is empty', 'invalid_code');
    }
    const step = this.pendingStep;
    this.pendingStep = null;
    const result = await this.walkTree(step, { ...this.credentials, code: cleaned });
    if (result.pending) {
      throw new ToyotaAuthError('Invalid verification code', 'invalid_code');
    }
    await this.finishLogin(result.tokenId);
  }

  async walkTree(firstStep, values) {
    let step = firstStep;
    for (let i = 0; i < MAX_TREE_STEPS; i += 1) {
      if (fillCallbacks(step, values)) {
        return { pending: step };
      }
      const response = await this.send(AUTHENTICATE_URL, {
        method: 'POST',
        headers: {
          'Accept-API-Version': 'resource=2.1, protocol=1.0',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(step),
      });
      if (response.status === 401) {
        throw new ToyotaAuthError('Wrong username, password or code', 'invalid_credentials');
      }
      if (!response.ok) {
        throw new ToyotaAuthError(`Sign-in refused (HTTP ${response.status})`);
      }
      step = await response.json();
      if (step.tokenId) {
        return { tokenId: step.tokenId };
      }
    }
    throw new ToyotaAuthError('Sign-in did not complete');
  }

  async finishLogin(tokenId) {
    const query = new URLSearchParams({
      client_id: CLIENT_ID,
      scope: 'openid profile write',
      response_type: 'code',
      redirect_uri: REDIRECT_URI,
      code_challenge: 'plain',
      code_challenge_method: 'plain',
    });
    const response = await this.send(`${AUTHORIZE_URL}?${query}`, {
      headers: {
        'Accept-API-Version': 'resource=2.1, protocol=1.0',
        Cookie: `iPlanetDirectoryPro=${tokenId}`,
      },
      redirect: 'manual',
    });
    const location = response.headers.get('location');
    if (response.status !== 302 || !location) {
      throw new ToyotaAuthError(`Authorization refused (HTTP ${response.status})`);
    }
    const code = new URL(
      location.replace(/^com\.toyota\.oneapp:\//, 'https://app/'),
    ).searchParams.get('code');
    if (!code) {
      throw new ToyotaAuthError('No authorization code returned');
    }
    await this.requestTokens({ grant_type: 'authorization_code', code });
  }

  async requestTokens(grant) {
    const response = await this.send(ACCESS_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: CLIENT_ID,
        redirect_uri: REDIRECT_URI,
        code_verifier: 'plain',
        ...grant,
      }).toString(),
    });
    if (!response.ok) {
      const expired = grant.grant_type === 'refresh_token';
      throw new ToyotaAuthError(
        expired
          ? 'Session expired, sign in again'
          : `Token request refused (HTTP ${response.status})`,
        expired ? 'session_expired' : 'auth_failed',
      );
    }
    const tokens = await response.json();
    const idToken = tokens.id_token ?? this.session?.id_token;
    const claims = decodeJwtPayload(idToken);
    this.session = {
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token ?? this.session?.refresh_token,
      id_token: idToken,
      guid: claims.sub,
      email: claims.email ?? this.session?.email ?? null,
      expires_at: Date.now() + Number(tokens.expires_in ?? 3600) * 1000,
      device_id: this.deviceId,
    };
    await this.onSession?.(this.session);
  }

  /** A valid access token, refreshed when needed (one refresh at a time). */
  async getAccessToken() {
    if (!this.isLoggedIn()) {
      throw new ToyotaAuthError('Not signed in to the Toyota account', 'not_logged_in');
    }
    if (!this.session.access_token || Date.now() > this.session.expires_at - EXPIRY_MARGIN_MS) {
      this.refreshing ??= this.requestTokens({
        grant_type: 'refresh_token',
        refresh_token: this.session.refresh_token,
      }).finally(() => {
        this.refreshing = null;
      });
      await this.refreshing;
    }
    return this.session.access_token;
  }

  getGuid() {
    return this.session?.guid;
  }

  getEmail() {
    return this.session?.email ?? null;
  }

  async logout() {
    this.session = null;
    this.pendingStep = null;
    await this.onSession?.(null);
  }
}
