/**
 * P26 — Milestones / Awards console-native screen: the PURE view-model.
 *
 * The premium `ConsoleMaScreen` renders DATA built here; the shell supplies
 * the live server models (`game.milestones` / `game.awards`), the option
 * availability set (the waitingFor tree IS the source of truth for "can act
 * right now") and the viewer context. Keeping the derivation pure makes the
 * whole state matrix (ready / short / blocked / taken / slots-exhausted /
 * award leadership) unit-testable without a DOM.
 *
 * DESIGN CONTRACT (the "no unavailability spam" rule): an item NEVER carries
 * a generic "Unavailable right now" line. Availability reads from the
 * progress metric + card state + CTA; `blocker` names a CONCRETE reason
 * (turn / money / mid-action / slots) and is surfaced ONLY in the focused
 * context strip. A milestone merely short of its threshold has NO blocker —
 * the "+N to the threshold" gap context explains it.
 */
import {Color} from '@/common/Color';
import {awardLeaders} from '@/common/models/awardDisplay';
import {offTurnReason} from '@/client/console/offTurnReason';

export type ConsoleMaKind = 'milestones' | 'awards';

export type ConsoleMaScore = {color: Color, score: number, claimable?: boolean};

/** One score tier of an award race — every player tied at this score. */
export type MaRaceTier = {colors: ReadonlyArray<Color>, score: number};

/** Distinct score tiers, highest first, zeros dropped; colours keep input
 *  order. The ONE grouping shared by the workspace race cassette and the
 *  strategy-rail HUD (consoleMaHudModel imports it — never a second copy). */
export function maScoreGroups(scores: ReadonlyArray<{color: Color, score: number}>): Array<MaRaceTier> {
  const byScore = new Map<number, Array<Color>>();
  for (const s of scores) {
    if (s.score <= 0) {
      continue;
    }
    const bucket = byScore.get(s.score);
    if (bucket === undefined) {
      byScore.set(s.score, [s.color]);
    } else {
      bucket.push(s.color);
    }
  }
  return [...byScore.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([score, colors]) => ({score, colors}));
}

/** The viewer's COMPETITIVE POSITION in an award race — the award tile's
 *  whole point, stated as one tone (colour alone may never carry it). */
export type MaRaceTone = 'lead' | 'tie' | 'behind' | 'empty';

/** The common shape of ClaimedMilestoneModel / FundedAwardModel. */
export type ConsoleMaSource = {
  name: string,
  playerName: string | undefined,
  color: Color | undefined,
  scores: ReadonlyArray<ConsoleMaScore>,
  threshold?: number,
  description?: string,
};

export type ConsoleMaItem = {
  key: string,
  /** The milestone/award name — the i18n key AND the art-slug source. */
  name: string,
  kind: 'milestone' | 'award',
  /** Rule text (server per-game override first, manifest fallback). */
  description: string,
  scores: ReadonlyArray<ConsoleMaScore>,
  threshold?: number,
  myColor: Color,
  myScore: number,
  /** Milestone: the requirement is met (the SERVER claimable flag). */
  myReady: boolean,
  /** Award: the viewer currently (co-)leads the race. */
  myLead: boolean,
  leaderScore: number,
  /** Awards only: the top score tier (ties → every co-leader). */
  leader?: MaRaceTier,
  /** Awards only: the next distinct non-zero tier below the leaders. */
  second?: MaRaceTier,
  /** Awards only: `second` is a REAL ranked 2nd place — it would score the
   *  2nd-place VP at game end (single leader AND >2 players; mirrors
   *  `giveAwards`). A `false` second is a plain chaser, never a silver step. */
  secondRanked: boolean,
  /** Awards only: the viewer's position in the race ('empty' elsewhere). */
  raceTone: MaRaceTone,
  /** Claim/fund price — absent once taken or when the slot race is closed. */
  cost?: number,
  /** The action is offered RIGHT NOW (present in the waitingFor tree). */
  available: boolean,
  /** i18n key naming the CONCRETE blocker ('' → the progress explains it). */
  blocker: string,
  takenBy?: {color: Color, name: string},
  /** All MAX slots went to OTHER entries — this race is closed for good. */
  slotsExhausted: boolean,
};

export type ConsoleMaBuildOptions = {
  myColor: Color,
  myTurn: boolean,
  /** A decision the player MINIMIZED is still owed ('' = nothing owed). It
   *  outranks every per-item blocker: none of these can be started until the
   *  set-aside prompt is finished, whatever the money / threshold say. */
  blockedReason?: string,
  /** The server is waiting on the viewer at all — their turn even when the free
   *  action menu is withheld by a mandatory sub-decision. Splits «завершите
   *  действие» from «не ваш ход». */
  awaitingInput: boolean,
  /** The viewer has passed this generation — the off-turn reason says so (`offTurnReason`). */
  passed?: boolean,
  myMegacredits: number,
  /** Names offered by the live claim/fund OrOptions (server-filtered). */
  availableNow: ReadonlySet<string>,
  /** Manifest rule text lookup ('' degrades gracefully). */
  describe: (name: string) => string,
  /** MAX claimable/fundable slots (3). */
  maxSlots: number,
  /** The next claim/fund price (milestones: 8; awards: 8/14/20). */
  nextCost: number,
  /** Resolve a claimant colour to its DISPLAY label (a MarsBot reads «Бот», not
   *  the raw «MarsBot»). Optional — falls back to the raw model name. */
  resolveName?: (color: Color) => string,
};

export function buildConsoleMaItems(
  kind: ConsoleMaKind,
  models: ReadonlyArray<ConsoleMaSource>,
  opts: ConsoleMaBuildOptions,
): Array<ConsoleMaItem> {
  const isTaken = (m: ConsoleMaSource) => m.playerName !== undefined && m.playerName !== '';
  const takenCount = models.filter(isTaken).length;
  const itemKind = kind === 'milestones' ? 'milestone' as const : 'award' as const;

  return models.map((m) => {
    const taken = isTaken(m);
    const slotsExhausted = !taken && takenCount >= opts.maxSlots;
    const mine = m.scores.find((s) => s.color === opts.myColor);
    const myScore = mine?.score ?? 0;
    const leaderScore = m.scores.reduce((max, s) => Math.max(max, s.score), 0);
    // SERVER-authoritative (`milestone.canClaim`), with the printed threshold as
    // a fallback ONLY when the server sent no flag. Re-deriving it client-side
    // with `||` let a met-on-paper threshold override a server "no" — and the
    // blocker ladder below then skipped the honest "threshold not reached" and
    // blamed money or the turn instead. Milestones whose rule isn't
    // score ≥ threshold (Terraformer's Turmoil variant) are exactly the ones
    // that disagreed.
    const myReady = itemKind === 'milestone' &&
      (mine?.claimable ?? (m.threshold !== undefined && myScore >= m.threshold));
    const myLead = itemKind === 'award' && awardLeaders(m.scores).some((l) => l.color === opts.myColor);
    const available = !taken && opts.availableNow.has(m.name);

    // The award RACE — the same tier grammar the strategy rail exhibits
    // (crown over the top cluster, one silver-ranked second). The race runs
    // to game END, so it is computed regardless of `taken` (funder ≠ scorer).
    let leader: MaRaceTier | undefined;
    let second: MaRaceTier | undefined;
    let secondRanked = false;
    let raceTone: MaRaceTone = 'empty';
    if (itemKind === 'award') {
      const groups = maScoreGroups(m.scores);
      const leaders = awardLeaders(m.scores);
      leader = leaders.length > 0 ?
        {colors: leaders.map((l) => l.color), score: leaders[0].score} : undefined;
      second = groups.length > 1 ? groups[1] : undefined;
      // The rules' own 2nd-place gate (giveAwards): single leader AND >2
      // players. `m.scores` carries every seat, so its length IS the player
      // count for this award.
      secondRanked = second !== undefined && leaders.length === 1 && m.scores.length > 2;
      if (leader !== undefined) {
        const amongLeaders = leader.colors.includes(opts.myColor);
        raceTone = amongLeaders ? (leader.colors.length > 1 ? 'tie' : 'lead') : 'behind';
      }
    }

    let blocker = '';
    if (!taken && !available) {
      if (opts.blockedReason !== undefined && opts.blockedReason !== '') {
        blocker = opts.blockedReason;
      } else if (slotsExhausted) {
        blocker = 'All slots are taken';
      } else if (itemKind === 'milestone' && !myReady) {
        blocker = ''; // the progress metric / gap context explains it
      } else if (!opts.myTurn) {
        blocker = offTurnReason(opts.awaitingInput, opts.passed === true);
      } else if (opts.myMegacredits < opts.nextCost) {
        blocker = 'Not enough M€';
      } else {
        // The action menu IS live, so «сначала завершите текущее действие» — the
        // old tail here — was flatly false: it sent the player looking for an
        // action they were not in. We don't know the residual cause, so say only
        // what is true, and name the subject rather than "unavailable".
        blocker = itemKind === 'milestone' ?
          'This milestone cannot be claimed right now' :
          'This award cannot be funded right now';
      }
    }

    // The server's per-game text wins (Terraformer varies under Turmoil);
    // an absent OR empty payload falls back to the static manifest.
    const description = m.description !== undefined && m.description !== '' ?
      m.description : opts.describe(m.name);

    return {
      key: m.name,
      name: m.name,
      kind: itemKind,
      description,
      scores: m.scores,
      threshold: m.threshold,
      myColor: opts.myColor,
      myScore,
      myReady,
      myLead,
      leaderScore,
      leader,
      second,
      secondRanked,
      raceTone,
      cost: taken || slotsExhausted ? undefined : opts.nextCost,
      available,
      blocker,
      takenBy: taken && m.color !== undefined ?
        {color: m.color, name: (opts.resolveName?.(m.color) || m.playerName) ?? ''} : undefined,
      slotsExhausted,
    };
  });
}

/** The focused-item context strip (ONE line, never per-card spam). */
export type ConsoleMaFocusContext =
  | {tone: 'owner', kind: 'milestone' | 'award', color: Color, name: string}
  | {tone: 'ready', key: string}
  | {tone: 'gap', gap: number}
  | {tone: 'blocked', key: string}
  | {tone: 'none'};

export function consoleMaFocusContext(item: ConsoleMaItem | undefined): ConsoleMaFocusContext {
  if (item === undefined) {
    return {tone: 'none'};
  }
  if (item.takenBy !== undefined) {
    return {tone: 'owner', kind: item.kind, color: item.takenBy.color, name: item.takenBy.name};
  }
  if (item.available) {
    return {tone: 'ready', key: item.kind === 'milestone' ? 'Threshold reached — claim now' : 'Ready to fund now'};
  }
  if (item.blocker !== '') {
    return {tone: 'blocked', key: item.blocker};
  }
  if (item.kind === 'milestone' && !item.myReady && item.threshold !== undefined && item.scores.length > 0) {
    return {tone: 'gap', gap: Math.max(0, item.threshold - item.myScore)};
  }
  return {tone: 'none'};
}

/** The honest notice for an A-press on a non-available item. */
export function consoleMaPressNotice(item: ConsoleMaItem): string {
  if (item.takenBy !== undefined) {
    return item.kind === 'milestone' ? 'Already claimed' : 'Already funded';
  }
  if (item.blocker !== '') {
    return item.blocker;
  }
  return 'Threshold not reached yet';
}

/**
 * D-pad navigation over a row-major CSS grid (2 columns). Every card is
 * focusable (taken/blocked items still show their context); an odd list's
 * last tile stands alone in its row (its neighbour's cell empty — FB′), so a
 * down-step from the empty side lands on it instead of stopping dead.
 */
export function stepGrid(index: number, dir: 'up' | 'down' | 'left' | 'right', count: number, cols: number): number {
  if (count <= 0) {
    return 0;
  }
  const i = Math.min(Math.max(index, 0), count - 1);
  switch (dir) {
  case 'right':
    return i % cols < cols - 1 && i + 1 < count ? i + 1 : i;
  case 'left':
    return i % cols > 0 ? i - 1 : i;
  case 'down':
    if (i + cols < count) {
      return i + cols;
    }
    // step into the (possibly spanning) last row when we are not in it
    return Math.floor(i / cols) < Math.floor((count - 1) / cols) ? count - 1 : i;
  case 'up':
    return i - cols >= 0 ? i - cols : i;
  default:
    return i;
  }
}

/**
 * One seat on a row's FIELD (the MA workspace's own-screen rework, 2026-11-03 — ledger FB′): the table read across the
 * row, beside the viewer's own plate. `fill` is the hairline gauge (0…1): a milestone's progress to its threshold, an
 * award's share of the leader's score; `mark` is the one material sign a seat can wear — the leader's crown (an award)
 * or «reached» (a rival who meets the milestone — the SERVER's `claimable`, never a recount).
 */
/**
 * A milestone's meter, in whole per cent of its threshold. NEVER below zero: M€ production can stand at −2, and a
 * negative width is an invalid declaration — the bar fell back to its full length, «reached» beside «−2/12».
 */
export function maMeterPct(score: number, threshold: number | undefined): number {
  return threshold !== undefined && threshold > 0 ? Math.max(0, Math.min(100, Math.round((score / threshold) * 100))) : 0;
}

export type MaFieldLane = {color: Color, score: number, me: boolean, fill: number, mark: 'crown' | 'reached' | 'none'};

/**
 * The row's field — PURE. A MILESTONE shows the RIVALS (the viewer is the row's plate) while its race is open; a
 * claimed / closed one shows nobody (the race is over — the seal says who). An AWARD shows EVERY seat, the viewer
 * included (an award is scored at the end — the race stays live after the funding), ranked, the leaders crowned.
 * Highest first; equal scores keep the server's seat order.
 */
export function maFieldLanes(item: ConsoleMaItem): Array<MaFieldLane> {
  const ranked = <T extends {score: number}>(lanes: Array<T>) =>
    lanes.map((l, i) => ({l, i})).sort((a, b) => b.l.score - a.l.score || a.i - b.i).map((e) => e.l);
  if (item.kind === 'milestone') {
    if (item.takenBy !== undefined || item.slotsExhausted) {
      return [];
    }
    const t = item.threshold;
    return ranked(item.scores.filter((s) => s.color !== item.myColor).map((s) => ({
      color: s.color,
      score: s.score,
      me: false,
      fill: t !== undefined && t > 0 ? Math.min(1, Math.max(0, s.score / t)) : (s.claimable === true ? 1 : 0),
      mark: s.claimable === true ? 'reached' as const : 'none' as const,
    })));
  }
  const top = item.leaderScore;
  const crowned = new Set(awardLeaders(item.scores).map((l) => l.color));
  return ranked(item.scores.map((s) => ({
    color: s.color,
    score: s.score,
    me: s.color === item.myColor,
    fill: top > 0 ? Math.min(1, Math.max(0, s.score / top)) : 0,
    mark: crowned.has(s.color) ? 'crown' as const : 'none' as const,
  })));
}

/** How far the viewer trails the award's leader (0 when leading / tied / no race) — the plate's «ОТСТАЁТЕ НА N». */
export function maAwardGap(item: ConsoleMaItem): number {
  return item.kind === 'award' && item.raceTone === 'behind' ? Math.max(0, item.leaderScore - item.myScore) : 0;
}
