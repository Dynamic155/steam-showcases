// Turns text masks into numbers that can be mixed with any frame, and does the mixing.
// Every pixel becomes: base * keep + add + glow * pulse + shine * sweep.

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));

export function boxBlur(src, w, h, sigma) {
  if (sigma < 0.3) return Float32Array.from(src);
  let a = Float32Array.from(src), b = new Float32Array(src.length);
  const r = Math.max(1, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2));
  const k = 1 / (2 * r + 1);
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) {
      let s = 0;
      const o = y * w;
      for (let x = -r; x <= r; x++) s += x >= 0 && x < w ? a[o + x] : 0;
      for (let x = 0; x < w; x++) {
        b[o + x] = s * k;
        s += (x + r + 1 < w ? a[o + x + r + 1] : 0) - (x - r >= 0 ? a[o + x - r] : 0);
      }
    }
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let y = -r; y <= r; y++) s += y >= 0 && y < h ? b[y * w + x] : 0;
      for (let y = 0; y < h; y++) {
        a[y * w + x] = s * k;
        s += (y + r + 1 < h ? b[(y + r + 1) * w + x] : 0) - (y - r >= 0 ? b[(y - r) * w + x] : 0);
      }
    }
  }
  return a;
}

/**
 * masks: { w, h, name, outline, wide, small } with values from 0 to 1.
 * look:  colours and strengths, plus gradient position (gradTop, gradBottom) inside the region.
 */
export function buildOverlay(masks, look, region) {
  const { w, h } = masks, n = w * h;
  const top = hex(look.top), bottom = hex(look.bottom), outline = hex(look.outline);
  const shade = hex(look.shadow), glow = hex(look.glow), small = hex(look.tagline);
  const soft = boxBlur(masks.wide, w, h, 7);
  const near = look.glowAmount > 0 ? boxBlur(masks.name, w, h, 5) : null;
  const far = look.glowAmount > 0 ? boxBlur(masks.name, w, h, 14) : null;

  const index = [];
  for (let i = 0; i < n; i++) {
    if (soft[i] > 0.004 || masks.outline[i] > 0 || masks.small[i] > 0 || (far && far[i] > 0.004)) index.push(i);
  }
  const m = index.length;
  const o = {
    region, count: m, index: Int32Array.from(index),
    keep: new Float32Array(m), add: new Float32Array(m * 3),
    glow: near ? new Float32Array(m * 3) : null,
    shine: look.shine && masks.hasName ? new Float32Array(m * 3) : null,
    along: new Float32Array(m), x0: w, y0: h, x1: 0, y1: 0,
    from: -180, span: w + 360,
  };
  for (let j = 0; j < m; j++) {
    const i = index[j], x = i % w, y = (i / w) | 0;
    if (x < o.x0) o.x0 = x;
    if (y < o.y0) o.y0 = y;
    if (x >= o.x1) o.x1 = x + 1;
    if (y >= o.y1) o.y1 = y + 1;
    const s = Math.min(1, soft[i] * 1.35) * look.shadowAmount;
    const e = masks.outline[i], t = masks.name[i], u = masks.small[i];
    const g = Math.min(1, Math.max(0, (y - look.gradTop) / Math.max(1, look.gradBottom - look.gradTop)));
    o.keep[j] = (1 - s) * (1 - e) * (1 - t) * (1 - u);
    o.along[j] = x + (y - look.gradBottom) * 0.5;
    const through = (1 - e) * (1 - t) * (1 - u);
    const gl = near ? (near[i] * 0.75 + far[i] * 0.95) * look.glowAmount * through : 0;
    for (let c = 0; c < 3; c++) {
      const ink = top[c] + (bottom[c] - top[c]) * g;
      let v = shade[c] * s;
      v = v * (1 - e) + outline[c] * e;
      v = v * (1 - t) + ink * t;
      v = v * (1 - u) + small[c] * u;
      o.add[j * 3 + c] = v;
      if (o.glow) o.glow[j * 3 + c] = glow[c] * gl;
      if (o.shine) o.shine[j * 3 + c] = (255 - ink) * t * (1 - u) * 0.9;
    }
  }
  if (!m) { o.x0 = o.y0 = 0; }
  return o;
}

// Mixes one frame. read(j, i) must leave the base colour in rgb; write(j, i, r, g, b) takes the result.
const SWEEP = new Float32Array(512);
for (let i = 0; i < 512; i++) SWEEP[i] = Math.exp(-((i / 8 / 17) ** 2));

export function frameValues(o, phase) {
  return { pulse: 0.9 + 0.1 * Math.sin(phase * Math.PI * 2), at: o.from + o.span * phase };
}

export function mixPixel(o, f, j, r, g, b, out) {
  const k = o.keep[j], t = j * 3;
  let R = r * k + o.add[t], G = g * k + o.add[t + 1], B = b * k + o.add[t + 2];
  if (o.glow) { R += o.glow[t] * f.pulse; G += o.glow[t + 1] * f.pulse; B += o.glow[t + 2] * f.pulse; }
  if (o.shine) {
    const d = Math.abs(o.along[j] - f.at) * 8;
    if (d < 511) { const s = SWEEP[d | 0]; R += o.shine[t] * s; G += o.shine[t + 1] * s; B += o.shine[t + 2] * s; }
  }
  out[0] = R > 255 ? 255 : R;
  out[1] = G > 255 ? 255 : G;
  out[2] = B > 255 ? 255 : B;
}
