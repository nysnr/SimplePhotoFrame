const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const babel = require('@babel/core');
const React = require('react');
const { create, act } = require('react-test-renderer');

global.IS_REACT_ACT_ENVIRONMENT = true;

function loadSource(relativePath, mocks = {}) {
  const filename = path.resolve(__dirname, '..', relativePath);
  const { code } = babel.transformSync(fs.readFileSync(filename, 'utf8'), {
    filename,
    configFile: false,
    babelrc: false,
    plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'],
  });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', code)(
    (id) => mocks[id] ?? require(id),
    module,
    module.exports,
  );
  return module.exports;
}

const DAY = 24 * 60 * 60 * 1000;

function makeEnv({ appVersion = '1.0.14', osVersion = '17.2', region = 'JP', lookup = {} } = {}) {
  const opened = [];
  const fetched = [];
  const store = new Map();
  global.expo = {
    modules: {
      AsyncStorage: {
        getItem: async (k) => (store.has(k) ? store.get(k) : null),
        setItem: async (k, v) => { store.set(k, v); },
      },
    },
  };
  global.fetch = async (url) => {
    fetched.push(url);
    const country = /country=(\w+)/.exec(url)?.[1] || 'default';
    const body = lookup[country];
    if (body === undefined) return { ok: false, json: async () => ({}) };
    return { ok: true, json: async () => body };
  };
  const reactNative = {
    Platform: { OS: 'ios', Version: osVersion },
    AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) },
    Linking: { openURL: async (u) => { opened.push(u); } },
  };
  const mod = loadSource('utils/updateCheck.js', {
    'react-native': reactNative,
    'expo-constants': { __esModule: true, default: { expoConfig: { version: appVersion } } },
    'expo-localization': { getLocales: () => [{ regionCode: region }] },
  });
  return { mod, opened, fetched, store };
}

const storeResult = (version, minimumOsVersion = '15.1') => ({ results: [{ version, minimumOsVersion }] });

test('compareVersions orders dotted versions numerically', () => {
  const { mod } = makeEnv();
  assert.equal(mod.compareVersions('1.0.14', '1.0.9'), 1);
  assert.equal(mod.compareVersions('1.0.9', '1.0.14'), -1);
  assert.equal(mod.compareVersions('1.0', '1.0.0'), 0);
  assert.equal(mod.compareVersions('2.0.0', '1.99.99'), 1);
});

test('parseLookupResponse ignores empty or malformed answers', () => {
  const { mod } = makeEnv();
  assert.equal(mod.parseLookupResponse({ resultCount: 0, results: [] }), null);
  assert.equal(mod.parseLookupResponse(null), null);
  assert.equal(mod.parseLookupResponse({ results: [{ version: 'beta' }] }), null);
  assert.deepEqual(mod.parseLookupResponse(storeResult('1.0.15', '15.1')), { version: '1.0.15', minimumOsVersion: '15.1' });
});

test('shouldShowUpdatePrompt: only for a newer store version the device can install', () => {
  const { mod } = makeEnv();
  const now = 100 * DAY;
  const base = { currentVersion: '1.0.14', osVersion: '17.2', state: {}, now };
  assert.equal(mod.shouldShowUpdatePrompt({ ...base, store: { version: '1.0.15' } }), true);
  assert.equal(mod.shouldShowUpdatePrompt({ ...base, store: { version: '1.0.14' } }), false);
  assert.equal(mod.shouldShowUpdatePrompt({ ...base, store: { version: '1.0.13' } }), false);
  assert.equal(mod.shouldShowUpdatePrompt({ ...base, store: null }), false);
  // iOS too old for the new version
  assert.equal(mod.shouldShowUpdatePrompt({ ...base, osVersion: '15.1', store: { version: '1.0.15', minimumOsVersion: '16.0' } }), false);
});

test('shouldShowUpdatePrompt: respects "skip this version" and the reminder interval', () => {
  const { mod } = makeEnv();
  const now = 100 * DAY;
  const base = { currentVersion: '1.0.14', osVersion: '17.2', now, store: { version: '1.0.15' } };
  assert.equal(mod.shouldShowUpdatePrompt({ ...base, state: { skippedVersion: '1.0.15' } }), false);
  // A later version shows again even after skipping the previous one
  assert.equal(mod.shouldShowUpdatePrompt({ ...base, store: { version: '1.0.16' }, state: { skippedVersion: '1.0.15' } }), true);
  assert.equal(mod.shouldShowUpdatePrompt({ ...base, state: { lastPromptAt: now - DAY } }), false);
  assert.equal(mod.shouldShowUpdatePrompt({ ...base, state: { lastPromptAt: now - 3 * DAY } }), true);
});

test('runUpdateCheck shows the prompt and opens the App Store on "update"', async () => {
  const { mod, opened, fetched } = makeEnv({ lookup: { jp: storeResult('1.0.15') } });
  const calls = [];
  mod.setUpdatePromptPresenter(async (opts) => { calls.push(opts); return 'update'; });
  const result = await mod.runUpdateCheck({ getLanguage: () => 'ja' });
  assert.equal(result, 'update');
  assert.deepEqual(calls, [{ language: 'ja', storeVersion: '1.0.15' }]);
  assert.deepEqual(opened, [mod.APP_STORE_URL]);
  assert.match(fetched[0], /^https:\/\/itunes\.apple\.com\/lookup\?id=6792314431&country=jp&_=\d+$/);
});

test('runUpdateCheck falls back to the default storefront when the region has no result', async () => {
  const { mod, fetched } = makeEnv({ region: 'DE', lookup: { de: { resultCount: 0, results: [] }, default: storeResult('1.0.15') } });
  mod.setUpdatePromptPresenter(async () => 'later');
  assert.equal(await mod.runUpdateCheck(), 'later');
  assert.equal(fetched.length, 2);
  assert.doesNotMatch(fetched[1], /country=/);
});

test('runUpdateCheck does nothing when already up to date or the lookup fails', async () => {
  const upToDate = makeEnv({ lookup: { jp: storeResult('1.0.14') } });
  let shown = 0;
  upToDate.mod.setUpdatePromptPresenter(async () => { shown += 1; return 'later'; });
  assert.equal(await upToDate.mod.runUpdateCheck(), 'none');

  const offline = makeEnv({ lookup: {} });
  offline.mod.setUpdatePromptPresenter(async () => { shown += 1; return 'later'; });
  assert.equal(await offline.mod.runUpdateCheck(), 'none');
  assert.equal(shown, 0);
});

test('"skip" stops the prompt for that version; "later" waits before asking again', async () => {
  const env = makeEnv({ lookup: { jp: storeResult('1.0.15') } });
  const answer = 'skip';
  let shown = 0;
  env.mod.setUpdatePromptPresenter(async () => { shown += 1; return answer; });
  assert.equal(await env.mod.runUpdateCheck(), 'skip');
  // Pretend the reminder interval has passed: still hidden because it was skipped.
  const saved = JSON.parse(env.store.get('simplephotoframe.updatePrompt.v1'));
  assert.equal(saved.skippedVersion, '1.0.15');
  env.store.set('simplephotoframe.updatePrompt.v1', JSON.stringify({ ...saved, lastPromptAt: 0 }));
  assert.equal(await env.mod.runUpdateCheck(), 'none');
  assert.equal(shown, 1);

  const env2 = makeEnv({ lookup: { jp: storeResult('1.0.15') } });
  let shown2 = 0;
  env2.mod.setUpdatePromptPresenter(async () => { shown2 += 1; return 'later'; });
  assert.equal(await env2.mod.runUpdateCheck(), 'later');
  assert.equal(await env2.mod.runUpdateCheck(), 'none'); // within 3 days
  assert.equal(shown2, 1);
});

function loadHost(presenterBox) {
  const host = loadSource('components/UpdatePromptHost.js', {
    'react-native': {
      Modal: (p) => React.createElement('Modal', p, p.children),
      View: (p) => React.createElement('View', p, p.children),
      Text: (p) => React.createElement('Text', p, p.children),
      ScrollView: (p) => React.createElement('ScrollView', p, p.children),
      TouchableOpacity: (p) => React.createElement('TouchableOpacity', p, p.children),
      StyleSheet: { create: (s) => s },
    },
    '../utils/updateCheck': {
      setUpdatePromptPresenter: (fn) => { presenterBox.fn = fn; return () => { presenterBox.fn = null; }; },
    },
  });
  return host;
}

const textOf = (renderer) => renderer.root.findAll((n) => n.type === 'Text').map((n) => n.props.children).flat().join('|');

test('UpdatePromptHost shows the localized text and resolves with the tapped button', async () => {
  const box = {};
  const { default: Host } = loadHost(box);
  let renderer;
  await act(async () => { renderer = create(React.createElement(Host)); });
  let promise;
  await act(async () => { promise = box.fn({ language: 'ja', storeVersion: '1.0.15' }); });
  assert.match(textOf(renderer), /新しいバージョンがあります/);
  assert.match(textOf(renderer), /1\.0\.15/);
  const buttons = renderer.root.findAll((n) => n.type === 'TouchableOpacity');
  assert.equal(buttons.length, 3);
  await act(async () => { buttons[2].props.onPress(); });
  assert.equal(await promise, 'skip');
  assert.equal(renderer.toJSON(), null);
});

test('UpdatePromptHost closes by itself as "later" so it never covers the photos for long', async () => {
  const box = {};
  const { default: Host, AUTO_CLOSE_MS } = loadHost(box);
  const realSetTimeout = global.setTimeout;
  const timers = [];
  global.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
  try {
    let renderer;
    await act(async () => { renderer = create(React.createElement(Host)); });
    let promise;
    await act(async () => { promise = box.fn({ language: 'xx', storeVersion: '1.0.15' }); });
    assert.match(textOf(renderer), /A new version is available/); // unknown language falls back to English
    const autoClose = timers.find((t) => t.ms === AUTO_CLOSE_MS);
    assert.ok(autoClose, 'auto-close timer is set');
    await act(async () => { autoClose.fn(); });
    assert.equal(await promise, 'later');
  } finally {
    global.setTimeout = realSetTimeout;
  }
});
