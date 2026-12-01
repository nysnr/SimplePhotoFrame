const QUICK_RETRY_DELAYS_MS = [1000, 2000, 4000];
const SLOW_RETRY_DELAY_MS = 15 * 60 * 1000;

export function getBannerRetryDelayMs(failureCount) {
  const count = Math.max(1, Math.floor(Number(failureCount) || 1));
  return QUICK_RETRY_DELAYS_MS[count - 1] ?? SLOW_RETRY_DELAY_MS;
}
