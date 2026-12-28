// The one note about a Stop that every engine reads (runTurn puts it in front of the message for Claude Code, Codex,
// the ACP agents and Dreamshift's own loop alike). An agent keeps a request the person stopped in its session, and
// nothing there says it ended: after a Stop the next turn ran it again (#5785), and so did "continue" after a restart
// of the service, which reads as if the restart had cut it off (#7435). runner.ts marks the request a Stop ended
// (`stopped` on its row, markStopped); Resume takes the mark back (resumeStopped).
import { clipDots } from '../shared/text/clip.ts';

type Ev = { kind: string; act?: string; text?: string; resume?: boolean; stopped?: boolean; hidden?: string };

/** The note for the turn whose message(s) end `events`, or ''. When the turn goes on with earlier work (a `resume`
 *  row: a restart, the end of a usage limit, "Continue where you stopped") or comes right after a Stop, it names the
 *  requests a Stop ended (the last three, one line each). "Sent now" (also a `stop` row) ends no request. */
export function stopNote(events: readonly Ev[]): string {
  const shown = events.filter((e) => !e.hidden);
  let i = shown.length - 1;
  let resumes = false;
  for (; i >= 0 && shown[i].kind === 'user'; i--) resumes ||= !!shown[i].resume;
  let afterStop = false;
  for (let j = i; j >= 0 && shown[j].kind !== 'user'; j--) afterStop ||= shown[j].kind === 'activity' && shown[j].act === 'stop' && !!shown[j].text?.startsWith('Stopped');
  if (!resumes && !afterStop) return '';
  const ended = [...new Set(shown.filter((e) => e.kind === 'user' && e.stopped).map((e) => (e.text ?? '').trim().replace(/\s+/g, ' ')))].filter(Boolean);
  if (!ended.length) return '';
  const list = ended.slice(-3).map((s) => `- ${clipDots(s, 200)}`).join('\n');
  return `(Stop was pressed on these requests, so they have ended; nothing else cut them off. Do not go back to them or run them again unless the message below asks for it:\n${list})`;
}
