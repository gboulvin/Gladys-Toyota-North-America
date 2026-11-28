// -----------------------------------------------------------------------------
// Integration configuration.
//
// Filled in by the user in Gladys, from the `config_schema` of
// `gladys-assistant-integration.json`. This module only provides the defaults
// and normalizes the received object, so the rest of the code never deals
// with `undefined` or with numbers typed as strings.
// -----------------------------------------------------------------------------

export const UNIT_SYSTEMS = { IMPERIAL: 'imperial', METRIC: 'metric' };

// Toyota throttles the accounts that poll too often: 5 minutes minimum.
export const MIN_POLL_FREQUENCY = 300;
export const MAX_POLL_FREQUENCY = 3600;

// Defaults: they MUST stay consistent with the `default` values declared in
// the `config_schema` of the manifest (checked by test/manifest.test.js).
export const DEFAULT_CONFIG = {
  username: '',
  password: '',
  unit_system: UNIT_SYSTEMS.IMPERIAL,
  poll_frequency: 600,
  low_level_threshold: 15,
};

function clamp(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, number));
}

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const source = raw ?? {};
  return {
    ...DEFAULT_CONFIG,
    ...source,
    username: String(source.username ?? '').trim(),
    password: String(source.password ?? ''),
    unit_system:
      source.unit_system === UNIT_SYSTEMS.METRIC ? UNIT_SYSTEMS.METRIC : UNIT_SYSTEMS.IMPERIAL,
    poll_frequency: clamp(
      source.poll_frequency ?? DEFAULT_CONFIG.poll_frequency,
      MIN_POLL_FREQUENCY,
      MAX_POLL_FREQUENCY,
      DEFAULT_CONFIG.poll_frequency,
    ),
    low_level_threshold: clamp(
      source.low_level_threshold ?? DEFAULT_CONFIG.low_level_threshold,
      1,
      90,
      DEFAULT_CONFIG.low_level_threshold,
    ),
  };
}
