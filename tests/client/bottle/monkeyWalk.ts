/*
 * THE MONKEY'S WALK, AS A FUNCTION OF ITS SEED (FREEZE ZERO · B4 — a finding replays without hand-writing its test).
 *
 * The box monkey (`tests/e2e/console-monkey.spec.ts`) and the monkey in the bottle (`monkey.bottle.ts`) walk ONE
 * stream: mulberry32 over `<seed>:<fixture>`, a key by the pad's weights, the player's rhythm, the other seats moving
 * every dozen presses. This module is that stream — number for number the box spec's (`rng`, `KEYS`, `pick`, the pause
 * formula) — so a class the monkey filed under `seed=fz0:<fixture>` is stood up again by
 * `monkeyWalk(bottle, seats, 'fz0:<fixture>', presses)` (`classReplays.bottle.ts`).
 *
 * ⚠ If the box spec's generator changes, this changes with it in the same diff: two streams are two different walks.
 */
import type {BottleKey, ConsoleBottle, PageLeave} from './consoleBottle';
import {ASKED_WIRE_FAULTS, WIRE_FAULTS, WireFault} from './bottleNet';

/** mulberry32 — the box monkey's generator (`console-monkey.spec.ts` `rng`). */
export function monkeyRng(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The pad, weighted like a player's thumb — the box monkey's table (`KEYS`). */
// PILOT-RULE unused-keys
export const MONKEY_KEYS: ReadonlyArray<[BottleKey, number]> = [
  ['ArrowUp', 9], ['ArrowDown', 9], ['ArrowLeft', 9], ['ArrowRight', 9],
  ['Enter', 26], ['Escape', 12],
  ['KeyX', 3], ['KeyY', 3], ['KeyQ', 3], ['KeyE', 3], ['Comma', 3], ['Period', 4], ['KeyC', 2], ['KeyV', 2], ['KeyR', 1],
];
const KEY_TOTAL = MONKEY_KEYS.reduce((sum, [, w]) => sum + w, 0);

export function monkeyPick(r: () => number): BottleKey {
  let x = r() * KEY_TOTAL;
  for (const [key, w] of MONKEY_KEYS) {
    x -= w;
    if (x < 0) {
      return key;
    }
  }
  return 'Enter';
}

/**
 * What a page of the walk had named when it was replaced by a reload (its journal goes with it) — with the dimensions
 * the shape table read (a net's record that cut a story names that story there).
 */
export type MonkeyCarried = {cls: string, count: number, text: string, blind: boolean, dims: Record<string, string>};

/**
 * HOW THE NEXT KEY IS CHOSEN.
 *  · `plain`  — the box monkey's stream: the pad's weights, blind to the screen. A walk by its seed IS the box's walk.
 *  · `guided` — a player's eyes: most presses are verbs the command bar OFFERS right now (the hot one first, A and RT
 *    before B), some move the cursor, a few are anything at all. It goes where a blind walk rarely does — through a
 *    composer to its submit, into a nested step, past a commit — because it presses what the screen asks for. Its own
 *    stream (`<seed>:guided`): the plain walk of the same seed is untouched.
 */
export type MonkeyMode = 'plain' | 'guided';

/**
 * WHOSE HANDS PRESS (2026-12-28). `calm` — one tap at a time, never closer than a tenth of a second: every walk before this one. `impatient` — a person who
 * wants to get on: one press in five is a burst of the same button (two to four taps, 25–90 ms apart), one in ten rolls straight into the next button, one in
 * eight is held down — the d-pad with its auto-repeat, a button for a second and more. Its own stream (`<seed>:hands`): the walk's keys are the same with it off.
 */
export type MonkeyHands = 'calm' | 'impatient';
type HandsPlan = {taps: number, apart: number, heldMs: number, repeats: number, rolls: boolean};
const ONE_TAP: HandsPlan = {taps: 1, apart: 0, heldMs: 0, repeats: 0, rolls: false};

function handsPlan(rng: () => number, key: BottleKey): HandsPlan {
  const [roll, a, b] = [rng(), rng(), rng()];
  if (roll < 0.2) {
    return {...ONE_TAP, taps: 2 + Math.floor(a * 3), apart: 25 + Math.round(b * 65)};
  }
  if (roll < 0.3) {
    return {...ONE_TAP, rolls: true, apart: 20 + Math.round(b * 50)};
  }
  if (roll < 0.43) {
    return key.startsWith('Arrow') ? {...ONE_TAP, heldMs: 400, repeats: 3 + Math.floor(a * 14)} : {...ONE_TAP, heldMs: 300 + Math.round(a * 1_700)};
  }
  return ONE_TAP;
}

/**
 * ONE STEP OF A WALK, AS IT WAS MADE — with nothing of the stream left in it: a press and the pause after it, the
 * other seats' moves, a reload. What `replaySteps` runs and `shrink.ts` cuts: a list of these IS a walk, whoever
 * produced it (the seeded stream, a guided pick, a hand).
 */
export type MonkeyStep = {do: 'press', key: BottleKey, pauseMs: number} | {do: 'hold', key: BottleKey, ms: number, repeats: number, pauseMs: number} | {do: 'seats'} | {do: 'reload'} | {do: 'away', ms: number, hidden: boolean} |
  {do: 'elsewhere', seeds: ReadonlyArray<number>} |
  {do: 'sleep', ms: number} |
  {do: 'fault', fault: WireFault, target: FaultTarget};

/** WHICH request a fault waits for: the submit (the move), the poll («anything new?»), the view (the page's read of the game). */
export type FaultTarget = 'submit' | 'poll' | 'view';

const FAULT_MATCH: Readonly<Record<FaultTarget, (method: string, url: string) => boolean>> = {
  submit: (method, url) => method === 'POST' && url.startsWith('/player/input'),
  poll: (_method, url) => url.startsWith('/api/waitingfor'),
  view: (method, url) => method === 'GET' && url.startsWith('/api/player'),
};

/** The server's silence is bounded by the submit's own minute (`submitMachine.SUBMIT_NO_RESPONSE_MS`) — a walk waits it out. */
const SILENCE_MS = 61_000;

/** Arm the fault on the bottle's wire. */
export function armFault(bottle: ConsoleBottle, fault: WireFault, target: FaultTarget): void {
  bottle.wire.faultNext(FAULT_MATCH[target], fault);
}

/**
 * AFTER A PRESS: a fault the press's own request TOOK, and that no answer will ever end (`silent` · `lost`), is waited
 * out — the minute after which the transport gives the request up. The same rule for a walk and for its replay.
 */
export async function waitOutSilence(bottle: ConsoleBottle, takenBefore: number): Promise<void> {
  const taken = bottle.wire.faulted.slice(takenBefore);
  if (taken.some((f) => f.fault === 'silent' || f.fault === 'lost')) {
    await bottle.advance(SILENCE_MS);
  }
}

/**
 * HAS THE PAGE LEFT? — its first ask to navigate, or `undefined` (#257, the same as #115). A browser leaves the page there: «to the menu» from the final screen, a rematch, a reload of its own. The bottle has no
 * navigation. Its curtain stands for good and absorbs every press after it, and the arbiter would rightly call that a
 * deaf screen of the GAME. So the walk of a page that has left ends there.
 *
 * Read from the page's own REQUEST, never from the curtain: a curtain with no request behind it is a stuck screen, so
 * the walk goes on and the arbiter files it. A page (a boot, a reload) has its own asks, and its FIRST one counts
 * WHENEVER it's made: as the page boots, in the walk, in its last tick before a reload, in its last word. (The last
 * line's rebuild of the page is no leave: the bottle takes it by its own hook, `rebuildsAsked`, and counts it apart.)
 */
export function pageLeft(bottle: Pick<ConsoleBottle, 'pageLeaves'>): PageLeave | undefined {
  return bottle.pageLeaves()[0];
}

/**
 * THE CLASS OF A LEAVE THAT MUST NOT BE, or `undefined` for the one way out: the FINAL SCREEN, where the game is over on
 * the SERVER and on the PAGE (a server that has ended says nothing of a page that still plays). Anywhere else the
 * presses after it are never made, so the walk can't be green. Before #257 the curtain stood there and absorbed
 * them, and the arbiter's deaf screen was the finding. `unknown` is not `end`.
 */
export function leaveDefect(leave: PageLeave | undefined): string | undefined {
  return leave === undefined || (leave.server === 'end' && leave.page === 'end') ? undefined :
    `bottle/page-left/server:${leave.server}/page:${leave.page}`;
}

/** …and the finding it files: that class, and where the page asked (`where` — the table or the generation, the presses made). */
export function leaveFinding(leave: PageLeave | undefined, where: string): {cls: string, text: string} | undefined {
  const cls = leaveDefect(leave);
  return leave === undefined || cls === undefined ? undefined :
    {cls, text: `the page asked to leave before the game was over: server phase ${leave.server}, page phase ${leave.page}, ${where} — nothing after it was walked`};
}

/**
 * THE LAST WORD of a walk or of its replay: the untouched spell its page is judged by. A page that has left has none: a
 * browser would have no page here to judge. What the page asks IN the spell is a leave like any other.
 */
export async function lastWord(end: {bottle: Pick<ConsoleBottle, 'advance' | 'pageLeaves'>, left: PageLeave | undefined}, ms: number):
Promise<PageLeave | undefined> {
  if (end.left !== undefined) {
    return end.left;
  }
  await end.bottle.advance(ms);
  return pageLeft(end.bottle);
}

/** DOES A REPLAY STILL NAME `target`: its own leave, or a class its page filed? (What the shrinker asks of a shorter walk.) */
export function replayNames(target: string, left: PageLeave | undefined, classes: ReadonlyArray<string>): boolean {
  return leaveDefect(left) === target || classes.includes(target);
}

export type MonkeyWalkResult = {
  /** `key:echo`, `[seat n] move`, `[RELOAD]`, and `[LEFT]` as the last word of a walk whose page has left. */
  log: Array<string>,
  /**
   * The page asked to leave (`pageLeft`), and the walk ended there: where the game stood as it asked. What was filed
   * before it counts, and nothing follows. `leaveDefect` says whether it may.
   */
  left: PageLeave | undefined,
  /** The walk as a list of steps — replayed by `replaySteps`, cut down by `shrinkSteps`. */
  steps: Array<MonkeyStep>,
  /** The bottle the walk ENDED on — another one than it began on when a reload replaced the page. */
  bottle: ConsoleBottle,
  /** The classes of the pages a reload replaced (the last page's are read by the caller, after its «last word»). */
  carried: Array<MonkeyCarried>,
  /** The coverage keys of the pages a reload replaced (the last page's are read by the caller). */
  carriedCoverage: Array<string>,
};

const ARROWS: ReadonlyArray<BottleKey> = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

/** A guided press: what the bar offers (weighted), else the cursor, else anything. */
function guidedPick(bottle: ConsoleBottle, g: () => number, r: () => number): BottleKey {
  const roll = g();
  const offered = bottle.offered();
  if (roll < 0.62 && offered.length > 0) {
    // The hot verb is what the screen asks for; A and RT move a flow on; B leaves it (rarer, or the walk never arrives).
    const weight = (o: {key: BottleKey, hot: boolean}): number => (o.hot ? 6 : 0) + (o.key === 'Enter' ? 5 : o.key === 'Period' ? 3 : o.key === 'Escape' ? 1 : 2);
    let x = g() * offered.reduce((sum, o) => sum + weight(o), 0);
    for (const o of offered) {
      x -= weight(o);
      if (x < 0) {
        return o.key;
      }
    }
    return offered[0].key;
  }
  if (roll < 0.9) {
    return ARROWS[Math.floor(g() * ARROWS.length)];
  }
  return monkeyPick(r);
}

/**
 * Walk `presses` presses of the stream `seed` (`<seed>:<fixture>`, as the monkey's annotation prints it) on a booted
 * bottle of a table with `seats` seats. The caller advances the clock past the nets' graces afterwards (the monkey's
 * «last word»: 14 s) and reads the last page's journal.
 *
 * `reloadEvery` — THE RELOAD (the box monkey's `TM_E2E_MONKEY_RELOAD`, here with a rate): on average once in that many
 * presses the page is RELOADED where the walk stands — its own seeded stream (`<seed>:reload`), so a walk's presses
 * are the same with it off. The restore road (a stage re-primed from the server, a flow's latch reset under a live
 * question) is then walked like any press; what the replaced page had named is carried.
 *
 * `faultEvery` — THE WIRE BREAKS (stage 4): on average once in that many presses the NEXT request of a seeded kind (the
 * submit mostly, the poll, the view) breaks in a seeded way (`bottleNet.WireFault` — refused, a 5xx, the network, the
 * server's silence, an answer lost or malformed AFTER the server made the move). Its own seeded stream
 * (`<seed>:fault`): a walk's presses are the same with it off. A fault stays armed until a request takes it.
 *
 * `awayEvery` — THE PAGE NOBODY LOOKS AT (the box monkey's `TM_E2E_MONKEY_HIDDEN`, here with a rate): on average once
 * in that many presses the page is not painted for a seeded 3…20 s — half the spells a hidden tab (the document says
 * so), half a window behind another (it does not) — and then the walk goes on. Its own seeded stream
 * (`<seed>:hidden`): a walk's presses are the same with it off.
 *
 * `elsewhereEvery` — THE SEAT GOES ON ON ANOTHER DEVICE (2026-12-28; the pilots' `away`, over every table): on average once in that many presses the seat makes one
 * to six moves through the server's own door, and the page learns them all in one look. Whatever it was in the middle of — a folded sitting, a composer, a list
 * being read — is the middle of nothing any more: three of a day's six defects were found by it, and only by the pilots. Its own seeded stream (`<seed>:elsewhere`).
 *
 * `sleepEvery` — THE MACHINE SLEEPS (2026-12-29; the fault census's `lid`, over every table and at any moment of it): on average once in that many presses the clock
 * leaps by a seeded ten minutes to eight hours and nothing has run meanwhile. A page that slept in the middle of a scene opens anew by its own will
 * (`session/sessionSleep.ts`) — that is no leave. Its own seeded stream (`<seed>:sleep`).
 */
export async function monkeyWalk(start: ConsoleBottle, seats: number, seed: string, presses: number,
  opts: {reloadEvery?: number, awayEvery?: number, faultEvery?: number, elsewhereEvery?: number, sleepEvery?: number, mode?: MonkeyMode, hands?: MonkeyHands} = {}): Promise<MonkeyWalkResult> {
  let bottle = start;
  const r = monkeyRng(seed);
  const guided = opts.mode === 'guided' ? monkeyRng(`${seed}:guided`) : undefined;
  const carriedCoverage = new Set<string>();
  // (The box monkey's first number chooses its landing; the stream stays in step with it.)
  r();
  const reload = opts.reloadEvery !== undefined && opts.reloadEvery > 0 ? monkeyRng(`${seed}:reload`) : undefined;
  const away = opts.awayEvery !== undefined && opts.awayEvery > 0 ? monkeyRng(`${seed}:hidden`) : undefined;
  const hands = opts.hands === 'impatient' ? monkeyRng(`${seed}:hands`) : undefined;
  const faulty = opts.faultEvery !== undefined && opts.faultEvery > 0 ? monkeyRng(`${seed}:fault`) : undefined;
  const sleepy = opts.sleepEvery !== undefined && opts.sleepEvery > 0 ? monkeyRng(`${seed}:sleep`) : undefined;
  const elsewhere = opts.elsewhereEvery !== undefined && opts.elsewhereEvery > 0 ? monkeyRng(`${seed}:elsewhere`) : undefined;
  const log: Array<string> = [];
  const steps: Array<MonkeyStep> = [];
  const carried: Array<MonkeyCarried> = [];
  /** What a page that is replaced has named and walked goes with the walk. */
  const carry = (page: ConsoleBottle): void => {
    const live = page.liveness();
    carried.push(...live.defects.map((d) => ({...d, blind: false})), ...live.blind.map((d) => ({...d, blind: true})));
    for (const key of page.coverage()?.keys ?? []) {
      carriedCoverage.add(key);
    }
  };
  /** The page opened anew by its own will (a table that went on without it, a scene it slept through): no leave — the walk goes on on the new one. */
  const openedAnew = async (): Promise<void> => {
    if (bottle.navigationsAsked() > 0) {
      carry(bottle);
      log.push('[OPENED ANEW]');
      bottle = await bottle.reload();
      await bottle.advance(3_000);
    }
  };
  for (let i = 0; i < presses; i++) {
    const gone = pageLeft(bottle);
    if (gone !== undefined) {
      log.push('[LEFT]');
      return {log, steps, bottle, carried, carriedCoverage: [...carriedCoverage], left: gone};
    }
    // THE OTHER SEATS MOVE — every dozen presses, as on the box.
    if (i % 12 === 11) {
      steps.push({do: 'seats'});
      for (let seat = 1; seat < seats; seat++) {
        const moved = await bottle.otherSeatMoves(seat).catch(() => undefined);
        if (moved !== undefined) {
          log.push(`[seat ${seat}] ${moved}`);
        }
      }
    }
    if (elsewhere !== undefined && elsewhere() < 1 / (opts.elsewhereEvery ?? 1)) {
      const seeds = Array.from({length: 1 + Math.floor(elsewhere() * 6)}, () => Math.floor(elsewhere() * 2 ** 31));
      steps.push({do: 'elsewhere', seeds});
      log.push(`[ELSEWHERE ${(await bottle.goOnElsewhere(seeds)).join(' ')}]`);
      await bottle.advance(4_000);
      await openedAnew();
      continue;
    }
    if (sleepy !== undefined && sleepy() < 1 / (opts.sleepEvery ?? 1)) {
      const ms = Math.round(600_000 * (1 + sleepy() * 47));
      log.push(`[SLEPT ${Math.round(ms / 60_000)}min]`);
      steps.push({do: 'sleep', ms});
      await bottle.sleep(ms);
      await bottle.advance(4_000);
      await openedAnew();
      continue;
    }
    if (reload !== undefined && reload() < 1 / (opts.reloadEvery ?? 1)) {
      carry(bottle);
      log.push('[RELOAD]');
      steps.push({do: 'reload'});
      const old = bottle;
      bottle = await bottle.reload();
      // (A new page has its own asks. What the old one asked in its last tick, or as it went, is the walk's all the same.)
      const last = pageLeft(old);
      if (last !== undefined) {
        log.push('[LEFT]');
        return {log, steps, bottle, carried, carriedCoverage: [...carriedCoverage], left: last};
      }
      await bottle.advance(3_000);
      continue;
    }
    if (away !== undefined && away() < 1 / (opts.awayEvery ?? 1)) {
      const ms = 3_000 + Math.floor(away() * 17_000);
      const hidden = away() < 0.5;
      log.push(`[AWAY ${ms}ms ${hidden ? 'hidden' : 'behind'}]`);
      steps.push({do: 'away', ms, hidden});
      await bottle.away(ms, hidden);
      continue;
    }
    if (faulty !== undefined && faulty() < 1 / (opts.faultEvery ?? 1)) {
      const which = faulty();
      const roll = faulty();
      const target: FaultTarget = roll < 0.7 ? 'submit' : roll < 0.85 ? 'poll' : 'view';
      const ways = target === 'submit' ? WIRE_FAULTS : ASKED_WIRE_FAULTS;
      const fault = ways[Math.floor(which * ways.length)];
      log.push(`[FAULT ${fault}@${target}]`);
      steps.push({do: 'fault', fault, target});
      armFault(bottle, fault, target);
    }
    const key = guided === undefined ? monkeyPick(r) : guidedPick(bottle, guided, r);
    const takenBefore = bottle.wire.faulted.length;
    const plan = hands === undefined ? ONE_TAP : handsPlan(hands, key);
    for (let tap = 1; tap < plan.taps; tap++) {
      log.push(`${key}:${await bottle.press(key)}`);
      steps.push({do: 'press', key, pauseMs: plan.apart});
      await bottle.advance(plan.apart);
    }
    const echo = plan.heldMs > 0 ? await bottle.hold(key, plan.heldMs, plan.repeats) : await bottle.press(key);
    log.push(`${key}${plan.heldMs > 0 ? `[held ${plan.heldMs + plan.repeats * 50}ms]` : ''}:${echo}`);
    // A player's rhythm — the box monkey's own numbers.
    const roll = r();
    const calm = roll < 0.7 ? 120 + r() * 380 : roll < 0.95 ? 600 + r() * 1400 : 3000 + r() * 5000;
    const pause = plan.rolls ? plan.apart : calm;
    steps.push(plan.heldMs > 0 ? {do: 'hold', key, ms: plan.heldMs, repeats: plan.repeats, pauseMs: Math.round(pause)} : {do: 'press', key, pauseMs: Math.round(pause)});
    await bottle.advance(Math.round(pause));
    await waitOutSilence(bottle, takenBefore);
  }
  const left = pageLeft(bottle);
  if (left !== undefined) {
    log.push('[LEFT]');
  }
  return {log, steps, bottle, carried, carriedCoverage: [...carriedCoverage], left};
}

/**
 * REPLAY a list of steps on a booted bottle of a table with `seats` seats — the same three verbs `monkeyWalk` makes,
 * in the order given. Returns the bottle the replay ended on (a reload replaces it). The caller advances the clock
 * past the nets' graces afterwards and reads the journal, as after a walk. A page that has left ends the replay too
 * (`pageLeft`), or the shrinker would cut a walk down to presses nobody could have made.
 */
export async function replaySteps(start: ConsoleBottle, seats: number, steps: ReadonlyArray<MonkeyStep>): Promise<ConsoleBottle> {
  return (await replayToLeave(start, seats, steps)).bottle;
}

/** …and where its page left, if it did: a shrunk walk must still end at the SAME leave (`leaveDefect`). */
export async function replayToLeave(start: ConsoleBottle, seats: number, steps: ReadonlyArray<MonkeyStep>):
Promise<{bottle: ConsoleBottle, left: PageLeave | undefined}> {
  let bottle = start;
  for (const step of steps) {
    const gone = pageLeft(bottle);
    if (gone !== undefined) {
      return {bottle, left: gone};
    }
    if (step.do === 'seats') {
      for (let seat = 1; seat < seats; seat++) {
        await bottle.otherSeatMoves(seat).catch(() => undefined);
      }
    } else if (step.do === 'reload') {
      const old = bottle;
      bottle = await bottle.reload();
      const last = pageLeft(old);
      if (last !== undefined) {
        return {bottle, left: last};
      }
      await bottle.advance(3_000);
    } else if (step.do === 'elsewhere' || step.do === 'sleep') {
      await (step.do === 'sleep' ? bottle.sleep(step.ms) : bottle.goOnElsewhere(step.seeds));
      await bottle.advance(4_000);
      if (bottle.navigationsAsked() > 0) {
        bottle = await bottle.reload();
        await bottle.advance(3_000);
      }
    } else if (step.do === 'away') {
      await bottle.away(step.ms, step.hidden);
    } else if (step.do === 'fault') {
      armFault(bottle, step.fault, step.target);
    } else {
      const takenBefore = bottle.wire.faulted.length;
      await (step.do === 'hold' ? bottle.hold(step.key, step.ms, step.repeats) : bottle.press(step.key));
      await bottle.advance(step.pauseMs);
      await waitOutSilence(bottle, takenBefore);
    }
  }
  return {bottle, left: pageLeft(bottle)};
}

/** A step as a line a human reads (and pastes into a replay): `Enter +420ms`, `[seats]`, `[reload]`. */
export function stepLine(step: MonkeyStep): string {
  return step.do === 'press' ? `${step.key} +${step.pauseMs}ms` : step.do === 'hold' ? `[hold ${step.key} ${step.ms}ms ×${step.repeats}] +${step.pauseMs}ms` : step.do === 'away' ? `[away ${step.ms}ms ${step.hidden ? 'hidden' : 'behind'}]` :
    step.do === 'fault' ? `[fault ${step.fault}@${step.target}]` : step.do === 'sleep' ? `[sleep ${step.ms}ms]` : `[${step.do}]`;
}
