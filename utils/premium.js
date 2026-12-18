// Paid version ("collage + no ads", one-time purchase).
//
// The purchase itself (RevenueCat) is not wired up yet. Until it is, the only
// way to unlock is the developer switch in Help (tap the version 7 times), so
// the collage can be tested on TestFlight. When RevenueCat is added, its
// entitlement feeds setPurchased(); everything else reads isPremium().
//
// Premium means: the collage display is available, and no ads are requested
// (banner and interstitial).

const DEV_KEY = 'simplephotoframe.premium.dev.v1';

let devUnlocked = false;
let purchased = false;
let loaded = false;
let loading = null;
const listeners = new Set();

const loadAsyncStorage = async () => {
  try {
    if (globalThis.expo?.modules?.AsyncStorage) return globalThis.expo.modules.AsyncStorage;
    const mod = await import('@react-native-async-storage/async-storage');
    return mod.default || mod;
  } catch {
    return null;
  }
};

const notify = () => {
  const value = isPremium();
  listeners.forEach((fn) => {
    try { fn(value); } catch {}
  });
};

export const isPremium = () => devUnlocked || purchased;
export const isPremiumLoaded = () => loaded;

export const loadPremium = () => {
  if (loaded) return Promise.resolve(isPremium());
  if (!loading) {
    loading = (async () => {
      try {
        const AS = await loadAsyncStorage();
        devUnlocked = AS ? (await AS.getItem(DEV_KEY)) === 'true' : false;
      } catch {
        devUnlocked = false;
      }
      loaded = true;
      notify();
      return isPremium();
    })();
  }
  return loading;
};

export const isDevPremium = () => devUnlocked;

export const setDevPremium = async (value) => {
  devUnlocked = !!value;
  try {
    const AS = await loadAsyncStorage();
    if (AS) await AS.setItem(DEV_KEY, devUnlocked ? 'true' : 'false');
  } catch {}
  notify();
  return devUnlocked;
};

// For the purchase integration (RevenueCat entitlement).
export const setPurchased = (value) => {
  const next = !!value;
  if (next === purchased) return;
  purchased = next;
  notify();
};

export const subscribePremium = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
