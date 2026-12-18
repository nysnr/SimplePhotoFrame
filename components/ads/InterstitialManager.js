// Full-screen (interstitial) ad.
//
// Hard rule: never during a slideshow. Layers of protection:
//   1. It is only ever asked to show right after the user taps Close in
//      Settings / Help or stops the slideshow (App.js). No timers, so a frame
//      left running on its own never gets one.
//   2. showIfReady() never waits for an ad to load. If none is loaded yet it
//      starts loading and gives up for this time, so there is no window in
//      which the user could start a slideshow before the ad appears.
//   3. Immediately before show(), with no await in between, it asks the app's
//      screen guard (setInterstitialScreenGuard): no slideshow running or
//      starting, Settings / Help closed. No guard registered = no ad.
//   4. The app must be in the foreground and none of our own prompts (ATT,
//      update) may be open.
//   5. Frequency (utils/interstitialPolicy.js): 5 min apart, 3 a day, none in
//      the first session. Stored on the device, so a restart does not reset it.
// The developer test-ads switch (utils/devTestAds.js) swaps in Google's demo
// unit, so the developer's own devices never show live interstitials.

import { AppState } from 'react-native';
import {
  getInterstitialAdUnitId,
  getTestInterstitialAdUnitId,
  ENABLE_ADS,
} from '../../config/adsConfig';
import { checkFrequency, recordShown } from '../../utils/interstitialPolicy';
import { isAnyOverlayOpen } from '../../utils/overlayState';
import { waitForMobileAdsInit } from '../../utils/mobileAdsInit';
import { loadDevTestAds, subscribeDevTestAds } from '../../utils/devTestAds';
import { getAttStatus, subscribeAttStatus } from '../../utils/attManager';
import { isPremium, isPremiumLoaded } from '../../utils/premium';

const STATE_KEY = 'simplephotoframe.interstitial.v1';
// A loaded interstitial expires after an hour; reload before that.
const MAX_AD_AGE_MS = 50 * 60 * 1000;

let interstitialAd = null;
let adLoaded = false;
let loadedAt = 0;
let loadInProgress = false;
let isShowing = false;
let screenGuard = null;
let stored = null; // persisted { day, count, lastShownAt, firstSeenAt }
let storedLoading = null;
let firstSession = false;
let subscribed = false;

function log(msg, extra) {
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    if (extra !== undefined) console.log(`[Interstitial] ${msg}`, extra);
    else console.log(`[Interstitial] ${msg}`);
  }
}

// --- Storage -----------------------------------------------------------------

const loadAsyncStorage = async () => {
  try {
    if (globalThis.expo?.modules?.AsyncStorage) return globalThis.expo.modules.AsyncStorage;
    const mod = await import('@react-native-async-storage/async-storage');
    return mod.default || mod;
  } catch {
    return null;
  }
};

const ensureStored = () => {
  if (stored) return Promise.resolve(stored);
  if (!storedLoading) {
    storedLoading = (async () => {
      let value = {};
      try {
        const AS = await loadAsyncStorage();
        const raw = AS ? await AS.getItem(STATE_KEY) : null;
        value = raw ? JSON.parse(raw) || {} : {};
      } catch {
        value = {};
      }
      if (!value.firstSeenAt) {
        // First launch with this feature: no interstitial during this session.
        firstSession = true;
        value = { ...value, firstSeenAt: Date.now() };
        saveStored(value);
      }
      stored = value;
      return stored;
    })();
  }
  return storedLoading;
};

const saveStored = async (value) => {
  try {
    const AS = await loadAsyncStorage();
    if (AS) await AS.setItem(STATE_KEY, JSON.stringify(value));
  } catch {
    // ignore: worst case the cap is counted from zero again
  }
};

// --- Ad object -----------------------------------------------------------------

const dropAd = () => {
  if (isShowing) return;
  interstitialAd = null;
  adLoaded = false;
  loadInProgress = false;
};

const subscribeOnce = () => {
  if (subscribed) return;
  subscribed = true;
  // Switching the test-ads switch or the ATT answer changes the ad request,
  // so throw away the loaded ad and load a fresh one next time.
  try { subscribeDevTestAds(() => dropAd()); } catch {}
  try { subscribeAttStatus(() => dropAd()); } catch {}
};

const resolveUnitId = async () => {
  if (!getInterstitialAdUnitId()) return null;
  const devTest = await loadDevTestAds().catch(() => false);
  return devTest ? getTestInterstitialAdUnitId() : getInterstitialAdUnitId();
};

const createAd = async () => {
  const unitId = await resolveUnitId();
  if (!unitId) {
    log('createAd: no unitId');
    return null;
  }
  let personalized = false;
  try {
    personalized = (await getAttStatus()) === 'authorized';
  } catch {
    personalized = false;
  }
  try {
    const { InterstitialAd, AdEventType } = require('react-native-google-mobile-ads');
    const ad = InterstitialAd.createForAdRequest(unitId, {
      requestNonPersonalizedAdsOnly: !personalized,
    });
    ad.addAdEventListener(AdEventType.LOADED, () => {
      if (interstitialAd !== ad) return;
      log('event: LOADED');
      adLoaded = true;
      loadedAt = Date.now();
      loadInProgress = false;
    });
    ad.addAdEventListener(AdEventType.CLOSED, () => {
      log('event: CLOSED -> preload next');
      isShowing = false;
      if (interstitialAd === ad) {
        adLoaded = false;
        InterstitialManager.preload();
      }
    });
    ad.addAdEventListener(AdEventType.ERROR, (error) => {
      log('event: ERROR', error);
      isShowing = false;
      if (interstitialAd === ad) {
        adLoaded = false;
        loadInProgress = false;
      }
    });
    return ad;
  } catch (e) {
    log('createAd failed', e);
    return null;
  }
};

// The app registers a function that returns true only while it is safe to
// cover the screen (no slideshow running or starting, Settings / Help closed).
export const setInterstitialScreenGuard = (fn) => {
  screenGuard = typeof fn === 'function' ? fn : null;
  return () => {
    if (screenGuard === fn) screenGuard = null;
  };
};

const screenIsSafe = () => {
  if (!screenGuard) return false;
  try {
    if (screenGuard() !== true) return false;
  } catch {
    return false;
  }
  if (AppState.currentState !== 'active') return false;
  if (isAnyOverlayOpen()) return false;
  return true;
};

export class InterstitialManager {
  static isEnabled() {
    if (!ENABLE_ADS) return false;
    // Paid version: no ads. Before the stored state is read, also no ads.
    if (!isPremiumLoaded() || isPremium()) return false;
    return !!getInterstitialAdUnitId();
  }

  static async preload() {
    if (!InterstitialManager.isEnabled()) return;
    subscribeOnce();
    if (adLoaded && Date.now() - loadedAt < MAX_AD_AGE_MS) return;
    if (loadInProgress) return;
    loadInProgress = true;
    try {
      // Same as the banner: request only after initialize(), so the bidding
      // adapters (Unity, Liftoff) can take part.
      await waitForMobileAdsInit();
      if (adLoaded && Date.now() - loadedAt >= MAX_AD_AGE_MS) dropAd();
      if (!interstitialAd) interstitialAd = await createAd();
      if (interstitialAd && typeof interstitialAd.load === 'function') {
        loadInProgress = true;
        adLoaded = false;
        log('preload: load()');
        interstitialAd.load();
      } else {
        loadInProgress = false;
      }
    } catch (e) {
      log('preload error', e);
      loadInProgress = false;
    }
  }

  // Returns true when an ad was shown. Never waits for loading.
  static async showIfReady(options = {}) {
    const reason = options.reason || 'unknown';
    if (!InterstitialManager.isEnabled()) return false;
    if (isShowing) return false;

    const state = await ensureStored();
    const now = Date.now();
    const freq = checkFrequency(state, now, { firstSession });
    if (!freq.ok) {
      log(`skip (${reason}): ${freq.reason}`);
      return false;
    }

    if (!interstitialAd || !adLoaded || now - loadedAt >= MAX_AD_AGE_MS) {
      log(`skip (${reason}): not loaded`);
      InterstitialManager.preload();
      return false;
    }

    // Last check, with nothing asynchronous between it and show().
    if (!screenIsSafe()) {
      log(`skip (${reason}): screen not safe`);
      return false;
    }

    const ad = interstitialAd;
    isShowing = true;
    try {
      await ad.show();
      adLoaded = false;
      stored = recordShown(stored, now);
      saveStored(stored);
      log(`shown (${reason})`);
      return true;
    } catch (e) {
      log('show error', e);
      isShowing = false;
      dropAd();
      return false;
    }
  }
}

// Tests only.
export const __resetInterstitialForTests = () => {
  interstitialAd = null;
  adLoaded = false;
  loadedAt = 0;
  loadInProgress = false;
  isShowing = false;
  screenGuard = null;
  stored = null;
  storedLoading = null;
  firstSession = false;
  subscribed = false;
};
