# Security policy

## Reporting a vulnerability

Please do **not** report a security problem in a public issue, pull request or
forum post: this integration can lock, unlock and start a vehicle.

Report it privately through GitHub instead: open the **Security** tab of this
repository, then **Report a vulnerability**.

No such button? Private reporting is not enabled yet: open an issue that only
asks the maintainer for a private contact, without any detail of the problem,
and send the report there.

Include, when you can:

- the version of the integration and of Gladys;
- what an attacker can do, and the steps to reproduce it;
- the log lines that help (remove emails, VINs, positions and tokens first).

The fix ships as a new version of the integration, and the advisory is
published once users can update.

## How the integration handles your data

- The Toyota password is stored by Gladys in a `secret` configuration field
  and only sent to the Toyota sign-in server
  (`login.toyotadriverslogin.com`).
- The Toyota session (OAuth2 tokens and a random device id) is stored in
  `/data/toyota-session.json`, readable by the integration only (mode `0600`).
  **Sign out** in the Configuration screen deletes it.
- Verification codes, passwords and tokens are never logged; VINs are logged
  by their last four characters only.
- The integration only talks to the Toyota servers
  (`login.toyotadriverslogin.com`, `onecdn.telematicsct.com`) and to Gladys.

## Supported versions

Only the latest release receives security fixes: update the integration from
Gladys before reporting a problem.

## Scope

In scope: the code of this repository and the Docker image it publishes.

Out of scope: Gladys Assistant itself (see its
[security policy](https://github.com/GladysAssistant/Gladys/security/policy)),
the Toyota app and the Toyota connected services.
