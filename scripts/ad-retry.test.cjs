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
  const source = fs.readFileSync(filename, 'utf8').replace(
    "import('react-native-google-mobile-ads')",
    "Promise.resolve(require('react-native-google-mobile-ads'))",
  );
  const { code } = babel.transformSync(source, {
    filename,
    configFile: false,
    babelrc: false,
    plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'],
  });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', '__DEV__', code)(
    (id) => mocks[id] ?? require(id),
    module,
    module.exports,
    false,
  );
  return module.exports;
}

test('banner retry policy uses short startup retries, then waits 15 minutes', () => {
  const { getBannerRetryDelayMs } = loadSource('utils/adRetryPolicy.js');
  assert.deepEqual(
    [1, 2, 3, 4, 5, 20].map(getBannerRetryDelayMs),
    [1000, 2000, 4000, 900000, 900000, 900000],
  );
});

test('TestFlight profile selects Google test ad units', () => {
  const eas = JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', 'eas.json'), 'utf8'));
  assert.equal(eas.build.testflight.env.EXPO_PUBLIC_ENABLE_ADS, 'test');

  const previousMode = process.env.EXPO_PUBLIC_ENABLE_ADS;
  process.env.EXPO_PUBLIC_ENABLE_ADS = 'test';
  try {
    const adsConfig = loadSource('config/adsConfig.js', {
      'react-native': { Platform: { OS: 'ios' } },
      'expo-constants': { expoConfig: { extra: {} } },
    });
    assert.equal(adsConfig.getBannerAdUnitId('ios'), 'ca-app-pub-3940256099942544/2934735716');
  } finally {
    if (previousMode === undefined) delete process.env.EXPO_PUBLIC_ENABLE_ADS;
    else process.env.EXPO_PUBLIC_ENABLE_ADS = previousMode;
  }
});

function bannerModule({ isPad = false, sdkInit = Promise.resolve(), premium = false } = {}) {
  let mounts = 0;
  let loads = 0;
  const dimensions = isPad ? { width: 1024, height: 1366 } : { width: 390, height: 844 };
  const Banner = React.forwardRef((props, ref) => {
    React.useImperativeHandle(ref, () => ({ load() { loads += 1; } }), []);
    React.useEffect(() => {
      mounts += 1;
    }, []);
    return React.createElement('MockBanner', props);
  });

  const AdBanner = loadSource('components/ads/AdBanner.js', {
    'react-native': {
      View: 'View',
      Text: 'Text',
      Platform: { OS: 'ios', isPad },
      InteractionManager: {
        runAfterInteractions: (callback) => {
          callback();
          return { cancel() {} };
        },
      },
      AppState: { addEventListener: () => ({ remove() {} }) },
      useWindowDimensions: () => dimensions,
    },
    'expo-constants': { executionEnvironment: 'standalone', expoConfig: { extra: {} } },
    '../../config/adsConfig': {
      ENABLE_ADS: true,
      BANNER_AD_UNIT_ID: 'test-unit',
      BANNER_APP_REFRESH_ENABLED: true,
      BANNER_REFRESH_IPAD_MS: 600000,
      BANNER_REFRESH_IPHONE_MS: 180000,
    },
    '../../utils/attManager': {
      getAttStatus: async () => 'authorized',
      subscribeAttStatus: () => () => {},
    },
    '../../utils/devTestAds': {
      loadDevTestAds: async () => false,
      subscribeDevTestAds: () => () => {},
    },
    '../../utils/mobileAdsInit': { waitForMobileAdsInit: () => sdkInit },
    '../../utils/adRetryPolicy': loadSource('utils/adRetryPolicy.js'),
    '../../utils/premium': {
      isPremium: () => premium,
      isPremiumLoaded: () => true,
      loadPremium: async () => premium,
      subscribePremium: () => () => {},
    },
    'react-native-google-mobile-ads': {
      BannerAd: Banner,
      BannerAdSize: { ANCHORED_ADAPTIVE_BANNER: 'ANCHORED_ADAPTIVE_BANNER' },
    },
  }).default;

  return { AdBanner, getMountCount: () => mounts, getLoadCount: () => loads };
}

async function simulateRepeatedNoFill(t, { isPad = false } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 100000 });
  const banner = bannerModule({ isPad });
  let root;

  await act(async () => {
    root = create(React.createElement(banner.AdBanner));
  });
  await act(async () => {
    root.root.findAllByType('View').find((node) => node.props.onLayout).props.onLayout({
      nativeEvent: { layout: { width: isPad ? 1024 : 390 } },
    });
  });
  await act(async () => t.mock.timers.tick(1200));
  assert.equal(banner.getMountCount(), 1, 'initial ad request mounts once');

  for (const [index, delayMs] of [1000, 2000, 4000].entries()) {
    const ad = root.root.findByType('MockBanner');
    await act(async () => ad.props.onAdFailedToLoad({ code: 'no-fill' }));
    await act(async () => t.mock.timers.tick(delayMs - 1));
    assert.equal(banner.getMountCount(), index + 1, 'must wait for the configured quick backoff');
    await act(async () => t.mock.timers.tick(1));
    assert.equal(banner.getMountCount(), index + 2, 'one retry occurs when the backoff expires');
  }

  const fourthFailureAd = root.root.findByType('MockBanner');
  await act(async () => fourthFailureAd.props.onAdFailedToLoad({ code: 'no-fill' }));
  await act(async () => t.mock.timers.tick(14 * 60 * 1000 + 59 * 1000));
  assert.equal(banner.getMountCount(), 4, 'long retry delay suppresses repeated no-fill requests');
  await act(async () => t.mock.timers.tick(1000));
  assert.equal(banner.getMountCount(), 5, 'a single retry occurs after 15 minutes');

  const fifthFailureAd = root.root.findByType('MockBanner');
  await act(async () => fifthFailureAd.props.onAdFailedToLoad({ code: 'no-fill' }));
  await act(async () => t.mock.timers.tick(30_000));
  assert.equal(banner.getMountCount(), 5, 'the next failure does not return to a 30-second loop');

  await act(async () => root.unmount());
}

test('iPhone: simulated repeated no-fill does not retry every 30 seconds indefinitely', async (t) => {
  await simulateRepeatedNoFill(t, { isPad: false });
});

test('iPad: simulated repeated no-fill does not retry every 30 seconds indefinitely', async (t) => {
  await simulateRepeatedNoFill(t, { isPad: true });
});

for (const device of [
  { name: 'iPhone', isPad: false, intervalMs: 180000 },
  { name: 'iPad', isPad: true, intervalMs: 600000 },
]) {
  test(`${device.name}: periodic refresh uses its configured interval`, async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 100000 });
    const banner = bannerModule({ isPad: device.isPad });
    let root;

    await act(async () => {
      root = create(React.createElement(banner.AdBanner));
    });
    await act(async () => {
      root.root.findAllByType('View').find((node) => node.props.onLayout).props.onLayout({
        nativeEvent: { layout: { width: device.isPad ? 1024 : 390 } },
      });
    });
    await act(async () => t.mock.timers.tick(1200));
    const ad = root.root.findByType('MockBanner');
    await act(async () => ad.props.onAdLoaded({ width: device.isPad ? 1024 : 390, height: 50 }));

    await act(async () => t.mock.timers.tick(device.intervalMs - 1));
    assert.equal(banner.getLoadCount(), 0, 'must not refresh before the configured interval');
    await act(async () => t.mock.timers.tick(1));
    assert.equal(banner.getLoadCount(), 1, 'refreshes once at the configured interval');

    await act(async () => root.unmount());
  });
}

test('banner waits for mobileAds().initialize() before its first request', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 100000 });
  let finishInit;
  const sdkInit = new Promise((resolve) => { finishInit = resolve; });
  const banner = bannerModule({ sdkInit });
  let root;

  await act(async () => {
    root = create(React.createElement(banner.AdBanner));
  });
  await act(async () => {
    root.root.findAllByType('View').find((node) => node.props.onLayout).props.onLayout({
      nativeEvent: { layout: { width: 390 } },
    });
  });
  await act(async () => t.mock.timers.tick(5000));
  assert.equal(banner.getMountCount(), 0, 'no ad request before the SDK has initialised');

  await act(async () => finishInit());
  assert.equal(banner.getMountCount(), 1, 'the first request starts once initialisation finishes');

  await act(async () => root.unmount());
});

test('initializeMobileAds uses the default export and records adapter statuses', async () => {
  const calls = [];
  const adapters = [{ name: 'GADMediationAdapterUnity', description: '', state: 1 }];
  const instance = {
    setRequestConfiguration: async (config) => { calls.push(['config', config]); },
    initialize: async () => { calls.push(['initialize']); return adapters; },
    openAdInspector: async () => { calls.push(['inspector']); },
  };
  const MobileAds = () => instance;
  const init = loadSource('utils/mobileAdsInit.js', {
    '../config/adsConfig': { AD_TEST_DEVICE_IDS: ['abc'] },
    // Same shape as react-native-google-mobile-ads 16.x: default + MobileAds, no lower-case mobileAds.
    'react-native-google-mobile-ads': { default: MobileAds, MobileAds },
  });

  assert.equal(init.getMobileAdsInitState().status, 'idle');
  const waited = init.waitForMobileAdsInit();
  assert.equal(await init.initializeMobileAds(), true);
  assert.equal(await init.initializeMobileAds(), true, 'second call reuses the first result');
  assert.deepEqual(calls, [['config', { testDeviceIdentifiers: ['abc'] }], ['initialize']]);
  const state = await waited;
  assert.equal(state.status, 'done');
  assert.deepEqual(state.adapters, adapters);

  await init.openAdInspector();
  assert.deepEqual(calls.at(-1), ['inspector']);
});

test('initializeMobileAds reports failure instead of silently skipping', async () => {
  const init = loadSource('utils/mobileAdsInit.js', {
    '../config/adsConfig': { AD_TEST_DEVICE_IDS: [] },
    'react-native-google-mobile-ads': {},
  });
  assert.equal(await init.initializeMobileAds(), false);
  const state = await init.waitForMobileAdsInit();
  assert.equal(state.status, 'failed');
  assert.match(state.error, /MobileAds export not found/);
});

test('waitAtMost: ads start after the time limit even if the ATT screen is never answered', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const init = loadSource('utils/mobileAdsInit.js', {
    '../config/adsConfig': { AD_TEST_DEVICE_IDS: [] },
    'react-native-google-mobile-ads': {},
  });
  assert.equal(init.ATT_WAIT_FOR_ADS_MS, 15_000);

  // ATT screen left open: never settles.
  let settled = null;
  init.waitAtMost(new Promise(() => {}), init.ATT_WAIT_FOR_ADS_MS).then((v) => { settled = v; });
  t.mock.timers.tick(14_999);
  await Promise.resolve();
  assert.equal(settled, null, 'still waiting just before the limit');
  t.mock.timers.tick(1);
  await Promise.resolve();
  assert.equal(settled, false, 'gives up waiting at the limit');

  // ATT answered quickly, or the flow failed: no waiting for the limit.
  assert.equal(await init.waitAtMost(Promise.resolve('ok'), init.ATT_WAIT_FOR_ADS_MS), true);
  assert.equal(await init.waitAtMost(Promise.reject(new Error('x')), init.ATT_WAIT_FOR_ADS_MS), true);
});

test('paid version: no banner is mounted and the slot collapses to 0', async () => {
  const banner = bannerModule({ premium: true });
  const heights = [];
  let root;
  await act(async () => {
    root = create(React.createElement(banner.AdBanner, { onHeightChange: (h) => heights.push(h) }));
  });
  assert.equal(root.toJSON(), null);
  assert.equal(banner.getMountCount(), 0);
  assert.ok(heights.includes(0));
});
