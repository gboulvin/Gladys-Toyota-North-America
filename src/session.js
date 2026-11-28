// -----------------------------------------------------------------------------
// Persistence of the Toyota session (tokens + device id) in /data, the only
// writable volume of the container: a restart of the integration must not ask
// the user for a new verification code.
//
// The file holds secrets: it is written with 0600 permissions and its content
// is never logged.
// -----------------------------------------------------------------------------

import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export function sessionPath() {
  return join(process.env.TOYOTA_DATA_DIR || '/data', 'toyota-session.json');
}

/** The saved session, or `null` when there is none (or it is unreadable). */
export async function loadSession(path = sessionPath()) {
  try {
    const session = JSON.parse(await readFile(path, 'utf8'));
    return session?.refresh_token ? session : null;
  } catch {
    return null;
  }
}

/** Save the session, or delete the file when `session` is null (sign out). */
export async function saveSession(session, path = sessionPath()) {
  if (!session) {
    await rm(path, { force: true });
    return;
  }
  await mkdir(join(path, '..'), { recursive: true });
  await writeFile(path, JSON.stringify(session), { mode: 0o600 });
}
