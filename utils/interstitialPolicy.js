// How often the interstitial may show. Pure functions, no React Native, so the
// rules can be unit-tested (scripts/interstitial.test.cjs).
//
// Where it may show is decided elsewhere: InterstitialManager only shows right
// after the user closes Settings / Help or stops the slideshow, and asks the
// app's screen guard (never during a slideshow) immediately before show().

export const COOLDOWN_MS = 5 * 60 * 1000;
export const MAX_PER_DAY = 3;

// Local calendar day, so the daily cap resets at the user's midnight.
export const dayKey = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

// state: { day, count, lastShownAt } as stored on the device.
// firstSession: true during the very first launch after install (or after
// updating to the first version that has this rule): no interstitial then.
export const checkFrequency = (state, now, { firstSession = false } = {}) => {
  if (firstSession) return { ok: false, reason: 'first-session' };
  const s = state || {};
  const lastShownAt = Number(s.lastShownAt) || 0;
  if (lastShownAt > now) {
    // Clock moved backwards: wait a full cooldown from now instead.
    return { ok: false, reason: 'clock-skew' };
  }
  if (now - lastShownAt < COOLDOWN_MS) return { ok: false, reason: 'cooldown' };
  const count = s.day === dayKey(now) ? Number(s.count) || 0 : 0;
  if (count >= MAX_PER_DAY) return { ok: false, reason: 'daily-cap' };
  return { ok: true, reason: 'ok' };
};

export const recordShown = (state, now) => {
  const s = state || {};
  const today = dayKey(now);
  const count = s.day === today ? Number(s.count) || 0 : 0;
  return { ...s, day: today, count: count + 1, lastShownAt: now };
};
