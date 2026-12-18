// Collage layout: two photos and the clock on one screen (paid feature).
// Spec: .trae/documents/collage-spec.md. Ported from the layout script in
// .trae/documents/collage-preview.html, with the clock plate size measured
// from the real rendered clock instead of estimated from font sizes.
//
// Pure functions (no React Native) so they can be unit-tested
// (scripts/collage.test.cjs). All sizes are in points.

export const GAP = 8; // between the two photos, and between photos and clock
export const MARGIN = 16; // clock plate to the safe-area edge
export const MIN_BALANCE = 0.2; // smaller photo must be at least 1/5 of the larger
export const LOOKAHEAD = 2; // pair the current photo with one of the next 2
export const CUTS = 60; // split positions tried for the split layouts
export const REORDER_GAIN = 1.1; // take a later photo only if 10% bigger
export const RECENT_PENALTY = 0.85; // burn-in: recently used spots count 15% less
export const RECENT_COUNT = 3;
export const TIE = 0.97; // within 3% of the best = tie, shared out in turn

// Automatic clock spots, in this order.
export const BOX_SPOTS = [
  'bottom-center', 'bottom-left', 'top-left', 'top-center',
  'top-right', 'bottom-right', 'middle-left', 'middle-right',
];
export const BAR_SPOTS = ['bottom', 'top'];

export const rect = (x, y, width, height) => ({ x, y, width, height });
const area = (r) => (r ? r.width * r.height : 0);

const fit = (ratio, bw, bh) => {
  if (bw <= 0 || bh <= 0) return { w: 0, h: 0 };
  let w = bw;
  let h = w / ratio;
  if (h > bh) { h = bh; w = h * ratio; }
  return { w, h };
};
const fitIn = (ratio, R) => {
  const s = fit(ratio, R.width, R.height);
  return rect(R.x + (R.width - s.w) / 2, R.y + (R.height - s.h) / 2, s.w, s.h);
};

// Largest free rectangle spanning columns [x0, x1] (or rows [y0, y1]) that
// does not touch the reserved clock area C.
const freeX = (x0, x1, C, W, H) => {
  if (x1 - x0 <= 1) return null;
  if (!(x0 < C.x + C.width && x1 > C.x)) return rect(x0, 0, x1 - x0, H);
  const above = C.y - GAP;
  const below = H - (C.y + C.height + GAP);
  if (Math.max(above, below) <= 1) return null;
  return above >= below ? rect(x0, 0, x1 - x0, above) : rect(x0, C.y + C.height + GAP, x1 - x0, below);
};
const freeY = (y0, y1, C, W, H) => {
  if (y1 - y0 <= 1) return null;
  if (!(y0 < C.y + C.height && y1 > C.y)) return rect(0, y0, W, y1 - y0);
  const left = C.x - GAP;
  const right = W - (C.x + C.width + GAP);
  if (Math.max(left, right) <= 1) return null;
  return left >= right ? rect(0, y0, left, y1 - y0) : rect(C.x + C.width + GAP, y0, right, y1 - y0);
};

// Both photos inside one region: side by side or stacked, centred.
const pairInRegion = (ra, rb, R) => {
  const out = [];
  const h = Math.min(R.height, (R.width - GAP) / (ra + rb));
  if (h > 0) {
    const bw = h * ra + GAP + h * rb;
    const x = R.x + (R.width - bw) / 2;
    const y = R.y + (R.height - h) / 2;
    out.push(['row', [rect(x, y, h * ra, h), rect(x + h * ra + GAP, y, h * rb, h)]]);
  }
  const w = Math.min(R.width, (R.height - GAP) / (1 / ra + 1 / rb));
  if (w > 0) {
    const bh = w / ra + GAP + w / rb;
    const x = R.x + (R.width - w) / 2;
    const y = R.y + (R.height - bh) / 2;
    out.push(['column', [rect(x, y, w, w / ra), rect(x, y + w / ra + GAP, w, w / rb)]]);
  }
  return out;
};

const regionsOf = (C, W, H) => [
  freeX(0, W, C, W, H), freeY(0, H, C, W, H),
  freeX(0, C.x - GAP, C, W, H), freeX(C.x + C.width + GAP, W, C, W, H),
  freeY(0, C.y - GAP, C, W, H), freeY(C.y + C.height + GAP, H, C, W, H),
].filter(Boolean);

const pairScore = (photos) => {
  const [a, b] = photos.map(area);
  if (a <= 1 || b <= 1) return -1;
  if (Math.min(a, b) / Math.max(a, b) < MIN_BALANCE) return -1;
  return a + b;
};

// Best arrangement of two photos (aspect ratios w/h) around the reserved area C.
// photos[0] is always the photo with ratio ra.
export const layoutAround = (ra, rb, W, H, C) => {
  const cands = [];
  for (const R of regionsOf(C, W, H)) for (const c of pairInRegion(ra, rb, R)) cands.push(c);
  for (let i = 1; i < CUTS; i += 1) {
    const x = (W * i) / CUTS;
    const L = freeX(0, x - GAP / 2, C, W, H);
    const Rr = freeX(x + GAP / 2, W, C, W, H);
    if (L && Rr) {
      cands.push(['splitX', [fitIn(ra, L), fitIn(rb, Rr)]]);
      cands.push(['splitX', [fitIn(ra, Rr), fitIn(rb, L)]]);
    }
    const y = (H * i) / CUTS;
    const T = freeY(0, y - GAP / 2, C, W, H);
    const B = freeY(y + GAP / 2, H, C, W, H);
    if (T && B) {
      cands.push(['splitY', [fitIn(ra, T), fitIn(rb, B)]]);
      cands.push(['splitY', [fitIn(ra, B), fitIn(rb, T)]]);
    }
  }
  let best = null;
  for (const [type, photos] of cands) {
    const s = pairScore(photos);
    if (s > 0 && (!best || s > best.score)) best = { type, photos, score: s };
  }
  if (!best) return null;
  best.fill = best.score / (W * H);
  return best;
};

export const layoutSingle = (r, W, H, C) => {
  let best = null;
  for (const R of regionsOf(C, W, H)) {
    const p = fitIn(r, R);
    if (!best || area(p) > area(best)) best = p;
  }
  if (!best) best = fitIn(r, rect(0, 0, W, H));
  return { type: 'single', photos: [best], score: area(best), fill: area(best) / (W * H) };
};

// Clock plate rectangle (P) and the area reserved for it (C), for one spot.
// plate: measured { width, height }, or null when neither time nor date shows.
// inset: safe area { left, top, right, bottom }.
export const clockBoxAt = ({ W, H, inset, plate, style, spot }) => {
  if (!plate || !(plate.width > 0) || !(plate.height > 0)) {
    return { P: null, C: rect(-1000, -1000, 0, 0) };
  }
  const il = inset?.left || 0;
  const it = inset?.top || 0;
  const ir = inset?.right || 0;
  const ib = inset?.bottom || 0;
  const maxW = Math.max(1, W - il - ir - MARGIN * 2);
  const pw = Math.min(plate.width, maxW);
  const ph = plate.height;
  if (style === 'bar') {
    const y = spot === 'top' ? it + MARGIN : H - ib - MARGIN - ph;
    const P = rect(il + (W - il - ir - pw) / 2, y, pw, ph);
    const C = spot === 'top' ? rect(0, 0, W, y + ph) : rect(0, y, W, H - y);
    return { P, C };
  }
  const [v, h] = spot.split('-');
  const x = h === 'left' ? il + MARGIN : h === 'right' ? W - ir - MARGIN - pw : il + (W - il - ir - pw) / 2;
  const y = v === 'top' ? it + MARGIN : v === 'middle' ? (H - ph) / 2 : H - ib - MARGIN - ph;
  const P = rect(x, y, pw, ph);
  // Reserve out to the screen edges on the sides the clock is anchored to.
  const cx0 = h === 'left' ? 0 : x;
  const cx1 = h === 'right' ? W : x + pw;
  const cy0 = v === 'top' ? 0 : y;
  const cy1 = v === 'bottom' ? H : y + ph;
  return { P, C: rect(cx0, cy0, cx1 - cx0, cy1 - cy0) };
};

const spotsFor = (style, plate) => {
  if (!plate) return [style === 'bar' ? 'bottom' : 'bottom-center'];
  return style === 'bar' ? BAR_SPOTS : BOX_SPOTS;
};

// Two photos with the clock at whichever spot leaves them largest.
// recent: spots used lately (penalised when avoidRecent). turn: shares ties.
const placePair = (ra, rb, geom, { recent = [], turn = 0, avoidRecent = true } = {}) => {
  const { W, H, style, plate } = geom;
  const found = [];
  for (const spot of spotsFor(style, plate)) {
    const box = clockBoxAt({ ...geom, spot });
    const l = layoutAround(ra, rb, W, H, box.C);
    if (!l) continue;
    const penalty = avoidRecent && recent.includes(spot) ? RECENT_PENALTY : 1;
    found.push({ layout: l, box, spot, v: l.score * penalty });
  }
  if (!found.length) return null;
  const top = Math.max(...found.map((c) => c.v));
  const ties = found.filter((c) => c.v >= top * TIE);
  return ties[turn % ties.length];
};

const placeSingle = (r, geom, { recent = [], turn = 0, avoidRecent = true } = {}) => {
  const { W, H, style, plate } = geom;
  const found = [];
  for (const spot of spotsFor(style, plate)) {
    const box = clockBoxAt({ ...geom, spot });
    const l = layoutSingle(r, W, H, box.C);
    const penalty = avoidRecent && recent.includes(spot) ? RECENT_PENALTY : 1;
    found.push({ layout: l, box, spot, v: l.score * penalty });
  }
  const top = Math.max(...found.map((c) => c.v));
  const ties = found.filter((c) => c.v >= top * TIE);
  return ties[turn % ties.length];
};

// One screen from the front of the queue of aspect ratios. Returns
// { indices (into ratios), layout, box, spot }.
export const planFrame = (ratios, geom, opts = {}) => {
  let best = null;
  const last = Math.min(ratios.length - 1, LOOKAHEAD);
  for (let j = 1; j <= last; j += 1) {
    if (opts.sameAsFirst && opts.sameAsFirst(j)) continue;
    const r = placePair(ratios[0], ratios[j], geom, opts);
    if (r && (!best || r.layout.score > best.layout.score * REORDER_GAIN)) best = { ...r, indices: [0, j] };
  }
  return best || { ...placeSingle(ratios[0], geom, opts), indices: [0] };
};

// Aspect ratio of a photo; unknown sizes count as 4:3.
export const ratioOf = (photo) => {
  const w = Number(photo?.width);
  const h = Number(photo?.height);
  return w > 0 && h > 0 ? w / h : 4 / 3;
};

// --- Sequence ----------------------------------------------------------------
// The queue holds photo indices still to show in this round. Photos are shown
// in order; a later one (up to LOOKAHEAD ahead) is pulled forward only when it
// makes the pair 10% bigger, and the skipped ones come next.

export const createSequence = (count) => ({
  count,
  queue: Array.from({ length: count }, (_, i) => i),
  recent: [],
  turn: 0,
});

const refill = (seq) => {
  if (seq.queue.length > LOOKAHEAD) return seq.queue;
  return [...seq.queue, ...Array.from({ length: seq.count }, (_, i) => i)];
};

// Plans the next screen. Returns { frame, seq } where frame has
// { photoIndices, rects, plateRect, spot, type, fill }.
export const nextFrame = (seq, photos, geom, { avoidRecent = true } = {}) => {
  if (!seq.count) return { frame: null, seq };
  const queue = refill(seq);
  const window = queue.slice(0, LOOKAHEAD + 1);
  const ratios = window.map((ix) => ratioOf(photos[ix]));
  const plan = planFrame(ratios, geom, {
    recent: seq.recent,
    turn: seq.turn,
    avoidRecent,
    sameAsFirst: (j) => window[j] === window[0],
  });
  const photoIndices = plan.indices.map((k) => window[k]);
  const used = new Set(plan.indices);
  const rest = queue.filter((_, k) => !(k < window.length && used.has(k)));
  const recent = [plan.spot, ...seq.recent.filter((s) => s !== plan.spot)].slice(0, RECENT_COUNT);
  return {
    frame: {
      photoIndices,
      rects: plan.layout.photos,
      plateRect: plan.box.P,
      spot: plan.spot,
      type: plan.layout.type,
      fill: plan.layout.fill,
    },
    seq: { ...seq, queue: rest, recent, turn: seq.turn + 1 },
  };
};

// Re-lays the same photos (e.g. after rotation), keeping the chosen pair.
export const relayoutFrame = (frame, photos, geom, { recent = [], turn = 0, avoidRecent = true } = {}) => {
  if (!frame) return frame;
  const ratios = frame.photoIndices.map((ix) => ratioOf(photos[ix]));
  const placed = ratios.length === 2
    ? placePair(ratios[0], ratios[1], geom, { recent, turn, avoidRecent })
    : null;
  const p = placed || placeSingle(ratios[0], geom, { recent, turn, avoidRecent });
  const photoIndices = placed ? frame.photoIndices : [frame.photoIndices[0]];
  return {
    photoIndices,
    rects: p.layout.photos,
    plateRect: p.box.P,
    spot: p.spot,
    type: p.layout.type,
    fill: p.layout.fill,
  };
};
