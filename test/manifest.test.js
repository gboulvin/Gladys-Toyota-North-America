// -----------------------------------------------------------------------------
// Consistency checks between `gladys-assistant-integration.json`, the code and
// the documentation. The store indexer validates the manifest, but nothing
// there knows which handlers the code registers — these tests keep both in
// sync, and catch the store rules that are easiest to miss.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DEFAULT_CONFIG } from '../src/config.js';
import { ACTIONS } from '../src/handlers.js';
import { LANGUAGES, MESSAGE_KEYS, t } from '../src/i18n.js';
import { TRIGGERS } from '../src/integration.js';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { WIDGETS } from '../src/widgets.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));

const keysOf = (list) => (list ?? []).map((entry) => entry.key);

// Minimum version of the manifest `gladys_version` range, e.g. [5, 3, 0].
function minGladysVersion() {
  const match = manifest.gladys_version.match(/>=\s*(\d+)\.(\d+)\.(\d+)/);
  assert.ok(match, 'gladys_version must declare a minimum version');
  return match.slice(1).map(Number);
}

function isAtLeast(version, required) {
  for (let i = 0; i < required.length; i += 1) {
    if (version[i] !== required[i]) {
      return version[i] > required[i];
    }
  }
  return true;
}

// Every multi-language text of the manifest, with its path.
function collectTexts(node, path = '', out = []) {
  const TEXT_KEYS = ['label', 'description', 'placeholder'];
  if (Array.isArray(node)) {
    node.forEach((item, index) => collectTexts(item, `${path}[${index}]`, out));
  } else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      if (TEXT_KEYS.includes(key) && path !== '') {
        out.push({ path: `${path}.${key}`, value });
      } else {
        collectTexts(value, `${path}.${key}`, out);
      }
    }
  }
  return out;
}

test('every text of the manifest is translated in English, French, German and Spanish', () => {
  const texts = [{ path: 'description', value: manifest.description }, ...collectTexts(manifest)];
  assert.ok(texts.length > 50);
  for (const { path, value } of texts) {
    assert.equal(typeof value, 'object', `${path} must be a multi-language object`);
    for (const lang of LANGUAGES) {
      assert.ok(value[lang]?.trim(), `${path}.${lang} is missing`);
    }
  }
});

test('every runtime message is translated in the four languages', () => {
  for (const key of MESSAGE_KEYS) {
    const message = t(key);
    assert.deepEqual(Object.keys(message).sort(), [...LANGUAGES].sort(), key);
  }
});

test('the catalog description holds 10 to 100 characters per language', () => {
  for (const [lang, text] of Object.entries(manifest.description)) {
    assert.ok(
      text.length >= 10 && text.length <= 100,
      `description.${lang} has ${text.length} characters (10 to 100 allowed)`,
    );
  }
});

test('widget labels hold 3 to 30 characters and descriptions at most 100', () => {
  for (const widget of manifest.widgets) {
    for (const [lang, text] of Object.entries(widget.label)) {
      assert.ok(text.length >= 3 && text.length <= 30, `widget label.${lang}`);
    }
    for (const [lang, text] of Object.entries(widget.description ?? {})) {
      assert.ok(text.length <= 100, `widget description.${lang} has ${text.length} characters`);
    }
  }
});

test('a cloud integration for the United States and Canada', () => {
  assert.deepEqual(manifest.transports, ['cloud']);
  assert.deepEqual(manifest.countries, ['US', 'CA']);
  assert.ok(manifest.keywords.length <= 10);
  for (const keyword of manifest.keywords) {
    assert.ok(keyword.length >= 2 && keyword.length <= 30, keyword);
  }
});

test('the declared fields match the minimum Gladys version', () => {
  // countries and keywords: 5.3.0; widgets, scene triggers and actions: 5.1.0;
  // categories: 4.86.0. Older cores reject the unknown fields.
  assert.ok(isAtLeast(minGladysVersion(), [5, 3, 0]), manifest.gladys_version);
  assert.ok(manifest.categories.length >= 1 && manifest.categories.length <= 3);
});

test('every manifest action has a handler, and vice versa', () => {
  assert.deepEqual(keysOf(manifest.actions).sort(), Object.keys(ACTIONS).sort());
});

test('every scene_actions key has a handler, and vice versa', () => {
  assert.deepEqual(keysOf(manifest.scene_actions).sort(), Object.keys(SCENE_ACTIONS).sort());
});

test('every widget has a content handler, and vice versa', () => {
  assert.deepEqual(keysOf(manifest.widgets).sort(), Object.keys(WIDGETS).sort());
});

test('every scene trigger the code fires is declared, and vice versa', () => {
  assert.deepEqual(keysOf(manifest.scene_triggers).sort(), Object.values(TRIGGERS).sort());
});

test('config_schema defaults stay consistent with DEFAULT_CONFIG', () => {
  for (const field of manifest.config_schema) {
    if (field.type === 'section') {
      assert.equal(field.default, undefined);
      assert.ok(!(field.key in DEFAULT_CONFIG));
      continue;
    }
    assert.ok(field.key in DEFAULT_CONFIG, `${field.key} has no default in src/config.js`);
    if (field.default !== undefined) {
      assert.equal(DEFAULT_CONFIG[field.key], field.default, field.key);
    }
  }
});

test('the password is a secret field', () => {
  assert.equal(manifest.config_schema.find((f) => f.key === 'password').type, 'secret');
});

test('the manifest version is the package version, and the image is tagged with it', () => {
  assert.equal(manifest.version, pkg.version, 'manifest version must match package.json');
  assert.ok(
    manifest.docker_image.endsWith(`:${manifest.version}`),
    `docker_image must be tagged :${manifest.version}, got "${manifest.docker_image}"`,
  );
});

test('the user documentation exists in the four languages', async () => {
  for (const lang of LANGUAGES) {
    const doc = await readFile(new URL(`../docs/${lang}.md`, import.meta.url), 'utf8');
    assert.ok(doc.length >= 300, `docs/${lang}.md must hold at least 300 characters`);
  }
});
