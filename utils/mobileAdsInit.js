// Google Mobile Ads SDK start-up, shared by the whole app.
//
// Bug fixed in v1.0.14: the old code looked for `mod.default?.mobileAds ||
// mod.mobileAds`, but react-native-google-mobile-ads exports the accessor as
// `default` and `MobileAds` (capital M). The lookup always returned undefined,
// so neither setRequestConfiguration() nor initialize() ever ran. Banners still
// loaded because the native SDK starts lazily on the first request, but the
// mediation adapters (Unity Ads, Liftoff) were never initialised and Ad
// Inspector showed "No Adapters Found".
//
// Banners must wait for waitForMobileAdsInit() before their first request so
// the adapters are ready to produce bidding signals.

import { AD_TEST_DEVICE_IDS } from '../config/adsConfig';

// AdapterStatus.state from the native SDK: 1 = Ready, 0 = NotReady.
export const ADAPTER_STATE_READY = 1;

let state = {
  status: 'idle', // 'idle' | 'pending' | 'done' | 'failed'
  adapters: [], // [{ name, description, state }]
  error: null,
  startedAt: 0,
  finishedAt: 0,
};
let initPromise = null;
let settleWaiters = [];
const listeners = new Set();

const update = (patch) => {
  state = { ...state, ...patch };
  listeners.forEach((fn) => {
    try { fn(state); } catch {}
  });
  if (state.status === 'done' || state.status === 'failed') {
    const waiters = settleWaiters;
    settleWaiters = [];
    waiters.forEach((resolve) => resolve(state));
  }
};

const resolveMobileAds = (mod) => {
  const fn = mod?.default ?? mod?.MobileAds;
  return typeof fn === 'function' ? fn : null;
};

const loadMobileAds = async () => {
  const mod = await import('react-native-google-mobile-ads');
  return resolveMobileAds(mod);
};

// How long start-up waits for the ATT screens before initialising ads anyway.
// The ATT explanation / settings reminder stay open until someone taps a button,
// and a photo frame is often left alone: without this limit, banners (which wait
// for initialize()) would never load for that whole run of the app.
export const ATT_WAIT_FOR_ADS_MS = 15_000;

// Resolves with true when `promise` settles within `ms`, false on timeout.
// Never rejects.
export const waitAtMost = (promise, ms) => new Promise((resolve) => {
  const timer = setTimeout(() => resolve(false), ms);
  Promise.resolve(promise).then(
    () => { clearTimeout(timer); resolve(true); },
    () => { clearTimeout(timer); resolve(true); },
  );
});

export const getMobileAdsInitState = () => state;

export const subscribeMobileAdsInit = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

// Resolves once initialize() has finished (successfully or not). Never rejects.
export const waitForMobileAdsInit = () => {
  if (state.status === 'done' || state.status === 'failed') return Promise.resolve(state);
  return new Promise((resolve) => settleWaiters.push(resolve));
};

// Idempotent: the first call starts the SDK, later calls return the same result.
// Returns true when initialize() completed.
export const initializeMobileAds = () => {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    update({ status: 'pending', startedAt: Date.now(), error: null });
    try {
      const mobileAds = await loadMobileAds();
      if (!mobileAds) throw new Error('MobileAds export not found');
      // Pin the developer's own devices to test ads. This must be applied before
      // initialize() so it is in effect for every request.
      if (AD_TEST_DEVICE_IDS.length > 0) {
        try {
          await mobileAds().setRequestConfiguration({ testDeviceIdentifiers: AD_TEST_DEVICE_IDS });
        } catch {
          // Non-fatal: fall through so ads still initialise.
        }
      }
      const adapters = await mobileAds().initialize();
      update({
        status: 'done',
        adapters: Array.isArray(adapters) ? adapters : [],
        finishedAt: Date.now(),
      });
      return true;
    } catch (e) {
      update({
        status: 'failed',
        error: String(e?.message || e),
        finishedAt: Date.now(),
      });
      return false;
    }
  })();
  return initPromise;
};

// Opens Google's Ad Inspector. Only works on devices registered as test devices
// in the AdMob console.
export const openAdInspector = async () => {
  const mobileAds = await loadMobileAds();
  if (!mobileAds) throw new Error('MobileAds export not found');
  return mobileAds().openAdInspector();
};
