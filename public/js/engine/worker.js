import { decodeGif } from './gif.js';
import { renderPanel } from './render.js';

self.onmessage = async ({ data }) => {
  const { id, type } = data;
  try {
    if (type === 'load') {
      const res = await fetch(data.url);
      if (!res.ok) throw new Error(res.status === 402 ? 'This design is not free to edit yet' : 'The artwork could not be loaded');
      const total = Number(res.headers.get('content-length')) || 0;
      const reader = res.body.getReader();
      const parts = [];
      let got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        got += value.length;
        self.postMessage({ id, progress: total ? Math.min(1, got / total) : 0 });
      }
      const bytes = new Uint8Array(got);
      let at = 0;
      for (const p of parts) { bytes.set(p, at); at += p.length; }
      const gif = decodeGif(bytes);
      self.postMessage({ id, result: { gif, bytes } }, [bytes.buffer, ...gif.frames.map((f) => f.pixels.buffer)]);
    } else if (type === 'render') {
      let last = 0;
      const out = renderPanel(data.gif, data.panel, data.overlay, (v) => {
        if (v - last > 0.04 || v === 1) { last = v; self.postMessage({ id, progress: v }); }
      });
      self.postMessage({ id, result: out }, out ? [out.buffer] : []);
    }
  } catch (err) {
    self.postMessage({ id, error: err.message || 'Something went wrong' });
  }
};
