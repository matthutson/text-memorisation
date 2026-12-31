// build.js shares the app's own words and places, so it is read the way vite reads the app
import { createServer } from 'vite';

const server = await createServer({ configFile: false, logLevel: 'warn', appType: 'custom', server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true } });
try {
  await server.ssrLoadModule('/seo/build.js');
} finally {
  await server.close();
}
