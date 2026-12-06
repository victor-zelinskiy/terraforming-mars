/**
 * THE PURE HALF OF THE MOTION-CONTINUITY WITNESS — no Playwright here, so the server runner pins it
 * (`tests/console/motionContinuityJudge.spec.ts`). The page half is `motionContinuity.ts`: it follows EVERYTHING the product moves
 * (an element whose inline geometry it writes, the target of a running CSS transition / animation) and records its
 * pose per painted frame, the moment a mover is CUT while painted and what stood in its place, and every layout shift
 * the browser reports. What those records MEAN — «a jump», «a handoff that misses», «a landed object that moves» — is
 * decided here, once.
 *
 * THE CLASS, NOT THE CASE. A flight that ends by snapping onto its place, a proxy that hands over to a real element a
 * few pixels away, a card that settles after it landed: each was found by eye in one scene and pinned by a probe of
 * that scene (`console-played-landing-probe`). The witness asks the same three questions of every mover of every
 * scene, by geometry alone — it knows no selector of the product.
 *
 * THE RULE IS ABOUT THE PRODUCT, NEVER THE MACHINE:
 *   · a HANDOFF compares the mover's last WRITTEN pose (where the product itself says the flight ends) with the box of
 *     what took its place — two rests, the same on any frame rate;
 *   · a SETTLE compares a receiver's box at the handoff with its boxes after it — rests again;
 *   · a JUMP is a step of ONE frame judged against its own neighbours by VELOCITY on the frame's clock, and only
 *     between frames at most `denseFrameMs` apart — a starved frame is «not measured» and said so, never a verdict;
 *   · EATEN is the one thing a starved frame DOES say: a mover that STOOD and is found far from its place at the end
 *     of a starved frame — the frame before it calm — by a step that is two fifths or more of all it then travels
 *     (or three times the step that follows, or its only step). A smooth motion
 *     sampled on a long frame cannot look like that — its mover was moving before the frame; a motion BORN ON its
 *     birth frame cannot either — its first step comes one frame after a frame it stood through. So the motion was
 *     built before the task that starved the frame and its beginning was never painted («born, then flown»), or the
 *     frame right after its birth was starved (the frame's cost): both are a start nobody saw;
 *   · a SHIFT is the same step made by an object that had NO motion of its own — it was seen standing, and is found
 *     elsewhere one frame later (layout moved it: a neighbour came, left or changed size);
 *   · a VANISH is a mover removed at a STANDING opacity in dense frames — one that was fading left by its own motion,
 *     one cut on a starved frame is «not measured»;
 *   · FOUGHT is a property a script wrote on an element frame after frame while the element's STYLESHEET transitions
 *     that very property: every write restarts the transition, what is painted lags the script by about its length,
 *     and whatever the script does at its end cuts the element mid-way. Counted in WRITES (one a frame on any
 *     renderer) and in the transition's own length — no frame rate is in it.
 *
 * ⚠ A STEP IS READ ONLY BETWEEN TWO POSES THE WITNESS LOOKED BETWEEN. A mover that stops is kept under a cheap watch
 * (its box, once per frame); when it moves again the page first says where it STOOD the frame before (`p`), so the
 * step is one frame's. Where the watch ended — the object was hidden at rest, or the cap let it go (`q`) — its next
 * pose starts a new stretch and NO step is read across. (Before this, a mover let go after it stood was compared with
 * the pose it had when it was last followed: cards displaced by a re-fit of their page at one frame were each named
 * «a jump in one frame» at the LATER frame they were next touched.)
 */

/** A pose as the page writes it: `[id, x, y, w, h, opacity, painted]`. */
export type MotionPoseTuple = [number, number, number, number, number, number, 0 | 1];

/** A mover CUT while painted (hidden or removed in one frame), and what stood in its place at that moment. */
export type MotionHandoff = {
  /** The mover. */
  of: number,
  /** What took its place (0 — nothing matched). */
  to: number,
  /** The mover's last written box `[x, y, w, h]` and its last painted opacity. */
  from: [number, number, number, number],
  o: number,
  /** The receiver's box (absent with `to` 0) and how much of the two boxes overlap (intersection over union). */
  at?: [number, number, number, number],
  iou?: number,
  /** How the mover left: hidden in place, or removed from the document. */
  by: 'hidden' | 'removed',
};

/** One layout shift the browser reported (Layout Instability): its score and the boxes that moved. */
export type MotionShift = {
  ft: number,
  value: number,
  /** The browser saw a discrete input within 500 ms before it. */
  input: boolean,
  /** `o` — how much of the source could be seen as the entry was delivered (its effective opacity, 0 when not
   *  visible); absent in a record taken before the reader said it. */
  sources: Array<{sig: string, from: [number, number, number, number], to: [number, number, number, number], o?: number}>,
};

/** One call of the page's reader — what CHANGED since the call before it. */
export type MotionObservation = {
  /** The frame window (the page's own frame count) and that frame's time (ms, the frame clock). */
  f: number,
  ft: number,
  /** The time of the frame BEFORE this one (the same clock) — said with every observation, so that the length of the
   *  frame a step was made in is known even where the frame before it left no observation of its own (a mover that
   *  stood unrecorded, then moved at the end of a starved frame). Absent in a record older than the question. */
  pt?: number,
  /** …and of the frame before THAT one: whether the frame before a step's own was calm. */
  qt?: number,
  /** Poses that changed. */
  m?: Array<MotionPoseTuple>,
  /** Movers first seen: `[id, signature, label]`. */
  n?: Array<[number, string, string]>,
  /** Movers that left the document. */
  g?: Array<number>,
  /**
   * Movers that STOOD, said the moment they move again: `[id, f, ft, x, y, w, h, opacity, own]` — the box the mover
   * was last SEEN standing in, and the frame of that look (always a frame before the pose that follows). `own` 1 — it
   * moves by a motion of its own (the product wrote its geometry, a transition runs on it); 0 — nothing of its own
   * moved it and its box is another (it was DISPLACED).
   */
  p?: Array<[number, number, number, number, number, number, number, number, 0 | 1]>,
  /** Movers the witness STOPPED LOOKING at while they stood (hidden at rest, or past the cap): no step is read across. */
  q?: Array<number>,
  h?: Array<MotionHandoff>,
  s?: Array<MotionShift>,
  /** Marks the spec dropped (a phase's name). */
  k?: Array<string>,
  /** Movers NOT followed because the cap was reached (said, never silent). */
  d?: number,
  /**
   * FOUGHT runs that ended: `[id, property, the transition's length (ms), frames in a row]` — a script wrote the
   * property inline on consecutive frames while the element's stylesheet transitioned that very property.
   */
  x?: Array<[number, string, number, number]>,
  /** The viewport `[w, h]` — in the first observation of a document. */
  vp?: [number, number],
};

export type MotionPose = {
  f: number, ft: number, x: number, y: number, w: number, h: number, o: number, painted: boolean,
  /** The mover was SEEN STANDING here at this frame, and the next pose is its move: its own (`moved`) or not (`displaced`). */
  stood?: 'moved' | 'displaced',
  /** The witness did not look between the pose before this one and this one — a stretch starts here. */
  start?: true,
};
export type MotionTrack = {
  /** `<doc>:<id>` — unique across the documents of a recording. */
  key: string,
  sig: string,
  label: string,
  /** One pose per frame window — the LAST the frame was left with (what a frame can paint). */
  poses: Array<MotionPose>,
  goneAt?: number,
};
export type MotionRecord = {
  tracks: Array<MotionTrack>,
  /** `t` — the page's wall clock (ms since the epoch) of the sample that carried the cut: lines it up with a film's frames. */
  handoffs: Array<{of: string, to: string | undefined, f: number, ft: number, t: number, from: Box, o: number, at?: Box, iou?: number, by: 'hidden' | 'removed'}>,
  shifts: Array<MotionShift & {f: number}>,
  marks: Array<{name: string, f: number, ft: number, doc: string}>,
  /** FOUGHT runs: the mover, the property, the stylesheet's transition (ms), the frames written in a row; `f` — where the run was said (it had ended). */
  fights: Array<{of: string, prop: string, ms: number, n: number, f: number, ft: number}>,
  dropped: number,
  viewport: {w: number, h: number} | undefined,
  /** Every frame an observation came from, per document: `[frame, its time]` in order — the frame clock between poses. */
  frames: Record<string, Array<[number, number]>>,
};
export type Box = {x: number, y: number, w: number, h: number};

type Sample = {t: number, v: MotionObservation | null, doc: string};

const box = (b: [number, number, number, number]): Box => ({x: b[0], y: b[1], w: b[2], h: b[3]});

/** Fold a recording into tracks. Several samples of one frame window collapse to the last — a state between two
 *  writes of one frame is never painted. */
export function foldMotion(samples: ReadonlyArray<Sample>): MotionRecord {
  const tracks = new Map<string, MotionTrack>();
  /** Tracks whose watch ended: the next pose of each starts a new stretch. */
  const unwatched = new Set<string>();
  const record: MotionRecord = {tracks: [], handoffs: [], shifts: [], marks: [], fights: [], dropped: 0, viewport: undefined, frames: {}};
  const track = (doc: string, id: number): MotionTrack => {
    const key = `${doc}:${id}`;
    let t = tracks.get(key);
    if (t === undefined) {
      t = {key, sig: '?', label: '', poses: []};
      tracks.set(key, t);
      record.tracks.push(t);
    }
    return t;
  };
  for (const s of samples) {
    const v = s.v;
    if (v === null) {
      continue;
    }
    if (v.vp !== undefined) {
      record.viewport = {w: v.vp[0], h: v.vp[1]};
    }
    const frames = (record.frames[s.doc] ??= []);
    // (The two frames before this one may have left no observation: this one says when they were.)
    if (v.qt !== undefined && v.f > 2 && (frames.length === 0 || frames[frames.length - 1][0] < v.f - 2)) {
      frames.push([v.f - 2, v.qt]);
    }
    if (v.pt !== undefined && v.f > 1 && (frames.length === 0 || frames[frames.length - 1][0] < v.f - 1)) {
      frames.push([v.f - 1, v.pt]);
    }
    if (frames.length === 0 || frames[frames.length - 1][0] < v.f) {
      frames.push([v.f, v.ft]);
    }
    record.dropped += v.d ?? 0;
    for (const [id, prop, ms, n] of v.x ?? []) {
      record.fights.push({of: track(s.doc, id).key, prop, ms, n, f: v.f, ft: v.ft});
    }
    for (const [id, sig, label] of v.n ?? []) {
      const t = track(s.doc, id);
      t.sig = sig;
      t.label = label;
    }
    // (`q` and `p` speak of what was BEFORE this observation's poses — they are read first.)
    for (const id of v.q ?? []) {
      unwatched.add(track(s.doc, id).key);
    }
    for (const [id, f, ft, x, y, w, h, o, own] of v.p ?? []) {
      const t = track(s.doc, id);
      const last = t.poses[t.poses.length - 1];
      const stood = own === 1 ? 'moved' : 'displaced';
      if (last !== undefined && last.f >= f) {
        last.stood = stood;
        continue;
      }
      const pose: MotionPose = {f, ft, x, y, w, h, o, painted: true, stood};
      if (unwatched.delete(t.key)) {
        pose.start = true;
      }
      t.poses.push(pose);
    }
    for (const [id, x, y, w, h, o, painted] of v.m ?? []) {
      const t = track(s.doc, id);
      const pose: MotionPose = {f: v.f, ft: v.ft, x, y, w, h, o, painted: painted === 1};
      const last = t.poses[t.poses.length - 1];
      if (last !== undefined && last.f === v.f) {
        // (one frame window, several samples: the stretch mark of the first stays with the frame)
        if (last.start === true) {
          pose.start = true;
        }
        t.poses[t.poses.length - 1] = pose;
      } else {
        if (unwatched.delete(t.key)) {
          pose.start = true;
        }
        t.poses.push(pose);
      }
    }
    for (const id of v.g ?? []) {
      track(s.doc, id).goneAt = v.f;
    }
    for (const h of v.h ?? []) {
      record.handoffs.push({
        of: `${s.doc}:${h.of}`, to: h.to === 0 ? undefined : `${s.doc}:${h.to}`, f: v.f, ft: v.ft, t: s.t,
        from: box(h.from), o: h.o, at: h.at === undefined ? undefined : box(h.at), iou: h.iou, by: h.by,
      });
    }
    for (const shift of v.s ?? []) {
      record.shifts.push({...shift, f: v.f});
    }
    for (const name of v.k ?? []) {
      record.marks.push({name, f: v.f, ft: v.ft, doc: s.doc});
    }
  }
  return record;
}

export type MotionRule = {
  /** Proxy → real: the largest difference of any edge the handoff may show (px). */
  handoffTolPx: number,
  /** A receiver may move at most this far after it took over (px)… */
  settleTolPx: number,
  /** …within this many frames of the handoff… */
  settleFrames: number,
  /** …and stays within this share of its own shorter side: farther is a DEPARTURE (a flight born on the place), not a settle. */
  settleReach: number,
  /** A one-frame step is a jump only from this size (px)… */
  jumpMinPx: number,
  /** …and only when it is this many times FASTER than the faster of its two neighbours. */
  jumpRatio: number,
  /** A step is judged only between frames at most this far apart (ms); a longer frame is «not measured». */
  denseFrameMs: number,
  /** A pose counts as SEEN from this opacity (a pose under it is a move nobody watched). */
  seenOpacity: number,
  /** A mover cut with nothing in its place is named only from this size (px, the shorter side)… */
  vanishMinPx: number,
  /** …and this opacity (a mover that faded out left by its own motion). */
  vanishOpacity: number,
};

/**
 * THE RULE, per viewport — written before the first run, and calibrated twice after it (said below). A step the eye catches grows with the
 * raster: 2 px of a 1920-wide frame is 4 px of a 3840-wide one. A jump must be twice a handoff's tolerance — it is
 * judged against moving neighbours, where a rounding step is not a defect.
 *
 * TWO CALIBRATIONS, SAID: the first run on the product (2026-12-03, the start's landings at TV 4K) read every proxy born
 * over its source as «a landed object that moved 600 px» — the source's receiver IS the proxy, and it flies. `settleReach`
 * was added there (a settle is a nudge near the place; a departure is a flight). And a smooth CSS ease read on a page
 * that alternated 16 ms and 33 ms frames was named a 19 px jump by SPEED alone (1.2 px/ms between 0.4 and 0.2) while
 * its steps were 12.8 · 19.3 · 7.1 px — the jump law now asks for a step that is also `jumpRatio` times LONGER than both
 * neighbours (it can only name less). The handoff law stands as written before that run.
 *
 * ⚠ That cadence was the WITNESS'S OWN ERROR, found after the run: its frame stamp lagged the per-frame read
 * by one frame, so the step of a long frame was divided by the short frame before it (`motionContinuity.ts` § THE FRAME
 * STAMP — fixed since). The law is kept on its own ground, not on that reading: a JUMP is a step both LONGER and FASTER
 * than its neighbours — one that is only longer is a long FRAME (the frame budget's class, not a choreography's), one
 * that is only faster is a clock's noise the eye never sees.
 */
export function motionRuleFor(viewportW: number): MotionRule {
  const unit = Math.max(2, viewportW / 960);
  return {
    handoffTolPx: unit, settleTolPx: unit, settleFrames: 24, settleReach: 0.5,
    jumpMinPx: unit * 2, jumpRatio: 3, denseFrameMs: 50, seenOpacity: 0.3,
    vanishMinPx: 48, vanishOpacity: 0.5,
  };
}

export type MotionFindingKind = 'jump' | 'kick' | 'eaten' | 'shift' | 'handoff' | 'settle' | 'vanish' | 'displaced' | 'fought';
export type MotionFinding = {
  /** `motion/<kind>/<signature>` — the class a report counts by. */
  cls: string,
  kind: MotionFindingKind,
  track: string,
  sig: string,
  label: string,
  f: number,
  ft: number,
  /** The size of the defect (px; of a `fought` — the length of the stylesheet's transition, ms). */
  px: number,
  detail: string,
  /**
   * A jump that is the FIRST step the witness saw of its mover — from the first pose it was painted in. For a flying
   * copy that is the pose it was BORN in, and such a jump has its own class of cause: a motion built in the task that
   * made the copy is already that task long at its first frame («born, then flown»,
   * `src/client/console/cardFlight/birthFrame.ts`). Said so that a census lists the directors that still pop. (For
   * an object that had stood long before, it only says the witness had not seen it move.)
   */
  first?: true,
};
export type MotionVerdict = {
  findings: Array<MotionFinding>,
  /** Steps big enough to be a jump that stood on a starved frame — NOT judged (said, never a pass). */
  unmeasured: number,
  /** Steps judged. */
  judged: number,
};

/** How far the farthest EDGE moved between two boxes — one measure for a move and a resize. */
export function edgeStep(a: Box, b: Box): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.x + a.w - b.x - b.w), Math.abs(a.y + a.h - b.y - b.h));
}

/** A mover whose opacity fell by this much between its last two painted poses was FADING when it was cut. */
const VANISH_FADE_STEP = 0.1;
/**
 * FOUGHT — a script's tween on a property the stylesheet transitions. A SINGLE write is the stylesheet's own use (one
 * write, then the transition plays): a fight is the property written on at least this many frames in a row…
 */
const FOUGHT_FRAMES = 3;
/** …under a transition at least this long (ms, as the browser reports it — the page's motion setting is in it). */
const FOUGHT_MIN_MS = 50;

const fmtBox = (b: Box) => `${b.x},${b.y} ${b.w}×${b.h}`;
const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * EATEN — a rest that ends at the end of a starved frame (see the file's head): the step is at least this many
 * jump-sizes (a nudge under a long frame is nobody's lost motion)…
 */
const EATEN_MIN = 3;
/** …and at least this share of all it travels to its next rest (or three times the step after it, or its only step). */
const EATEN_SHARE = 0.4;

/** (`dt` — the step's time as the jump law reads it: the gap's MEAN where the mover stood unrecorded; `own` — the
 *  length of the ONE frame the step was made in.) */
type Step = {i: number, d: number, dt: number, own: number, v: number, seen: boolean, rested: boolean, displaced: boolean};

function stepsOf(t: MotionTrack, rule: MotionRule, record?: MotionRecord): Array<Step> {
  const out: Array<Step> = [];
  for (let i = 1; i < t.poses.length; i++) {
    const a = t.poses[i - 1];
    const b = t.poses[i];
    if (b.start === true) {
      // THE WITNESS DID NOT LOOK between the two: where the mover went meanwhile, and in how many frames, is not known.
      continue;
    }
    const gap = Math.max(1, b.f - a.f);
    // A pose is recorded when it CHANGES: a mover that stood for N frames and then moved made its step in ONE frame —
    // the frame time is the gap's mean, and the neighbour before it is rest. (Watched all the while: a mover that
    // stops stays under the page's watch, and says where it stood the frame before it moves again.)
    const dt = Math.max(0.001, (b.ft - a.ft) / gap);
    const d = edgeStep(a, b);
    // THE FRAME THE STEP WAS MADE IN. Where the mover stood unrecorded (`gap > 1`) the mean above hides it: a body
    // that stood twelve frames and moved at the end of a 173 ms one read «in one frame (18 ms)».
    const own = gap > 1 && record !== undefined ? (frameMsBefore(record, t.key, b.f, b.ft) || dt) : dt;
    out.push({
      i, d, dt, own, v: d / dt, seen: a.painted && b.painted && a.o >= rule.seenOpacity && b.o >= rule.seenOpacity,
      rested: gap > 1 || a.stood !== undefined, displaced: a.stood === 'displaced',
    });
  }
  return out;
}

/** How long the frame `f` of a mover's document came after the frame before it (ms; the mean when the frames between
 *  left no observation; 0 when the record holds no earlier frame). */
function frameMsBefore(record: MotionRecord, key: string, f: number, ft: number): number {
  const frames = record.frames[key.slice(0, key.lastIndexOf(':'))] ?? [];
  let before: [number, number] | undefined;
  for (const frame of frames) {
    if (frame[0] >= f) {
      break;
    }
    before = frame;
  }
  return before === undefined ? 0 : (ft - before[1]) / Math.max(1, f - before[0]);
}

/** The next steps of the same stretch, as «px / ms» — up to three, read by whoever takes a finding apart. */
function followedBy(steps: ReadonlyArray<Step>, k: number): string {
  const out: Array<string> = [];
  for (let n = k + 1; n < steps.length && out.length < 3 && steps[n].i === steps[n - 1].i + 1 && !steps[n].rested; n++) {
    out.push(`${r1(steps[n].d)} px / ${r1(steps[n].dt)} ms`);
  }
  return out.join(', ');
}

/**
 * A KICK — «creeping, and at speed one frame later» (see `judgeMotion`). The played card's flight was born at speed:
 * its lift ended in a near stop — 0.3–1.5 px a frame at 4K — and the very next frame the card flew at 19–47 px a frame
 * (2026-12-05; found by eye and by a one-off reader, because the jump law could not name it: what FOLLOWS such a step
 * is as fast or faster). Rise, stop, gone.
 *
 * What it is NOT: a motion that merely STARTS fast. An ease-out starts at its top speed by construction, and that is
 * the right shape for an answer to a press — a mover that RESTED and then moves is never a kick, however fast its
 * first step (a step of zero length, an opacity change on the spot, is rest too). And not a jump: the motion goes on.
 *
 * The step before is at most `KICK_CREEP` jump-sizes long, is a MOVE (at least `KICK_MOVED` of a jump-size — half a
 * pixel at 4K, a quarter at 1080p, like every length of the rule it grows with the raster: a step of 1e-14 px is a
 * float's noise, and read as «a creep» it named every width tween that started from rest) and is not itself the first
 * step out of a rest (an ease-out that begins between two frames paints a short
 * first step and a long second one — one motion, sampled); the step itself is at least `KICK_STEP` jump-sizes and
 * `KICK_SPEEDUP` times faster; at least two more steps follow, and the step is already at `KICK_CRUISE_SHARE` of the
 * fastest of the next `KICK_RUN` — the mover's own cruise, as the same record shows it.
 *
 * …AND THE MOTION GOES ON: the next two steps each keep at least `KICK_SUSTAIN` of the step's own speed. Without it
 * the kind named every short IMPULSE glued to a creep — a card's 1 % pulse (18 · 13 · 5 · 1 px), a settle's bump, a
 * two-frame resize — a hundred findings in the first census of scenes it was not designed on, each a step faster than
 * everything after it and under the jump law's threefold: another shape (a bump decays; a flight flies), and not this
 * kind's subject.
 */
const KICK_CREEP = 1;
const KICK_MOVED = 1 / 16;
const KICK_STEP = 1.5;
const KICK_SPEEDUP = 5;
const KICK_CRUISE_SHARE = 0.45;
const KICK_RUN = 3;
const KICK_SUSTAIN = 0.5;

/**
 * A SETTLE IS A HOP (see `judgeMotion`): the share of the way one frame's step must carry, the frames within which
 * the whole way is a twitch however it was split, and the step under which a pose has not moved.
 */
const SETTLE_HOP_SHARE = 0.5;
const SETTLE_NUDGE_FRAMES = 3;
const SETTLE_STILL_PX = 0.5;
/** A displaced source keeps its SIZE to this (px): a box whose size changed is its own content re-laid, not a hop. */
const DISPLACED_SIZE_TOL_PX = 1;
/** A step with another ENTRY of its signature this near — in frames or in the entries' own time, either side — is one
 *  frame of a TRAVEL, not a hop. (Both: the browser hands its entries over in batches, so two frames of a travel can
 *  reach the reader in one observation — their own times still tell them apart; and a slow renderer spaces a travel's
 *  frames wider than the clock's bound — their frame numbers still stand next to each other.) */
const DISPLACED_RUN_FRAMES = 2;
const DISPLACED_RUN_MS = 120;
/*
 * WHAT CANNOT BE SEEN IS NOT DISPLACED. The browser's record is of layout; the claim is of what was SEEN — and «seen»
 * is ONE word in this judge: the rule's `seenOpacity`, the same a mover's step is judged by. A source below it when
 * its entry was delivered (a stage in the first frames of its entrance, re-laid a frame after it was shown) is not
 * named — it still counts as an entry of its signature, so the seen part of a travel that began unseen is a travel.
 * A record that does not say (`o` absent) assumes nothing unseen. (The browser itself records nothing of a box that
 * is not painted at all — opacity 0: the planted scene's first hunt, 2026-12-03.)
 */

/**
 * DISPLACED — what the BROWSER's own record holds (Layout Instability, the reader's `s`), judged.
 *
 * The witness's SHIFT names a standing object displaced in one frame only when that object was once a mover: the
 * watch knows what it has followed. A row of plain cells that never moved steps in silence — and the browser reports
 * exactly that step itself. A source of a layout-shift entry is named when it is
 *
 *  · THE SAME BOX, ELSEWHERE — its size kept (to a pixel), its place changed by the jump's own floor or more. A box
 *    whose SIZE changed is its own content re-laid (a text swap, a counter growing, a card under its hold changing
 *    zoom): not a hop of standing content, and not this kind;
 *  · ALONE IN TIME — no other entry of the same signature within two frames (or 120 ms of the entries' own clock)
 *    before or after. A layout that moves over several frames is the product's own travel (a `width` transition);
 *    its steps are the tracks' to judge.
 *
 * ONE finding per signature and frame (its largest step); `label` says «at a press» when the browser saw an input
 * within half a second before it.
 *
 * WHAT THE RECORD CANNOT SAY, and so this kind does not claim: that the source was PAINTED (the browser reports a box
 * in the viewport, also under `opacity: 0`), and WHICH element it was (a signature is not an identity: cells keyed by
 * their index read as «the same cell, elsewhere» when their content moved a slot — which is what the eye sees). And
 * its blind side: a row that makes room by a TRANSFORM (`surfaceMotion/layoutGlide`) still steps in LAYOUT — it is
 * named here and answered by its tracks (a glide).
 */
function displacedOf(record: MotionRecord, rule: MotionRule, inWindow: (f: number) => boolean): Array<MotionFinding> {
  type Step = {entry: number, f: number, ft: number, sig: string, d: number, from: Box, to: Box, input: boolean, sameSize: boolean, o: number};
  const steps: Array<Step> = [];
  /** Every entry a signature appears in: `[entry, frame, the entry's own time]`. */
  const entriesOf = new Map<string, Array<[number, number, number]>>();
  record.shifts.forEach((shift, entry) => {
    for (const source of shift.sources) {
      const from = box(source.from);
      const to = box(source.to);
      steps.push({
        entry, f: shift.f, ft: shift.ft, sig: source.sig, d: edgeStep(from, to), from, to, input: shift.input,
        sameSize: Math.abs(from.w - to.w) <= DISPLACED_SIZE_TOL_PX && Math.abs(from.h - to.h) <= DISPLACED_SIZE_TOL_PX,
        o: source.o ?? 1,
      });
      const entries = entriesOf.get(source.sig) ?? [];
      entries.push([entry, shift.f, shift.ft]);
      entriesOf.set(source.sig, entries);
    }
  });
  const named = new Map<string, MotionFinding>();
  for (const step of steps) {
    if (!inWindow(step.f) || !step.sameSize || step.d < rule.jumpMinPx || step.o < rule.seenOpacity) {
      continue;
    }
    const travel = (entriesOf.get(step.sig) ?? []).some(([entry, f, ft]) => entry !== step.entry &&
      (Math.abs(f - step.f) <= DISPLACED_RUN_FRAMES || Math.abs(ft - step.ft) <= DISPLACED_RUN_MS));
    if (travel) {
      continue;
    }
    const key = `${step.sig}@${step.f}`;
    const had = named.get(key);
    if (had !== undefined && had.px >= r1(step.d)) {
      continue;
    }
    named.set(key, {
      cls: `motion/displaced/${step.sig}`, kind: 'displaced', track: '', sig: step.sig, label: step.input ? 'at a press' : '', f: step.f, ft: step.ft, px: r1(step.d),
      detail: `${fmtBox(step.from)} → ${fmtBox(step.to)} in one frame — the same box, elsewhere, with no entry of its signature in the frames around it ` +
        `(the browser's layout-shift record${step.input ? '; an input came within 500 ms before it' : ''}${step.o < 1 ? `; seen at opacity ${step.o}` : ''})`,
    });
  }
  return [...named.values()];
}

/**
 * JUDGE a recording. `from` / `to` bound the frames judged (a phase between two marks).
 *
 * A JUMP — a seen one-frame step of at least `jumpMinPx` that is `jumpRatio` times faster AND longer than BOTH its
 * neighbours (rest counts as zero). So: the first step of an ease-out (its fastest, the next nearly as fast) is not one; the last
 * step of an ease-in is not one; a flight that eases to a crawl and then covers its last pixels in one frame IS one —
 * and so is an object that changes place in one frame with no motion at all.
 *
 * A SHIFT — that very step, made by an object that was seen STANDING with no motion of its own (`stood: 'displaced'`):
 * the same law, another cause, so another name. An object carried by a neighbour's glide moves ON after its first
 * step — steps of one order — and is not one.
 *
 * DISPLACED — the same step again, read off the BROWSER's own record for whatever the watch never followed
 * (`displacedOf`).
 */
export function judgeMotion(record: MotionRecord, rule: MotionRule, window: {from?: number, to?: number} = {}): MotionVerdict {
  const from = window.from ?? -Infinity;
  const to = window.to ?? Infinity;
  const inWindow = (f: number) => f >= from && f < to;
  const findings: Array<MotionFinding> = [];
  let unmeasured = 0;
  let judged = 0;
  const byKey = new Map(record.tracks.map((t) => [t.key, t]));

  for (const t of record.tracks) {
    const steps = stepsOf(t, rule, record);
    for (let k = 0; k < steps.length; k++) {
      const s = steps[k];
      const pose = t.poses[s.i];
      if (!inWindow(pose.f) || !s.seen || s.d < rule.jumpMinPx) {
        continue;
      }
      // (A neighbour is the step of the pose NEXT to this one — a stretch that starts or ends here has none.)
      const prev = s.rested || steps[k - 1]?.i !== s.i - 1 ? undefined : steps[k - 1];
      const next = steps[k + 1] !== undefined && steps[k + 1].i === s.i + 1 && !steps[k + 1].rested ? steps[k + 1] : undefined;
      // EATEN — the one verdict of a starved frame: the mover STOOD (a rest before the step, by its own motion — an
      // object that layout displaced under a long frame is the shift's, and not judged there), the frame the step was
      // made in is starved, and the step is much longer than the one that follows it — or is the only one.
      // …and the frame BEFORE that one was calm: a mover that stood through one starved frame and stepped at the end of
      // the next was born between them («born, then starved» — two long frames in a row are the frame budget's, and
      // stay «not measured»).
      let path = s.d;
      for (let n = k + 1; n < steps.length && steps[n].i === steps[n - 1].i + 1 && !steps[n].rested; n++) {
        path += steps[n].d;
      }
      const leftRestUnderAStarvedFrame = s.rested && !s.displaced && s.own > rule.denseFrameMs && s.d >= EATEN_MIN * rule.jumpMinPx &&
        frameMsBefore(record, t.key, pose.f - 1, pose.ft - s.own) <= rule.denseFrameMs;
      if (leftRestUnderAStarvedFrame && (s.d >= EATEN_SHARE * path || s.d >= rule.jumpRatio * (next?.d ?? 0))) {
        const before = t.poses[s.i - 1];
        findings.push({
          cls: `motion/eaten/${t.sig}`, kind: 'eaten', track: t.key, sig: t.sig, label: t.label, f: pose.f, ft: pose.ft, px: r1(s.d),
          detail: `${fmtBox(before)} → ${fmtBox(pose)}: it stood, and at the end of a STARVED frame (${r1(s.own)} ms) it is ${r1(s.d)} px away — ` +
            (next === undefined ?
              'its only step: a motion that was over before its first frame, or a seat written under the frame' :
              `${Math.round(100 * s.d / path)} % of the ${r1(path)} px it travels to its next rest, and the motion goes on (then ${followedBy(steps, k)})`) +
            ` — built before the task that starved the frame («born, then flown»), or the frame after its birth was starved` +
            ` · frames ${before.f}→${pose.f} at ${r1(before.ft)}→${r1(pose.ft)} ms`,
        });
        continue;
      }
      if (Math.max(s.dt, s.own) > rule.denseFrameMs || (prev !== undefined && prev.dt > rule.denseFrameMs) || (next !== undefined && next.dt > rule.denseFrameMs)) {
        unmeasured++;
        continue;
      }
      judged++;
      const around = Math.max(prev?.v ?? 0, next?.v ?? 0);
      // FASTER and LONGER than both neighbours. The speed alone is not enough: a page that alternates 16 ms and 33 ms
      // frames stamps a smooth eased motion with a speed that swings threefold from step to step (the pose of a long
      // frame is read before its clock has advanced, the next frame catches up) — the steps themselves stay ordered.
      const aroundPx = Math.max(prev?.d ?? 0, next?.d ?? 0);
      if (s.v >= rule.jumpRatio * around && s.d >= rule.jumpRatio * aroundPx) {
        const before = t.poses[s.i - 1];
        // A SHIFT is the same step — of an object that had no motion of its own (it was seen standing, and is elsewhere).
        const kind = s.displaced ? 'shift' : 'jump';
        // THE FIRST STEP the witness saw of this mover (see `MotionFinding.first`).
        const first = kind === 'jump' && t.poses.find((p) => p.painted) === before;
        findings.push({
          cls: `motion/${kind}/${t.sig}`, kind, track: t.key, sig: t.sig, label: t.label, f: pose.f, ft: pose.ft, px: r1(s.d),
          ...(first ? {first: true as const} : {}),
          detail: `${fmtBox(before)} → ${fmtBox(pose)} in one frame (${r1(s.own)} ms)${s.displaced ? ' with no motion of its own (it stood, and layout moved it)' : ''}: ` +
            `${r1(s.v)} px/ms against ${r1(prev?.v ?? 0)} before and ${r1(next?.v ?? 0)} after` +
            `${prev === undefined ? ' (rest before)' : ''}${next === undefined ? ' (rest after)' : ''}${first ? ' (the mover\'s first step)' : ''}` +
            // THE RAW NUMBERS of the step and of what followed it — a first step that ate the start of its own motion
            // (a tween whose first painted frame is already a third of the way) is read off them, not off the verdict.
            ` · frames ${before.f}→${pose.f} at ${r1(before.ft)}→${r1(pose.ft)} ms; then ${followedBy(steps, k) || 'nothing'}`,
        });
        continue;
      }
      // A KICK: it was creeping (the step of the frame before, small and not nothing), the speed is multiplied in this
      // one frame, and the motion GOES ON at it — the steps that follow are read for the mover's own cruise.
      if (prev === undefined || prev.rested || prev.d < KICK_MOVED * rule.jumpMinPx || prev.d > KICK_CREEP * rule.jumpMinPx || s.d < KICK_STEP * rule.jumpMinPx || s.v < KICK_SPEEDUP * prev.v) {
        continue;
      }
      const run: Array<Step> = [];
      for (let n = k + 1; n < steps.length && run.length < KICK_RUN && steps[n].i === steps[n - 1].i + 1 && !steps[n].rested && steps[n].seen && steps[n].dt <= rule.denseFrameMs; n++) {
        run.push(steps[n]);
      }
      const cruise = Math.max(0, ...run.map((r) => r.v));
      if (run.length >= 2 && s.v >= KICK_CRUISE_SHARE * cruise && run[0].v >= KICK_SUSTAIN * s.v && run[1].v >= KICK_SUSTAIN * s.v) {
        const before = t.poses[s.i - 1];
        findings.push({
          cls: `motion/kick/${t.sig}`, kind: 'kick', track: t.key, sig: t.sig, label: t.label, f: pose.f, ft: pose.ft, px: r1(s.d),
          detail: `${fmtBox(before)} → ${fmtBox(pose)}: ${r1(s.d)} px in one frame (${r1(s.dt)} ms) after a creep of ${r1(prev.d)} px (${r1(prev.dt)} ms) — ` +
            `the speed ×${r1(s.v / prev.v)} in one frame, and the motion goes on at it: ${r1(s.v)} px/ms, ${Math.round(100 * s.v / cruise)} % of its cruise ` +
            `(${r1(cruise)} px/ms) · frames ${before.f}→${pose.f} at ${r1(before.ft)}→${r1(pose.ft)} ms; then ${followedBy(steps, k)}`,
        });
      }
    }
  }

  // FOUGHT — a script's tween on a property the stylesheet transitions: one finding per mover and property, its
  // longest run. (A single write is the stylesheet's own use; two frames can be a write and its correction.)
  const fights = new Map<string, MotionRecord['fights'][number]>();
  for (const x of record.fights) {
    if (!inWindow(x.f) || x.n < FOUGHT_FRAMES || x.ms < FOUGHT_MIN_MS) {
      continue;
    }
    const key = `${x.of}|${x.prop}`;
    const known = fights.get(key);
    if (known === undefined || x.n > known.n) {
      fights.set(key, x);
    }
  }
  for (const x of fights.values()) {
    const mover = byKey.get(x.of);
    const sig = mover?.sig ?? '?';
    findings.push({
      cls: `motion/fought/${sig}`, kind: 'fought', track: x.of, sig, label: mover?.label ?? '', f: x.f, ft: x.ft, px: x.ms,
      detail: `a script wrote ${x.prop} on it for ${x.n} frames in a row while its stylesheet transitions ${x.prop} over ${x.ms} ms — ` +
        'what is painted lags the script by about that long, and whatever the script does at its end cuts it',
    });
  }

  for (const h of record.handoffs) {
    if (!inWindow(h.f)) {
      continue;
    }
    const mover = byKey.get(h.of);
    const sig = mover?.sig ?? '?';
    const label = mover?.label ?? '';
    if (h.to === undefined || h.at === undefined) {
      if (Math.min(h.from.w, h.from.h) >= rule.vanishMinPx && h.o >= rule.vanishOpacity) {
        // HOW IT LEFT, read off its own last painted poses. A mover whose opacity was FALLING left by a motion of its
        // own (a fade of 85 ms is five frames, and a loaded renderer shows two of them — the last opacity it was seen
        // at says little); a cut on a STARVED frame is not measured. Only a mover removed at a standing opacity, in
        // dense frames, is a vanish.
        const seen = (mover?.poses ?? []).filter((p) => p.painted && p.f <= h.f);
        const last = seen[seen.length - 1];
        const prev = seen[seen.length - 2];
        // (Opacities are kept to two decimals: `0.99 - 0.89 >= 0.1` is false in floats — 21 movers of one census
        // that WERE fading by this law's own number were named.)
        const fading = last !== undefined && prev !== undefined && Math.round((prev.o - last.o) * 100) >= Math.round(VANISH_FADE_STEP * 100);
        // The frame the cut came in, on the frame clock: its distance from the observed frame before it (a page that
        // stood writes no observation — the mean over the frames between is the best the record holds).
        const since = frameMsBefore(record, h.of, h.f, h.ft);
        const raw = last === undefined ? '' :
          ` · last seen at opacity ${prev === undefined ? '' : `${prev.o}→`}${last.o} (frame ${last.f}); the cut's frame ${h.f} came ${r1(since)} ms after the frame before it`;
        if (since > rule.denseFrameMs) {
          unmeasured++;
        } else if (!fading) {
          findings.push({
            cls: `motion/vanish/${sig}`, kind: 'vanish', track: h.of, sig, label, f: h.f, ft: h.ft, px: r1(Math.min(h.from.w, h.from.h)),
            detail: `${h.by} at ${fmtBox(h.from)} with opacity ${h.o} and nothing of its size in its place${raw}`,
          });
        }
      }
      continue;
    }
    const miss = edgeStep(h.from, h.at);
    const receiver = byKey.get(h.to);
    if (miss > rule.handoffTolPx) {
      findings.push({
        cls: `motion/handoff/${sig}`, kind: 'handoff', track: h.of, sig, label, f: h.f, ft: h.ft, px: r1(miss),
        detail: `ended at ${fmtBox(h.from)}, «${receiver?.sig ?? '?'}» ${receiver?.label ?? ''} stood at ${fmtBox(h.at)} ` +
          `(dx ${r1(h.at.x - h.from.x)}, dy ${r1(h.at.y - h.from.y)}, dw ${r1(h.at.w - h.from.w)}, dh ${r1(h.at.h - h.from.h)})`,
      });
    }
    if (receiver !== undefined) {
      // THE RECEIVER'S WAY after the hand-over, pose by pose: how far each pose stands from the box it took over in, and
      // the step that brought it there.
      const way: Array<{pose: MotionPose, d: number, step: number}> = [];
      let before: Box = h.at;
      for (const pose of receiver.poses) {
        if (pose.f <= h.f || pose.f > h.f + rule.settleFrames || !pose.painted) {
          continue;
        }
        way.push({pose, d: edgeStep(h.at, pose), step: edgeStep(before, pose)});
        before = pose;
      }
      const worstAt = way.reduce((best, at, i) => (best < 0 || at.d > way[best].d ? i : best), -1);
      const worst = worstAt < 0 ? undefined : way[worstAt];
      // A SETTLE IS A NUDGE NEAR THE PLACE. A receiver that travels away is a DEPARTURE — a proxy born exactly over its
      // source (the cut source's «receiver») and then flown is the product's own flight grammar, judged as a mover
      // (its jumps) and at its own end (its handoff), never as «a landed object that moved».
      if (worst !== undefined && worst.d > rule.settleTolPx && worst.d <= rule.settleReach * Math.min(h.at.w, h.at.h)) {
        // …AND A SETTLE IS A HOP: the landed object is elsewhere by a STEP — one frame carried at least half of the
        // way, or the whole way was covered within a few frames of its first step (a twitch, however it was split).
        // A receiver that covers the same distance over more frames, none of them carrying half of it, went on into a
        // motion of its own (a lift before the next flight, a re-spread): not a settle — its steps are the jump law's,
        // like any mover's, and are not folded behind this finding.
        const onTheWay = way.slice(0, worstAt + 1);
        const hop = Math.max(...onTheWay.map((at) => at.step));
        const firstStep = onTheWay.find((at) => at.step > SETTLE_STILL_PX) ?? worst;
        const frames = worst.pose.f - firstStep.pose.f + 1;
        if (hop >= SETTLE_HOP_SHARE * worst.d || frames <= SETTLE_NUDGE_FRAMES) {
          findings.push({
            cls: `motion/settle/${receiver.sig}`, kind: 'settle', track: receiver.key, sig: receiver.sig, label: receiver.label,
            f: worst.pose.f, ft: worst.pose.ft, px: r1(worst.d),
            detail: `took over at ${fmtBox(h.at)} and stood at ${fmtBox(worst.pose)} ${worst.pose.f - h.f} frame(s) later ` +
              `(its largest step ${r1(hop)} px; the way took ${frames} frame(s))`,
          });
        }
      }
    }
  }
  // ONE DEFECT, ONE FINDING: a receiver that hops right after it took over is a settle — the jump law saw the same step.
  const settles = findings.filter((f) => f.kind === 'settle');
  const named = (f: MotionFinding) => (f.kind === 'jump' || f.kind === 'shift') && settles.some((s) => s.track === f.track && f.f <= s.f && s.f - f.f <= rule.settleFrames);
  return {findings: [...findings.filter((f) => !named(f)), ...displacedOf(record, rule, inWindow)], unmeasured, judged};
}

/** The frames of a phase: from the mark `name` to the next mark (or the recording's end). */
export function phaseWindow(record: MotionRecord, name: string): {from: number, to: number} | undefined {
  const i = record.marks.findIndex((m) => m.name === name);
  if (i < 0) {
    return undefined;
  }
  return {from: record.marks[i].f, to: record.marks[i + 1]?.f ?? Infinity};
}

/** A track's life in one line — for the log beside a verdict. */
export function trackLine(t: MotionTrack): string {
  const seen = t.poses.filter((p) => p.painted);
  if (seen.length === 0) {
    return `${t.key} ${t.sig} ${t.label} — never painted (${t.poses.length} pose(s))`;
  }
  const a = seen[0];
  const b = seen[seen.length - 1];
  let path = 0;
  let maxStep = 0;
  for (let i = 1; i < seen.length; i++) {
    const d = edgeStep(seen[i - 1], seen[i]);
    path += d;
    maxStep = Math.max(maxStep, d);
  }
  return `${t.key} ${t.sig} ${t.label} — frames ${a.f}…${b.f} (${seen.length} painted), ${fmtBox(a)} → ${fmtBox(b)}, path ${r1(path)} px, ` +
    `largest step ${r1(maxStep)} px${t.goneAt === undefined ? '' : `, removed at ${t.goneAt}`}`;
}

/** The verdict as lines (one per finding), worst first. */
export function findingLines(v: MotionVerdict): Array<string> {
  return [...v.findings].sort((a, b) => b.px - a.px).map((f) => `${f.cls} ${f.label} · ${f.px} px at frame ${f.f} · ${f.detail}`);
}
