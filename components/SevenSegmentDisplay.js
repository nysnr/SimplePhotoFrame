import React from 'react';
import { View } from 'react-native';
import {
  toSegmentGlyphs,
  glyphWidth,
  SEGMENT_GAP,
  WEEKDAY_GAP_RATIO,
  LETTER_SEGMENT_NAMES,
} from '../utils/sevenSegment';

// Unlit segments stay faintly visible, like a real LED/LCD clock.
const UNLIT_OPACITY = 0.1;

function segmentRects(width, height) {
  const t = Math.max(1, height * 0.11);
  const half = height / 2;
  const vLen = half - t * 1.1;
  return {
    a: { left: t * 0.55, top: 0, width: width - t * 1.1, height: t },
    g: { left: t * 0.55, top: half - t / 2, width: width - t * 1.1, height: t },
    d: { left: t * 0.55, top: height - t, width: width - t * 1.1, height: t },
    f: { left: 0, top: t * 0.55, width: t, height: vLen },
    b: { left: width - t, top: t * 0.55, width: t, height: vLen },
    e: { left: 0, top: half + t * 0.55, width: t, height: vLen },
    c: { left: width - t, top: half + t * 0.55, width: t, height: vLen },
    radius: t / 2,
  };
}

function Digit({ segments, height, color }) {
  const width = glyphWidth({ type: 'digit' }, height);
  const rects = segmentRects(width, height);
  return (
    <View style={{ width, height }}>
      {['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((name) => (
        <View
          key={name}
          style={{
            position: 'absolute',
            ...rects[name],
            borderRadius: rects.radius,
            backgroundColor: color,
            opacity: segments.includes(name) ? 1 : UNLIT_OPACITY,
          }}
        />
      ))}
    </View>
  );
}

// A bar from (x1, y1) to (x2, y2), drawn as a rotated rounded rectangle.
function barBetween(x1, y1, x2, y2, thickness) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.sqrt(dx * dx + dy * dy);
  return {
    left: (x1 + x2) / 2 - length / 2,
    top: (y1 + y2) / 2 - thickness / 2,
    width: length,
    height: thickness,
    transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
  };
}

function letterRects(width, height) {
  const t = Math.max(1, height * 0.09);
  const half = height / 2;
  const mid = width / 2;
  const vLen = half - t * 1.1;
  const hHalf = mid - t * 0.8;
  const dt = t * 0.85; // diagonals slightly thinner so they do not fill the cell
  return {
    a: { left: t * 0.55, top: 0, width: width - t * 1.1, height: t },
    d: { left: t * 0.55, top: height - t, width: width - t * 1.1, height: t },
    g1: { left: t * 0.55, top: half - t / 2, width: hHalf, height: t },
    g2: { left: mid + t * 0.25, top: half - t / 2, width: hHalf, height: t },
    f: { left: 0, top: t * 0.55, width: t, height: vLen },
    b: { left: width - t, top: t * 0.55, width: t, height: vLen },
    e: { left: 0, top: half + t * 0.55, width: t, height: vLen },
    c: { left: width - t, top: half + t * 0.55, width: t, height: vLen },
    i: { left: mid - t / 2, top: t * 1.3, width: t, height: half - t * 2.1 },
    l: { left: mid - t / 2, top: half + t * 0.8, width: t, height: half - t * 2.1 },
    h: barBetween(t * 1.5, t * 1.5, mid - t * 0.75, half - t * 0.75, dt),
    j: barBetween(width - t * 1.5, t * 1.5, mid + t * 0.75, half - t * 0.75, dt),
    k: barBetween(mid - t * 0.75, half + t * 0.75, t * 1.5, height - t * 1.5, dt),
    m: barBetween(mid + t * 0.75, half + t * 0.75, width - t * 1.5, height - t * 1.5, dt),
    radius: t / 2,
  };
}

function Letter({ segments, height, color }) {
  const width = glyphWidth({ type: 'letter' }, height);
  const rects = letterRects(width, height);
  return (
    <View style={{ width, height }}>
      {LETTER_SEGMENT_NAMES.map((name) => (
        <View
          key={name}
          style={{
            position: 'absolute',
            ...rects[name],
            borderRadius: rects.radius,
            backgroundColor: color,
            opacity: segments.includes(name) ? 1 : UNLIT_OPACITY,
          }}
        />
      ))}
    </View>
  );
}

function Dots({ height, color, colon }) {
  const width = glyphWidth({ type: 'colon' }, height);
  const size = Math.max(2, height * 0.12);
  const dot = {
    position: 'absolute',
    left: (width - size) / 2,
    width: size,
    height: size,
    borderRadius: size / 2,
    backgroundColor: color,
  };
  return (
    <View style={{ width, height }}>
      {colon ? <View style={[dot, { top: height * 0.3 - size / 2 }]} /> : null}
      <View style={[dot, { top: colon ? height * 0.7 - size / 2 : height - size }]} />
    </View>
  );
}

const shadowStyle = {
  shadowColor: '#000',
  shadowOpacity: 0.8,
  shadowRadius: 4,
  shadowOffset: { width: 2, height: 2 },
};

// Draws digits, '-', ':' and '.' as a 7-segment display.
export function SevenSegmentText({ text, height, color = '#fff', shadow = false, accessibilityLabel }) {
  const glyphs = toSegmentGlyphs(text);
  const gap = SEGMENT_GAP * height;
  return (
    <View
      accessible
      accessibilityLabel={accessibilityLabel ?? String(text)}
      style={[{ flexDirection: 'row', alignItems: 'center' }, shadow && shadowStyle]}
    >
      {glyphs.map((glyph, index) => (
        <View key={index} style={{ marginLeft: index === 0 ? 0 : gap }}>
          {glyph.type === 'digit' ? (
            <Digit segments={glyph.segments} height={height} color={color} />
          ) : glyph.type === 'letter' ? (
            <Letter segments={glyph.segments} height={height} color={color} />
          ) : (
            <Dots height={height} color={color} colon={glyph.type === 'colon'} />
          )}
        </View>
      ))}
    </View>
  );
}

// Date in 7-segment digits plus the English weekday in 14-segment letters
// (e.g. "12-15-2026 TUE"), all at the same height.
export function SevenSegmentDate({ parts, height, color = '#fff', shadow = false }) {
  const label = `${parts.digits} ${parts.weekday}`;
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={[{ flexDirection: 'row', alignItems: 'center' }, shadow && shadowStyle]}
    >
      <SevenSegmentText text={parts.digits} height={height} color={color} />
      {parts.weekday ? (
        <View style={{ marginLeft: height * WEEKDAY_GAP_RATIO }}>
          <SevenSegmentText text={parts.weekday} height={height} color={color} />
        </View>
      ) : null}
    </View>
  );
}
