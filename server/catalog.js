// Reads designs/<id>/design.json files and keeps a checked list in memory.
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';

export const TYPES = ['artwork', 'workshop', 'featured', 'screenshot'];
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const FILE = /^[a-z0-9_]+\.gif$/i;
const HEX = /^#[0-9a-f]{6}$/i;

export function problems(id, d) {
  const out = [];
  const need = (ok, msg) => { if (!ok) out.push(msg); };
  const str = (v) => typeof v === 'string' && v.trim().length > 0;
  const num = (v) => Number.isFinite(v);
  need(ID.test(id) && d.id === id, 'id must match the folder name and use lowercase letters, numbers and hyphens');
  for (const k of ['title', 'character', 'series', 'description']) need(str(d[k]), `${k} is missing`);
  need(TYPES.includes(d.type), `type must be one of ${TYPES.join(', ')}`);
  need(/^\d{4}-\d{2}-\d{2}$/.test(d.added || ''), 'added must be a date like 2026-12-27');
  need(num(d.price) && d.price >= 0, 'price must be 0 or more');
  need(d.background && ['any', 'specific'].includes(d.background.kind), 'background.kind must be "any" or "specific"');
  if (d.background?.kind === 'specific') need(str(d.background.name) && /^https:\/\//.test(d.background.url || ''), 'a specific background needs a name and an https url');
  need(Array.isArray(d.tags) && Array.isArray(d.colours), 'tags and colours must be lists');
  need(Array.isArray(d.credits) && d.credits.length > 0, 'credits must name at least the render artist');
  need(d.canvas && num(d.canvas.w) && num(d.canvas.h), 'canvas needs w and h');
  need(num(d.fps) && num(d.frames), 'fps and frames are missing');
  need(Array.isArray(d.panels) && d.panels.length > 0 && d.panels.every((p) => FILE.test(p.file) && FILE.test(p.name) && [p.x, p.y, p.w, p.h].every(num)), 'panels need file, name, x, y, w and h');
  const t = d.text;
  need(t && t.region && [t.region.x, t.region.y, t.region.w, t.region.h].every(num), 'text.region is missing');
  need(t && t.name && t.tagline && t.effects, 'text needs name, tagline and effects');
  need(t && t.style && ['top', 'bottom', 'outline', 'shadow', 'glow', 'tagline'].every((k) => HEX.test(t.style[k])), 'text.style needs six colours like #ffffff');
  return out;
}

export async function loadCatalog(root) {
  const designs = [], errors = [];
  const folders = (await readdir(root, { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => e.name).sort();
  for (const id of folders) {
    const dir = path.join(root, id);
    try {
      const d = JSON.parse(await readFile(path.join(dir, 'design.json'), 'utf8'));
      const bad = problems(id, d);
      if (!bad.length) {
        for (const p of d.panels) {
          const s = await stat(path.join(dir, 'panels', p.file)).catch(() => null);
          if (!s) bad.push(`panels/${p.file} is missing`);
          else p.bytes = s.size;
        }
        const files = await Promise.all(['poster.webp', 'preview.webp'].map((f) => stat(path.join(dir, f)).catch(() => null)));
        if (files.some((f) => !f)) bad.push('poster.webp or preview.webp is missing, run: npm run posters');
        else d.version = Math.max(...files.map((f) => Math.round(f.mtimeMs))).toString(36);
      }
      if (bad.length) errors.push({ id, problems: bad });
      else designs.push(d);
    } catch (err) {
      errors.push({ id, problems: [err.code === 'ENOENT' ? 'design.json is missing' : err.message] });
    }
  }
  return { designs, errors };
}
