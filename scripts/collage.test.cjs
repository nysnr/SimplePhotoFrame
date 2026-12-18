// Collage layout rules (.trae/documents/collage-spec.md).
// Run: npm run test:collage
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const babel = require('@babel/core');

function loadSource(relativePath) {
  const filename = path.resolve(__dirname, '..', relativePath);
  const { code } = babel.transformSync(fs.readFileSync(filename, 'utf8'), {
    filename,
    configFile: false,
    babelrc: false,
    plugins: ['@babel/plugin-transform-modules-commonjs'],
  });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', code)(require, module, module.exports);
  return module.exports;
}

const L = loadSource('utils/collageLayout.js');

const SHAPES = [3 / 4, 9 / 16, 1, 4 / 3, 16 / 9, 3];
const SCREENS = [
  { name: 'iPad Pro landscape', W: 1376, H: 1032, inset: { left: 0, top: 0, right: 0, bottom: 20 } },
  { name: 'iPad Air 2 portrait', W: 768, H: 1024, inset: { left: 0, top: 0, right: 0, bottom: 0 } },
  { name: 'iPhone 16 Pro landscape', W: 874, H: 402, inset: { left: 62, top: 0, right: 62, bottom: 21 } },
  { name: 'iPhone SE portrait', W: 320, H: 568, inset: { left: 0, top: 0, right: 0, bottom: 0 } },
];
const PLATES = [{ width: 260, height: 120 }, { width: 420, height: 190 }];
const EPS = 0.5;

const overlaps = (a, b) => a.x < b.x + b.width - EPS && b.x < a.x + a.width - EPS
  && a.y < b.y + b.height - EPS && b.y < a.y + a.height - EPS;
const inside = (r, W, H) => r.x >= -EPS && r.y >= -EPS && r.x + r.width <= W + EPS && r.y + r.height <= H + EPS;
const photosOf = (ratios) => ratios.map((r) => ({ width: 1000 * r, height: 1000 }));

function checkFrame(frame, photos, geom, label) {
  const { W, H } = geom;
  frame.rects.forEach((r, i) => {
    assert.ok(inside(r, W, H), `${label}: photo ${i} inside the screen`);
    const want = L.ratioOf(photos[frame.photoIndices[i]]);
    assert.ok(Math.abs(r.width / r.height - want) < 0.01, `${label}: photo ${i} keeps its aspect ratio (no cropping)`);
    if (frame.plateRect) assert.ok(!overlaps(r, frame.plateRect), `${label}: photo ${i} does not cover the clock`);
  });
  if (frame.rects.length === 2) {
    assert.ok(!overlaps(frame.rects[0], frame.rects[1]), `${label}: photos do not overlap`);
    const [a, b] = frame.rects.map((r) => r.width * r.height);
    assert.ok(Math.min(a, b) / Math.max(a, b) >= L.MIN_BALANCE - 1e-9, `${label}: area ratio within 1:5`);
  }
  if (frame.plateRect) {
    const { left, top, right, bottom } = geom.inset;
    const P = frame.plateRect;
    assert.ok(P.x >= left + L.MARGIN - EPS && P.y >= top + L.MARGIN - EPS
      && P.x + P.width <= W - right - L.MARGIN + EPS && P.y + P.height <= H - bottom - L.MARGIN + EPS,
      `${label}: clock inside the safe area, 16pt from the edge`);
  }
}

test('every pair, screen, clock size and style: no overlap, no cropping, clock in the safe area', () => {
  for (const s of SCREENS) for (const plate of PLATES) for (const style of ['box', 'bar']) {
    for (let i = 0; i < SHAPES.length; i += 1) for (let j = i; j < SHAPES.length; j += 1) {
      const photos = photosOf([SHAPES[i], SHAPES[j]]);
      const geom = { W: s.W, H: s.H, inset: s.inset, plate, style };
      const { frame } = L.nextFrame(L.createSequence(2), photos, geom);
      checkFrame(frame, photos, geom, `${s.name} ${style} ${plate.width} ${i}+${j}`);
    }
  }
});

test('photos are as large as the old preview found (iPad landscape, medium clock)', () => {
  const s = SCREENS[0];
  const geom = { W: s.W, H: s.H, inset: s.inset, plate: { width: 300, height: 140 }, style: 'box' };
  let total = 0;
  let n = 0;
  for (let i = 0; i < SHAPES.length; i += 1) for (let j = i; j < SHAPES.length; j += 1) {
    const { frame } = L.nextFrame(L.createSequence(2), photosOf([SHAPES[i], SHAPES[j]]), geom);
    assert.equal(frame.rects.length, 2, 'two photos fit');
    total += frame.fill;
    n += 1;
  }
  assert.ok(total / n > 0.6, `average fill ${(total / n).toFixed(2)}`);
});

test('a round shows every photo exactly once, mostly in order', () => {
  const ratios = [3 / 4, 4 / 3, 4 / 3, 9 / 16, 3 / 4, 1, 16 / 9, 3 / 4, 3, 4 / 3, 9 / 16];
  const photos = photosOf(ratios);
  const s = SCREENS[0];
  const geom = { W: s.W, H: s.H, inset: s.inset, plate: { width: 300, height: 140 }, style: 'box' };
  let seq = L.createSequence(photos.length);
  const shown = [];
  while (new Set(shown).size < photos.length) {
    const r = L.nextFrame(seq, photos, geom);
    seq = r.seq;
    checkFrame(r.frame, photos, geom, `frame ${shown.length}`);
    const notYet = photos.map((_, i) => i).filter((i) => !shown.includes(i));
    assert.equal(r.frame.photoIndices[0], notYet[0], 'each screen starts with the earliest photo not shown yet');
    shown.push(...r.frame.photoIndices);
  }
  // The last photo of a round may be paired with the first of the next round.
  assert.ok(shown.length <= photos.length + 1, shown.join(','));
  assert.equal(new Set(shown.slice(0, photos.length)).size, photos.length);
});

test('the next round starts again and a photo is never paired with itself', () => {
  const photos = photosOf([4 / 3, 3 / 4, 1]);
  const geom = { W: 1024, H: 768, inset: { left: 0, top: 0, right: 0, bottom: 0 }, plate: { width: 260, height: 120 }, style: 'box' };
  let seq = L.createSequence(3);
  for (let k = 0; k < 12; k += 1) {
    const r = L.nextFrame(seq, photos, geom);
    seq = r.seq;
    const ix = r.frame.photoIndices;
    assert.ok(ix.length === 1 || ix[0] !== ix[1]);
  }
});

test('one photo, two photos, and no clock', () => {
  const geom = { W: 1024, H: 768, inset: { left: 0, top: 0, right: 0, bottom: 0 }, plate: { width: 260, height: 120 }, style: 'box' };
  const one = L.nextFrame(L.createSequence(1), photosOf([4 / 3]), geom).frame;
  assert.deepEqual(one.photoIndices, [0]);
  let seq = L.createSequence(2);
  for (let k = 0; k < 4; k += 1) {
    const r = L.nextFrame(seq, photosOf([4 / 3, 3 / 4]), geom);
    seq = r.seq;
    assert.equal(r.frame.photoIndices.length, 2);
  }
  const noClock = L.nextFrame(L.createSequence(2), photosOf([4 / 3, 3 / 4]), { ...geom, plate: null }).frame;
  assert.equal(noClock.plateRect, null);
  assert.ok(noClock.fill > 0.5);
});

test('burn-in on: the clock does not keep returning to one corner', () => {
  const photos = photosOf([4 / 3, 4 / 3, 3 / 4, 3 / 4, 1, 1, 16 / 9, 9 / 16]);
  const s = SCREENS[0];
  const geom = { W: s.W, H: s.H, inset: s.inset, plate: { width: 300, height: 140 }, style: 'box' };
  let seq = L.createSequence(photos.length);
  const count = {};
  let streak = 0;
  let last = null;
  for (let k = 0; k < 60; k += 1) {
    const r = L.nextFrame(seq, photos, geom);
    seq = r.seq;
    count[r.frame.spot] = (count[r.frame.spot] || 0) + 1;
    streak = r.frame.spot === last ? streak + 1 : 1;
    last = r.frame.spot;
    assert.ok(streak <= 2, 'same spot at most twice in a row');
  }
  assert.ok(Math.max(...Object.values(count)) <= 30, JSON.stringify(count));
});

test('burn-in off: still automatic, ties still shared out', () => {
  const photos = photosOf([4 / 3, 4 / 3, 4 / 3, 4 / 3]);
  const s = SCREENS[0];
  const geom = { W: s.W, H: s.H, inset: s.inset, plate: { width: 300, height: 140 }, style: 'box' };
  let seq = L.createSequence(4);
  const spots = new Set();
  for (let k = 0; k < 8; k += 1) {
    const r = L.nextFrame(seq, photos, geom, { avoidRecent: false });
    seq = r.seq;
    spots.add(r.frame.spot);
  }
  assert.ok(spots.size >= 2, [...spots].join(','));
});

test('bar style: the band alternates with the photo changes', () => {
  const photos = photosOf([4 / 3, 4 / 3, 4 / 3, 4 / 3]);
  const geom = { W: 1024, H: 768, inset: { left: 0, top: 0, right: 0, bottom: 0 }, plate: { width: 700, height: 90 }, style: 'bar' };
  let seq = L.createSequence(4);
  const spots = [];
  for (let k = 0; k < 4; k += 1) {
    const r = L.nextFrame(seq, photos, geom);
    seq = r.seq;
    spots.push(r.frame.spot);
    assert.ok(['top', 'bottom'].includes(r.frame.spot));
  }
  assert.ok(spots.includes('top') && spots.includes('bottom'), spots.join(','));
});

test('a very large clock still pairs two photos (decision: keep the clock size)', () => {
  const s = SCREENS[2];
  const geom = { W: s.W, H: s.H, inset: s.inset, plate: { width: 700, height: 300 }, style: 'box' };
  const photos = photosOf([4 / 3, 3 / 4]);
  const { frame } = L.nextFrame(L.createSequence(2), photos, geom);
  checkFrame(frame, photos, geom, 'huge clock');
});

test('relayout after rotation keeps the same photos', () => {
  const photos = photosOf([4 / 3, 3 / 4, 1]);
  const land = { W: 1024, H: 768, inset: { left: 0, top: 0, right: 0, bottom: 0 }, plate: { width: 260, height: 120 }, style: 'box' };
  const { frame } = L.nextFrame(L.createSequence(3), photos, land);
  const port = { ...land, W: 768, H: 1024 };
  const again = L.relayoutFrame(frame, photos, port);
  assert.ok(again.photoIndices.every((ix) => frame.photoIndices.includes(ix)));
  checkFrame(again, photos, port, 'rotated');
});

// --- CollageSlideshow component (react-test-renderer) ---
const React = require('react');
const { create, act } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;

function loadComponent() {
  const filename = path.resolve(__dirname, '..', 'components/CollageSlideshow.js');
  const { code } = babel.transformSync(fs.readFileSync(filename, 'utf8'), {
    filename,
    configFile: false,
    babelrc: false,
    plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'],
  });
  const host = (name) => (props) => React.createElement(name, props, props.children);
  const value = (v) => ({ v, setValue(n) { this.v = n; } });
  const rn = {
    View: host('View'),
    Image: host('Image'),
    SafeAreaView: host('SafeAreaView'),
    StyleSheet: { create: (s) => s, absoluteFill: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 } },
    Animated: {
      View: host('AnimatedView'),
      Value: function Value(n) { return value(n); },
      timing: (v, { toValue }) => ({ start: (cb) => { v.setValue(toValue); cb && cb(); } }),
    },
    Easing: { inOut: () => null, quad: null },
  };
  const module = { exports: {} };
  new Function('require', 'module', 'exports', code)(
    (id) => (id === 'react-native' ? rn : id === '../utils/collageLayout' ? L : require(id)),
    module,
    module.exports,
  );
  return module.exports.default;
}

test('component: lays out two photos around the measured clock, steps forward and back', async () => {
  const Collage = loadComponent();
  const photos = [1, 2, 3, 4].map((i) => ({ uri: `ph://${i}`, width: i % 2 ? 4000 : 3000, height: i % 2 ? 3000 : 4000 }));
  const plate = React.createElement('Plate', null);
  let root;
  const render = (step) => React.createElement(Collage, { photos, step, plate, fade: false });
  await act(async () => { root = create(render(0)); });
  const layout = (node, l) => node.props.onLayout({ nativeEvent: { layout: l } });
  await act(async () => {
    const views = root.root.findAll((n) => n.type === 'View' && n.props.onLayout);
    layout(views[0], { x: 0, y: 0, width: 1024, height: 768 }); // whole screen
  });
  await act(async () => {
    const views = root.root.findAll((n) => n.type === 'View' && n.props.onLayout);
    layout(views[1], { x: 0, y: 0, width: 1024, height: 768 }); // safe area
    layout(views[2], { x: 0, y: 0, width: 260, height: 120 }); // clock plate
  });
  const shown = () => root.root.findAll((n) => n.type === 'Image').map((n) => n.props.source.uri);
  assert.deepEqual(shown().length, 2);
  const first = shown();
  await act(async () => { root.update(render(1)); });
  const second = shown();
  assert.notDeepEqual(second, first);
  await act(async () => { root.update(render(0)); });
  assert.deepEqual(shown(), first, 'going back shows the previous screen again');
});
