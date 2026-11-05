import { handleNotes } from '../server/notes.js';

/* Vercel function for the desk's secret notes. Needs NOTES_AUTH_HASH (from
   `node scripts/notes-setup.mjs`) and an Upstash Redis (KV_REST_API_URL and
   KV_REST_API_TOKEN) in the project's environment variables. */
export default function handler(req, res) {
  return handleNotes(req, res, process.env);
}
