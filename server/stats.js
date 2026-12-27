// Counts downloads per design in one small JSON file. No personal data is stored.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

export class Stats {
  constructor(file) { this.file = file; this.counts = {}; this.recent = new Map(); this.timer = null; }
  async load() {
    try { this.counts = JSON.parse(await readFile(this.file, 'utf8')).downloads || {}; } catch { this.counts = {}; }
    return this;
  }
  get(id) { return this.counts[id] || 0; }
  // One visitor counts once per design per hour. Addresses only live in memory.
  add(id, address) {
    const now = Date.now(), key = `${address} ${id}`;
    if (this.recent.size > 20000) for (const [k, t] of this.recent) if (now - t > 3600000) this.recent.delete(k);
    if (this.recent.size > 50000) this.recent.clear();
    if (now - (this.recent.get(key) || 0) < 3600000) return this.get(id);
    this.recent.set(key, now);
    this.counts[id] = this.get(id) + 1;
    if (!this.timer) this.timer = setTimeout(() => this.save().catch((e) => console.error('Could not save download counts:', e.message)), 1500);
    return this.counts[id];
  }
  async save() {
    clearTimeout(this.timer);
    this.timer = null;
    await mkdir(path.dirname(this.file), { recursive: true });
    await writeFile(`${this.file}.tmp`, JSON.stringify({ downloads: this.counts }, null, 2));
    await rename(`${this.file}.tmp`, this.file);
  }
}
