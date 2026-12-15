// Helpers for the 7-segment (digital clock) display. Pure functions so they can
// be unit-tested without React Native.
//
// Segment names follow the usual convention:
//    aaa
//   f   b
//    ggg
//   e   c
//    ddd

export const DIGIT_SEGMENTS = {
  0: 'abcdef',
  1: 'bc',
  2: 'abdeg',
  3: 'abcdg',
  4: 'bcfg',
  5: 'acdfg',
  6: 'acdefg',
  7: 'abc',
  8: 'abcdefg',
  9: 'abcdfg',
  '-': 'g',
  ' ': '',
};

// Weekday letters use a 14-segment cell: the 7 outer/middle segments (with the
// middle split into g1/g2) plus a centre column and four diagonals:
//    aaaaa
//   f h i j b        h = upper-left diagonal,  i = upper centre,  j = upper-right diagonal
//    g1  g2
//   e k l m c        k = lower-left diagonal,  l = lower centre,  m = lower-right diagonal
//    ddddd
export const LETTER_SEGMENTS = {
  A: ['a', 'b', 'c', 'e', 'f', 'g1', 'g2'],
  D: ['a', 'b', 'c', 'd', 'i', 'l'],
  E: ['a', 'd', 'e', 'f', 'g1'],
  F: ['a', 'e', 'f', 'g1'],
  H: ['b', 'c', 'e', 'f', 'g1', 'g2'],
  I: ['a', 'd', 'i', 'l'],
  M: ['b', 'c', 'e', 'f', 'h', 'j'],
  N: ['b', 'c', 'e', 'f', 'h', 'm'],
  O: ['a', 'b', 'c', 'd', 'e', 'f'],
  R: ['a', 'b', 'e', 'f', 'g1', 'g2', 'm'],
  S: ['a', 'c', 'd', 'f', 'g1', 'g2'],
  T: ['a', 'i', 'l'],
  U: ['b', 'c', 'd', 'e', 'f'],
  W: ['b', 'c', 'e', 'f', 'k', 'm'],
};

export const LETTER_SEGMENT_NAMES = ['a', 'b', 'c', 'd', 'e', 'f', 'g1', 'g2', 'h', 'i', 'j', 'k', 'l', 'm'];

// Widths relative to the digit height.
export const SEGMENT_DIGIT_WIDTH = 0.56;
export const SEGMENT_LETTER_WIDTH = 0.8;
export const SEGMENT_GAP = 0.14;
export const SEGMENT_COLON_WIDTH = 0.22;

// Weekday text is always English when the 7-segment style is selected.
const WEEKDAYS_EN = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

// Splits text into glyphs the display can draw. Unsupported characters are
// drawn as blanks so a bad value never crashes the clock.
export function toSegmentGlyphs(text) {
  return Array.from(String(text ?? '')).map((ch) => {
    if (ch === ':') return { type: 'colon' };
    if (ch === '.' || ch === '/') return { type: 'dot' };
    const upper = ch.toUpperCase();
    if (/[A-Z]/.test(upper)) {
      return { type: 'letter', segments: LETTER_SEGMENTS[upper] || [] };
    }
    if (Object.prototype.hasOwnProperty.call(DIGIT_SEGMENTS, ch)) {
      return { type: 'digit', segments: DIGIT_SEGMENTS[ch] };
    }
    return { type: 'digit', segments: '' };
  });
}

export function glyphWidth(glyph, height) {
  if (glyph.type === 'colon' || glyph.type === 'dot') return SEGMENT_COLON_WIDTH * height;
  if (glyph.type === 'letter') return SEGMENT_LETTER_WIDTH * height;
  return SEGMENT_DIGIT_WIDTH * height;
}

// Total width of a segment string drawn at the given digit height.
export function measureSegmentText(text, height) {
  const glyphs = toSegmentGlyphs(text);
  if (glyphs.length === 0) return 0;
  const body = glyphs.reduce((sum, g) => sum + glyphWidth(g, height), 0);
  return body + SEGMENT_GAP * height * (glyphs.length - 1);
}

// Largest digit height (<= preferred) whose text fits in maxWidth.
export function fitSegmentHeight(text, preferredHeight, maxWidth) {
  if (!(maxWidth > 0)) return preferredHeight;
  const width = measureSegmentText(text, preferredHeight);
  if (width <= maxWidth || width === 0) return preferredHeight;
  return preferredHeight * (maxWidth / width);
}

// Date for the 7-segment style, always in English (US) order:
//   'full'     -> { digits: '12-15-2026', weekday: 'TUE' }
//   'monthDay' -> { digits: '12-15',      weekday: 'TUE' }
export function formatSegmentDate(date, format = 'full') {
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const yyyy = String(date.getFullYear());
  const digits = format === 'monthDay' ? `${mm}-${dd}` : `${mm}-${dd}-${yyyy}`;
  return { digits, weekday: WEEKDAYS_EN[date.getDay()] };
}

// The weekday (always 3 letters, drawn as 14-segment) sits next to the digits
// at the same height, so the date width never changes from day to day.
export const WEEKDAY_GAP_RATIO = 0.5;

export function measureSegmentDate({ digits, weekday }, height) {
  if (!weekday) return measureSegmentText(digits, height);
  return measureSegmentText(digits, height) + WEEKDAY_GAP_RATIO * height + measureSegmentText(weekday, height);
}

export function fitSegmentDateHeight(dateParts, preferredHeight, maxWidth) {
  if (!(maxWidth > 0)) return preferredHeight;
  const width = measureSegmentDate(dateParts, preferredHeight);
  if (width <= maxWidth || width === 0) return preferredHeight;
  return preferredHeight * (maxWidth / width);
}
