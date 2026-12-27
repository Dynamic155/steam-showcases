// Small GIF reader and writer. No dependencies, works in a worker, in the page and in Node.

export function decodeGif(buffer) {
  const d = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const sig = String.fromCharCode(...d.subarray(0, 6));
  if (sig !== 'GIF89a' && sig !== 'GIF87a') throw new Error('Not a GIF file');
  let p = 6;
  const u16 = () => { const v = d[p] | (d[p + 1] << 8); p += 2; return v; };
  const width = u16(), height = u16();
  const flags = d[p++];
  p += 2;
  let palette = new Uint8Array(768);
  if (flags & 0x80) {
    const n = 2 << (flags & 7);
    palette.set(d.subarray(p, p + n * 3));
    p += n * 3;
  }
  const frames = [];
  const used = new Uint8Array(256);
  let delay = 4, transparent = -1, disposal = 0;

  const skipBlocks = () => { while (d[p]) p += d[p] + 1; p++; };

  while (p < d.length) {
    const block = d[p++];
    if (block === 0x3b) break;
    if (block === 0x21) {
      const label = d[p++];
      if (label === 0xf9) {
        p++;
        const f = d[p++];
        disposal = (f >> 2) & 7;
        delay = u16();
        transparent = f & 1 ? d[p] : -1;
        p += 2;
      } else skipBlocks();
      continue;
    }
    if (block !== 0x2c) throw new Error('Damaged GIF file');
    const x = u16(), y = u16(), w = u16(), h = u16();
    const f = d[p++];
    if (f & 0x80) throw new Error('GIFs with per-frame palettes are not supported');
    if (f & 0x40) throw new Error('Interlaced GIFs are not supported');
    if (disposal > 1) throw new Error('This GIF uses an unsupported disposal mode');
    const minCode = d[p++];
    let total = 0;
    for (let q = p; d[q]; q += d[q] + 1) total += d[q];
    const data = new Uint8Array(total);
    for (let o = 0; d[p]; p += d[p] + 1) { data.set(d.subarray(p + 1, p + 1 + d[p]), o); o += d[p]; }
    p++;
    const pixels = lzwDecode(data, minCode, w * h);
    for (let i = 0; i < pixels.length; i++) if (pixels[i] !== transparent) used[pixels[i]] = 1;
    frames.push({ x, y, w, h, delay, transparent, pixels });
    delay = 4; transparent = -1; disposal = 0;
  }
  return { width, height, palette, frames, used };
}

function lzwDecode(data, minCode, size) {
  const out = new Uint8Array(size);
  const prefix = new Int16Array(4096), suffix = new Uint8Array(4096), stack = new Uint8Array(4097);
  const clear = 1 << minCode, end = clear + 1;
  for (let i = 0; i < clear; i++) suffix[i] = i;
  let bits = 0, nbits = 0, width = minCode + 1, next = clear + 2, prev = -1, first = 0, o = 0;
  for (let i = 0; o < size;) {
    while (nbits < width) {
      if (i >= data.length) return out;
      bits |= data[i++] << nbits;
      nbits += 8;
    }
    let code = bits & ((1 << width) - 1);
    bits >>>= width;
    nbits -= width;
    if (code === clear) { width = minCode + 1; next = clear + 2; prev = -1; continue; }
    if (code === end) break;
    if (prev < 0) { out[o++] = first = suffix[code]; prev = code; continue; }
    const current = code;
    let sp = 0;
    if (code >= next) { stack[sp++] = first; code = prev; }
    while (code >= clear) { stack[sp++] = suffix[code]; code = prefix[code]; }
    first = suffix[code];
    stack[sp++] = first;
    while (sp && o < size) out[o++] = stack[--sp];
    if (next < 4096) {
      prefix[next] = prev;
      suffix[next++] = first;
      if (next === 1 << width && width < 12) width++;
    }
    prev = current;
  }
  return out;
}

class Bytes {
  constructor(size = 1 << 20) { this.a = new Uint8Array(size); this.n = 0; }
  room(k) {
    if (this.n + k <= this.a.length) return;
    const b = new Uint8Array(Math.max(this.a.length * 2, this.n + k));
    b.set(this.a.subarray(0, this.n));
    this.a = b;
  }
  u8(v) { this.room(1); this.a[this.n++] = v; }
  u16(v) { this.room(2); this.a[this.n++] = v & 255; this.a[this.n++] = v >> 8; }
  put(arr) { this.room(arr.length); this.a.set(arr, this.n); this.n += arr.length; }
  done() { return this.a.slice(0, this.n); }
}

// Shared tables for the LZW writer, reused between frames.
const HASH = 1 << 14;
const keys = new Int32Array(HASH), vals = new Int16Array(HASH);
let scratch = new Uint8Array(1 << 18);

export function lzwEncode(pixels, minCode = 8) {
  if (scratch.length < pixels.length * 2 + 1024) scratch = new Uint8Array(pixels.length * 2 + 1024);
  const out = scratch;
  const clear = 1 << minCode, end = clear + 1;
  let n = 0, bits = 0, nbits = 0, width = minCode + 1, next = clear + 2;
  const emit = (code) => {
    bits |= code << nbits;
    nbits += width;
    while (nbits >= 8) { out[n++] = bits & 255; bits >>>= 8; nbits -= 8; }
  };
  keys.fill(-1);
  emit(clear);
  let cur = pixels[0];
  for (let i = 1; i < pixels.length; i++) {
    const px = pixels[i];
    const key = (cur << 8) | px;
    let h = (Math.imul(key, 0x9e3779b1) >>> 18) & (HASH - 1);
    while (keys[h] !== -1 && keys[h] !== key) h = (h + 1) & (HASH - 1);
    if (keys[h] === key) { cur = vals[h]; continue; }
    emit(cur);
    if (next < 4096) {
      if (next === 1 << width) width++;
      keys[h] = key;
      vals[h] = next++;
    } else {
      emit(clear);
      keys.fill(-1);
      width = minCode + 1;
      next = clear + 2;
    }
    cur = px;
  }
  emit(cur);
  if (next === 1 << width && width < 12) width++;
  emit(end);
  if (nbits > 0) out[n++] = bits & 255;
  return out.slice(0, n);
}

export function encodeGif({ width, height, palette, frames }) {
  const b = new Bytes();
  b.put([71, 73, 70, 56, 57, 97]);
  b.u16(width); b.u16(height);
  b.put([0xf7, 0, 0]);
  b.put(palette);
  b.put([0x21, 0xff, 11, 78, 69, 84, 83, 67, 65, 80, 69, 50, 46, 48, 3, 1, 0, 0, 0]);
  for (const f of frames) {
    const t = f.transparent >= 0;
    b.put([0x21, 0xf9, 4, (1 << 2) | (t ? 1 : 0)]);
    b.u16(f.delay);
    b.put([t ? f.transparent : 0, 0, 0x2c]);
    b.u16(f.x); b.u16(f.y); b.u16(f.w); b.u16(f.h);
    b.put([0, 8]);
    const data = f.lzw || lzwEncode(f.pixels, 8);
    for (let i = 0; i < data.length; i += 255) {
      const chunk = data.subarray(i, i + 255);
      b.u8(chunk.length);
      b.put(chunk);
    }
    b.u8(0);
  }
  b.u8(0x3b);
  return b.done();
}

// Steam's uploader only takes square Workshop images. Changing the closing byte from
// 3B to 21 lets tall panels through. The picture itself is not touched.
export function patchForWorkshop(bytes) {
  const out = bytes.slice();
  if (out[out.length - 1] === 0x3b) out[out.length - 1] = 0x21;
  return out;
}
