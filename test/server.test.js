import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { connect } from 'node:net';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';

const root = path.join(import.meta.dirname ?? path.dirname(new URL(import.meta.url).pathname), '..');
let dir, server, base;

before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'showcases-'));
  await cp(path.join(root, 'designs', 'red-sun-angel'), path.join(dir, 'designs', 'red-sun-angel'), { recursive: true });
  await cp(path.join(root, 'designs', 'red-sun-angel'), path.join(dir, 'designs', 'paid-one'), { recursive: true });
  const file = path.join(dir, 'designs', 'paid-one', 'design.json');
  await writeFile(file, JSON.stringify({ ...JSON.parse(await readFile(file, 'utf8')), id: 'paid-one', price: 4.99 }));
  server = await createApp({ publicDir: path.join(root, 'public'), designsDir: path.join(dir, 'designs'), dataFile: path.join(dir, 'data', 'stats.json'), publicUrl: 'https://example.com' });
  await new Promise((r) => { server.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server.closeAllConnections(); server.close(); await server.stats.save(); await rm(dir, { recursive: true, force: true }); });

test('pages and the gallery list load', async () => {
  for (const p of ['/', '/guide', '/about', '/favourites', '/design/red-sun-angel']) assert.equal((await fetch(base + p)).status, 200, p);
  for (const p of ['/nope', '/design/nope', '/api/nope', '/js/nope.js']) assert.equal((await fetch(base + p)).status, 404, p);
  assert.equal((await (await fetch(`${base}/api/designs`)).json()).length, 2);
  const html = await (await fetch(`${base}/design/red-sun-angel`)).text();
  assert.match(html, /https:\/\/example\.com\/designs\/red-sun-angel\/poster\.webp/);
  assert.doesNotMatch(html, /\{\{/);
});

test('free panels are served and paid panels are not', async () => {
  const free = await fetch(`${base}/designs/red-sun-angel/panels/1_main.gif`);
  assert.equal(free.status, 200);
  assert.equal(free.headers.get('content-type'), 'image/gif');
  await free.arrayBuffer();
  assert.equal((await fetch(`${base}/designs/paid-one/panels/1_main.gif`)).status, 402);
  assert.equal((await fetch(`${base}/api/designs/paid-one/download`, { method: 'POST' })).status, 402);
  assert.equal((await fetch(`${base}/designs/paid-one/poster.webp`)).status, 200);
});

test('downloads are counted once per visitor', async () => {
  const hit = async () => (await (await fetch(`${base}/api/designs/red-sun-angel/download`, { method: 'POST' })).json()).downloads;
  assert.equal(await hit(), 1);
  assert.equal(await hit(), 1);
  assert.equal((await fetch(`${base}/api/designs/red-sun-angel/download`)).status, 405);
});

test('files outside the public folder cannot be read', async () => {
  const raw = (p) => new Promise((resolve, reject) => {
    const s = connect(server.address().port, '127.0.0.1', () => s.write(`GET ${p} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`));
    let out = '';
    s.on('data', (c) => { out += c; }).on('end', () => resolve(out)).on('error', reject);
  });
  for (const p of ['/../package.json', '/%2e%2e/package.json', '/..%2fserver%2fapp.js', '/js/..%2f..%2fpackage.json', '/designs/red-sun-angel/design.json', '/designs/paid-one/panels/..%2fpanels%2f1_main.gif', '/a%00.js']) {
    const res = await raw(p);
    assert.match(res, /^HTTP\/1\.1 (404|400)/, p);
  }
});
