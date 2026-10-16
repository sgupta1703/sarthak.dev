import { offlineAnswer } from './offline';

/* Ask JARVIS. Streams text through onText and desk actions through onTool.
   The network guide (/api/guide) arrives in a later phase; until then, and
   whenever it's unreachable, answers come from the offline engine. */
export async function ask(question, { onText, onTool }) {
  const answer = offlineAnswer(question);
  // Let the offline answer arrive at a typing pace, like the real stream.
  for (const chunk of answer.text.match(/.{1,12}(\s|$)|.+/g) || []) {
    onText(chunk);
    await new Promise((r) => setTimeout(r, 18));
  }
  if (answer.tool) onTool(answer.tool);
  else if (answer.where) onText(`
(it's the ${answer.where} on the desk: \`open ${answer.where}\`)`);
  return { offline: true };
}
