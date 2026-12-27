// npm run check: reports any design that would not show up on the site.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCatalog } from './catalog.js';

const root = process.env.DESIGNS_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'designs');
const { designs, errors } = await loadCatalog(root);
for (const d of designs) console.log(`ok    ${d.id} (${d.type}, ${d.panels.length} panels)`);
for (const e of errors) console.log(`error ${e.id}\n        ${e.problems.join('\n        ')}`);
process.exit(errors.length ? 1 : 0);
