// Downloads the aerial imagery of one resort from the provider named in its config (`source`).
import { requireResort } from './config.js';

const resort = requireResort();
const { main } = await import(`./sources/${resort.source}/ortho.js`);
await main().catch((error) => {
  console.error(error);
  process.exit(1);
});
