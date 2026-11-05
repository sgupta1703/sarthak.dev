import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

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

// /api/notes during `npm run dev`: the secret notes handler with its Redis
// when KV_* is set, otherwise a git-ignored file (ciphertext only).
function notesApi(env) {
  return {
    name: 'desk-notes-api',
    configureServer(server) {
      server.middlewares.use('/api/notes', async (req, res) => {
        try {
          const { handleNotes, redisStore, fileStore } = await server.ssrLoadModule('/server/notes.js');
          await handleNotes(req, res, env, { store: redisStore(env) || fileStore('.notes-dev.json') });
        } catch (error) {
          server.config.logger.error(`[notes] ${error.stack || error}`);
          if (!res.headersSent) { res.statusCode = 500; res.end('{"message":"notes crashed."}'); }
        }
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ['GEMINI_', 'NOTES_', 'KV_', 'UPSTASH_']);
  return {
  plugins: [react(), guideApi(env), notesApi(env)],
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
