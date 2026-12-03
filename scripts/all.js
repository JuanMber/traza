// Runs the whole data pipeline for one resort: npm run data -- baqueira
import { spawnSync } from 'node:child_process';
import { requireResort } from './config.js';

const resort = requireResort();
for (const step of ['fetch-dem', 'fetch-ortho', 'fetch-osm', 'build-data']) {
  const result = spawnSync(process.execPath, [`scripts/${step}.js`, resort.id], { stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
