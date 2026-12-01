const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const babel = require('@babel/core');

function loadSource(relativePath, mocks = {}) {
  const filename = path.resolve(__dirname, '..', relativePath);
  const source = fs.readFileSync(filename, 'utf8');
  const { code } = babel.transformSync(source, {
    filename,
    configFile: false,
    babelrc: false,
    plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'],
  });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', '__DEV__', code)(
    (id) => mocks[id] ?? require(id),
    module,
    module.exports,
    false,
  );
  return module.exports;
}

function loadClockUtils() {
  return loadSource('utils/useClockMovement.js', {
    'react': { useCallback: () => {}, useEffect: () => {}, useRef: () => ({}), useState: () => [] },
    '@react-native-async-storage/async-storage': { __esModule: true, default: {} },
  });
}

const MINUTE = 60 * 1000;

test('bar clock cycles through four anchor/order patterns every hour', () => {
  const { getBarClockLayout, BAR_CLOCK_LAYOUTS } = loadClockUtils();
  assert.equal(BAR_CLOCK_LAYOUTS.length, 4);

  assert.deepEqual(getBarClockLayout(0), { anchor: 'bottom', order: 'time-first' });
  assert.deepEqual(getBarClockLayout(59 * MINUTE), { anchor: 'bottom', order: 'time-first' });
  assert.deepEqual(getBarClockLayout(60 * MINUTE), { anchor: 'bottom', order: 'date-first' });
  assert.deepEqual(getBarClockLayout(120 * MINUTE), { anchor: 'top', order: 'time-first' });
  assert.deepEqual(getBarClockLayout(180 * MINUTE), { anchor: 'top', order: 'date-first' });
  // Cycles back to the first pattern after four hours.
  assert.deepEqual(getBarClockLayout(240 * MINUTE), { anchor: 'bottom', order: 'time-first' });
});

test('bar clock stays on the default pattern when movement is disabled', () => {
  const { getBarClockLayout } = loadClockUtils();
  assert.deepEqual(getBarClockLayout(0, { enabled: false }), { anchor: 'bottom', order: 'time-first' });
  assert.deepEqual(getBarClockLayout(300 * MINUTE, { enabled: false }), { anchor: 'bottom', order: 'time-first' });
});

test('bar clock treats negative elapsed time as zero', () => {
  const { getBarClockLayout } = loadClockUtils();
  assert.deepEqual(getBarClockLayout(-5000), { anchor: 'bottom', order: 'time-first' });
});

test('bar layout stacks only when time and date cannot fit on one line', () => {
  const { shouldStackBarLayout } = loadClockUtils();
  const base = {
    timeText: '12:34:56',
    dateText: '2026/12/01 (Mon)',
    timeFontSize: 100,
    dateFontSize: 60,
    fontScale: 1,
  };

  // timeWidth (8 * 100 * 0.62) + dateWidth (16 * 60 * 0.58) + gap (24) = 1076.8
  assert.equal(shouldStackBarLayout({ ...base, availableWidth: 1200 }), false);
  assert.equal(shouldStackBarLayout({ ...base, availableWidth: 1000 }), true);
});

test('bar layout uses one line when only one item is shown', () => {
  const { shouldStackBarLayout } = loadClockUtils();
  const base = {
    timeText: '12:34:56',
    dateText: '2026/12/01 (Mon)',
    timeFontSize: 100,
    dateFontSize: 60,
    fontScale: 1,
    availableWidth: 100,
  };

  assert.equal(shouldStackBarLayout({ ...base, dateText: '' }), false);
  assert.equal(shouldStackBarLayout({ ...base, timeText: '' }), false);
});

test('bar layout never stacks when width is unknown', () => {
  const { shouldStackBarLayout } = loadClockUtils();
  assert.equal(
    shouldStackBarLayout({
      availableWidth: 0,
      timeText: '12:34:56',
      dateText: '2026/12/01 (Mon)',
      timeFontSize: 100,
      dateFontSize: 60,
    }),
    false,
  );
});

test('hiding seconds can move the bar from two lines back to one', () => {
  const { shouldStackBarLayout } = loadClockUtils();
  const base = {
    availableWidth: 1000,
    dateText: '2026/12/01 (Mon)',
    timeFontSize: 100,
    dateFontSize: 60,
    fontScale: 1,
  };

  assert.equal(shouldStackBarLayout({ ...base, timeText: '12:34:56' }), true);
  assert.equal(shouldStackBarLayout({ ...base, timeText: '12:34' }), false);
});

test('formatClockTime renders HH:MM:SS by default and HH:MM without seconds', () => {
  const { formatClockTime } = loadClockUtils();
  const date = new Date(2026, 11, 1, 9, 5, 3);

  assert.equal(formatClockTime(date), '09:05:03');
  assert.equal(formatClockTime(date, { showSeconds: true }), '09:05:03');
  assert.equal(formatClockTime(date, { showSeconds: false }), '09:05');
});
