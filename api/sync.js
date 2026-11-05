import { handleSync } from '../server/sync.js';

/* Vercel function for the desk terminal's session records. Needs
   SYNC_KEY_HASH (from `node scripts/sync-key.mjs`) and an Upstash Redis
   (KV_REST_API_URL and KV_REST_API_TOKEN) in the project's environment. */
export default function handler(req, res) {
  return handleSync(req, res, process.env);
}
