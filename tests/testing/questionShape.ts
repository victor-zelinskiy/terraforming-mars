/*
 * THE INPUT-TYPE AXIS OF THE COVERAGE, ONE READING FOR BOTH PILOTS (FREEZE ZERO, stage M ⑥ — push C). The browser's
 * autopilot (`tests/e2e/console-autopilot.spec.ts`) and the bottle's (`tests/client/bottle/autopilot.ts`) name a
 * question they answered on the screen by its SHAPE and sum what their pages SENT by response type; the report
 * (`scripts/monkey-report.mjs` § aggregateAutopilot) and the coverage ledger (`scripts/ci/coverage-ledger.mjs` § types)
 * read both. Pure, over the wire's own models.
 */

/** What of a question the shape reads: its type and the server's markers (any key `…Prompt` / `…Context` / `reveal`). */
export type QuestionModel = {type: string} & Record<string, unknown>;

/** The server's markers on a question (a draft, a deck pick, a start prompt, a choice's context — with its kind). */
export function questionMarkers(wf: QuestionModel): Array<string> {
  return Object.keys(wf).filter((key) => /(Prompt|Context|reveal)$/i.test(key) && wf[key] !== undefined && wf[key] !== null)
    .map((key) => {
      const kind = (wf[key] as {kind?: unknown, mode?: unknown, source?: {kind?: unknown}} | undefined);
      const of = kind?.kind ?? kind?.mode ?? kind?.source?.kind;
      return typeof of === 'string' ? `${key}:${of}` : key;
    }).sort();
}

/**
 * THE QUESTION's SHAPE — its type and the server's markers on it, nothing of its title or count: the axis of the
 * coverage that asks «which kinds of question has the screen answered» (`or:menu` for the action menu).
 */
export function questionShape(wf: QuestionModel, menu: boolean): string {
  const markers = questionMarkers(wf);
  return `${menu ? 'or:menu' : wf.type}${markers.length > 0 ? `[${markers.join(',')}]` : ''}`;
}

/**
 * WHAT A PAGE SENT, by response type — every response a submit carries, a composer's batch included, whose sub-answers
 * never stand as a question of their own. `body` is a POST's parsed JSON (`/player/input`, `/player/input-batch`).
 */
export function countSentTypes(body: unknown, into: Record<string, number>): void {
  if (body === null || typeof body !== 'object') {
    return;
  }
  const r = body as {type?: unknown, response?: unknown, responses?: unknown};
  if (typeof r.type === 'string') {
    into[r.type] = (into[r.type] ?? 0) + 1;
  }
  countSentTypes(r.response, into);
  if (Array.isArray(r.responses)) {
    r.responses.forEach((sub) => countSentTypes(sub, into));
  }
}

/** Is this request a submit of the page (one answer, or a composer's batch)? */
export function isInputPost(method: string, url: string): boolean {
  return method === 'POST' && /\/player\/input(-batch)?\?/.test(url);
}
