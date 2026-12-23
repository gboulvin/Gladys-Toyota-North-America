// -----------------------------------------------------------------------------
// An in-memory Toyota server, served through an injected `fetch`: the tests
// never touch the network. It plays the ForgeRock sign-in tree (credentials,
// then a one-time code), the OAuth2 token endpoint and the API endpoints the
// integration reads, and records every request.
// -----------------------------------------------------------------------------

import { ACCESS_TOKEN_URL, AUTHENTICATE_URL, AUTHORIZE_URL } from '../../src/toyota/auth.js';
import { API_GATEWAY } from '../../src/toyota/client.js';

export const VIN = 'JTMABCDE1PJ000001';
export const EV_VIN = 'JTMBEV00XPJ000002';
export const GUID = 'guid-1234';
export const CODE = '123456';

const b64 = (object) => Buffer.from(JSON.stringify(object)).toString('base64url');
export const fakeJwt = (claims) => `${b64({ alg: 'none' })}.${b64(claims)}.sig`;

export function telemetry(overrides = {}) {
  return {
    odometer: { value: 10000, unit: 'mi' },
    fuelLevel: 50,
    distanceToEmpty: { value: 200, unit: 'mi' },
    speed: { value: 0, unit: 'mph' },
    flTirePressure: { value: 35, unit: 'psi' },
    frTirePressure: { value: 35, unit: 'psi' },
    rlTirePressure: { value: 34, unit: 'psi' },
    rrTirePressure: { value: 34, unit: 'psi' },
    vehicleLocation: { latitude: 40.7128, longitude: -74.006 },
    lastTimestamp: '2026-11-28T10:00:00Z',
    ...overrides,
  };
}

const door = (category, section, open, locked) => ({
  category,
  sections: [
    {
      section,
      values: [{ value: open ? 'Open' : 'Closed' }, { value: locked ? 'Locked' : 'Unlocked' }],
    },
  ],
});

export function remoteStatus({ locked = true, doorOpen = false, windowOpen = false } = {}) {
  return {
    latitude: 40.75,
    longitude: -73.99,
    occurrenceDate: '2026-11-28T10:05:00Z',
    vehicleStatus: [
      door('Driver Side', 'Door', doorOpen, locked),
      door('Passenger Side', 'Door', false, locked),
      {
        category: 'Driver Side',
        sections: [{ section: 'Window', values: [{ value: windowOpen ? 'Open' : 'Closed' }] }],
      },
      { category: 'Other', sections: [{ section: 'Hatch', values: [{ value: 'Closed' }] }] },
      { category: 'Other', sections: [{ section: 'Hood', values: [{ value: 'Closed' }] }] },
    ],
  };
}

export function createFakeToyota({ requireCode = true, vehicles } = {}) {
  const server = {
    requests: [],
    commands: [],
    vehicles: vehicles ?? [
      {
        vin: VIN,
        generation: '21MM',
        remoteSubscriptionStatus: 'ACTIVE',
        evVehicle: false,
        modelName: 'RAV4',
        modelYear: '2023',
        region: 'US',
        nickName: 'Family RAV4',
      },
    ],
    telemetry: { [VIN]: telemetry(), [EV_VIN]: telemetry({ fuelLevel: 60 }) },
    remote: { [VIN]: remoteStatus(), [EV_VIN]: remoteStatus() },
    engine: { [VIN]: { status: '0' }, [EV_VIN]: { status: '0' } },
    electric: {
      [EV_VIN]: {
        vehicleInfo: {
          chargeInfo: {
            chargeRemainingAmount: 80,
            evDistance: 30,
            evDistanceUnit: 'mi',
            connectorStatus: 5,
            remainingChargeTime: 0,
          },
        },
      },
    },
    failApi: false,
    rejectRefresh: false,
    rejectTokenRefresh: false,
    tokenRequests: 0,
  };

  const json = (body, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

  async function authenticate(body) {
    const step = JSON.parse(body);
    if (!step.callbacks) {
      return json({
        authId: 'a1',
        callbacks: [
          { type: 'NameCallback', output: [{ value: 'User Name' }], input: [{ value: '' }] },
          { type: 'PasswordCallback', output: [{ value: 'Password' }], input: [{ value: '' }] },
        ],
      });
    }
    const values = Object.fromEntries(
      step.callbacks.map((cb) => [cb.output?.[0]?.value, cb.input?.[0]?.value]),
    );
    if ('Password' in values) {
      if (values['User Name'] !== 'jane@example.com' || values.Password !== 'secret') {
        return json({ code: 401, message: 'Login failure' }, 401);
      }
      if (!requireCode) {
        return json({ tokenId: 'sso-token' });
      }
      return json({
        authId: 'a2',
        callbacks: [
          {
            type: 'PasswordCallback',
            output: [{ value: 'One Time Password' }],
            input: [{ value: '' }],
          },
          { type: 'ConfirmationCallback', output: [{ value: 'Verify' }], input: [{ value: 1 }] },
        ],
      });
    }
    if ('One Time Password' in values) {
      return values['One Time Password'] === CODE
        ? json({ tokenId: 'sso-token' })
        : json({ code: 401, message: 'Invalid OTP' }, 401);
    }
    return json({ code: 400 }, 400);
  }

  function tokens() {
    server.tokenRequests += 1;
    return json({
      access_token: `access-${server.tokenRequests}`,
      refresh_token: `refresh-${server.tokenRequests}`,
      id_token: fakeJwt({ sub: GUID, email: 'jane@example.com' }),
      expires_in: 3600,
    });
  }

  function api(method, path, headers, body) {
    if (server.failApi) {
      return json({ message: 'unavailable' }, 503);
    }
    if (headers.authorization !== `Bearer access-${server.tokenRequests}`) {
      return json({ message: 'unauthorized' }, 401);
    }
    const vin = headers.vin;
    switch (`${method} ${path}`) {
      case 'GET v2/vehicle/guid':
        return json({ status: 'SUCCESS', payload: server.vehicles });
      case 'GET v2/telemetry':
        return json({ payload: server.telemetry[vin] });
      case 'GET v1/global/remote/status':
      case 'GET v2/legacy/remote/status':
        return json({ payload: server.remote[vin] });
      case 'GET v1/global/remote/engine-status':
      case 'GET v1/legacy/remote/engine-status':
        return json({ payload: server.engine[vin] });
      case 'GET v2/electric/status':
        return server.electric[vin] ? json({ payload: server.electric[vin] }) : json({}, 404);
      case 'POST v1/global/remote/refresh-status':
      case 'POST v1/legacy/remote/refresh-status':
        return server.rejectRefresh ? json({}, 500) : json({ payload: { returnCode: '000000' } });
      case 'POST v1/global/remote/command':
      case 'POST v1/legacy/remote/command':
        server.commands.push({ vin, path, body: JSON.parse(body) });
        return json({ payload: { returnCode: '000000' } });
      default:
        return json({ message: `no route ${method} ${path}` }, 404);
    }
  }

  server.fetch = async (input, init = {}) => {
    const url = String(input);
    const method = init.method ?? 'GET';
    const headers = Object.fromEntries(
      Object.entries(init.headers ?? {}).map(([key, value]) => [key.toLowerCase(), value]),
    );
    server.requests.push({ method, url, headers, body: init.body, signal: init.signal });
    if (url === AUTHENTICATE_URL) {
      return authenticate(init.body);
    }
    if (url.startsWith(AUTHORIZE_URL)) {
      return headers.cookie === 'iPlanetDirectoryPro=sso-token'
        ? new Response(null, {
            status: 302,
            headers: { location: 'com.toyota.oneapp:/oauth2Callback?code=auth-code' },
          })
        : json({}, 400);
    }
    if (url === ACCESS_TOKEN_URL) {
      const form = new URLSearchParams(init.body);
      if (form.get('grant_type') === 'refresh_token' && server.rejectTokenRefresh) {
        return json({ error: 'invalid_grant' }, 400);
      }
      return tokens();
    }
    if (url.startsWith(API_GATEWAY)) {
      return api(method, url.slice(API_GATEWAY.length), headers, init.body);
    }
    return json({}, 404);
  };

  return server;
}
