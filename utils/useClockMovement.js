import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const CLOCK_MOVE_INTERVAL_MS = 60 * 60 * 1000;
export const CLOCK_POSITIONS = [
  'bottom-center', 'bottom-left', 'top-left',
  'top-center', 'top-right', 'bottom-right',
];
const STORAGE_KEY = 'simplephotoframe.moveClockPosition';

export function getClockPosition(elapsedMs) {
  const step = Math.floor(Math.max(0, elapsedMs) / CLOCK_MOVE_INTERVAL_MS);
  return CLOCK_POSITIONS[step % CLOCK_POSITIONS.length];
}

export function getClockPlacement(position) {
  const [vertical, horizontal] = position.split('-');
  return {
    [vertical]: 0,
    ...(horizontal === 'center'
      ? { alignSelf: 'center' }
      : { [horizontal]: 0 }),
  };
}

export function getClockFontScale(areaHeight, timeSize, dateSize, fontScale = 1) {
  if (areaHeight <= 0) return 1;
  // Allow for line height, padding, borders and the gap between time and date.
  const textHeight = (timeSize + dateSize) * 1.3 * fontScale;
  return textHeight > 0 ? Math.min(1, Math.max(0, areaHeight - 30) / textHeight) : 1;
}

// Bar clock cycles through four patterns (anchor + order) on the same interval
// as the box clock so image retention is spread across the screen.
export const BAR_CLOCK_LAYOUTS = [
  { anchor: 'bottom', order: 'time-first' },
  { anchor: 'bottom', order: 'date-first' },
  { anchor: 'top', order: 'time-first' },
  { anchor: 'top', order: 'date-first' },
];

export function getBarClockLayout(elapsedMs, { enabled = true } = {}) {
  // Anti burn-in off (or a single item): stay on the default bottom, time-first pattern.
  if (!enabled) return BAR_CLOCK_LAYOUTS[0];
  const step = Math.floor(Math.max(0, elapsedMs) / CLOCK_MOVE_INTERVAL_MS);
  return BAR_CLOCK_LAYOUTS[step % BAR_CLOCK_LAYOUTS.length];
}

// Rough per-character width factors used only to decide one line vs two.
const TIME_CHAR_WIDTH_FACTOR = 0.62; // monospaced clock digits
const DATE_CHAR_WIDTH_FACTOR = 0.58; // proportional date text
const BAR_ITEM_GAP = 24;

export function shouldStackBarLayout({
  availableWidth,
  timeText,
  dateText,
  timeFontSize,
  dateFontSize,
  fontScale = 1,
}) {
  // A single visible item always fits on one line.
  if (!timeText || !dateText) return false;
  if (!(availableWidth > 0)) return false;
  const timeWidth = String(timeText).length * timeFontSize * TIME_CHAR_WIDTH_FACTOR;
  const dateWidth = String(dateText).length * dateFontSize * DATE_CHAR_WIDTH_FACTOR;
  return timeWidth + dateWidth + BAR_ITEM_GAP * fontScale > availableWidth;
}

export function formatClockTime(date, { showSeconds = true } = {}) {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  if (!showSeconds) return `${hh}:${mm}`;
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export default function useClockMovement(active, nowMs) {
  const [enabled, setEnabled] = useState(true);
  const [ready, setReady] = useState(false);
  const [startedAt, setStartedAt] = useState(null);
  const pendingWrite = useRef(Promise.resolve());

  useEffect(() => {
    let disposed = false;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((value) => {
        if (!disposed) setEnabled(value !== 'false');
      })
      .catch((error) => console.warn('Clock movement preference could not be read', error))
      .finally(() => {
        if (!disposed) setReady(true);
      });
    return () => { disposed = true; };
  }, []);

  const toggle = useCallback(() => {
    if (!ready) return;
    const next = !enabled;
    setEnabled(next);
    // Serialize writes so rapid toggles cannot persist an older selection last.
    pendingWrite.current = pendingWrite.current
      .then(() => AsyncStorage.setItem(STORAGE_KEY, String(next)))
      .catch((error) => console.warn('Clock movement preference could not be saved', error));
  }, [enabled, ready]);

  const reset = useCallback(() => {
    if (!ready) return;
    setEnabled(true);
    pendingWrite.current = pendingWrite.current
      .then(() => AsyncStorage.setItem(STORAGE_KEY, 'true'))
      .catch((error) => console.warn('Clock movement preference could not be saved', error));
  }, [ready]);

  useEffect(() => {
    // Restart from bottom-center when starting a slideshow or enabling movement.
    setStartedAt(active && enabled ? Date.now() : null);
  }, [active, enabled]);

  const elapsedMs = active && enabled && startedAt !== null
    ? Math.max(0, nowMs - startedAt)
    : 0;
  const position = active && enabled && startedAt !== null
    ? getClockPosition(elapsedMs)
    : CLOCK_POSITIONS[0];

  return { enabled, ready, toggle, position, elapsedMs, reset };
}
