// Lays out the name and tagline and turns them into masks for compose.js.
import { buildOverlay } from './compose.js';

export const FONTS = [
  { name: 'Anton', weight: 400, group: 'Bold' },
  { name: 'Montserrat', weight: 700, group: 'Bold' },
  { name: 'Dela Gothic One', weight: 400, group: 'Bold', note: 'Japanese' },
  { name: 'Cinzel Decorative', weight: 700, group: 'Elegant' },
  { name: 'Playfair Display', weight: 800, group: 'Elegant' },
  { name: 'Noto Serif JP', weight: 700, group: 'Elegant', note: 'Japanese' },
  { name: 'UnifrakturCook', weight: 700, group: 'Elegant' },
  { name: 'Great Vibes', weight: 400, group: 'Script', joined: true },
  { name: 'Pacifico', weight: 400, group: 'Script', joined: true },
  { name: 'Cherry Bomb One', weight: 400, group: 'Cute', note: 'Japanese' },
  { name: 'Fredoka', weight: 600, group: 'Cute' },
  { name: 'Comfortaa', weight: 700, group: 'Cute' },
  { name: 'Zen Maru Gothic', weight: 700, group: 'Cute', note: 'Japanese' },
  { name: 'Orbitron', weight: 700, group: 'Gamer' },
  { name: 'Audiowide', weight: 400, group: 'Gamer' },
  { name: 'Pixelify Sans', weight: 700, group: 'Gamer' },
];

export const PRESETS = [
  { id: 'gold', label: 'Gold', top: '#fffbe6', bottom: '#f2b84b', outline: '#4a2606', glow: '#ffb84a' },
  { id: 'ice', label: 'Ice', top: '#ffffff', bottom: '#7fd0ff', outline: '#0c2a5c', glow: '#4fb4ff' },
  { id: 'rose', label: 'Rose', top: '#fff2f6', bottom: '#ff86ac', outline: '#5e1238', glow: '#ff5c94' },
  { id: 'mint', label: 'Mint', top: '#f6fffb', bottom: '#7fe0b8', outline: '#0c4238', glow: '#4fe0b0' },
  { id: 'lilac', label: 'Lilac', top: '#ffffff', bottom: '#c0a0ff', outline: '#2c1460', glow: '#a070ff' },
  { id: 'crimson', label: 'Crimson', top: '#ffd8cc', bottom: '#f0324a', outline: '#2a040c', glow: '#ff3048' },
  { id: 'snow', label: 'Snow', top: '#ffffff', bottom: '#ffffff', outline: '#1c202e', glow: '#ffffff' },
];

export const NAME_MAX = 24;
export const TAGLINE_MAX = 48;

export function defaults(design) {
  const t = design.text;
  return {
    name: t.name.default, tagline: t.tagline.default, font: t.name.font,
    size: 100, spacing: 0, offset: 0,
    top: t.style.top, bottom: t.style.bottom, outline: t.style.outline, glow: t.style.glow, taglineColour: t.style.tagline,
    glowAmount: Math.round(t.effects.glow * 100), shadowAmount: Math.round(t.effects.shadow * 100),
    showTagline: true, divider: t.effects.divider, shine: t.effects.shine, avoidGaps: !!t.avoidGaps,
  };
}

const HEX = /^#[0-9a-f]{6}$/i;
const LIMITS = { size: [50, 130], spacing: [-10, 40], offset: [-60, 40], glowAmount: [0, 100], shadowAmount: [0, 100] };

/** Accepts anything (a shared link, an old draft) and returns safe settings. */
export function cleanSettings(design, raw) {
  const out = defaults(design);
  if (!raw || typeof raw !== 'object') return out;
  const text = (v, max) => [...String(v).replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '')].slice(0, max).join('');
  if (typeof raw.name === 'string') out.name = text(raw.name, NAME_MAX);
  if (typeof raw.tagline === 'string') out.tagline = text(raw.tagline, TAGLINE_MAX);
  if (FONTS.some((f) => f.name === raw.font)) out.font = raw.font;
  for (const [k, [lo, hi]] of Object.entries(LIMITS)) if (Number.isFinite(raw[k])) out[k] = Math.min(hi, Math.max(lo, Math.round(raw[k])));
  for (const k of ['top', 'bottom', 'outline', 'glow', 'taglineColour']) if (HEX.test(raw[k])) out[k] = raw[k].toLowerCase();
  for (const k of ['showTagline', 'divider', 'shine', 'avoidGaps']) if (typeof raw[k] === 'boolean') out[k] = raw[k];
  if (!design.text.avoidGaps) out.avoidGaps = false;
  return out;
}

const family = (font) => `"${font}", "Noto Sans JP", "Montserrat", "Segoe UI", sans-serif`;
// Scripts where letters join or stack must be drawn as one piece.
const COMPLEX = /[\u0590-\u08ff\u0900-\u0dff\u0e00-\u0eff\u1000-\u109f\ufb1d-\ufdff\ufe70-\ufeff]/;
const segments = (s) => (Intl.Segmenter ? [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)].map((g) => g.segment) : [...s]);

let sheet = null;
function context(w, h) {
  if (!sheet) sheet = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (sheet.canvas.width !== w || sheet.canvas.height !== h) { sheet.canvas.width = w; sheet.canvas.height = h; }
  sheet.setTransform(1, 0, 0, 1, 0, 0);
  sheet.clearRect(0, 0, w, h);
  sheet.textBaseline = 'alphabetic';
  sheet.textAlign = 'left';
  sheet.lineJoin = 'round';
  return sheet;
}

/** Returns [{ s, x }] in canvas coordinates, centred on cx, plus the ink edges. */
function layoutLine(ctx, text, cx, tracking, seams) {
  if (!text.trim()) return { runs: [], left: cx, right: cx };
  const whole = COMPLEX.test(text) || (!seams && Math.abs(tracking) < 0.01);
  const parts = whole ? [text] : segments(text);
  const glyphs = [];
  let before = '';
  for (const s of parts) {
    const m = ctx.measureText(s);
    before += s;
    glyphs.push({
      s, x: ctx.measureText(before).width - m.width + glyphs.length * tracking,
      l: -m.actualBoundingBoxLeft, r: m.actualBoundingBoxRight, blank: !s.trim(),
    });
  }
  const place = (shift) => {
    let push = 0;
    const xs = glyphs.map((g) => {
      if (seams && !g.blank) {
        for (const edge of seams) {
          const a = shift + g.x + push + g.l, b = shift + g.x + push + g.r;
          if (a < edge + 4 && b > edge - 4 && g.r - g.l < 136) push += edge + 4 - a;
        }
      }
      return shift + g.x + push;
    });
    const ink = glyphs.map((g, i) => (g.blank ? null : [xs[i] + g.l, xs[i] + g.r])).filter(Boolean);
    return { xs, left: ink[0][0], right: ink[ink.length - 1][1], push };
  };
  if (!seams) {
    const first = place(0);
    const best = place(cx - (first.left + first.right) / 2);
    return { runs: glyphs.map((g, i) => ({ s: g.s, x: best.xs[i] })), left: best.left, right: best.right };
  }
  // Find the position that needs the least pushing, one pixel at a time.
  const first = place(0), start = cx - (first.left + first.right) / 2;
  let best = null, cost = Infinity;
  for (let s = start - 60; s <= start + 60; s += 1) {
    const t = place(s);
    const c = Math.abs((t.left + t.right) / 2 - cx) * 0.5 + t.push;
    if (c < cost) { cost = c; best = t; }
  }
  // Share the space left before a gap between the letters of that panel, so no hole shows.
  const xs = best.xs;
  for (const edge of seams) {
    const from = Math.max(-Infinity, ...seams.filter((e) => e < edge));
    const mine = glyphs.map((g, i) => i).filter((i) => !glyphs[i].blank && xs[i] + glyphs[i].l >= from && xs[i] + glyphs[i].r <= edge);
    const last = mine[mine.length - 1];
    if (last === undefined || !glyphs.some((g, i) => i > last && !g.blank)) continue;
    const spare = edge - 4 - (xs[last] + glyphs[last].r) - Math.max(0, tracking);
    if (spare <= 0 || glyphs[last + 1]?.blank) continue;
    const share = Math.min(spare / (mine.length + 1), tracking + (glyphs[last].r - glyphs[last].l) * 0.35);
    mine.forEach((i, n) => { xs[i] += share * (n + 1); });
  }
  const ink = glyphs.map((g, i) => (g.blank ? null : [xs[i] + g.l, xs[i] + g.r])).filter(Boolean);
  return { runs: glyphs.map((g, i) => ({ s: g.s, x: xs[i] })), left: ink[0][0], right: ink[ink.length - 1][1], cost };
}

export async function loadFonts(design, o) {
  const f = FONTS.find((x) => x.name === o.font);
  const t = design.text.tagline;
  const jobs = [document.fonts.load(`${f.weight} 40px "${f.name}"`, o.name || 'A'), document.fonts.load(`${t.weight} 40px "${t.font}"`, o.tagline || 'A')];
  if (/[^\u0000-\u024f]/.test(o.name + o.tagline)) jobs.push(document.fonts.load('700 40px "Noto Sans JP"', o.name + o.tagline));
  await Promise.all(jobs.map((j) => j.catch(() => [])));
}

export function makeOverlay(design, o) {
  const T = design.text, R = T.region, SS = 3;
  const ctx = context(R.w * SS, R.h * SS);
  const font = FONTS.find((x) => x.name === o.font);
  const seams = o.avoidGaps ? design.panels.slice(1).map((p) => p.x) : null;
  const setFont = (f, w, size) => { ctx.font = `${w} ${size}px ${family(f)}`; };
  const track = (size) => ((font.joined ? 0 : T.name.tracking) + o.spacing / 100) * size;

  // Largest size that fits the space, then the visitor's own scale on top.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  let size = (T.name.maxSize * o.size) / 100;
  let line = { runs: [], left: T.name.x, right: T.name.x };
  if (o.name.trim()) {
    for (let guard = 0; guard < 60; guard++) {
      setFont(o.font, font.weight, size);
      line = layoutLine(ctx, o.name, T.name.x, track(size), seams);
      const m = ctx.measureText(o.name);
      const wide = (line.right - line.left) / T.name.maxWidth;
      const tall = (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) / (R.h * 0.72);
      const over = Math.max(wide, tall);
      if (over <= 1 || size < 10) break;
      size *= Math.max(0.9, Math.min(0.985, 1 / over));
    }
  }
  // With panel gaps, a slightly smaller or wider name often misses them altogether.
  const settle = (text, cx, big, f, w, spacing, maxWidth) => {
    let pick = null;
    for (let k = 1; k >= 0.8; k -= 0.02) {
      for (const extra of [0, 0.03, 0.06]) {
        setFont(f, w, big * k);
        const t = layoutLine(ctx, text, cx, (spacing + extra) * big * k, seams);
        if (t.right - t.left > maxWidth) continue;
        const c = t.cost / big + (1 - k) * 1.2 + extra * 1.5;
        if (!pick || c < pick.c) pick = { c, t, size: big * k };
      }
    }
    return pick;
  };
  if (seams && line.runs.length > 1) {
    const got = settle(o.name, T.name.x, size, o.font, font.weight, track(1), T.name.maxWidth);
    if (got) { line = got.t; size = got.size; }
  }
  const baseline = T.name.y - R.y + o.offset;
  const inset = (R.w - 2) / 2;

  let small = { runs: [], left: T.name.x, right: T.name.x }, smallSize = T.tagline.size;
  const tag = o.showTagline ? o.tagline : '';
  if (tag.trim()) {
    for (let guard = 0; guard < 40; guard++) {
      setFont(T.tagline.font, T.tagline.weight, smallSize);
      small = layoutLine(ctx, tag, T.name.x, T.tagline.tracking * smallSize, seams);
      if (small.right - small.left <= T.tagline.maxWidth || smallSize < 7) break;
      smallSize *= 0.96;
    }
  }
  if (seams && small.runs.length > 1) {
    const got = settle(tag, T.name.x, smallSize, T.tagline.font, T.tagline.weight, T.tagline.tracking, T.tagline.maxWidth);
    if (got) { small = got.t; smallSize = got.size; }
  }
  const smallY = T.tagline.y - R.y + o.offset;

  const n = R.w * R.h;
  const read = () => {
    const src = ctx.getImageData(0, 0, R.w * SS, R.h * SS).data, out = new Float32Array(n), row = R.w * SS * 4;
    for (let y = 0; y < R.h; y++) {
      for (let x = 0; x < R.w; x++) {
        let s = 0;
        for (let j = 0; j < SS; j++) { const q = (y * SS + j) * row + x * SS * 4 + 3; s += src[q] + src[q + 4] + src[q + 8]; }
        out[y * R.w + x] = s / (255 * SS * SS);
      }
    }
    return out;
  };
  const start = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, R.w * SS, R.h * SS);
    ctx.setTransform(SS, 0, 0, SS, -R.x * SS, 0);
    ctx.fillStyle = ctx.strokeStyle = '#000';
  };
  const drawName = (stroke) => {
    setFont(o.font, font.weight, size);
    if (stroke) { ctx.lineWidth = stroke; line.runs.forEach((g) => ctx.strokeText(g.s, g.x, baseline)); }
    line.runs.forEach((g) => ctx.fillText(g.s, g.x, baseline));
  };
  const drawSmall = (stroke) => {
    setFont(T.tagline.font, T.tagline.weight, smallSize);
    if (stroke) { ctx.lineWidth = stroke; small.runs.forEach((g) => ctx.strokeText(g.s, g.x, smallY)); }
    small.runs.forEach((g) => ctx.fillText(g.s, g.x, smallY));
  };
  const drawDivider = () => {
    if (!o.divider || !small.runs.length) return;
    const y = smallY - smallSize * 0.34, reach = Math.min(inset - 14, 228);
    for (const side of [-1, 1]) {
      const from = side < 0 ? small.left - 14 : small.right + 14, to = T.name.x + side * reach;
      if ((to - from) * side < 10) continue;
      ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.moveTo(from, y); ctx.lineTo(to, y); ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, r = i % 2 ? 1 : 6; ctx.lineTo(from + r * Math.cos(a), y + r * Math.sin(a)); }
      ctx.fill();
    }
  };

  start(); drawName(0); const name = read();
  start(); if (T.effects.outline > 0) drawName(T.effects.outline * 2); const outline = read();
  start(); drawName(T.effects.outline * 2 + 4); drawSmall(4); const wide = read();
  start(); drawSmall(0); drawDivider(); const smallMask = read();

  return buildOverlay({ w: R.w, h: R.h, name, outline, wide, small: smallMask, hasName: line.runs.length > 0 }, {
    top: o.top, bottom: o.bottom, outline: o.outline, shadow: T.style.shadow, glow: o.glow, tagline: o.taglineColour,
    shadowAmount: o.shadowAmount / 100, glowAmount: o.glowAmount / 100, shine: o.shine,
    gradTop: baseline - size * 0.8, gradBottom: baseline + size * 0.08,
  }, R);
}
