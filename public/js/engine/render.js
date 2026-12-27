// Draws an overlay onto one panel's GIF and writes a new GIF that stays under Steam's limit.
import { encodeGif, lzwEncode } from './gif.js';
import { frameValues, mixPixel } from './compose.js';

export const STEAM_LIMIT = 5000000;
const TARGET = 4950000;

function nearestLookup(palette, allowed) {
  const cache = new Int16Array(262144).fill(-1);
  return (r, g, b) => {
    const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
    let best = cache[key];
    if (best >= 0) return best;
    let score = 1e9;
    for (const i of allowed) {
      const dr = palette[i * 3] - r, dg = palette[i * 3 + 1] - g, db = palette[i * 3 + 2] - b;
      const s = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.25;
      if (s < score) { score = s; best = i; }
    }
    cache[key] = best;
    return best;
  };
}

// Picks colours for the free palette slots from the pixels the current palette handles worst.
function textColours(samples, palette, usedList, slots) {
  if (!slots || !samples.length) return [];
  const near = nearestLookup(palette, usedList);
  const pts = [];
  for (let i = 0; i < samples.length; i += 3) {
    const r = samples[i], g = samples[i + 1], b = samples[i + 2], k = near(r | 0, g | 0, b | 0) * 3;
    const e = (palette[k] - r) ** 2 + (palette[k + 1] - g) ** 2 + (palette[k + 2] - b) ** 2;
    if (e > 40) pts.push([r, g, b, Math.sqrt(e)]);
  }
  if (!pts.length) return [];
  const centres = [pts.reduce((a, b) => (b[3] > a[3] ? b : a)).slice(0, 3)];
  const dist = new Float64Array(pts.length).fill(1e12);
  while (centres.length < Math.min(slots, pts.length)) {
    const c = centres[centres.length - 1];
    let far = 0, best = -1;
    for (let i = 0; i < pts.length; i++) {
      const q = pts[i], v = (q[0] - c[0]) ** 2 + (q[1] - c[1]) ** 2 + (q[2] - c[2]) ** 2;
      if (v < dist[i]) dist[i] = v;
      if (dist[i] * q[3] > best) { best = dist[i] * q[3]; far = i; }
    }
    if (best <= 0) break;
    centres.push(pts[far].slice(0, 3));
  }
  for (let round = 0; round < 8; round++) {
    const sum = centres.map(() => [0, 0, 0, 0]);
    for (const q of pts) {
      let b = 0, s = 1e12;
      for (let k = 0; k < centres.length; k++) {
        const c = centres[k], v = (q[0] - c[0]) ** 2 + (q[1] - c[1]) ** 2 + (q[2] - c[2]) ** 2;
        if (v < s) { s = v; b = k; }
      }
      const t = sum[b];
      t[0] += q[0] * q[3]; t[1] += q[1] * q[3]; t[2] += q[2] * q[3]; t[3] += q[3];
    }
    sum.forEach((t, k) => { if (t[3]) centres[k] = [t[0] / t[3], t[1] / t[3], t[2] / t[3]]; });
  }
  return centres;
}

/** gif: decoded base. panel: {x, y, w, h}. o: overlay in canvas coordinates. */
export function renderPanel(gif, panel, o, onProgress = () => {}) {
  const { width: W, height: H, frames } = gif;
  const rx = o.region.x - panel.x, ry = o.region.y - panel.y;
  // Overlay pixels that land on this panel, as [position in panel, position in overlay].
  const at = [], from = [];
  for (let j = 0; j < o.count; j++) {
    const x = (o.index[j] % o.region.w) + rx, y = ((o.index[j] / o.region.w) | 0) + ry;
    if (x >= 0 && y >= 0 && x < W && y < H) { at.push(y * W + x); from.push(j); }
  }
  if (!at.length) return null;
  let bx0 = W, by0 = H, bx1 = 0, by1 = 0;
  for (const i of at) {
    const x = i % W, y = (i / W) | 0;
    if (x < bx0) bx0 = x;
    if (x >= bx1) bx1 = x + 1;
    if (y < by0) by0 = y;
    if (y >= by1) by1 = y + 1;
  }

  const usedList = [], free = [];
  for (let i = 0; i < 256; i++) (gif.used[i] ? usedList : free).push(i);
  const clearIndex = free.pop();
  if (clearIndex === undefined) throw new Error('This design has no free palette slots');

  const palette = gif.palette.slice();
  const shown = new Uint8Array(W * H);
  const apply = (f) => {
    for (let y = 0, s = 0; y < f.h; y++) {
      let t = (f.y + y) * W + f.x;
      for (let x = 0; x < f.w; x++, s++, t++) if (f.pixels[s] !== f.transparent) shown[t] = f.pixels[s];
    }
  };
  const mixed = [0, 0, 0];
  const mix = (k, v) => {
    const c = shown[at[k]] * 3;
    mixPixel(o, v, from[k], gif.palette[c], gif.palette[c + 1], gif.palette[c + 2], mixed);
  };

  const samples = [];
  const every = Math.max(1, Math.round(frames.length / 10));
  const step = Math.max(1, Math.round(at.length / 1600));
  frames.forEach((f, n) => {
    apply(f);
    if (n % every) return;
    const v = frameValues(o, n / frames.length);
    for (let k = n % step; k < at.length; k += step) { mix(k, v); samples.push(mixed[0], mixed[1], mixed[2]); }
  });
  const extra = textColours(samples, gif.palette, usedList, free.length);
  const allowed = usedList.slice();
  extra.forEach((c, i) => {
    const slot = free[i];
    palette.set(c.map((q) => Math.max(0, Math.min(255, Math.round(q)))), slot * 3);
    allowed.push(slot);
  });
  const near = nearestLookup(palette, allowed);
  const slotOf = new Int32Array(W * H).fill(-1);
  at.forEach((i, k) => { slotOf[i] = k; });

  let bytes = null;
  for (const hold of [2, 6, 10, 15, 22, 30]) {
    const limit = hold * hold;
    const seen = new Uint8Array(W * H);
    const out = [];
    for (let n = 0; n < frames.length; n++) {
      const f = frames[n], v = frameValues(o, n / frames.length);
      apply(f);
      const x0 = Math.min(f.x, bx0), y0 = Math.min(f.y, by0);
      const x1 = Math.max(f.x + f.w, bx1), y1 = Math.max(f.y + f.h, by1);
      const w = x1 - x0, h = y1 - y0;
      const px = new Uint8Array(w * h);
      for (let y = y0, q = 0; y < y1; y++) {
        for (let x = x0; x < x1; x++, q++) {
          const i = y * W + x, k = slotOf[i];
          if (k < 0) {
            const inside = x >= f.x && x < f.x + f.w && y >= f.y && y < f.y + f.h;
            const raw = inside ? f.pixels[(y - f.y) * f.w + x - f.x] : f.transparent;
            if (!inside || raw === f.transparent) px[q] = clearIndex;
            else { px[q] = raw; seen[i] = raw; }
            continue;
          }
          mix(k, v);
          if (n) {
            const c = seen[i] * 3;
            const e = (palette[c] - mixed[0]) ** 2 + (palette[c + 1] - mixed[1]) ** 2 + (palette[c + 2] - mixed[2]) ** 2;
            if (e <= limit) { px[q] = clearIndex; continue; }
          }
          const c = near(mixed[0] | 0, mixed[1] | 0, mixed[2] | 0);
          if (n && c === seen[i]) px[q] = clearIndex;
          else { px[q] = c; seen[i] = c; }
        }
      }
      out.push({ x: x0, y: y0, w, h, delay: f.delay, transparent: n ? clearIndex : -1, lzw: lzwEncode(px, 8) });
      onProgress((n + 1) / frames.length);
    }
    bytes = encodeGif({ width: W, height: H, palette, frames: out });
    if (bytes.length <= TARGET) break;
  }
  return bytes;
}
