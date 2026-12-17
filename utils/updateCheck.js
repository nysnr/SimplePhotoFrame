import { Platform, AppState, Linking } from 'react-native';
import Constants from 'expo-constants';
import { getLocales } from 'expo-localization';

// Soft "new version available" prompt.
//
// Apple has no way to force an update, so the app checks the App Store itself:
// it asks the public iTunes Lookup API for this app's current store version and,
// when the store has a newer one, shows a closable screen (components/
// UpdatePromptHost.js) with a button to the App Store page. It never blocks the
// app: the photo frame keeps working whatever the user chooses.
//
// When it is shown:
//  - the store version is newer than this build, and the device's iOS can run it
//  - not for a version the user chose to skip ("Skip this version")
//  - at most once every REMIND_INTERVAL_MS ("Later", or the screen closing by itself)
// The check runs at start-up (after the ATT screens) and again every
// CHECK_INTERVAL_MS while the app stays open, because a photo frame can run for
// days without being restarted.

export const APP_STORE_ID = '6792314431';
export const APP_STORE_URL = `itms-apps://apps.apple.com/app/id${APP_STORE_ID}`;
export const APP_STORE_WEB_URL = `https://apps.apple.com/app/id${APP_STORE_ID}`;

const STATE_KEY = 'simplephotoframe.updatePrompt.v1';
export const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
export const REMIND_INTERVAL_MS = 3 * 24 * 60 * 60 * 1000;
const LOOKUP_TIMEOUT_MS = 10_000;

// --- Pure helpers (unit-tested in scripts/update-check.test.cjs) -------------

const toParts = (v) =>
  String(v ?? '')
    .trim()
    .split('.')
    .map((p) => parseInt(p, 10))
    .map((n) => (Number.isFinite(n) ? n : 0));

// Returns 1 if a > b, -1 if a < b, 0 if equal. "1.0" equals "1.0.0".
export const compareVersions = (a, b) => {
  const pa = toParts(a);
  const pb = toParts(b);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const x = pa[i] || 0;
    const y = pb[i] || 0;
    if (x > y) return 1;
    if (x < y) return -1;
  }
  return 0;
};

const isVersionString = (v) => typeof v === 'string' && /^\d+(\.\d+)*$/.test(v.trim());

// Picks the store version out of an iTunes Lookup response body.
export const parseLookupResponse = (json) => {
  const result = json && Array.isArray(json.results) ? json.results[0] : null;
  if (!result || !isVersionString(result.version)) return null;
  return {
    version: result.version.trim(),
    minimumOsVersion: isVersionString(result.minimumOsVersion) ? result.minimumOsVersion.trim() : null,
  };
};

export const shouldShowUpdatePrompt = ({ currentVersion, store, osVersion, state, now }) => {
  if (!store || !isVersionString(currentVersion)) return false;
  if (compareVersions(store.version, currentVersion) <= 0) return false;
  if (store.minimumOsVersion && isVersionString(String(osVersion ?? ''))
    && compareVersions(osVersion, store.minimumOsVersion) < 0) {
    return false;
  }
  const s = state || {};
  if (s.skippedVersion && compareVersions(s.skippedVersion, store.version) === 0) return false;
  if (typeof s.lastPromptAt === 'number' && now - s.lastPromptAt < REMIND_INTERVAL_MS) return false;
  return true;
};

// Applies the user's choice ('update' | 'later' | 'skip' | null) to the saved state.
export const nextStateAfterChoice = (state, choice, storeVersion, now) => {
  const next = { ...(state || {}), lastPromptAt: now };
  if (choice === 'skip') next.skippedVersion = storeVersion;
  return next;
};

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

const loadState = async () => {
  try {
    const AS = await loadAsyncStorage();
    const raw = AS ? await AS.getItem(STATE_KEY) : null;
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

const saveState = async (state) => {
  try {
    const AS = await loadAsyncStorage();
    if (AS) await AS.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    // ignore: worst case the prompt shows again later
  }
};

// --- App Store lookup --------------------------------------------------------

const deviceRegion = () => {
  try {
    const code = getLocales()?.[0]?.regionCode;
    return typeof code === 'string' && /^[A-Za-z]{2}$/.test(code) ? code.toLowerCase() : null;
  } catch {
    return null;
  }
};

export const buildLookupUrl = (country, nowMs) => {
  const params = [`id=${APP_STORE_ID}`];
  if (country) params.push(`country=${country}`);
  // The lookup endpoint is cached by a CDN; a changing parameter gets a fresh answer.
  params.push(`_=${nowMs}`);
  return `https://itunes.apple.com/lookup?${params.join('&')}`;
};

const fetchJson = async (url) => {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), LOOKUP_TIMEOUT_MS) : null;
  try {
    const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
};

export const fetchStoreVersion = async () => {
  const now = Date.now();
  const region = deviceRegion();
  // The app is not sold in every storefront (e.g. EU), so fall back to the
  // default (US) storefront when the device's own region has no result.
  let store = region ? parseLookupResponse(await fetchJson(buildLookupUrl(region, now))) : null;
  if (!store) store = parseLookupResponse(await fetchJson(buildLookupUrl(null, now)));
  return store;
};

// --- Presenter (components/UpdatePromptHost registers one) ------------------

let presenter = null;

export const setUpdatePromptPresenter = (fn) => {
  presenter = fn;
  return () => {
    if (presenter === fn) presenter = null;
  };
};

export const openAppStorePage = async () => {
  try {
    await Linking.openURL(APP_STORE_URL);
  } catch {
    try {
      await Linking.openURL(APP_STORE_WEB_URL);
    } catch {
      // nothing else to try
    }
  }
};

const currentAppVersion = () => String(Constants?.expoConfig?.version || '');

let checking = false;

// One check. Resolves with what happened, for logs and tests.
export const runUpdateCheck = async ({ getLanguage } = {}) => {
  if (Platform.OS !== 'ios' || checking) return 'skipped';
  checking = true;
  try {
    const store = await fetchStoreVersion();
    const state = await loadState();
    const now = Date.now();
    const show = shouldShowUpdatePrompt({
      currentVersion: currentAppVersion(),
      store,
      osVersion: String(Platform.Version ?? ''),
      state,
      now,
    });
    if (!show || !presenter) return 'none';
    // Save before showing, so a crash or kill while it is open does not show it
    // again on the next launch.
    await saveState(nextStateAfterChoice(state, null, store.version, now));
    const choice = await presenter({
      language: typeof getLanguage === 'function' ? getLanguage() : undefined,
      storeVersion: store.version,
    });
    await saveState(nextStateAfterChoice(state, choice, store.version, Date.now()));
    if (choice === 'update') await openAppStorePage();
    return choice || 'closed';
  } catch {
    return 'error';
  } finally {
    checking = false;
  }
};

// Runs a check now and then every CHECK_INTERVAL_MS while the app is in the
// foreground. Returns a stop function.
export const startUpdateChecks = ({ getLanguage } = {}) => {
  if (Platform.OS !== 'ios') return () => {};
  let lastCheckAt = 0;
  let stopped = false;
  const check = () => {
    if (stopped || AppState.currentState !== 'active') return;
    lastCheckAt = Date.now();
    runUpdateCheck({ getLanguage });
  };
  check();
  const timer = setInterval(check, CHECK_INTERVAL_MS);
  const sub = AppState.addEventListener('change', (next) => {
    if (next === 'active' && Date.now() - lastCheckAt >= CHECK_INTERVAL_MS) check();
  });
  return () => {
    stopped = true;
    clearInterval(timer);
    sub?.remove?.();
  };
};
