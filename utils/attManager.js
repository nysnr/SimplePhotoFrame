import { Platform, AppState, Linking } from 'react-native';
import Constants from 'expo-constants';
import { AD_TEST_DEVICE_IDS } from '../config/adsConfig';

const ATT_STATUS_KEY = 'simplephotoframe.attConsentStatus.v2';
const ATT_PROMPTED_KEY = 'simplephotoframe.attPromptedAt.v2';
// Settings reminder for users who already declined tracking. Shown at most once
// per app version (first launch after an update); "never" stops it for good.
const ATT_REMINDER_VERSION_KEY = 'simplephotoframe.attReminderVersion.v1';
const ATT_REMINDER_OPTOUT_KEY = 'simplephotoframe.attReminderOptOut.v1';

const STATUS_NOT_DETERMINED = 'notDetermined';
const STATUS_RESTRICTED = 'restricted';
const STATUS_DENIED = 'denied';
const STATUS_AUTHORIZED = 'authorized';

const LEGACY_KEYS = [
  'simplephotoframe.attConsentStatus',
  'simplephotoframe.attPromptedAt',
  'spf:att:consent:status',
  'spf:att:prompted:at',
];

const loadAsyncStorage = async () => {
  try {
    if (globalThis.expo?.modules?.AsyncStorage) return globalThis.expo.modules.AsyncStorage;
    const mod = await import('@react-native-async-storage/async-storage');
    return mod.default || mod;
  } catch {
    return null;
  }
};

const storageGet = async (key, fallback = undefined) => {
  try {
    const AS = await loadAsyncStorage();
    if (!AS) return fallback;
    const res = await AS.getItem(key);
    return res == null ? fallback : res;
  } catch {
    return fallback;
  }
};

// Bug fix (v1.0.13): the previous helper called AS.setItem(key) without the
// value, so nothing was ever persisted and every banner believed the user had
// not authorized tracking.
const storageSet = async (key, value) => {
  try {
    const AS = await loadAsyncStorage();
    if (!AS) return;
    await AS.setItem(key, String(value));
  } catch {}
};

const purgeLegacyAttKeys = async () => {
  try {
    const AS = await loadAsyncStorage();
    if (!AS) return;
    for (const k of LEGACY_KEYS) {
      try { await AS.removeItem(k); } catch {}
    }
  } catch {}
};

const STATUS_MAP_ETT = {
  granted: STATUS_AUTHORIZED,
  denied: STATUS_DENIED,
  restricted: STATUS_RESTRICTED,
  undetermined: STATUS_NOT_DETERMINED,
  unavailable: STATUS_NOT_DETERMINED,
  blocked: STATUS_RESTRICTED,
};

const mapEttResult = (result) => {
  if (!result) return null;
  if (result.granted) return STATUS_AUTHORIZED;
  return STATUS_MAP_ETT[result.status] || null;
};

// --- Status change listeners (AdBanner subscribes) --------------------------
const listeners = new Set();
let lastKnownStatus = null;

const publishStatus = (status) => {
  if (!status || status === lastKnownStatus) return;
  lastKnownStatus = status;
  listeners.forEach((fn) => {
    try { fn(status); } catch {}
  });
};

export const subscribeAttStatus = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

// Reads the CURRENT status from iOS (the source of truth), falling back to the
// stored value only if the native module is unavailable. Users can change the
// setting in iOS Settings at any time, so a cached value can go stale.
export const getAttStatus = async () => {
  if (Platform.OS !== 'ios') return STATUS_AUTHORIZED;
  try {
    const ETT = await import('expo-tracking-transparency');
    const status = mapEttResult(await ETT.getTrackingPermissionsAsync());
    if (status) {
      publishStatus(status);
      return status;
    }
  } catch {}
  return (await storageGet(ATT_STATUS_KEY)) || STATUS_NOT_DETERMINED;
};

// Kept for existing callers; now returns the live iOS status.
export const getStoredAttStatus = getAttStatus;

export const storeAttStatus = async (status) => {
  if (Platform.OS !== 'ios') return;
  await storageSet(ATT_STATUS_KEY, status);
  publishStatus(status);
};

export const getLastPromptedAt = async () => {
  const raw = await storageGet(ATT_PROMPTED_KEY);
  if (!raw) return 0;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : 0;
};

export const markPromptedAt = async (ts = Date.now()) => {
  await storageSet(ATT_PROMPTED_KEY, String(ts));
};

const ACTIVE_WAIT_TIMEOUT_MS = 12_000;
const waitUntilAppActive = () => {
  if (Platform.OS !== 'ios') return Promise.resolve();
  if (AppState.currentState === 'active') return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      try { subscription.remove(); } catch {}
      clearTimeout(timer);
      resolve();
    };
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') finish();
    });
    const timer = setTimeout(finish, ACTIVE_WAIT_TIMEOUT_MS);
    if (AppState.currentState === 'active') finish();
  });
};

const requestTrackingAuthorizationNative = async () => {
  if (Platform.OS !== 'ios') return STATUS_AUTHORIZED;
  try {
    const ETT = await import('expo-tracking-transparency');
    return mapEttResult(await ETT.requestTrackingPermissionsAsync()) || STATUS_NOT_DETERMINED;
  } catch {
    return STATUS_NOT_DETERMINED;
  }
};

// --- In-app explanation screens ---------------------------------------------
// components/AttPromptHost registers a presenter here. The presenter shows a
// screen and resolves with the button the user tapped:
//   kind 'explain'  -> 'continue'                     (then the iOS dialog)
//   kind 'reminder' -> 'openSettings' | 'later' | 'never'
let presenter = null;
const PRESENTER_WAIT_MS = 3_000;

export const setAttPromptPresenter = (fn) => {
  presenter = fn;
  return () => {
    if (presenter === fn) presenter = null;
  };
};

const waitForPresenter = async () => {
  const start = Date.now();
  while (!presenter && Date.now() - start < PRESENTER_WAIT_MS) {
    await new Promise((r) => setTimeout(r, 100));
  }
  return presenter;
};

const present = async (kind, options) => {
  const fn = await waitForPresenter();
  if (!fn) return null;
  try {
    return await fn(kind, options);
  } catch {
    return null;
  }
};

const currentAppVersion = () =>
  String(Constants?.expoConfig?.version || Constants?.nativeAppVersion || 'unknown');

export const initializeMobileAds = async () => {
  try {
    const RNGoogleMobileAds = await import('react-native-google-mobile-ads');
    const mobileAds = RNGoogleMobileAds.default?.mobileAds || RNGoogleMobileAds.mobileAds;
    if (!mobileAds) return false;
    // Pin the developer's own devices to test ads. This must be applied before
    // initialize() so it is in effect for every request. Without it, the 24/7
    // photo-frame devices would generate real impressions on our own ad units,
    // which is what triggered the AdMob invalid-traffic suspension.
    if (AD_TEST_DEVICE_IDS.length > 0) {
      try {
        await mobileAds().setRequestConfiguration({ testDeviceIdentifiers: AD_TEST_DEVICE_IDS });
      } catch {
        // Non-fatal: fall through so ads still initialise.
      }
    }
    await mobileAds().initialize();
    return true;
  } catch {
    return false;
  }
};

export const ATT_STATUS = {
  NOT_DETERMINED: STATUS_NOT_DETERMINED,
  RESTRICTED: STATUS_RESTRICTED,
  DENIED: STATUS_DENIED,
  AUTHORIZED: STATUS_AUTHORIZED,
};

// Users who declined: show the settings reminder at most once per app version.
const maybeShowSettingsReminder = async (options) => {
  if ((await storageGet(ATT_REMINDER_OPTOUT_KEY)) === 'true') return { shown: false };
  const version = currentAppVersion();
  if ((await storageGet(ATT_REMINDER_VERSION_KEY)) === version) return { shown: false };

  await waitUntilAppActive();
  // Record before showing so a crash or kill can never cause a repeat.
  await storageSet(ATT_REMINDER_VERSION_KEY, version);
  const choice = await present('reminder', options);
  if (choice === 'never') {
    await storageSet(ATT_REMINDER_OPTOUT_KEY, 'true');
  } else if (choice === 'openSettings') {
    try { await Linking.openSettings(); } catch {}
  }
  return { shown: choice != null, choice };
};

export const runAttFlow = async (options = {}) => {
  if (Platform.OS !== 'ios') {
    return { status: STATUS_AUTHORIZED, prompted: false };
  }

  await purgeLegacyAttKeys();

  const existingStatus = await getAttStatus();

  if (existingStatus === STATUS_AUTHORIZED || existingStatus === STATUS_RESTRICTED) {
    await storeAttStatus(existingStatus);
    return { status: existingStatus, prompted: false };
  }

  if (existingStatus === STATUS_DENIED) {
    await storeAttStatus(existingStatus);
    const reminder = await maybeShowSettingsReminder(options);
    return { status: existingStatus, prompted: false, reminder };
  }

  // Not determined yet.
  const lastPrompted = await getLastPromptedAt();
  const now = Date.now();
  const COOLDOWN_MS = 24 * 60 * 60 * 1000;

  if (lastPrompted && now - lastPrompted < COOLDOWN_MS) {
    return { status: existingStatus, prompted: false };
  }

  await waitUntilAppActive();

  // Explain why we ask, then always proceed to the iOS dialog (Apple requires
  // that a pre-permission screen leads to the system prompt).
  await present('explain', options);
  await waitUntilAppActive();

  const nativeStatus = await requestTrackingAuthorizationNative();

  if (nativeStatus !== STATUS_NOT_DETERMINED) {
    await storeAttStatus(nativeStatus);
    await markPromptedAt(now);
    // The user has just answered: do not show the settings reminder again for
    // this version.
    if (nativeStatus === STATUS_DENIED) {
      await storageSet(ATT_REMINDER_VERSION_KEY, currentAppVersion());
    }
    return { status: nativeStatus, prompted: true, nativeDialogShown: true };
  }

  const MAX_RETRIES = 3;
  let attempts = 0;
  let retriedStatus = STATUS_NOT_DETERMINED;

  while (attempts < MAX_RETRIES) {
    attempts += 1;
    await new Promise((r) => setTimeout(r, 1200 * attempts));
    await waitUntilAppActive();
    retriedStatus = await requestTrackingAuthorizationNative();
    if (retriedStatus !== STATUS_NOT_DETERMINED) {
      await storeAttStatus(retriedStatus);
      await markPromptedAt(Date.now());
      if (retriedStatus === STATUS_DENIED) {
        await storageSet(ATT_REMINDER_VERSION_KEY, currentAppVersion());
      }
      return { status: retriedStatus, prompted: true, nativeDialogShown: true, retried: attempts };
    }
  }

  return { status: STATUS_NOT_DETERMINED, prompted: false, nativeDialogShown: false, retried: attempts };
};
