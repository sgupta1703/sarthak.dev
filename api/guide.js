import { handleGuide } from '../server/guide.js';

/* Vercel function for the desk's JARVIS guide. Set GEMINI_API_KEY (and
   optionally GEMINI_MODEL) in the project's environment variables. */
export default function handler(req, res) {
  return handleGuide(req, res, process.env);
}
