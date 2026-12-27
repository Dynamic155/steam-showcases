import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = process.env;
const port = Number(env.PORT) || 3000;
const host = env.HOST || '0.0.0.0';

const server = await createApp({
  publicDir: path.join(root, 'public'),
  designsDir: path.resolve(env.DESIGNS_DIR || path.join(root, 'designs')),
  dataFile: path.resolve(env.DATA_DIR || path.join(root, 'data'), 'stats.json'),
  publicUrl: (env.PUBLIC_URL || '').replace(/\/+$/, ''),
  trustProxy: env.TRUST_PROXY === '1',
});
server.listen(port, host, () => console.log(`vixiie's Showcases is running on http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`));

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close();
    server.stats.save().catch(() => {}).finally(() => process.exit(0));
  });
}
