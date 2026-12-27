/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE SCORE CELL'S SHARE LEDGER — «every point comes from its own cause»
 * (TR55, docs/claude/console/score-cell.md).
 *
 * The rail's VP cell is a counter like every other one, and it obeys the
 * PHYSICAL CAUSALITY law: it changes on the TOUCHDOWN of a «±N VP» token born
 * on the source that produced the points (the printed VP badge of a card that
 * just landed, a tile, a milestone, an award), or — when the source has no
 * body on this screen — with its cause NAMED beside the cell. It never moves
 * in the frame the view applies.
 *
 *   SEED   — in the apply block (the transport's `seedRewardHolds` for the
 *            viewer's own submit, `App.update` for a poll / WS frame), LAST,
 *            after every other seeder: the server's two breakdowns are
 *            attributed (`common/game/vpAttribution.ts` — a difference, never a
 *            recount), the rating is the TR cell's own business, and what
 *            another writer already holds in THIS block (a card resource's
 *            points — `railReward`, a city payout's) is netted out. Each share
 *            a HOST has claimed is held (`panelRewardHold.vp` / `vpLoss` — the
 *            ONE victory-point hold, through the VP token's spec); every other
 *            share ticks with the view and is NAMED (`vpShareState.reason`).
 *   FLY    — the host that claimed it flies it when its own scene has shown
 *            the cause (`flyVpShares` — the shared transfer language; the cell
 *            ticks on the touchdown, a loss on the departure).
 *   RELEASE— every ending of a host releases what it did not fly (and names
 *            it); a share that waits past `VP_SHARE_CEILING_MS` is released by
 *            the ledger itself, named — a hold is never unbounded.
 *
 * A STORY (FREEZE ZERO, stage 8 — `token:vp-share`): a share held for a host's
 * token is a promise of the story book, opened at the seed and ended once —
 * TOLD by its token's own touchdown, UNTOLD with the host's reason (every
 * release says one: the type asks for it), `planned` only where the player's
 * own screen kept it. A share that a card RESOURCE brings with it
 * (`releaseOnLanding`) is promised no token of its own — that story is the
 * resource's — so the book opens none for it.
 *
 * MASKS: the private score (`shouldMaskOwnPassiveVp`) seeds NOTHING — no
 * hold, no token, no named cause — a flight to a masked cell would tell the
 * number it hides; the mask's own lift mounts the cell quietly as before.
 * Reduced motion holds nothing and flies nothing: every share is named.
 */
import {markRaw, reactive} from 'vue';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {Phase} from '@/common/Phase';
import {VpShare, VpSource, vpAttribution, vpCardReadsBoard, vpSourceKey} from '@/common/game/vpAttribution';
import {VictoryPointsBreakdown} from '@/common/game/VictoryPointsBreakdown';
import {registerAnimationHoldSupplier} from '@/client/components/presentation/animationHold';
import {consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {shouldMaskOwnPassiveVp} from '@/client/components/overview/privateScoreState';
import {ResourceTransferSpec, TransferEndLike, vpTransferSpec} from '@/client/console/resourceTransfer/resourceTransferModel';
import {invariantBroken} from '@/client/diagnostics/invariant';
import {
  beginPanelRewardHold, noteTransferTrail, onCardResourceLanded, registerPanelVpKeeper, releasePanelRewardHold, runResourceTransfers,
} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {declareStory, Story, StoryStage} from '@/client/console/story/storyBook';
import {endReleased, UntoldRelease} from '@/client/console/story/storyRelease';
import {ownersWord} from '@/client/console/story/storyWitness';
import {waveUnits} from '@/client/console/story/waveUnits';
import {interfaceAside, interfaceBack} from '@/client/console/resourceTransfer/interfaceAside';
import {pageNow} from '@/client/console/kernel/flowClock';

const VP_SHARE_STORY = declareStory('token:vp-share', {
  says: 'a point of the score leaves the thing that earned it and lands on the score cell',
  witness: 'touchdown',
  measured: true,
});

/** The longest a share may wait for its host's flight — past it the ledger releases it, named. */
export const VP_SHARE_CEILING_MS = 20000;

/**
 * A HOST's claim: «the shares this matches are mine to fly». Registered at the
 * host's arm (before the response that pays), dropped by its every ending.
 * `rank` orders two claims that match one share (a card's own play outranks a
 * tile scene of the same response); equal ranks — the later claim wins.
 */
export type VpClaim = {
  owner: string, rank: number, match: VpShareMatch, seq: number, releaseOnLanding: boolean,
  /** Told (after the seed's block) that shares were held for it — a host whose scene is already over flies them now. */
  onSeeded?: () => void,
  /** WHY the host's flight waits on the PLAYER right now (a board they keep covered) — `undefined` = it does not. */
  heldForPlayer?: () => string | undefined,
  /** WHAT OF THE GAME'S OWN goes before the host's flight right now (the tile it answers is still to land). */
  waitsOn?: () => string | undefined,
};

/** Is this share the host's to show? `after` is the server's breakdown the share was read from (its mechanics). */
export type VpShareMatch = (share: VpShare, after: VictoryPointsBreakdown) => boolean;

export type HeldVpShare = {
  id: number, owner: string, share: VpShare, spec: ResourceTransferSpec, since: number, flying: boolean,
  /** A CARD share released on the touchdown of a card-resource token onto that card (the token brings the points). */
  releaseOnLanding: boolean,
  /** The promise of its token (`undefined` — `releaseOnLanding`: a resource's token brings it, that story is its own). */
  story?: Story,
};

/** One named cause beside the cell (a share with no body, or a host that could not fly it). */
export type VpReasonLine = {source: VpSource, points: number};

export const vpShareState = reactive({
  /** The shares held right now — the cell reads «total − held» until each token lands. */
  held: [] as Array<HeldVpShare>,
  /** The causes the cell names (a toast beside it), bumped by `seq` — the panel shows each once. */
  reason: undefined as {seq: number, lines: Array<VpReasonLine>} | undefined,
  /** The last seed, named (the e2e probe and the dev trace): what was held, ticked, netted, and what disagreed. */
  last: undefined as undefined | {held: Array<string>, ticked: Array<string>, netted: Array<string>, mismatches: Array<string>},
  /** Every share that flew, with its owner — the e2e probe's witness («the cell moved on ITS token»). */
  flown: [] as Array<string>,
});

// (Reactive: the feed's hold reads WHOSE a share is and whether its host waits for the player — a cached predicate's
// terms move at their edges, invariant 17.)
const claims = reactive(new Map<string, VpClaim>());
let claimSeq = 0;
let heldSeq = 0;
let reasonSeq = 0;
/** The ceiling's disarm (a guaranteed release of the session) — `undefined` while no ceiling is armed. */
let disarmCeiling: (() => void) | undefined;

/**
 * What other writers hold for the NEXT seed, by source key (signed points). Written by the writers' own seeders —
 * all of them in an apply block, some (a remote placement's payout) ahead of the transport's `seedRewardHolds` in
 * the same response — and CONSUMED by `seedVpShares`, which empties it.
 */
let blockNotes = new Map<string, number>();

// The cell's hold survives a scene's belt-and-braces clear: the ledger re-asserts what it holds.
registerPanelVpKeeper(() => {
  let gain = 0;
  let loss = 0;
  for (const h of vpShareState.held) {
    if (h.share.points > 0) {
      gain += h.share.points;
    } else {
      loss -= h.share.points;
    }
  }
  return {gain, loss};
});

// A CARD RESOURCE that lands on its card brings that card's points with it: a share claimed «on landing» ticks on the
// touchdown of the first gain token onto its card (the contact beat — a degraded landing included, never early).
onCardResourceLanded((spec) => {
  if (spec.direction === 'loss' || spec.targetCard === undefined) {
    return;
  }
  const card = spec.targetCard;
  for (const entry of [...vpShareState.held]) {
    if (entry.releaseOnLanding && !entry.flying && entry.share.source.kind === 'card' && entry.share.source.card === card) {
      dropHeld(entry);
    }
  }
});

/**
 * A SHARE ITS HOST KEEPS FOR THE PLAYER (`VpClaim.heldForPlayer` — the host's scene waits for a screen the player has
 * not opened: the sitting a receipt of the table plays in, a board kept covered): it keeps the cell's NUMBER, never the
 * feed. The feed is paced by what PLAYS, and nothing of such a share plays until the player goes there — the toasts of
 * the table stood frozen behind it for twelve seconds and came «anyway» (CI's autopilot, game 52: a receipt of the
 * table seeded while the sitting was only ahead of the seat, the player on the board).
 */
function shareParkedForPlayer(held: HeldVpShare): boolean {
  return !held.flying && claims.get(held.owner)?.heldForPlayer?.() !== undefined;
}

/** Do the held shares hold the FEED — is one of them a story that will play (never only kept for the player)? */
export function vpSharesHoldTheFeed(): boolean {
  return vpShareState.held.some((held) => !shareParkedForPlayer(held));
}

// A held share keeps the FEED only (never the foreground): the cell's story is a member, not a gate — and only while it
// is a story that will play (a share kept for the player keeps the cell alone).
registerAnimationHoldSupplier('vp-shares', vpSharesHoldTheFeed, {
  scope: 'notification-only',
  diagnose: () => vpShareState.held.map((h) => `${h.owner} · ${vpSourceKey(h.share.source)} ${h.share.points}${h.flying ? ' (flying)' : shareParkedForPlayer(h) ? ' (kept for the player)' : ''}`),
  expire: () => releaseAllVpShares('hold:vp-shares'),
});

// ── claims ──────────────────────────────────────────────────────────────────

/**
 * THE BOARD'S SHARES — what a tile scene may show: a city's cell, the greenery tiles' own points, and a card whose
 * row READS THE BOARD (`vpCardReadsBoard` — the server's mechanics: cities, oceans, adjacency, a per-tile penalty).
 * A card counting its resources or its tags is never a tile's doing.
 */
export const isBoardVpShare: VpShareMatch = (share, after) =>
  share.source.kind === 'city' || share.source.kind === 'greenery' ||
  (share.source.kind === 'card' && vpCardReadsBoard(after, share.source.card));

/** A host claims the shares `match` accepts (at its arm). Re-claiming an owner replaces its claim. */
export function claimVpShares(
  owner: string, match: VpShareMatch, rank = 0,
  opts: {releaseOnLanding?: boolean, onSeeded?: () => void, heldForPlayer?: () => string | undefined, waitsOn?: () => string | undefined} = {},
): void {
  claims.set(owner, {
    owner, rank, match, seq: ++claimSeq, releaseOnLanding: opts.releaseOnLanding === true,
    ...(opts.onSeeded !== undefined ? {onSeeded: opts.onSeeded} : {}),
    ...(opts.heldForPlayer !== undefined ? {heldForPlayer: opts.heldForPlayer} : {}),
    ...(opts.waitsOn !== undefined ? {waitsOn: opts.waitsOn} : {}),
  });
}

/** The stage a claim's shares are told on — the player's own cover and the game's own turn, in the host's words. */
function stageOf(claim: VpClaim): StoryStage | undefined {
  const {heldForPlayer, waitsOn} = claim;
  if (heldForPlayer === undefined) {
    return undefined;
  }
  return {
    coveredByPlayer: heldForPlayer,
    ...(waitsOn !== undefined ? {turn: () => {
      const on = waitsOn();
      return on === undefined ? {open: 'the host could fly it'} : {waits: on};
    }} : {}),
  };
}

/** The host's claim ends (its every ending) — what it already holds stays its own to fly or release. */
export function dropVpClaim(owner: string): void {
  claims.delete(owner);
}

/** Is a claim of `owner` standing? */
export function vpClaimStanding(owner: string): boolean {
  return claims.has(owner);
}

// ── the apply block ─────────────────────────────────────────────────────────

/**
 * Another writer holds `points` of `source` for this response (a card
 * resource's derived points — `railReward`, a city payout's — the share is
 * theirs already; the ledger nets it out, never holds it twice).
 */
export function noteVpHeldElsewhere(source: VpSource, points: number): void {
  if (points === 0) {
    return;
  }
  const key = vpSourceKey(source);
  blockNotes.set(key, (blockNotes.get(key) ?? 0) + points);
}

/** The claim a share belongs to (highest rank, then the latest), or undefined. */
function claimFor(share: VpShare, after: VictoryPointsBreakdown): VpClaim | undefined {
  let best: VpClaim | undefined;
  for (const claim of claims.values()) {
    if (!claim.match(share, after)) {
      continue;
    }
    if (best === undefined || claim.rank > best.rank || (claim.rank === best.rank && claim.seq > best.seq)) {
      best = claim;
    }
  }
  return best;
}

/** «card:X +2» — a share in the trace's words. */
function describe(share: VpShare): string {
  return `${vpSourceKey(share.source)} ${share.points > 0 ? '+' : ''}${share.points}`;
}

/**
 * SEED — the apply block's LAST seeder (same synchronous block as the view
 * apply, or the cell flushes the new total for a frame). Pure reads of the two
 * views; holds only what a standing claim will fly.
 */
export function seedVpShares(before: PlayerViewModel | undefined, after: PlayerViewModel | undefined): void {
  const notes = blockNotes;
  blockNotes = new Map();
  const was = before?.thisPlayer?.victoryPointsBreakdown;
  const now = after?.thisPlayer?.victoryPointsBreakdown;
  if (was === undefined || now === undefined || before?.id !== after?.id || before?.thisPlayer?.color !== after?.thisPlayer?.color) {
    return;
  }
  if (after?.game?.phase === Phase.END) {
    return; // the final scoring owns the number — its reveal is its own story
  }
  if (shouldMaskOwnPassiveVp(true)) {
    return; // the private score: nothing flies, nothing is named — the mask tells nothing
  }
  const trace = {held: [] as Array<string>, ticked: [] as Array<string>, netted: [] as Array<string>, mismatches: [] as Array<string>};
  const reasons: Array<VpReasonLine> = [];
  const reduced = consoleReducedMotionActive();
  // Equal totals can still hide a move (−3 here, +3 there): attributed, the cell shows it as two causes.
  const shares = vpAttribution(was, now).filter((s) => s.source.kind !== 'rating');
  if (shares.length === 0 && notes.size === 0) {
    return;
  }
  const seen = new Set<string>();
  const seededFor = new Set<VpClaim>();
  for (const share of shares) {
    const key = vpSourceKey(share.source);
    seen.add(key);
    // NET what another writer holds in this block — its own token will tick it.
    const noted = notes.get(key) ?? 0;
    let points = share.points;
    if (noted !== 0) {
      if (Math.sign(noted) !== Math.sign(points) || Math.abs(noted) > Math.abs(points)) {
        trace.mismatches.push(`${key}: held elsewhere ${noted}, the score moved ${points}`);
      }
      points -= noted;
      trace.netted.push(`${key} ${noted > 0 ? '+' : ''}${noted}`);
      if (points === 0 || Math.sign(points) !== Math.sign(share.points)) {
        continue;
      }
    }
    const residual: VpShare = {source: share.source, points};
    const claim = reduced ? undefined : claimFor(residual, now);
    if (claim === undefined) {
      // NO BODY on this screen for it: it ticks with the view — and says why.
      reasons.push({source: residual.source, points});
      trace.ticked.push(describe(residual));
      continue;
    }
    const spec = vpTransferSpec(points);
    beginPanelRewardHold([spec]);
    // THE PROMISE of its token — not for a share a resource's own token brings (that story is the resource's).
    const stage = stageOf(claim);
    const held: HeldVpShare = {
      id: ++heldSeq, owner: claim.owner, share: residual, spec, since: pageNow(), flying: false, releaseOnLanding: claim.releaseOnLanding,
    };
    if (!claim.releaseOnLanding) {
      const story = markRaw(VP_SHARE_STORY.open(stage !== undefined ? {stage} : {}));
      held.story = story;
      // (The end is HEARD, whoever said it — the game screen that left under it too: a share whose story is over has none to end.)
      story.scope.onEnd(() => {
        held.story = undefined;
      });
    }
    vpShareState.held.push(held);
    seededFor.add(claim);
    trace.held.push(`${claim.owner} · ${describe(residual)}`);
  }
  for (const [key, noted] of notes) {
    if (!seen.has(key)) {
      trace.mismatches.push(`${key}: held elsewhere ${noted}, the score did not move it`);
    }
  }
  if (reasons.length > 0) {
    nameCauses(reasons);
  }
  vpShareState.last = trace;
  if (trace.mismatches.length > 0) {
    // TWO LEDGERS OF ONE APPLY BLOCK DISAGREE: a writer held points the score's own breakdown did not move — every writer
    // verifies its hold against the same two views, so this cannot happen (FREEZE ZERO, stage 8, slice 1b — it was a line
    // behind a build flag).
    invariantBroken('score-cell:writer-disagrees', `the score's own change disagrees with a writer's hold — ${trace.mismatches.join('; ')}`);
  }
  armCeiling();
  // A host that asked to be told: after the seed's block (the view is applied by then), never inside it.
  for (const claim of seededFor) {
    if (claim.onSeeded !== undefined) {
      void Promise.resolve().then(claim.onSeeded);
    }
  }
}

/** Name causes beside the cell (one toast per batch, the panel reads it once by `seq`). */
function nameCauses(lines: ReadonlyArray<VpReasonLine>): void {
  if (lines.length === 0 || shouldMaskOwnPassiveVp(true)) {
    return;
  }
  vpShareState.reason = {seq: ++reasonSeq, lines: [...lines]};
}

// ── hosts: read / fly / release ─────────────────────────────────────────────

/** The shares `owner` holds (optionally narrowed), not yet in the air. */
export function vpSharesHeldBy(owner: string, filter?: (share: VpShare) => boolean): ReadonlyArray<HeldVpShare> {
  return vpShareState.held.filter((h) => h.owner === owner && !h.flying && (filter?.(h.share) ?? true));
}

/** Does `owner` hold anything still to fly? */
export function holdsVpShares(owner: string, filter?: (share: VpShare) => boolean): boolean {
  return vpSharesHeldBy(owner, filter).length > 0;
}

function dropHeld(entry: HeldVpShare): boolean {
  const index = vpShareState.held.indexOf(entry);
  if (index === -1) {
    return false;
  }
  vpShareState.held.splice(index, 1);
  releasePanelRewardHold(entry.spec);
  return true;
}

/** A held share goes with no token of its own: the story says why; one that has none leaves its word in the trail. */
function untold(entry: HeldVpShare, end: UntoldRelease): void {
  const subject = `${entry.owner}: ${describe(entry.share)}`;
  if (entry.story === undefined) {
    noteTransferTrail('score-cell:released', {reason: end.reason, what: `${subject} — ${end.what}`});
    return;
  }
  endReleased(entry.story, end, 'ticked', subject);
}

/**
 * RELEASE — the cell ticks now by what `owner` still holds (narrowed by
 * `filter`), and the release SAYS WHICH of two things it is (the type asks):
 *   `untold` — the host could not show its token: the story ends with that
 *     reason, and the causes stand beside the cell (a number never moves
 *     unexplained);
 *   `named: false` — the share's OWN resource token has just touched down (a
 *     card resource that brings the points with it): that touchdown IS the cause.
 */
export function releaseVpShares(
  owner: string, opts: {filter?: (share: VpShare) => boolean} & ({named: false, untold?: undefined} | {named?: undefined, untold: UntoldRelease}),
): number {
  const mine = vpShareState.held.filter((h) => h.owner === owner && !h.flying && (opts.filter?.(h.share) ?? true));
  const lines: Array<VpReasonLine> = [];
  for (const entry of mine) {
    if (dropHeld(entry)) {
      lines.push({source: entry.share.source, points: entry.share.points});
      if (opts.untold !== undefined) {
        untold(entry, opts.untold);
      } else {
        // (Another token's touchdown told it — the resource's: this ledger's word, no witness of its own.)
        entry.story?.told(ownersWord());
      }
    }
  }
  if (opts.untold !== undefined) {
    nameCauses(lines);
  }
  return mine.length;
}

/**
 * A NET releases EVERY share (the feed's hold came to its ceiling) — named beside the cell; the net's line is its own,
 * the stories end by it. A share mid-flight is the transfer's own business; the net releases it too.
 */
export function releaseAllVpShares(net: string): void {
  const lines: Array<VpReasonLine> = [];
  for (const entry of [...vpShareState.held]) {
    if (dropHeld(entry)) {
      lines.push({source: entry.share.source, points: entry.share.points});
      entry.story?.untoldBy('ceiling', 'ticked', net);
    }
  }
  nameCauses(lines);
}

/**
 * FLY — the host's scene has SHOWN the cause: each held share of `owner`
 * (narrowed by `filter`) is born on `originOf(share)` — a measured node of the
 * source (the printed VP badge, a tile's cell, a milestone's line), never a
 * synthetic point — and flies the shared transfer language to the VP cell's
 * ink; the cell ticks on the touchdown (a loss on its departure). A share with
 * no origin is released now and named. Resolves at the touchdowns.
 */
export async function flyVpShares(
  owner: string,
  originOf: (share: VpShare) => TransferEndLike | undefined,
  opts: {filter?: (share: VpShare) => boolean, fromBoard?: boolean, pace?: number, inSurface?: boolean} = {},
): Promise<'landed' | 'degraded' | 'none'> {
  // (Before anything is measured: the scene the interface has stepped aside for holds the camera too.)
  if (interfaceAside() && holdsVpShares(owner, opts.filter)) {
    await interfaceBack(`the points of ${owner}`);
  }
  const mine = vpSharesHeldBy(owner, opts.filter);
  if (mine.length === 0) {
    return 'none';
  }
  const flying: Array<HeldVpShare> = [];
  const origins: Array<TransferEndLike> = [];
  const orphans: Array<VpReasonLine> = [];
  for (const entry of mine) {
    const origin = originOf(entry.share);
    if (origin === undefined) {
      dropHeld(entry);
      orphans.push({source: entry.share.source, points: entry.share.points});
      untold(entry, {reason: 'no-source', what: 'the thing that earned it is not on screen to be born on'});
    } else {
      entry.flying = true;
      flying.push(entry);
      origins.push(origin);
    }
  }
  nameCauses(orphans);
  if (flying.length === 0) {
    return 'degraded';
  }
  let degraded = orphans.length > 0;
  const bySpec = new Map(flying.map((entry) => [entry.spec, entry]));
  // EACH TOKEN ENDS ITS OWN SHARE'S STORY, by the engine's word of its own flight.
  const units = new Map(flying.flatMap((entry) => {
    entry.story?.telling();
    return entry.story === undefined ? [] : [[entry.spec, waveUnits(entry.story, [entry.spec], `${owner}: ${describe(entry.share)}`)] as const];
  }));
  await runResourceTransfers({
    specs: flying.map((entry) => entry.spec),
    source: {},
    origins,
    arrival: 'auto',
    ...(opts.fromBoard === true ? {fromBoard: true} : {}),
    ...(opts.pace !== undefined ? {pace: opts.pace} : {}),
    ...(opts.inSurface === true ? {inSurface: true} : {}),
    onArrive: (spec) => {
      const entry = bySpec.get(spec);
      if (entry !== undefined && dropHeld(entry)) {
        vpShareState.flown = [...vpShareState.flown.slice(-15), `${owner} · ${describe(entry.share)}`];
      }
    },
    onDegrade: (spec, why, detail) => {
      degraded = true;
      units.get(spec)?.degraded(spec, why, detail);
    },
    onTouchdown: (spec, report, safetyFired) => units.get(spec)?.touchedDown(spec, report, safetyFired),
  });
  units.forEach((unit) => unit.close());
  // A token the stage lost is released by the run's own `onArrive`; belt-and-braces for anything left.
  for (const entry of flying) {
    dropHeld(entry);
  }
  return degraded ? 'degraded' : 'landed';
}

// ── the ceiling ─────────────────────────────────────────────────────────────

function armCeiling(): void {
  if (disarmCeiling !== undefined || vpShareState.held.length === 0 || typeof window === 'undefined') {
    return;
  }
  // GUARANTEED (the session's): the look always happens — at the ceiling, or when the game screen leaves — so the arm
  // is never left standing over a timer that was taken back (it re-arms itself while anything is still held).
  disarmCeiling = consoleSessionScope().guarantee(VP_SHARE_CEILING_MS, 'the VP shares\' ceiling — a share its host never flew', () => {
    disarmCeiling = undefined;
    const now = pageNow();
    const stale = vpShareState.held.filter((h) => !h.flying && now - h.since >= VP_SHARE_CEILING_MS);
    const owners = new Set(stale.map((h) => h.owner));
    for (const owner of owners) {
      releaseVpShares(owner, {
        filter: (share) => stale.some((h) => h.owner === owner && h.share === share),
        untold: {reason: 'ceiling', what: 'its host never flew it'},
      });
    }
    armCeiling();
  });
}

/** Test seam: forget every claim and hold (the panel's holds are the transfer module's own to reset). */
export function resetVpShareLedgerForTests(): void {
  claims.clear();
  for (const entry of [...vpShareState.held]) {
    if (dropHeld(entry)) {
      entry.story?.cut('left');
    }
  }
  vpShareState.held = [];
  vpShareState.reason = undefined;
  vpShareState.last = undefined;
  vpShareState.flown = [];
  blockNotes = new Map();
  if (disarmCeiling !== undefined) {
    disarmCeiling();
    disarmCeiling = undefined;
  }
}
