/**
 * @console-shared LIVE — console native stands on this file.
 *
 * INPUT ABSORB — the console's DELIBERATE swallows, said out loud.
 *
 * The console absorbs a press on purpose in many places, each for a good reason: the decision's settle window
 * (`promptSequence.ts` — never answered by rhythm), a commit row's arrival (`commitArrival.ts`), the scene curtain, a
 * batch still landing on a stage (the task host's / the reveal's `arrivalPending`), a take in flight (`takingIdx`,
 * `stagingTake`), the start's press refusal, a take beat of «Добор карт» (`sending`). From the outside every one of
 * them looked exactly like a press that never arrived — the input echo said «consumed» — so every e2e driver that met
 * one grew a private act → verify loop of its own (≈ ten of them over five CI rounds, 2026-10-30 … 11-04), and every
 * spec that did not was a flake on the 4K software runner, where those windows are long.
 *
 * Two halves, one name per gate:
 *   · `noteInputAbsorbed(name)` — said AT THE SWALLOW, during the dispatch of the intent it swallows. The router
 *     brackets every dispatch (`beginInputDispatch` / `endInputDispatch`), so the key bridge's echo reports the press
 *     as `absorbed` with the gates that took it (`inputEcho.last.absorbedBy`) — the swallow is a FACT, never a guess.
 *   · `registerInputAbsorber(name, active, opts)` — the gate's LIVE predicate: «would you still swallow it now?».
 *     A driver whose press was absorbed waits for exactly that gate to open and presses again. A gate that is
 *     `global` (it stands in front of every surface — the settle, the commit arrival, the curtain) is also waited out
 *     BEFORE a press is sent; an instance gate (a mounted component's own) is asked only after it actually swallowed,
 *     so a parked or hidden instance can never hold a press meant for another surface.
 *
 * Dependency-free and non-reactive (the `inputEcho.ts` idiom): the router imports it, so it must not drag anything
 * behind it. Published as `window.__conInputAbsorb(code?)` by the key bridge's install (`installInputAbsorbProbe`).
 */
import {pageErrorLine, reportDiagnosticError} from '@/client/diagnostics/diagnosticsCapture';
import {invariantBroken} from '@/client/diagnostics/invariant';
import type {FlowScope} from '@/client/console/kernel/flowScope';
import {pageNow} from '@/client/console/kernel/flowClock';

/** The semantic buttons a press can carry (`SemanticButton` — repeated here to stay dependency-free) plus `nav`. */
export type AbsorbButton = string;

/** What a gate swallows: the DECIDING presses (A, X, the bumpers, the triggers), every verb (+ B), or everything. */
export type AbsorbScope = 'deciding' | 'verbs' | 'all';

const DECIDING: ReadonlySet<string> = new Set(['confirm', 'secondary', 'bumperL', 'bumperR', 'triggerL', 'triggerR']);

export function absorbScopeCovers(scope: AbsorbScope, button: AbsorbButton | undefined): boolean {
  if (button === undefined || scope === 'all') {
    return true;
  }
  if (DECIDING.has(button)) {
    return true;
  }
  return scope === 'verbs' && button === 'back';
}

/**
 * WHAT MOVES WHILE THE GATE SWALLOWS — asked of every gate at its registration, and read at every press it takes
 * (`inputGateLaw.ts`).
 *  · `run` — the flow run whose MOTION the gate stands over (`motionUnder`: a sleep is no motion, a declared beat is one
 *    briefly). The preferred answer: a typed scope cannot go stale the way a label can.
 *  · `pause` — a pause somebody wrote on purpose, with the bound a player can wait out.
 *  · `unproven` — nobody has read this gate yet (`inputGateUnprovenBaseline.json` — the number only falls).
 * Never the gate's own predicate under another name — a stuck flag would be its own proof — and never a hold: a hold's
 * ceiling counts PAINTED time, and at one frame a second it would excuse a stuck gate for minutes.
 */
export type AbsorberMoves =
  | {by: 'run', scope: () => FlowScope | undefined}
  | {by: 'pause', why: string, maxMs: number}
  | {by: 'unproven', why: string};

export type InputAbsorberOptions = {
  /** What moves while the gate swallows — REQUIRED: a gate nobody can answer for says so (`unproven`). */
  moves: AbsorberMoves;
  /** Which presses the gate swallows (default `deciding`). */
  scope?: AbsorbScope;
  /** The gate stands in front of EVERY surface — a driver waits it out before sending (default false). */
  global?: boolean;
};

type Absorber = {name: string, active: () => boolean, moves: AbsorberMoves, scope: AbsorbScope, global: boolean};

const absorbers = new Map<number, Absorber>();
let nextId = 1;

/** Declare a gate's live predicate. Returns the unregister (a component calls it in `beforeUnmount`). */
export function registerInputAbsorber(name: string, active: () => boolean, opts: InputAbsorberOptions): () => void {
  const id = nextId++;
  absorbers.set(id, {name, active, moves: opts.moves, scope: opts.scope ?? 'deciding', global: opts.global === true});
  return () => {
    absorbers.delete(id);
  };
}

function isActive(a: Absorber): boolean {
  try {
    return a.active();
  } catch (e) {
    // (Read as «not absorbing» — the press goes on; but a predicate that throws switches a double-input guard OFF,
    // and that is said: it used to happen with no trace.)
    reportDiagnosticError(pageErrorLine('caught by an input absorber\'s predicate — read as not absorbing', e), e);
    return false;
  }
}

/** The gates swallowing `button` right now (`globalOnly` — only those standing in front of every surface). */
export function activeInputAbsorbers(button?: AbsorbButton, globalOnly = false): Array<string> {
  const names = new Set<string>();
  for (const a of absorbers.values()) {
    if ((!globalOnly || a.global) && absorbScopeCovers(a.scope, button) && isActive(a)) {
      names.add(a.name);
    }
  }
  return [...names];
}

/** Is any gate of these NAMES still swallowing `button`? (An unregistered name — its surface gone — is open.) */
export function absorbersStillActive(names: ReadonlyArray<string>, button?: AbsorbButton): Array<string> {
  const want = new Set(names);
  const out = new Set<string>();
  for (const a of absorbers.values()) {
    if (want.has(a.name) && absorbScopeCovers(a.scope, button) && isActive(a)) {
      out.add(a.name);
    }
  }
  return [...out];
}

/** What the gate `name` says moves under it — its instances that are shut answer; none shut, all of them do. */
export function absorberMoves(name: string): ReadonlyArray<AbsorberMoves> {
  const mine = [...absorbers.values()].filter((a) => a.name === name);
  const shut = mine.filter(isActive);
  return (shut.length > 0 ? shut : mine).map((a) => a.moves);
}

export type AbsorbRecord = {name: string, at: number};

const RECENT_MAX = 24;
const recent: Array<AbsorbRecord> = [];
let absorbedCount = 0;
let dispatchDepth = 0;
let noted: Array<string> = [];
let lastDispatchNoted: Array<string> = [];
/** The gates that read SHUT as this dispatch began, before any handler ran (`nameOpenGate`). */
let shutAtStart: ReadonlySet<string> = new Set();

/** The same question as `isActive`, asked of every gate at every press: a predicate that throws says nothing here. */
function readsShut(a: Absorber): boolean {
  try {
    return a.active();
  } catch {
    return false;
  }
}

/** The router opens a dispatch (nested dispatches share the outermost bracket). */
export function beginInputDispatch(): void {
  if (dispatchDepth === 0) {
    noted = [];
    shutAtStart = new Set([...absorbers.values()].filter(readsShut).map((a) => a.name));
  }
  dispatchDepth++;
}

/** …and closes it: the gates that swallowed THIS intent (empty — nobody did). */
export function endInputDispatch(): ReadonlyArray<string> {
  dispatchDepth = Math.max(0, dispatchDepth - 1);
  if (dispatchDepth === 0) {
    lastDispatchNoted = noted;
    noted = [];
  }
  return lastDispatchNoted;
}

/** A gate has ALREADY swallowed the dispatch that is open (inside the bracket) — the press is the arbiter's, not a verb's answer. */
export function absorbedInDispatch(): boolean {
  return dispatchDepth > 0 && noted.length > 0;
}

/** The gates that swallowed the LAST closed dispatch — the key bridge's echo reads it. */
export function lastDispatchAbsorbedBy(): ReadonlyArray<string> {
  return lastDispatchNoted;
}

/** The gates already named below — once each, however many presses they take. */
const openGatesNamed = new Set<string>();

/**
 * ONE CONDITION PER GATE. Everybody who asks about a gate — the stall judge, a driver waiting for it to open — asks its
 * registered predicate; a swallow decided by ANOTHER condition is a press lost to a gate that says it is open (the
 * audit of 2026-11-30: the tender sheet swallowed while it entered and committed, and its gate read open). Said at the
 * first such swallow, by name. Any instance of the name that reads shut is enough; a name nobody registered (its
 * surface has gone) is not judged.
 *
 * OPEN BOTH TIMES: as the press came AND at the swallow. Two gates read the clock (the commit row's arrival, the settle
 * window), and one that ended between the swallow and this check was shut when it took the press. A swallow outside a
 * dispatch has no such start, and is not judged.
 */
function nameOpenGate(name: string): void {
  if (dispatchDepth === 0 || openGatesNamed.has(name) || shutAtStart.has(name)) {
    return;
  }
  const mine = [...absorbers.values()].filter((a) => a.name === name);
  if (mine.length > 0 && !mine.some(readsShut)) {
    openGatesNamed.add(name);
    invariantBroken(`input-absorb:open-gate-${name}`,
      `«${name}» swallowed a press while its own predicate reads open — the swallow and the gate must be one condition`);
  }
}

/** Said AT the swallow: `name` took this intent on purpose. */
export function noteInputAbsorbed(name: string): void {
  nameOpenGate(name);
  absorbedCount++;
  recent.push({name, at: pageNow()});
  if (recent.length > RECENT_MAX) {
    recent.shift();
  }
  if (dispatchDepth > 0 && !noted.includes(name)) {
    noted.push(name);
  }
}

export type InputAbsorbSnapshot = {
  /** Every gate swallowing the asked button right now (global and instance). */
  active: Array<string>;
  /** …of those, the ones standing in front of every surface. */
  activeGlobal: Array<string>;
  /** Every registered gate name (the witness that the wiring is present). */
  registered: Array<string>;
  absorbed: number;
  recent: Array<AbsorbRecord>;
};

export function inputAbsorbSnapshot(button?: AbsorbButton): InputAbsorbSnapshot {
  return {
    active: activeInputAbsorbers(button),
    activeGlobal: activeInputAbsorbers(button, true),
    registered: [...new Set([...absorbers.values()].map((a) => a.name))],
    absorbed: absorbedCount,
    recent: recent.slice(),
  };
}

/**
 * The probe: `__conInputAbsorb(code?)` — the key code is mapped to its button by the key bridge's own map (`mapCode`),
 * `__conInputAbsorb(code, names)` asks whether the named gates are still closed for it.
 */
export function installInputAbsorbProbe(mapCode: (code: string) => AbsorbButton | undefined): void {
  if (typeof window === 'undefined') {
    return;
  }
  (window as unknown as {__conInputAbsorb?: unknown}).__conInputAbsorb = (code?: string, names?: ReadonlyArray<string>) => {
    const button = code === undefined ? undefined : mapCode(code);
    return names === undefined ? inputAbsorbSnapshot(button) : {...inputAbsorbSnapshot(button), still: absorbersStillActive(names, button)};
  };
}

export function resetInputAbsorbForTest(): void {
  absorbers.clear();
  openGatesNamed.clear();
  recent.length = 0;
  absorbedCount = 0;
  dispatchDepth = 0;
  noted = [];
  lastDispatchNoted = [];
  shutAtStart = new Set();
}
