# Toyota North America

Control and monitor your Toyota from Gladys Assistant, through the account of
the **Toyota app** (formerly Toyota Entune / Remote Connect).

> **Available countries:** United States 🇺🇸 and Canada 🇨🇦 only. Toyota
> vehicles sold in Europe, Asia or elsewhere use other Toyota services and are
> not supported by this integration. **Lexus** vehicles are not supported.

This is a **cloud** integration: Gladys talks to the Toyota servers on the
internet, never directly to the vehicle.

## Prerequisites

- A Toyota account with your vehicle added in the Toyota app.
- A vehicle with connected services (2018 or newer in most cases; 2017–2019
  Entune vehicles are supported too).
- The **Remote Connect** subscription for locks, remote engine start, hazard
  lights, door, window, trunk and hood status. Without it, you only get the
  odometer, fuel level, range and tire pressures.
- Gladys Assistant 5.3.0 or later.

## Configuration

1. Open the **Configuration** tab of the integration.
2. Type the **email** and **password** of your Toyota account, pick your
   **units** (miles/psi or km/kPa), then click **Save**.
3. Click **Sign in — step 1: send a code**. Toyota sends you a verification
   code by email or SMS, as when you sign in to the Toyota app.
4. Type the code in **Sign in — step 2: verify the code** and click the
   button. The message says how many vehicles were found.
5. Open the **Discovery** tab and add your vehicles.

The session is kept in the integration storage: you do not need to sign in
again after a restart. If Toyota ends the session (password changed, very long
inactivity), the Configuration screen says so: repeat steps 3 and 4.

The **refresh interval** (10 minutes by default, 5 minutes minimum) sets how
often each vehicle is read. Reading more often does not make the vehicle
report more often, and Toyota throttles accounts that poll too fast.

## Features of the vehicle device

| Feature                               | Requires       |
| ------------------------------------- | -------------- |
| Odometer, fuel level, range, speed    | —              |
| Tire pressure (4 tires)               | —              |
| Door lock (controllable)              | Remote Connect |
| Remote engine start (controllable)    | Remote Connect |
| Hazard lights (controllable)          | Remote Connect |
| Doors open, windows open, trunk, hood | Remote Connect |
| Battery level, electric range, charge | Plug-in / EV   |

The hazard lights are not reported by Toyota: their state is the last command
sent from Gladys. After a command, the vehicle is read again about 45 seconds
later to confirm its real state.

## Actions of the Configuration screen

- **Sign in — step 1 / step 2** — see above.
- **Refresh the vehicles now** — asks every vehicle to upload a fresh status
  and reads it, and refreshes the vehicle list (a new car on the account).
- **Sign out** — deletes the Toyota session from Gladys.

## Scenes

Triggers (category **Integrations** of the scene editor):

- **Vehicle locked or unlocked** — filter on the vehicle and the new state.
  Variables: `{{triggerEvent.data.state}}` (`locked` / `unlocked`),
  `{{triggerEvent.data.vehicle}}`.
- **Remote engine started or stopped**.
- **Charging started or stopped** (plug-in hybrids and electric vehicles),
  with `{{triggerEvent.data.battery_level}}`.
- **Low fuel** / **Low battery** — the level went below the threshold of the
  configuration (15 % by default), once per crossing.

A change made from Gladys itself (lock from a scene, from the dashboard…) does
not fire these triggers, so a scene cannot loop.

Actions:

- **Send a command to a Toyota** — lock, unlock, start or stop the engine,
  hazard lights on or off, or refresh the status. Output `success` is `false`
  for a vehicle without Remote Connect.
- **Get the status of a Toyota** — makes the lock state, doors, windows,
  engine, fuel, battery, charge, range, odometer and position available to the
  next actions (for example: "every evening at 10 pm, if the car is unlocked,
  lock it and send me a message").

## Dashboard

Add the **Toyota vehicle** widget and pick a vehicle in its settings. It shows
the fuel or battery level, the range and the odometer (live), the lock, doors,
windows, engine and charge status, the time of the last report, and buttons to
lock/unlock, start/stop the engine (with a confirmation) and open the position
of the vehicle on a map.

## Troubleshooting

- **"Toyota refused the email, password or code"** — check the credentials in
  the Toyota app, save them again, then redo both sign-in steps. A code is
  valid for a few minutes only.
- **No vehicle found** — the vehicle must be added to the account in the
  Toyota app. Vehicles older than 2017 have no connected services.
- **Locks and doors never update** — the Remote Connect subscription is
  required; the trial included with the vehicle may have expired.
- **Values are old** — a parked vehicle only reports when it wakes up. Use
  **Refresh the vehicles now** to ask it for a fresh status.
- Check the integration logs (Integrations → Toyota North America → Logs).
  Passwords, codes and tokens are never written to the logs.
