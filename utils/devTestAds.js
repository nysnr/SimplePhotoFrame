// Per-device "developer test ads" switch.
//
// AdMob test devices (in code or in the AdMob console) only cover the AdMob
// Network. Mediated bidders such as Unity Ads and Liftoff Monetize still serve
// LIVE ads to those devices, without any "Test mode" label. Our own iPads and
// iPhones run 24/7 as photo frames, so live ads there would be invalid
// traffic.
//
// When this switch is ON for a device, every banner on that device uses
// Google's demo ad unit, which only ever serves Google test ads and never goes
// through mediation. Toggle it by tapping the version line in Help 7 times.
// The value is stored on the device only.

const KEY = 'simplephotoframe.devTestAds.v1';

let cached = null; // null = not loaded yet
let loading = null;
const listeners = new Set();

const loadAsyncStorage = async () => {
  try {
    const mod = await import('@react-native-async-storage/async-storage');
    return mod.default || mod;
  } catch {
    return null;
  }
};

export const loadDevTestAds = async () => {
  if (cached !== null) return cached;
  if (!loading) {
    loading = (async () => {
      try {
        const AS = await loadAsyncStorage();
        const raw = AS ? await AS.getItem(KEY) : null;
        cached = raw === 'true';
      } catch {
        cached = false;
      }
      return cached;
    })();
  }
  return loading;
};

export const setDevTestAds = async (value) => {
  cached = !!value;
  try {
    const AS = await loadAsyncStorage();
    if (AS) await AS.setItem(KEY, cached ? 'true' : 'false');
  } catch {}
  listeners.forEach((fn) => {
    try { fn(cached); } catch {}
  });
  return cached;
};

export const subscribeDevTestAds = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
