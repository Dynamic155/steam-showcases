import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeGif, encodeGif, patchForWorkshop } from '../public/js/engine/gif.js';
import { crc32, makeZip } from '../public/js/engine/zip.js';
import { cleanSettings, defaults } from '../public/js/engine/text.js';
import { readme, TYPES } from '../public/js/types.js';
import { matches, readState, sortDesigns, writeState } from '../public/js/views/gallery.js';
import { loadCatalog, problems } from '../server/catalog.js';
import { readFile } from 'node:fs/promises';

const root = new URL('../designs/', import.meta.url);
const { designs, errors } = await loadCatalog(root.pathname);

test('every bundled design is valid and under the Steam limit', () => {
  assert.deepEqual(errors, []);
  assert.ok(designs.length >= 3);
  for (const d of designs) for (const p of d.panels) assert.ok(p.bytes < 5e6, `${d.id} ${p.file}`);
});

test('panels survive decode and encode without changing', async () => {
  const bytes = await readFile(new URL('sweet-patisserie/panels/3.gif', root));
  const a = decodeGif(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
  const again = encodeGif(a);
  const b = decodeGif(again.buffer.slice(again.byteOffset, again.byteOffset + again.length));
  assert.equal(b.width, 150);
  assert.equal(b.height, 1000);
  assert.equal(b.frames.length, 100);
  b.frames.forEach((f, i) => assert.equal(Buffer.compare(Buffer.from(f.pixels), Buffer.from(a.frames[i].pixels)), 0, `frame ${i}`));
});

test('the Workshop patch changes only the last byte', () => {
  const src = new Uint8Array([1, 2, 0x3b]);
  assert.deepEqual([...patchForWorkshop(src)], [1, 2, 0x21]);
  assert.deepEqual([...src], [1, 2, 0x3b]);
});

test('zip files have the right checksums and entries', async () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  const buf = Buffer.from(await makeZip([{ name: 'a.txt', data: 'hello' }, { name: 'upload/b.gif', data: new Uint8Array([1, 2]) }]).arrayBuffer());
  assert.equal(buf.readUInt32LE(0), 0x04034b50);
  assert.equal(buf.readUInt16LE(buf.length - 22 + 10), 2);
});

test('settings from links are cleaned', () => {
  const d = designs[0];
  const s = cleanSettings(d, { name: `a\u0000b${'x'.repeat(99)}`, font: 'Evil', size: 9999, top: 'red;', glow: '#ABCDEF', showTagline: 'yes' });
  assert.equal([...s.name].length, 24);
  assert.equal(s.font, d.text.name.font);
  assert.equal(s.size, 130);
  assert.equal(s.top, defaults(d).top);
  assert.equal(s.glow, '#abcdef');
  assert.equal(s.showTagline, true);
});

test('filters, sorting and the address bar agree', () => {
  const s = readState('?q=devil&type=artwork&tag=wings&sort=name&bg=nonsense');
  assert.equal(s.bg, '');
  assert.deepEqual(readState(writeState(s)), s);
  assert.deepEqual(designs.filter((d) => matches(d, s)).map((d) => d.id), ['red-sun-angel']);
  assert.equal(readState('?sort=constructor').sort, 'newest');
  assert.deepEqual(sortDesigns(designs, 'name').map((d) => d.title), designs.map((d) => d.title).sort());
});

test('every showcase type has upload steps, and the README lists credits', () => {
  for (const t of Object.values(TYPES)) assert.ok(t.steps.length > 2);
  const text = readme(designs[0], { ...defaults(designs[0]), name: 'Someone' });
  assert.match(text, /Someone/);
  for (const c of designs[0].credits) assert.ok(text.includes(c.name));
});

test('a design that needs a background must say which one', () => {
  const d = structuredClone(designs[0]);
  d.background = { kind: 'specific', note: 'x' };
  assert.equal(problems(d.id, d).length, 1);
  d.background = { kind: 'specific', note: 'x', name: 'Night', url: 'https://example.com' };
  assert.deepEqual(problems(d.id, d), []);
});
