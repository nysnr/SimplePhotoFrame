// Interstitial rules: never during a slideshow, never waits for loading,
// frequency limits survive a restart. Run: npm run test:interstitial
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const babel = require('@babel/core');

function loadSource(relativePath, mocks = {}) {
  const filename = path.resolve(__dirname, '..', relativePath);
  const { code } = babel.transformSync(fs.readFileSync(filename, 'utf8'), {
    filename,
    configFile: false,
    babelrc: false,
    plugins: ['@babel/plugin-transform-modules-commonjs'],
  });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', code)(
    (id) => {
      if (id in mocks) return mocks[id];
      throw new Error(`unexpected require: ${id}`);
    },
    module,
    module.exports,
  );
  return module.exports;
}

const policy = loadSource('utils/interstitialPolicy.js');
const MIN = 60 * 1000;
const tick = () => new Promise((r) => setImmediate(r));

// Builds a fresh InterstitialManager ("one app launch") sharing `store`
// (the device's AsyncStorage) with earlier launches.
function launch({ store = new Map(), devTest = false, enabled = true, premium = false, premiumLoaded = true } = {}) {
  const ads = [];
  const appState = { currentState: 'active' };
  const overlay = loadSource('utils/overlayState.js');
  global.expo = {
    modules: {
      AsyncStorage: {
        getItem: async (k) => (store.has(k) ? store.get(k) : null),
        setItem: async (k, v) => { store.set(k, v); },
      },
    },
  };
  const AdEventType = { LOADED: 'loaded', CLOSED: 'closed', ERROR: 'error' };
  const gma = {
    AdEventType,
    InterstitialAd: {
      createForAdRequest(unitId, options) {
        const listeners = {};
        const ad = {
          unitId,
          options,
          loads: 0,
          shows: 0,
          addAdEventListener(type, fn) { listeners[type] = fn; },
          load() { this.loads += 1; },
          async show() { this.shows += 1; },
          emit(type, arg) { listeners[type]?.(arg); },
        };
        ads.push(ad);
        return ad;
      },
    },
  };
  const mod = loadSource('components/ads/InterstitialManager.js', {
    'react-native': { AppState: appState },
    '../../config/adsConfig': {
      ENABLE_ADS: true,
      getInterstitialAdUnitId: () => (enabled ? 'PROD-UNIT' : null),
      getTestInterstitialAdUnitId: () => 'TEST-UNIT',
    },
    '../../utils/interstitialPolicy': policy,
    '../../utils/overlayState': overlay,
    '../../utils/mobileAdsInit': { waitForMobileAdsInit: async () => ({ status: 'done' }) },
    '../../utils/devTestAds': {
      loadDevTestAds: async () => devTest,
      subscribeDevTestAds: () => () => {},
    },
    '../../utils/attManager': {
      getAttStatus: async () => 'authorized',
      subscribeAttStatus: () => () => {},
    },
    'react-native-google-mobile-ads': gma,
    '../../utils/premium': { isPremium: () => premium, isPremiumLoaded: () => premiumLoaded },
  });
  const M = mod.InterstitialManager;
  // Loads an ad and fires LOADED.
  const loadAd = async () => {
    await M.preload();
    await tick();
    ads[ads.length - 1].emit('loaded');
  };
  const shows = () => ads.reduce((n, a) => n + a.shows, 0);
  return { mod, M, ads, appState, overlay, store, loadAd, shows };
}

// A device that has already had its first session.
function seasonedStore() {
  const store = new Map();
  store.set('simplephotoframe.interstitial.v1', JSON.stringify({ firstSeenAt: 1 }));
  return store;
}

test('policy: 5 minutes apart, 3 a day, resets the next day', () => {
  const t0 = new Date(2026, 11, 18, 9, 0).getTime();
  assert.equal(policy.checkFrequency({}, t0).ok, true);
  let s = policy.recordShown({}, t0);
  assert.equal(policy.checkFrequency(s, t0 + 4 * MIN).reason, 'cooldown');
  assert.equal(policy.checkFrequency(s, t0 + 5 * MIN).ok, true);
  s = policy.recordShown(s, t0 + 10 * MIN);
  s = policy.recordShown(s, t0 + 20 * MIN);
  assert.equal(policy.checkFrequency(s, t0 + 60 * MIN).reason, 'daily-cap');
  const tomorrow = new Date(2026, 11, 19, 9, 0).getTime();
  assert.equal(policy.checkFrequency(s, tomorrow).ok, true);
  assert.equal(policy.recordShown(s, tomorrow).count, 1);
});

test('policy: none in the first session, none when the clock went backwards', () => {
  const now = Date.now();
  assert.equal(policy.checkFrequency({}, now, { firstSession: true }).reason, 'first-session');
  assert.equal(policy.checkFrequency({ lastShownAt: now + MIN }, now).reason, 'clock-skew');
});

test('shows after the user closes a screen when everything is safe', async () => {
  const app = launch({ store: seasonedStore() });
  app.mod.setInterstitialScreenGuard(() => true);
  await app.loadAd();
  assert.equal(await app.M.showIfReady({ reason: 'settings-close' }), true);
  assert.equal(app.shows(), 1);
  assert.equal(app.ads[0].unitId, 'PROD-UNIT');
});

test('never during a slideshow: guard says no -> no ad', async () => {
  const app = launch({ store: seasonedStore() });
  let slideshow = true;
  app.mod.setInterstitialScreenGuard(() => !slideshow);
  await app.loadAd();
  assert.equal(await app.M.showIfReady({ reason: 'slideshow-close' }), false);
  assert.equal(app.shows(), 0);
  slideshow = false;
  assert.equal(await app.M.showIfReady({ reason: 'slideshow-close' }), true);
});

test('no guard registered (or guard throws) -> no ad', async () => {
  const app = launch({ store: seasonedStore() });
  await app.loadAd();
  assert.equal(await app.M.showIfReady({ reason: 'help-close' }), false);
  app.mod.setInterstitialScreenGuard(() => { throw new Error('boom'); });
  assert.equal(await app.M.showIfReady({ reason: 'help-close' }), false);
  app.mod.setInterstitialScreenGuard(() => 'yes'); // only `true` counts
  assert.equal(await app.M.showIfReady({ reason: 'help-close' }), false);
  assert.equal(app.shows(), 0);
});

test('never waits for loading: not loaded -> gives up at once, and never shows later on its own', async () => {
  const app = launch({ store: seasonedStore() });
  app.mod.setInterstitialScreenGuard(() => true);
  assert.equal(await app.M.showIfReady({ reason: 'settings-close' }), false);
  await tick();
  assert.ok(app.ads.length === 1 && app.ads[0].loads === 1, 'started loading');
  app.ads[0].emit('loaded'); // arrives after the user may have started a slideshow
  await tick();
  assert.equal(app.shows(), 0);
});

test('not over our own prompts, not in the background', async () => {
  const app = launch({ store: seasonedStore() });
  app.mod.setInterstitialScreenGuard(() => true);
  await app.loadAd();
  app.overlay.setOverlayOpen('update', true);
  assert.equal(await app.M.showIfReady({ reason: 'help-close' }), false);
  app.overlay.setOverlayOpen('update', false);
  app.appState.currentState = 'background';
  assert.equal(await app.M.showIfReady({ reason: 'help-close' }), false);
  app.appState.currentState = 'active';
  assert.equal(await app.M.showIfReady({ reason: 'help-close' }), true);
});

test('first launch shows nothing; the next launch can', async () => {
  const store = new Map();
  const first = launch({ store });
  first.mod.setInterstitialScreenGuard(() => true);
  await first.loadAd();
  assert.equal(await first.M.showIfReady({ reason: 'settings-close' }), false);
  await tick();

  const second = launch({ store });
  second.mod.setInterstitialScreenGuard(() => true);
  await second.loadAd();
  assert.equal(await second.M.showIfReady({ reason: 'settings-close' }), true);
});

test('cooldown and daily cap survive a restart', async () => {
  const store = seasonedStore();
  const a = launch({ store });
  a.mod.setInterstitialScreenGuard(() => true);
  await a.loadAd();
  assert.equal(await a.M.showIfReady({ reason: 'settings-close' }), true);
  await tick();

  const b = launch({ store }); // app restarted right away
  b.mod.setInterstitialScreenGuard(() => true);
  await b.loadAd();
  assert.equal(await b.M.showIfReady({ reason: 'settings-close' }), false, 'cooldown kept');

  const today = policy.dayKey(Date.now());
  store.set('simplephotoframe.interstitial.v1', JSON.stringify({ firstSeenAt: 1, day: today, count: 3, lastShownAt: 0 }));
  const c = launch({ store });
  c.mod.setInterstitialScreenGuard(() => true);
  await c.loadAd();
  assert.equal(await c.M.showIfReady({ reason: 'settings-close' }), false, 'daily cap kept');
});

test('only one at a time; the next one loads after it closes', async () => {
  const app = launch({ store: seasonedStore() });
  app.mod.setInterstitialScreenGuard(() => true);
  await app.loadAd();
  assert.equal(await app.M.showIfReady({ reason: 'settings-close' }), true);
  assert.equal(await app.M.showIfReady({ reason: 'help-close' }), false);
  app.ads[0].emit('closed');
  await tick();
  assert.equal(app.ads[0].loads, 2);
});

test('developer test-ads switch uses the Google demo unit', async () => {
  const app = launch({ store: seasonedStore(), devTest: true });
  await app.M.preload();
  await tick();
  assert.equal(app.ads[0].unitId, 'TEST-UNIT');
});

test('disabled -> nothing is loaded or shown', async () => {
  const app = launch({ store: seasonedStore(), enabled: false });
  app.mod.setInterstitialScreenGuard(() => true);
  await app.M.preload();
  assert.equal(await app.M.showIfReady({ reason: 'settings-close' }), false);
  assert.equal(app.ads.length, 0);
});

test('paid version (or paid state not read yet) -> no interstitial', async () => {
  for (const opts of [{ premium: true }, { premiumLoaded: false }]) {
    const app = launch({ store: seasonedStore(), ...opts });
    app.mod.setInterstitialScreenGuard(() => true);
    await app.M.preload();
    assert.equal(await app.M.showIfReady({ reason: 'settings-close' }), false);
    assert.equal(app.ads.length, 0);
  }
});
