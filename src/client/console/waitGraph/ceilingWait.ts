/*
 * @console-shared LIVE — console native stands on this file.
 *
 * A WAIT WHOSE ONLY WAY OUT IS A CEILING — the class the owner's field freeze of 2026-11-08 belonged to (Flooding: the
 * played hero waited for a pay-back whose commit waited for the hero; 8 s of a still card until `PAYBACK_WAIT_MAX_MS`
 * broke it). Such a wait is a node of the wait graph for as long as it stands (owner, what it waits for, its ceiling as
 * the bound) — and when the CEILING ends it rather than the thing it waited for, that is said once:
 * `[wait-graph] ceiling <id> (<owner>) — «<what>» did not come in N ms`. N is the wait's own bound. When a SHORTER limit
 * of the caller's ended it, the caller says which one and after how long (`CeilingWait.ceiling`), and the line says
 * both beside the bound. A ceiling is a safety, never a schedule: every
 * line is a hidden mutual wait or a lost signal upstream — harvested per e2e test and per monkey walk as the worklist
 * (docs/claude/console/wait-graph.md § CEILINGS; `ceilingWaitGuard.spec` keeps new ceilings on this primitive).
 */
import {FlowScope, polled, settled} from '@/client/console/kernel/flowScope';
import {watchFrames} from '@/client/console/kernel/frameWitness';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {declareWait} from '@/client/console/waitGraph/waitGraph';
import {WaitNode} from '@/client/console/waitGraph/waitGraphModel';
import type {Story, StoryWaitedOn} from '@/client/console/story/storyBook';
import type {StoryInstead} from '@/common/diagnostics/stories';
import {pageNow} from '@/client/console/kernel/flowClock';

/**
 * THE STORY A WAIT STANDS FOR (FREEZE ZERO stage 8, slice 2 — `story/storyBook.ts`; the ledger's own form is
 * `presentationLedger.ts` `LedgerStory`): the open story whose end the wait was for, what the player is shown instead
 * when the ceiling lets it go, and whether the wait stood on a MEASURED end (a rect, a painted pose — the default) or on
 * the game's own state (`logical`: judged in every world, the bottle's included).
 */
export type CeilingStory = {readonly of: Pick<Story, 'untoldBy'>, readonly shown: StoryInstead, readonly on?: () => StoryWaitedOn};

export type CeilingWaitSpec = {
  /** The wait's name — stable per call site (`played-hero:payback`); the run is numbered by the primitive. */
  id: string,
  /** The module that waits. */
  owner: string,
  /** What it waits FOR — the line names it when it never came. */
  what: string,
  /** The ceiling (ms) — the node's bound. */
  maxMs: number,
  /** Who answers: a motion (the default), the server, the player. */
  target?: 'motion' | 'server' | 'player',
  family?: WaitNode['family'],
  detail?: string,
  /**
   * THIS WAIT'S CEILING IS ITS HONEST END — say why (one phrase). A ceiling is a safety, never a schedule: a line of an
   * undeclared wait is a defect upstream (an EVENT — `common/diagnostics/shapes.ts`). A wait for something only the
   * PLAYER decides the time of (a foreign tile waiting for a board the viewer keeps covered) reaches its ceiling by
   * design; declared so, its line is COUNTED and never an event. Declaring it is a decision to defend in review —
   * never a way to silence a line.
   */
  planned?: string,
  /**
   * THE STORY IT WAITS FOR — a ceiling that ends the wait ENDS that story by the net's own name (`untold ceiling`, shown
   * what the story says), and the line carries the story's tail: one incident, ONE record (the tail is the record's
   * second key — `common/diagnostics/stories.ts` `storyClassOf`). A story its teller already ended gives no tail; a
   * wait that is met or ended leaves the story to its teller.
   */
  story?: CeilingStory,
};

/** END THE STORY A WAIT STOOD FOR, by the ceiling that let it go — the tail for the ceiling's own line (`''` — none to carry). */
function endCeilingStory(spec: CeilingWaitSpec): string {
  const told = spec.story;
  if (told === undefined) {
    return '';
  }
  let on: StoryWaitedOn = 'measured';
  try {
    on = told.on?.() ?? 'measured';
  } catch (err) {
    console.error(`[wait-graph] on() of the story of «${spec.id}» failed`, err);
  }
  return told.of.untoldBy('ceiling', told.shown, `wait-graph/ceiling/${spec.id}`, on);
}

/** A shorter limit of the caller's that ended its wait, and how long the wait had stood by then, on its OWN clock. */
export type CeilingEnd = {limit: string, afterMs: number};

/**
 * WHICH OF TWO LIMITS ENDED THE WAIT: a budget that restarts at every sign of the thing (`deadline`), kept inside a hard
 * bound from the start (`hard`, the node's own bound). The two are read on one clock, and `stoodMs` is the wait's own
 * time: never the player's. `undefined` = the hard bound ended it, and the line says that bound
 * (guard: `ceilingWaitGuard.spec`).
 */
export function endedByBudget(budgetMs: number, stoodMs: number, limits: {deadline: number, hard: number}): CeilingEnd | undefined {
  return limits.deadline < limits.hard ?
    {limit: `its budget of ${budgetMs} ms from the last sign of it`, afterMs: Math.round(stoodMs)} : undefined;
}

export type CeilingWait = {
  /** The awaited thing came — the node ends. */
  met: () => void,
  /**
   * The ceiling ended it — named once, counted, the node ends. `planned` — WHY this ceiling was the wait's honest end,
   * when only the moment of the ceiling can say (the spec's own `planned` is for a wait that is honest by its nature):
   * a story's wait for its stage is a defect when the stage stood in plain view and the story never came — and the
   * player's own time when THEY kept the stage covered. The caller reads the fact and says it; `undefined` = a defect.
   * `endedBy` — the limit that really ended it, when it was a shorter one of the caller's own (`endedByBudget`, or the
   * bound of a part of the wait). The line then names its time and that limit, and the wait's bound beside them.
   * Without it the line says the bound, which is right only when the bound ended it (#25: it said «did not come in
   * 8000 ms» over a wait its 2.4 s budget had ended).
   */
  ceiling: (planned?: string, endedBy?: CeilingEnd) => void,
  /** The wait was abandoned (its run is gone) — the node ends, nothing is said. */
  end: () => void,
  /** What holds it right now — on the node, and named by the ceiling line if it comes. */
  update: (detail: string) => void,
  /**
   * THE WAIT's OWN BOUND MOVED — a ceiling that is kept longer while somebody holds it (the foreign tile's wait for a
   * board a sitting has promised to yield: twenty seconds, sixty while the promise stands). The NODE's bound is the
   * wait's bound at every moment: the graph's judge reads the node, and a node left at the short bound was named
   * «overdue — past its 20 s bound, standing 22 s» over a wait that was keeping its word (the freeze gate's seed of
   * the day, 2026-11-19 — `wg-project-short-deck`). The ceiling line names the bound the wait ended on.
   */
  bound: (maxMs: number) => void,
  /**
   * THE WAIT IS THE PLAYER's FOR NOW (`why` — what of theirs it stands behind) — or no longer (`undefined`). While it
   * is, the node waits on the PLAYER and carries no bound: the caller's own clock does not run (a foreign tile behind
   * the viewer's own screen — `boardCoverWitness.boardWaitClock`), and a node left on its motion's bound would be named
   * «overdue» over a player reading their hand. Back on its own clock the node's bound is the wait's bound PLUS the
   * time that was the player's — the graph judges a node by its age.
   */
  heldByPlayer: (why: string | undefined, now?: number) => void,
};

/** Evidence (`__conWaitGraph().ceilings`): how many waits met their thing, how many ended on the ceiling, the last ones. */
export const ceilingStats = {
  met: 0,
  hits: 0,
  recent: [] as Array<{at: number, id: string, owner: string, what: string, maxMs: number}>,
};

let seq = 0;

export function beginCeilingWait(spec: CeilingWaitSpec, now: number = pageNow()): CeilingWait {
  const run = ++seq;
  const node = declareWait({
    id: `ceiling:${spec.id}#${run}`, family: spec.family ?? 'flow', owner: spec.owner,
    targets: [{kind: spec.target ?? 'motion', what: spec.what}], boundMs: spec.maxMs,
    ...(spec.detail !== undefined ? {detail: spec.detail} : {}),
  }, now);
  let open = true;
  let detail = spec.detail;
  let boundMs = spec.maxMs;
  let playersSince: number | undefined;
  let playersMs = 0;
  // A MOTION'S BOUND IS JUDGED AGAINST THE FRAMES THE PAGE PAINTED (`kernel/frameWitness.ts`): a page that does not
  // paint — hidden, behind another window, starved — cannot end a motion, and its ceiling is the wait's honest end.
  const painted = (spec.target ?? 'motion') === 'motion' ? watchFrames() : undefined;
  return {
    met: () => {
      if (open) {
        open = false;
        painted?.stop();
        ceilingStats.met++;
        node.end();
      }
    },
    ceiling: (plannedNow?: string, endedBy?: CeilingEnd) => {
      if (!open) {
        return;
      }
      // (No parenthesis may stand INSIDE the reason: the line prints it as `(planned: …)` and its reader takes the
      // first closing one for the end — a reason with a bracket of its own read as a DEFECT: two false finds of CI's
      // `fz1` · `net1500`, 2026-11-19. Taken out here, so that no caller can write one.)
      const planned = (plannedNow ?? spec.planned ?? painted?.starved())?.replace(/[()]/g, '');
      painted?.stop();
      open = false;
      node.end();
      ceilingStats.hits++;
      ceilingStats.recent.push({at: pageNow(), id: spec.id, owner: spec.owner, what: spec.what, maxMs: boundMs});
      if (ceilingStats.recent.length > 40) {
        ceilingStats.recent.shift();
      }
      // (The owner's word stands inside the line's own brackets: a bracket of its own — a card's name, a selector —
      // would end them early for every reader of the line, so it is said without.)
      const said = detail?.replace(/[()]/g, '');
      // (The shape reads the line only up to «did not come in», so the time and the limit change no class. A limit's own
      // bracket would end the `(planned: …)` early, so it is said without. The bound only stands beside it: after one
      // late frame both may have passed, so the line never says «before its bound».)
      const limit = endedBy === undefined ? '' : `: ${endedBy.limit.replace(/[()]/g, '')}; its bound is ${boundMs} ms`;
      // (…and the story it stood for ends here, by this net: its tail before the line's own `(planned: …)`.)
      const tail = endCeilingStory(spec);
      console.warn(`[wait-graph] ceiling ${spec.id} (${spec.owner}${said !== undefined && said !== '' ? `: ${said}` : ''}) — ` +
        `«${spec.what}» did not come in ${endedBy?.afterMs ?? boundMs} ms — the wait ended on its ceiling${limit}${tail}${planned !== undefined ? ` (planned: ${planned})` : ''}`);
    },
    end: () => {
      if (open) {
        open = false;
        painted?.stop();
        node.end();
      }
    },
    update: (d) => {
      if (open && d !== detail) {
        detail = d;
        node.update({detail: d});
      }
    },
    bound: (maxMs) => {
      if (open && maxMs !== boundMs) {
        boundMs = maxMs;
        if (playersSince === undefined) {
          node.update({boundMs: maxMs + playersMs});
        }
      }
    },
    heldByPlayer: (why, at = pageNow()) => {
      if (!open || (why !== undefined) === (playersSince !== undefined)) {
        return;
      }
      if (why !== undefined) {
        playersSince = at;
        node.update({targets: [{kind: 'player', what: why}], boundMs: undefined});
      } else {
        playersMs += at - (playersSince ?? at);
        playersSince = undefined;
        node.update({targets: [{kind: spec.target ?? 'motion', what: spec.what}], boundMs: boundMs + playersMs});
      }
    },
  };
}

/**
 * Race `until` against the ceiling: resolves `true` when the awaited thing came first, `false` when the ceiling ended the
 * wait (said once).
 *
 * The race is a WAIT OF THE FLOW KERNEL (architecture v2 — PLAN §10 · C3): bounded by the ceiling on the kernel's clock,
 * a row of the wait table while it stands, and OWNED — by `owner` when the caller has a run of its own (a scene's scope,
 * a hold's), by the session otherwise. When the owner ends first the wait is over (`false`: nothing is coming for a
 * flow that is gone) — the race used to keep its timer and its continuation alive into the next game.
 */
export function raceCeiling(spec: CeilingWaitSpec, until: Promise<unknown>, owner: FlowScope = consoleSessionScope()): Promise<boolean> {
  const w = beginCeilingWait(spec);
  // Quiet: the ceiling's own line (`[wait-graph] ceiling …`) is the one the harvests read.
  return owner.wait(settled(spec.what, until), {bound: {ms: spec.maxMs, quiet: 'said by the ceiling line'}}).then((result) => {
    switch (result.status) {
    case 'met':
      if (result.value.ok) {
        w.met();
      } else {
        w.end();
      }
      return true;
    case 'bound':
      w.ceiling();
      return false;
    default:
      w.end();
      return false;
    }
  });
}

/**
 * A CONDITION against the ceiling: resolves `true` when `read` came true (it is re-read every `everyMs` on the kernel's
 * clock — true now resolves now), `false` when the ceiling ended the wait (said once) or its owner ended first.
 *
 * What a hand-written poll becomes — `wait ??= beginCeilingWait(…)`, a `setTimeout(poll, …)` / a frame loop, a deadline
 * compared by hand: one bounded, owned row of the wait table, still a node of the legacy graph with its ceiling line.
 */
export function untilCeiling(spec: CeilingWaitSpec, read: () => boolean, owner: FlowScope = consoleSessionScope(), everyMs = 100): Promise<boolean> {
  if (read()) {
    return Promise.resolve(true);
  }
  const w = beginCeilingWait(spec);
  return owner.wait(polled(spec.what, read, everyMs), {bound: {ms: spec.maxMs, quiet: 'said by the ceiling line'}}).then((result) => {
    if (result.status === 'met') {
      w.met();
      return true;
    }
    if (result.status === 'bound') {
      w.ceiling();
    } else {
      w.end();
    }
    return false;
  });
}

/** Test seam. */
export function resetCeilingStats(): void {
  ceilingStats.met = 0;
  ceilingStats.hits = 0;
  ceilingStats.recent.splice(0);
  seq = 0;
}
