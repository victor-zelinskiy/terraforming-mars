/*
 * THE GAME SERVER'S DIAGNOSTICS FACADE — one door for «something failed on the server», whoever carries it further.
 *
 * The server does not know where its signals go, and must not: today it runs EMBEDDED in the desktop app (a
 * utilityProcess — `embedded/embeddedServerMain.ts` installs a sink that posts each signal to the main process, where
 * the diagnostics hub mirrors, scrubs and sends it); a HOSTED server will install a sink that hands the same signal to
 * a hub of its own. With no sink (a development server, a unit test) the facade does nothing — the console line the
 * caller already printed is the whole story.
 *
 * What goes through it:
 *  · an uncaught exception / an unhandled rejection of the process (`installServerDiagnostics`);
 *  · a request that ended in «Internal server error» with an exception behind it (`responses.internalServerError`);
 *  · «Проверка связи» — the test error the app asks for (`serverSelfTest`);
 *  · AN ILLEGAL STATE OF THE ENGINE (`Game.logIllegalState` → `reportServerIntegrity`): a rule asked the table for
 *    what it could not give and the engine clamped it — an `integrity` record of its own (#281), never only a line
 *    of the server's log.
 *
 * A signal is the console LINE a developer would have read (`[server-error] …`) with the error's stack and the debug
 * ids of this process's scripts — exactly what the hub's `note('server', …)` takes.
 */

import {debugIdsOf} from '@/common/diagnostics/debugIds';

export type ServerDiagSignal = {
  level: 'warn' | 'error';
  /** The full line: `[server-error] <what>: <Name: message>` and the stack under it. */
  text: string;
  stack?: string;
  debugIds: Record<string, string>;
};

export type ServerDiagSink = (signal: ServerDiagSignal) => void;

let sink: ServerDiagSink | undefined;

/** Who carries the server's signals (undefined = nobody: the facade is silent). */
export function setServerDiagnosticsSink(next: ServerDiagSink | undefined): void {
  sink = next;
}

function errorStack(err: unknown): string | undefined {
  if (!(err instanceof Error)) {
    return undefined;
  }
  const head = `${err.name}: ${err.message}`;
  if (typeof err.stack !== 'string' || err.stack === '') {
    return head;
  }
  return err.stack.startsWith(err.name) ? err.stack : `${head}\n${err.stack}`;
}

/** The signal for an error — pure (the debug ids are read off the given global). */
export function serverErrorSignal(tag: string, what: string, err: unknown, globalObject: unknown = globalThis): ServerDiagSignal {
  const stack = errorStack(err);
  const message = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  const line = `[${tag}] ${what}: ${message}`;
  return {
    level: 'error',
    text: stack === undefined ? line : `${line}\n${stack}`,
    ...(stack !== undefined ? {stack} : {}),
    debugIds: debugIdsOf(globalObject),
  };
}

/** A failure of the server, said once to whoever listens. Never throws. */
export function reportServerError(what: string, err: unknown): void {
  if (sink === undefined) {
    return;
  }
  try {
    sink(serverErrorSignal('server-error', what, err));
  } catch {
    // The server never fails because its diagnostics could not be carried.
  }
}

// ── THE ENGINE'S ILLEGAL STATE — the second door: an `integrity` record, filed under its CAUSE CLASS ──────────────────

/** The tag of an illegal state's line — a row of `classify.ts` (INTEGRITY) and of `shapes.ts`. */
export const ILLEGAL_STATE_TAG = 'illegal-state';

/** How many frames under the line say which rule asked (the facade's own frame is not one of them). */
const ILLEGAL_STATE_FRAMES = 10;

/** Where the table stood when the engine found the state — what lets a reader fetch it. */
export type IllegalStateAt = {
  gameId: string;
  /** `Game.lastSaveId` — the number the NEXT save of the game takes. */
  lastSaveId: number;
  generation: number;
  phase: string;
};

/**
 * The line of an illegal state — `[illegal-state] <description> — game <id> · save <n> (generation <g>, phase <p>)`.
 *
 * Its words before ` — game ` are the CLASS's (`shapes.ts` reads the structural ones — a resource, a tile — never an
 * amount); the rest is the occurrence's. The save is the NEWEST one on disk: the in-memory `lastSaveId` is the number
 * the next save takes (a store writes the game under its current number, then counts it up), so the newest is one
 * below — the same number the hub's own `contexts.save.save_id` names (it reads `"lastSaveId"` out of the newest file).
 * The signal carries no save context of its own (the hub's is the PAGE's seat's, resolved after an integrity record
 * has already left), so the line NAMES the game by its id: every automatic event is scrubbed, and the scrub turns a
 * game id into the fingerprint `npm run diag -- save <g#…> <n>` takes.
 */
export function illegalStateLine(description: string, at: IllegalStateAt): string {
  const newest = at.lastSaveId - 1;
  const save = newest >= 0 ? `save ${newest}` : 'no save yet';
  return `[${ILLEGAL_STATE_TAG}] ${description} — game ${at.gameId} · ${save} (generation ${at.generation}, phase ${at.phase})`;
}

/** The frames of a stack below the facade's own — `at …` lines, at most `max`. */
function framesBelowFacade(stack: string | undefined, max: number): Array<string> {
  const frames = (stack ?? '').split('\n').map((line) => line.trim()).filter((line) => line.startsWith('at '));
  const own = frames.findIndex((line) => line.includes('reportServerIntegrity'));
  return frames.slice(own + 1, own + 1 + max).map((line) => `    ${line}`);
}

/**
 * The signal for an integrity line — pure. The frames under the line say WHICH RULE asked; they ride the TEXT, never
 * the `stack`: a record with a stack is filed by the hub as an exception grouped by its frames, and an integrity
 * record is one issue per CAUSE CLASS (docs/claude/diagnostics.md § 3).
 */
export function serverIntegritySignal(line: string, stack: string | undefined, globalObject: unknown = globalThis): ServerDiagSignal {
  const frames = framesBelowFacade(stack, ILLEGAL_STATE_FRAMES);
  return {
    level: 'warn',
    text: frames.length === 0 ? line : `${line}\n${frames.join('\n')}`,
    debugIds: debugIdsOf(globalObject),
  };
}

/**
 * «The picture disagreed with the truth» on the SERVER — an integrity line (`[illegal-state] …`), said once to
 * whoever listens: the hub files it as an `integrity · defect` record and sends it when it is born, fingerprinted by
 * its cause class. Silent without a sink. Never throws.
 */
export function reportServerIntegrity(line: string): void {
  if (sink === undefined) {
    return;
  }
  try {
    sink(serverIntegritySignal(line, new Error().stack));
  } catch {
    // The server never fails because its diagnostics could not be carried.
  }
}

/** «Проверка связи»: an error thrown and caught here, so its stack is this process's own. */
export function serverSelfTest(): void {
  if (sink === undefined) {
    return;
  }
  try {
    throw new Error('the connection check — a test error of the game server (not a defect)');
  } catch (err) {
    sink(serverErrorSignal('selftest', 'server — the connection check', err));
  }
}

/** The process's last-resort handlers. Idempotent per process; the caller keeps its own console line. */
let installed = false;
export function installServerDiagnostics(): void {
  if (installed) {
    return;
  }
  installed = true;
  process.on('uncaughtException', (err: unknown) => reportServerError('uncaught exception', err));
  process.on('unhandledRejection', (reason: unknown) => reportServerError('unhandled rejection', reason));
}
