import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { gzip } from 'node:zlib';
import { promisify } from 'node:util';
import path from 'node:path';
import { loadCatalog } from './catalog.js';
import { canUse } from './access.js';
import { Stats } from './stats.js';

const zip = promisify(gzip);
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.gif': 'image/gif',
  '.png': 'image/png', '.woff2': 'font/woff2', '.md': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
};
const HEADERS = {
  'Content-Security-Policy': "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; worker-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};
const PAGES = /^\/(?:guide|favourites|about|design\/[a-z0-9-]+)?$/;
const escape = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export async function createApp({ publicDir, designsDir, dataFile, publicUrl = '', trustProxy = false, refreshMs = 5000 }) {
  const stats = await new Stats(dataFile).load();
  let catalog = await loadCatalog(designsDir), checked = Date.now(), loading = null;
  const report = (c) => c.errors.forEach((e) => console.warn(`Skipped design ${e.id}: ${e.problems.join('; ')}`));
  report(catalog);

  // New designs appear without a restart.
  const current = async () => {
    if (Date.now() - checked > refreshMs && !loading) {
      checked = Date.now();
      loading = loadCatalog(designsDir).then((c) => {
        if (JSON.stringify(c.errors) !== JSON.stringify(catalog.errors)) report(c);
        catalog = c;
      }).catch((e) => console.error('Could not reload designs:', e.message)).finally(() => { loading = null; });
      await loading;
    }
    return catalog.designs;
  };
  const view = (d, req) => ({ ...d, downloads: stats.get(d.id), unlocked: canUse(d, req) });

  const send = async (req, res, status, body, type, extra = {}) => {
    let data = Buffer.from(body);
    const head = { ...HEADERS, 'Content-Type': type, 'Cache-Control': 'no-cache', Vary: 'Accept-Encoding', ...extra };
    if (data.length > 1000 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) { data = await zip(data); head['Content-Encoding'] = 'gzip'; }
    head['Content-Length'] = data.length;
    res.writeHead(status, head);
    res.end(req.method === 'HEAD' ? undefined : data);
  };
  const json = (req, res, status, value, extra) => send(req, res, status, JSON.stringify(value), MIME['.json'], extra);

  const file = async (req, res, full, cache) => {
    const s = await stat(full).catch(() => null);
    if (!s?.isFile()) return false;
    const type = MIME[path.extname(full)] || 'application/octet-stream';
    const etag = `"${s.size.toString(36)}-${Math.round(s.mtimeMs).toString(36)}"`;
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, { ...HEADERS, ETag: etag, 'Cache-Control': cache }); res.end(); return true; }
    if (/^text|json|svg/.test(type)) { await send(req, res, 200, await readFile(full), type, { ETag: etag, 'Cache-Control': cache }); return true; }
    res.writeHead(200, { ...HEADERS, 'Content-Type': type, 'Content-Length': s.size, ETag: etag, 'Cache-Control': cache });
    if (req.method === 'HEAD') { res.end(); return true; }
    createReadStream(full).on('error', () => res.destroy()).pipe(res);
    return true;
  };

  const page = async (req, res, pathname, designs) => {
    let html = await readFile(path.join(publicDir, 'index.html'), 'utf8');
    const d = pathname.startsWith('/design/') ? designs.find((x) => x.id === pathname.slice(8)) : null;
    const missing = !PAGES.test(pathname) || (pathname.startsWith('/design/') && !d);
    const meta = {
      title: d ? `${d.title} | vixiie's Showcases` : "vixiie's Showcases | animated Steam profile art",
      description: d ? d.description : 'Browse animated Steam profile showcases, add your own name and tagline, preview them live and download the panels ready to upload.',
      image: d && publicUrl ? `${publicUrl}/designs/${d.id}/poster.webp` : '',
      url: publicUrl ? publicUrl + pathname : '',
    };
    html = html.replace(/\{\{(\w+)\}\}/g, (_, k) => escape(meta[k] || ''));
    if (!publicUrl) html = html.replace(/\s*<meta property="og:(?:image|url)"[^>]*>/g, '');
    return send(req, res, missing ? 404 : 200, html, MIME['.html']);
  };

  const handle = async (req, res) => {
    let pathname;
    try { pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return json(req, res, 400, { error: 'Bad address' }); }
    const read = req.method === 'GET' || req.method === 'HEAD';
    if (pathname === '/healthz' && read) return json(req, res, 200, { ok: true });

    let m;
    if ((m = pathname.match(/^\/api\/designs\/([a-z0-9-]+)\/download$/))) {
      if (req.method !== 'POST') return json(req, res, 405, { error: 'Use POST' }, { Allow: 'POST' });
      req.resume();
      const d = (await current()).find((x) => x.id === m[1]);
      if (!d) return json(req, res, 404, { error: 'No such design' });
      if (!canUse(d, req)) return json(req, res, 402, { error: 'This design is not free' });
      const address = (trustProxy && String(req.headers['x-forwarded-for'] || '').split(',').pop().trim()) || req.socket.remoteAddress;
      return json(req, res, 200, { downloads: stats.add(d.id, address) });
    }
    if (!read) return json(req, res, 405, { error: 'Not allowed' }, { Allow: 'GET, HEAD' });
    if (pathname === '/api/designs') return json(req, res, 200, (await current()).map((d) => view(d, req)));
    if ((m = pathname.match(/^\/api\/designs\/([a-z0-9-]+)$/))) {
      const d = (await current()).find((x) => x.id === m[1]);
      return d ? json(req, res, 200, view(d, req)) : json(req, res, 404, { error: 'No such design' });
    }
    if (pathname.startsWith('/api/')) return json(req, res, 404, { error: 'Not found' });
    if ((m = pathname.match(/^\/designs\/([a-z0-9-]+)\/(?:panels\/([a-z0-9_]+\.gif)|(poster\.webp|preview\.webp))$/i))) {
      const d = (await current()).find((x) => x.id === m[1]);
      if (d && m[3] && (await file(req, res, path.join(designsDir, d.id, m[3]), 'public, max-age=86400'))) return undefined;
      if (d && m[2] && d.panels.some((p) => p.file === m[2])) {
        if (!canUse(d, req)) return json(req, res, 402, { error: 'This design is not free' });
        if (await file(req, res, path.join(designsDir, d.id, 'panels', m[2]), d.price ? 'private, no-store' : 'public, max-age=3600')) return undefined;
      }
      return json(req, res, 404, { error: 'Not found' });
    }
    if (pathname.includes('.') && pathname !== '/index.html') {
      const full = path.normalize(path.join(publicDir, pathname));
      if (full.startsWith(publicDir + path.sep) && !pathname.includes('\0')) {
        if (await file(req, res, full, pathname.startsWith('/fonts/') ? 'public, max-age=31536000, immutable' : 'no-cache')) return undefined;
      }
      return json(req, res, 404, { error: 'Not found' });
    }
    return page(req, res, pathname, await current());
  };

  const server = createServer((req, res) => {
    handle(req, res).catch((err) => {
      console.error(err);
      if (!res.headersSent) json(req, res, 500, { error: 'Something went wrong' }).catch(() => res.destroy());
      else res.destroy();
    });
  });
  server.stats = stats;
  return server;
}
