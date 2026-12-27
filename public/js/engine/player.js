// Plays a design's panels in step and draws the text overlay on top, live.
import { frameValues, mixPixel } from './compose.js';

export class Engine {
  constructor() {
    this.worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    this.jobs = new Map();
    this.next = 1;
    this.worker.onmessage = ({ data }) => {
      const job = this.jobs.get(data.id);
      if (!job) return;
      if ('progress' in data) return job.onProgress(data.progress);
      this.jobs.delete(data.id);
      if (data.error) job.reject(new Error(data.error));
      else job.resolve(data.result);
    };
    this.worker.onerror = () => {
      for (const j of this.jobs.values()) j.reject(new Error('Your browser could not start the editor'));
      this.jobs.clear();
    };
  }
  run(message, onProgress = () => {}) {
    return new Promise((resolve, reject) => {
      const id = this.next++;
      this.jobs.set(id, { resolve, reject, onProgress });
      this.worker.postMessage({ ...message, id });
    });
  }
  close() { this.worker.terminate(); this.jobs.clear(); }
}

export class Player {
  constructor(panels, canvases, fps) {
    this.panels = panels.map((p, i) => {
      const { width: w, height: h } = p.gif;
      const ctx = canvases[i].getContext('2d');
      canvases[i].width = w;
      canvases[i].height = h;
      return { ...p, w, h, ctx, shown: new Uint8Array(w * h), image: ctx.createImageData(w, h), at: null, from: null };
    });
    this.count = this.panels[0].gif.frames.length;
    this.step = 1000 / fps;
    this.frame = -1;
    this.playing = false;
    this.overlay = null;
    this.onframe = () => {};
    this.tick = this.tick.bind(this);
    this.seek(0);
  }
  setOverlay(o) {
    this.overlay = o;
    for (const p of this.panels) {
      const old = p.at;
      const at = [], from = [], rx = o.region.x - p.x, ry = o.region.y - p.y;
      for (let j = 0; j < o.count; j++) {
        const x = (o.index[j] % o.region.w) + rx, y = ((o.index[j] / o.region.w) | 0) + ry;
        if (x >= 0 && y >= 0 && x < p.w && y < p.h) { at.push(y * p.w + x); from.push(j); }
      }
      p.at = Int32Array.from(at);
      p.from = Int32Array.from(from);
      // Put the plain picture back where the old text was.
      if (old) for (const i of old) this.paint(p, i);
    }
    this.draw();
  }
  paint(p, i) {
    const c = p.shown[i] * 3, d = p.image.data, t = i * 4, pal = p.gif.palette;
    d[t] = pal[c]; d[t + 1] = pal[c + 1]; d[t + 2] = pal[c + 2]; d[t + 3] = 255;
  }
  advance(n) {
    for (const p of this.panels) {
      const f = p.gif.frames[n];
      for (let y = 0, s = 0; y < f.h; y++) {
        let i = (f.y + y) * p.w + f.x;
        for (let x = 0; x < f.w; x++, s++, i++) {
          if (f.pixels[s] === f.transparent) continue;
          p.shown[i] = f.pixels[s];
          this.paint(p, i);
        }
      }
    }
    this.frame = n;
  }
  draw() {
    const o = this.overlay, mixed = [0, 0, 0];
    const v = o && frameValues(o, this.frame / this.count);
    for (const p of this.panels) {
      if (o) {
        const d = p.image.data, pal = p.gif.palette;
        for (let k = 0; k < p.at.length; k++) {
          const i = p.at[k], c = p.shown[i] * 3, t = i * 4;
          mixPixel(o, v, p.from[k], pal[c], pal[c + 1], pal[c + 2], mixed);
          d[t] = mixed[0]; d[t + 1] = mixed[1]; d[t + 2] = mixed[2];
        }
      }
      p.ctx.putImageData(p.image, 0, 0);
    }
    this.onframe(this.frame);
  }
  seek(n) {
    n = Math.max(0, Math.min(this.count - 1, n | 0));
    if (n < this.frame || this.frame < 0) this.advance(0);
    while (this.frame < n) this.advance(this.frame + 1);
    this.draw();
  }
  play() {
    if (this.playing) return;
    this.playing = true;
    this.last = performance.now();
    this.timer = requestAnimationFrame(this.tick);
  }
  pause() {
    this.playing = false;
    cancelAnimationFrame(this.timer);
  }
  tick(now) {
    if (!this.playing) return;
    if (now - this.last >= this.step) {
      const due = Math.min(4, Math.floor((now - this.last) / this.step));
      this.last = due === 4 ? now : this.last + due * this.step;
      for (let i = 0; i < due; i++) this.advance((this.frame + 1) % this.count);
      this.draw();
    }
    this.timer = requestAnimationFrame(this.tick);
  }
  snapshot(gap) {
    const h = Math.max(...this.panels.map((p) => p.h));
    const c = document.createElement('canvas');
    c.width = this.panels.reduce((a, p) => a + p.w, 0) + gap * (this.panels.length - 1);
    c.height = h;
    const ctx = c.getContext('2d');
    let x = 0;
    for (const p of this.panels) { ctx.drawImage(p.ctx.canvas, x, 0); x += p.w + gap; }
    return c;
  }
  destroy() { this.pause(); this.panels = []; }
}
