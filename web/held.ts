/**
 * A shared chat runs as its owner: a teammate's action waits on a card for the owner's OK (server/teammatemsg.ts
 * holdRequest), and the server answers it with `held: true` and the text to show. The one rule every app reads every
 * answer of a change with (cases: web/held.cases.json; the phones' Held.swift and Held.kt): the text, or null.
 */
export function heldText(answer: unknown): string | null {
  if (!answer || typeof answer !== 'object' || Array.isArray(answer)) return null;
  const a = answer as { held?: unknown; text?: unknown };
  return a.held === true && typeof a.text === 'string' && a.text.trim() ? a.text : null;
}
