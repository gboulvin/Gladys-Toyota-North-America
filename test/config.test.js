import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, normalizeConfig } from '../src/config.js';

test('normalizeConfig returns the defaults when called with no argument', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
  assert.deepEqual(normalizeConfig(null), DEFAULT_CONFIG);
});

test('normalizeConfig keeps the user values and trims the email', () => {
  const config = normalizeConfig({
    username: ' jane@example.com ',
    password: 'secret',
    unit_system: 'metric',
  });
  assert.equal(config.username, 'jane@example.com');
  assert.equal(config.password, 'secret');
  assert.equal(config.unit_system, 'metric');
});

test('normalizeConfig coerces and bounds the numbers coming from a form', () => {
  assert.equal(normalizeConfig({ poll_frequency: '900' }).poll_frequency, 900);
  assert.equal(normalizeConfig({ poll_frequency: 30 }).poll_frequency, 300, '5 minutes minimum');
  assert.equal(normalizeConfig({ poll_frequency: 'abc' }).poll_frequency, 600);
  assert.equal(normalizeConfig({ low_level_threshold: '20' }).low_level_threshold, 20);
});

test('an unknown unit system falls back to imperial', () => {
  assert.equal(normalizeConfig({ unit_system: 'nautical' }).unit_system, 'imperial');
});
