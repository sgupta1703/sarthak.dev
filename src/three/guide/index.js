import { offlineAnswer } from './offline';

/* Ask JARVIS. Streams text through onText and at most one desk action
   through onTool (run once the text has arrived). Answers come from
   /api/guide (Gemini) when it's configured and reachable; otherwise, or when
   it's busy, from the offline engine, which knows the same content. */

const MAX_QUESTION = 500;
const FIRST_BYTE = 12000;
const history = [];
let online = true; // false once the server says it has no key: stop asking it

async function streamOffline(question, { onText, onTool, cancelled }) {
  const answer = offlineAnswer(question);
  // Let the offline answer arrive at a typing pace, like the real stream.
  for (const chunk of answer.text.match(/.{1,12}(\s|$)|.+/g) || []) {
    if (cancelled()) return { offline: true };
    onText(chunk);
    await new Promise((r) => setTimeout(r, 18));
  }
  if (answer.tool) onTool(answer.tool);
  else if (answer.where) onText(`\n(it's the ${answer.where} on the desk: \`open ${answer.where}\`)`);
  return { offline: true, text: answer.text };
}

async function* lines(body) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let cut;
    while ((cut = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, cut).trim();
      buffer = buffer.slice(cut + 1);
      if (line) yield JSON.parse(line);
    }
  }
  if (buffer.trim()) yield JSON.parse(buffer);
}

export async function ask(rawQuestion, { onText, onTool, cancelled = () => false }) {
  const question = rawQuestion.trim().slice(0, MAX_QUESTION);
  if (!online) return streamOffline(question, { onText, onTool, cancelled });

  const controller = new AbortController();
  const waiting = setTimeout(() => controller.abort(), FIRST_BYTE);
  const watch = setInterval(() => { if (cancelled()) controller.abort(); }, 100);
  let text = '';
  let tool = null;
  try {
    const res = await fetch('/api/guide', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question, history: history.slice(-6) }),
      signal: controller.signal,
    });
    clearTimeout(waiting);
    // No function behind the URL (a static host, `vite preview`): stay offline.
    if (!res.ok || !/ndjson/.test(res.headers.get('content-type') || '')) { online = false; throw new Error(`guide ${res.status}`); }
    for await (const event of lines(res.body)) {
      if (cancelled()) break;
      if (event.type === 'text') { text += event.text; onText(event.text); }
      else if (event.type === 'tool') tool = event;
      else if (event.type === 'unavailable') {
        if (event.code === 'offline') online = false;
        throw Object.assign(new Error(event.message), { notice: event.code === 'limited' ? event.message : null });
      } else if (event.type === 'error') throw Object.assign(new Error(event.message), { notice: event.message });
    }
  } catch (error) {
    if (cancelled()) return { cancelled: true };
    // Half an answer is still an answer; otherwise fall back to the offline engine.
    if (text) { onText(`\n(${error.notice || 'the connection dropped'})`); return { partial: true }; }
    if (error.notice) onText(`(${error.notice} Here’s the short version.)\n`);
    return streamOffline(question, { onText, onTool, cancelled });
  } finally {
    clearTimeout(waiting);
    clearInterval(watch);
  }
  if (!text && !tool) return streamOffline(question, { onText, onTool, cancelled });
  history.push({ role: 'user', text: question }, { role: 'model', text });
  history.splice(0, Math.max(0, history.length - 6));
  if (tool && !cancelled()) onTool(tool);
  return { offline: false, text };
}
