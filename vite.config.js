import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import loading from './src/site/film/loading-html.js'

// /api/guide during `npm run dev`, served by the same handler as the Vercel
// function, with GEMINI_* read from .env.local. Nothing here reaches the bundle.
function guideApi(env) {
  return {
    name: 'desk-guide-api',
    configureServer(server) {
      server.middlewares.use('/api/guide', async (req, res) => {
        try {
          const { handleGuide } = await server.ssrLoadModule('/server/guide.js');
          await handleGuide(req, res, env);
        } catch (error) {
          server.config.logger.error(`[guide] ${error.stack || error}`);
          if (!res.headersSent) { res.statusCode = 500; res.end('{"message":"JARVIS crashed."}'); }
        }
      });
    },
  };
}

// /api/sync during `npm run dev`: the terminal's session records, in Redis
// when KV_* is set, otherwise in a git-ignored file.
function syncApi(env) {
  return {
    name: 'desk-sync-api',
    configureServer(server) {
      server.middlewares.use('/api/sync', async (req, res) => {
        try {
          const { handleSync, redisStore, fileStore } = await server.ssrLoadModule('/server/sync.js');
          await handleSync(req, res, env, { store: redisStore(env) || fileStore('.sync-dev.json') });
        } catch (error) {
          server.config.logger.error(`[sync] ${error.stack || error}`);
          if (!res.headersSent) { res.statusCode = 500; res.end('{"message":"sync crashed."}'); }
        }
      });
    },
  };
}

// The home page's loading screen goes into the HTML itself, so it's there before
// any script is.
const loadingScreen = { name: 'loading-screen', transformIndexHtml: (html) => html.replace('<!--loading-->', loading) };

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ['GEMINI_', 'SYNC_', 'KV_', 'UPSTASH_']);
  return {
  plugins: [react(), loadingScreen, guideApi(env), syncApi(env)],
  // Blender's downloads and raw frames (film/README.md): nothing the page imports.
  server: { watch: { ignored: ['**/film/cache/**'] } },
  // The 3D desk is lazy-loaded, so in dev its dependencies would otherwise be
  // discovered (and re-optimized) only after the page has loaded.
  optimizeDeps: {
    include: [
      'three', '@react-three/fiber', '@react-three/drei', '@react-three/postprocessing', 'postprocessing',
      'zustand', 'maath', 'detect-gpu', '@react-three/rapier',
      'three/examples/jsm/lights/RectAreaLightUniformsLib.js', 'three/examples/jsm/utils/BufferGeometryUtils.js',
      'three/examples/jsm/geometries/RoundedBoxGeometry.js',
      // ?debug in dev
      'leva', 'r3f-perf',
    ],
  },
  };
})
