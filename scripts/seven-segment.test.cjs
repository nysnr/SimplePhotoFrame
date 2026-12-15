const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const babel = require('@babel/core');
const React = require('react');
const { create, act } = require('react-test-renderer');

global.IS_REACT_ACT_ENVIRONMENT = true;

function loadSource(relativePath, mocks = {}) {
  const filename = path.resolve(__dirname, '..', relativePath);
  const { code } = babel.transformSync(fs.readFileSync(filename, 'utf8'), {
    filename,
    configFile: false,
    babelrc: false,
    plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'],
  });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', code)(
    (id) => mocks[id] ?? require(id),
    module,
    module.exports,
  );
  return module.exports;
}

const seg = loadSource('utils/sevenSegment.js');

test('every digit lights the standard segments', () => {
  assert.equal(seg.DIGIT_SEGMENTS[8], 'abcdefg');
  assert.equal(seg.DIGIT_SEGMENTS[1], 'bc');
  assert.equal(seg.DIGIT_SEGMENTS[7], 'abc');
  assert.equal(seg.DIGIT_SEGMENTS['-'], 'g');
  for (let d = 0; d <= 9; d += 1) assert.ok(seg.DIGIT_SEGMENTS[d], `digit ${d}`);
});

test('glyphs: digits, colon, hyphen; unknown characters become blanks', () => {
  const glyphs = seg.toSegmentGlyphs('12:3#');
  assert.deepEqual(glyphs.map((g) => g.type), ['digit', 'digit', 'colon', 'digit', 'digit']);
  assert.equal(glyphs[4].segments, '');
});

test('date is always English: MM-DD-YYYY plus a 3-letter weekday', () => {
  const wed = new Date(2026, 11, 16); // Wed 16 Dec 2026
  assert.deepEqual(seg.formatSegmentDate(wed, 'full'), { digits: '12-16-2026', weekday: 'WED' });
  assert.deepEqual(seg.formatSegmentDate(wed, 'monthDay'), { digits: '12-16', weekday: 'WED' });
  const names = [];
  for (let i = 0; i < 7; i += 1) names.push(seg.formatSegmentDate(new Date(2026, 11, 13 + i)).weekday);
  assert.deepEqual(names, ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']);
});

test('fit helpers shrink the height only when the text is too wide', () => {
  const wide = seg.measureSegmentText('12:34:56', 100);
  assert.equal(seg.fitSegmentHeight('12:34:56', 100, wide + 1), 100);
  const fitted = seg.fitSegmentHeight('12:34:56', 100, wide / 2);
  assert.ok(Math.abs(seg.measureSegmentText('12:34:56', fitted) - wide / 2) < 0.001);
  const parts = seg.formatSegmentDate(new Date(2026, 11, 16));
  const h = seg.fitSegmentDateHeight(parts, 80, 200);
  assert.ok(seg.measureSegmentDate(parts, h) <= 200.001);
});

test('display renders lit and unlit segments for each digit', async () => {
  const { SevenSegmentText, SevenSegmentDate } = loadSource('components/SevenSegmentDisplay.js', {
    'react-native': { View: 'View', Text: 'Text' },
    '../utils/sevenSegment': seg,
  });
  let root;
  await act(async () => {
    root = create(React.createElement(SevenSegmentText, { text: '18:0', height: 50, color: '#fff' }));
  });
  const segments = root.root.findAll((n) => n.type === 'View' && n.props.style?.position === 'absolute' && n.props.style?.opacity !== undefined);
  assert.equal(segments.length, 21, '3 digits x 7 segments');
  assert.equal(segments.filter((n) => n.props.style.opacity === 1).length, 2 + 7 + 6, '1 + 8 + 0');

  await act(async () => {
    root.update(React.createElement(SevenSegmentDate, { parts: { digits: '12-16', weekday: 'WED' }, height: 40 }));
  });
  const all = root.root.findAll((n) => n.type === 'View' && n.props.style?.position === 'absolute' && n.props.style?.opacity !== undefined);
  // 4 digits x 7 segments + 3 letters x 14 segments ('-' is a digit cell too)
  assert.equal(all.length, 5 * 7 + 3 * 14);
  assert.equal(root.root.findAllByType('Text').length, 0, 'weekday is drawn with segments, not text');
  await act(async () => root.unmount());
});

test('width never changes as the seconds or the day change', () => {
  const widths = new Set();
  for (let sec = 0; sec < 60; sec += 1) {
    const t = `09:0${sec % 10}:${String(sec).padStart(2, '0')}`;
    widths.add(seg.measureSegmentText(t, 100));
  }
  for (const t of ['00:00:00', '11:11:11', '23:59:59', '10:01:10']) widths.add(seg.measureSegmentText(t, 100));
  assert.equal(widths.size, 1, 'time width is constant');

  const dateWidths = new Set();
  for (let i = 0; i < 400; i += 1) {
    const parts = seg.formatSegmentDate(new Date(2026, 0, 1 + i));
    dateWidths.add(seg.measureSegmentDate(parts, 50));
    dateWidths.add(seg.fitSegmentDateHeight(parts, 50, 300));
  }
  assert.equal(dateWidths.size, 2, 'date width and fitted height are constant across days');
});

test('every weekday letter has a 14-segment shape', () => {
  for (const day of ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']) {
    for (const glyph of seg.toSegmentGlyphs(day)) {
      assert.equal(glyph.type, 'letter');
      assert.ok(glyph.segments.length >= 3, `${day} has a drawn shape`);
      for (const name of glyph.segments) assert.ok(seg.LETTER_SEGMENT_NAMES.includes(name));
    }
  }
  assert.deepEqual(seg.toSegmentGlyphs('W')[0].segments, ['b', 'c', 'e', 'f', 'k', 'm']);
  assert.deepEqual(seg.toSegmentGlyphs('M')[0].segments, ['b', 'c', 'e', 'f', 'h', 'j']);
});
