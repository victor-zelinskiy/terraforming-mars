/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE ONE RISE PRIMITIVE — «the reacting card comes forward» («СРАБАТЫВАНИЕ
 * КАРТЫ — ОДИН ФРЕЙМВОРК»). Before it the console had three rises that did not
 * know each other (the assembly scene's `surfaceTrigger`, the banner stage's
 * CSS rise, the asker's plate) and one more inside the receiving stage
 * (`emergeTarget`). This module is the ONE that surfaces a card AT THE STAGE
 * (the centre of the central opening — `reactionStageSlots`) and the registry
 * of the faces the app-level layer paints for it (`ConsoleCardReactionLayer.vue`).
 * A card whose face already stands on screen rises IN ITS PLACE instead
 * (`reactorPlaces.ts` — the composer's hero, a target miniature, the receiving
 * stage's own `emergeTarget`, the start seat); the director decides which,
 * this module never guesses.
 *
 * Iteration 3 (the owner's field report of 2026-10-27):
 *  - A FACE IS WARMED before it rises (`warmReactorFaces` — mounted in the
 *    layer at the seed, its art decoded, laid out while the cause's scene
 *    plays) and the rise tween starts on a PAINTED frame: on a slow device
 *    (the Steam Deck) a tween started in the same task as the mount was eaten
 *    whole by the layout + decode stall — the card appeared finished and
 *    receded one frame later.
 *  - The rise is a LIFT from below with a hair of scale to FULL opacity (a
 *    protagonist at the stage reads at 1; the old .94 was a seat's modesty).
 *  - The effect ROW that fired is lit for the read beat (`markReactionRow` —
 *    a one-shot kant that ends on its own, invariant 15's licence; the WHY).
 *
 * Invariant 15: a rise is TRANSFORM and OPACITY — no halo, no filter, no
 * breathing.
 */
import {reactive, nextTick} from 'vue';
import {gsap} from 'gsap';
import {CardName} from '@/common/cards/CardName';
import {Color} from '@/common/Color';
import {CardModel} from '@/common/models/CardModel';
import {CardReactionRecord} from '@/common/models/CardReactionModel';
import {motionCeilingMs, motionMs} from '@/client/components/motion/motionTokens';
import {CARD_NATURAL_W} from '@/client/console/cardDeal/cardDealModel';
import {RectLike} from '@/client/console/cardIntake/intakeAssemblyPlan';
import {PROBE_TICK_FALLBACK_MS} from '@/client/console/probeTick';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {ResourceTransferSpec} from '@/client/console/resourceTransfer/resourceTransferModel';
import {REACTOR_NATURAL_H, ReactionTempo} from '@/client/console/cardReaction/cardReactionModel';
import {effectRowFor} from '@/client/console/cardReaction/effectIconEnds';
import {ReactionCausePlate} from '@/client/console/cardReaction/reactionCausePlate';
import {deriveFlowRun} from '@/client/console/session/flowRun';
import {whenPainted} from '@/client/console/session/sessionWaits';
import {FlowScope, motion} from '@/client/console/kernel/flowScope';

export {REACTOR_NATURAL_H};

/** A caption over a face: whose card this is (a RIVAL's reactor at the shared stage names its seat). */
export type ReactorCaption = {color: Color; name: string};

/** One face the layer paints: a reactor at the stage, or a WARM face waiting for its rise (hidden). */
export type ReactorFace = {
  key: string;
  name: CardName;
  /**
   * THE GROUP the face belongs to (the record's `seq`, P82 · H2): a warm face is warmed FOR one group and taken over by
   * that group's rise only — two groups of one card (two instances, a rival's copy) never share a face.
   */
  seq?: number;
  /** WHAT the face is (iteration 4): a card / corporation face by name — or an enacted RESOLUTION's (`name` is its id). Absent = a card. */
  kind?: CardReactionRecord['kind'];
  /** The LIVE model (the capsule's count) when the host has it — the pristine print otherwise. */
  card?: CardModel;
  seat: RectLike;
  caption?: ReactorCaption;
  /** WHAT ANOTHER SEAT DID that woke the card (P46 — a colony a rival / MarsBot built): painted under the face. */
  cause?: ReactionCausePlate;
  /** Mounted ahead of its rise — laid out and decoded, never painted (`visibility: hidden` by the layer's own CSS). */
  warm?: boolean;
};

export type CardReactionPhase = 'idle' | 'waiting' | 'rising' | 'paying' | 'receding';

export const cardReactionState = reactive({
  phase: 'idle' as CardReactionPhase,
  /** The chain WAITS on something long of its own (a sitting, the rating's story, a decision, an attached host) — not the table's answer a decision waits for. */
  waitingOnOther: false,
  /** …and that wait is for a story the BOARD tells first (the scale step's rating) — `cardReactionWaitsForTheBoard`. */
  waitsForBoard: false,
  /**
   * …and what it waits for is a PLACE its tokens can be seen to land on (`waitPlaceToLand`): nothing of the chain plays, nothing
   * of it stands on screen — it holds nobody.
   */
  waitsForPlace: false,
  /**
   * …and WHOM that wait is for, when it is the PLAYER (`''` otherwise): the rating's stage they keep covered, the
   * decision they keep at the centre. The chain's hold says it (`heldForPlayer`) — a wait over somebody's own time is
   * never «a leaked hold».
   */
  waitingOnPlayer: '',
  /** …and the scenes it waits out right now (the blocking holds that play, by name; `''` = none) — a step of the chain's hold. */
  waitsOut: '',
  /** The faces the layer paints right now (seated reactors and warm faces). */
  faces: [] as Array<ReactorFace>,
  /** The chain on stage: the cards in order, how many landed, how many were summarized (ticked past the ceiling). */
  chain: undefined as {cards: Array<CardName>, landed: number, summarized: Array<CardName>, seats: number, pace: number} | undefined,
  /** The chain plays HURRIED (a press / a navigation while it ran — every face still rises, at the hurry pace). */
  hurried: false,
  /** The last chain's wall-clock, for the probe (`performance.now` from the first rise to the last recede). */
  lastWallMs: undefined as number | undefined,
  /** The last reason a reaction was not shown as the record said (a probe's and a dev's read). */
  degraded: undefined as string | undefined,
  /** How many scenes played since load (a probe's liveness witness). */
  runs: 0,
  /**
   * How many runs in a row YIELDED to a record the sitting did not cause with nothing played since (#260) — bounded, so a
   * run that yields to a record which itself waits behind the sitting can never yield for good.
   */
  sittingYields: 0,
});

/** WHERE THE CHAIN STANDS, for the line of whoever waits for it: its phase, what it waits out, its cards — «held by table-answer» alone sent its reader to replay a whole game. */
export function cardReactionWords(): string {
  const s = cardReactionState;
  const waits = [s.waitsOut === '' ? '' : `behind ${s.waitsOut}`, s.waitsForPlace ? 'for its place' : '', s.waitingOnOther ? 'on a story of its own' : '', s.waitingOnPlayer]
    .filter((word) => word !== '').join(', ');
  return `the reactions: ${s.phase}${waits === '' ? '' : ` (${waits})`}` +
    `${s.chain === undefined ? '' : ` · ${s.chain.cards.join(', ')} · ${s.chain.landed} landed`}${s.faces.length === 0 ? '' : ` · on stage: ${s.faces.map((face) => face.name).join(', ')}`}`;
}

/*
 * THE FLOW IS A RUN OF THE TREE (architecture v2 — PLAN §10 · C4, the phase-keyed flows): DERIVED from its own phase,
 * so every writer of the phase moves the run by construction. It stands in the flow tree with its age while the
 * flow plays and ends with its session; the module's own reset (its session state) brings it to rest.
 */
deriveFlowRun('card-reaction', () => cardReactionState.phase !== 'idle');

type StageHandle = {
  /** The face element painted for `key` — `null` while it is not in the DOM. */
  faceEl: (key: string) => HTMLElement | null;
  /** The room the seats are solved in (the viewport by default). */
  stageRect: () => RectLike;
};
let stage: StageHandle | undefined;

export function registerCardReactionStage(handle: StageHandle): () => void {
  stage = handle;
  return () => {
    if (stage === handle) {
      stage = undefined;
    }
  };
}

/** The layer is mounted and can paint a face. */
export function cardReactionStageMounted(): boolean {
  return stage !== undefined;
}

export function cardReactionStageRect(): RectLike {
  return stage?.stageRect() ?? {left: 0, top: 0, width: typeof window === 'undefined' ? 0 : window.innerWidth, height: typeof window === 'undefined' ? 0 : window.innerHeight};
}

/** The next painted frame (or the probe's fallback) — never bare rAF. */
export function nextPaintedFrame(): Promise<void> {
  return whenPainted(1, PROBE_TICK_FALLBACK_MS);
}

let warmSeq = 0;

/**
 * WARM the faces a chain will rise (the apply block): mounted in the layer, hidden, at the stage's own size, so the
 * premium face is laid out and its art decoded while the cause's own scene plays. A rise of the same card then takes
 * the warm face over (same key, same element — no remount) and starts its tween on a laid-out, painted-once face.
 */
export function warmReactorFaces(faces: ReadonlyArray<Pick<ReactorFace, 'name' | 'card' | 'kind' | 'seq'>>, seat: RectLike): void {
  if (stage === undefined) {
    return;
  }
  const fresh = faces
    .filter((f) => !cardReactionState.faces.some((x) => x.warm === true && warmFor(x, f)))
    .map((f): ReactorFace => ({key: `warm:${f.seq ?? f.name}:${++warmSeq}`, name: f.name, seq: f.seq, kind: f.kind, card: f.card, seat, warm: true}));
  if (fresh.length > 0) {
    cardReactionState.faces = [...cardReactionState.faces, ...fresh];
  }
}

/** The warm face `x` was warmed for the group of `f` — by the group's `seq` when both know it, else by the card's name. */
function warmFor(x: Pick<ReactorFace, 'name' | 'seq'>, f: Pick<ReactorFace, 'name' | 'seq'>): boolean {
  return x.seq !== undefined && f.seq !== undefined ? x.seq === f.seq : x.name === f.name;
}

/** Drop every warm face (a chain that never rose them — an abort, a hurry's cut). */
export function dropWarmReactors(): void {
  cardReactionState.faces = cardReactionState.faces.filter((f) => f.warm !== true);
}

/**
 * Drop the warm faces of these groups NOW (P82 · H2) — in the moment it is decided they will not rise at the stage: a
 * group lifted in its place, summarized past the ceiling, let go unclaimed, told by its host without a rise. The layer
 * never keeps a warm face of a card that is not still to rise.
 */
export function dropWarmFacesOf(seqs: ReadonlyArray<number>): void {
  if (seqs.length === 0) {
    return;
  }
  const drop = new Set(seqs);
  const next = cardReactionState.faces.filter((f) => f.warm !== true || f.seq === undefined || !drop.has(f.seq));
  if (next.length !== cardReactionState.faces.length) {
    cardReactionState.faces = next;
  }
}

/**
 * Mount a face at its seat (invisible until it rises) and return its element once painted — `undefined` when the
 * layer is not there. A WARM face of the same card is taken over (its key kept — the element survives the take).
 */
export async function seatReactor(face: ReactorFace): Promise<{el: HTMLElement, key: string} | undefined> {
  if (stage === undefined) {
    return undefined;
  }
  const warm = cardReactionState.faces.find((f) => f.warm === true && warmFor(f, face));
  const key = warm?.key ?? face.key;
  if (warm !== undefined) {
    cardReactionState.faces = cardReactionState.faces.map((f) => (f === warm ? {...face, key, warm: false} : f));
  } else if (!cardReactionState.faces.some((f) => f.key === face.key)) {
    cardReactionState.faces = [...cardReactionState.faces, {...face, warm: false}];
  }
  await nextTick();
  const el = stage?.faceEl(key) ?? null;
  return el === null ? undefined : {el, key};
}

/** Drop a face from the layer (after its recede, or on an abort). */
export function unseatReactor(key: string): void {
  cardReactionState.faces = cardReactionState.faces.filter((f) => f.key !== key);
}

export function unseatAllReactors(): void {
  cardReactionState.faces = [];
}

/** The seated element of `key`, if painted. */
export function reactorEl(key: string): HTMLElement | undefined {
  const el = stage?.faceEl(key) ?? null;
  return el === null ? undefined : el;
}

/** The lift's start below the seat and the scale's start — a share of the card, never a px constant (the TV scales). */
const RISE_LIFT_SHARE = 0.06;
const RISE_SCALE_FROM = 0.96;
const RECEDE_DROP_SHARE = 0.04;
const RECEDE_SCALE_TO = 0.97;
/** What a rise may stand beyond its own length before its wait ends on its ceiling: a few frames of a starved 4K page
 *  (the class of the played stage's wave legs). */
const RISE_SLACK_MS = 1400;

/**
 * RISE — the face surfaces at its seat: sized to the seat (scale off the natural frame), a lift from a hair below with
 * a hair of scale, opacity 0 → 1. The tween starts only after the posed face has been PAINTED once (a probe tick) —
 * a tween begun in the mount's own task is swallowed by the layout + decode stall on a slow device. `signal` is the
 * reaction RUN's: a run cut while the rise waits for its painted frames starts no tween (A CUT RUN NEVER ACTS AGAIN —
 * FREEZE ZERO · B2).
 *
 * THE RISE IS A WAIT OF ITS OWNER (FREEZE ZERO, stage 3): its two painted frames and its tween — a MOTION of the kernel
 * (`kernel/flowScope.ts` `motion`), met on the tween's end AND its interrupt — are rows of `owner`'s wait table: the
 * reaction run's scope (`ReactionRun.owner`), or the session's for a caller with no run (the intake assembly's
 * trigger). Their end comes with the owner's. The rise used to be a promise of the tween's own callbacks: on a page
 * that does not paint GSAP's clock stands, and the assembly's scene — which awaits the rise with no owner of its own —
 * stood on it with nothing to end it. Its bound is a CEILING (`motionCeilingMs`): past it the face is put where its
 * rise ends, never waited out.
 */
export async function riseReactor(face: HTMLElement, seat: RectLike, t: ReactionTempo, reduced: boolean, signal?: AbortSignal,
  owner: FlowScope = consoleSessionScope()): Promise<void> {
  const scale = Math.max(0.05, seat.height / REACTOR_NATURAL_H);
  gsap.killTweensOf(face);
  gsap.set(face, {
    width: CARD_NATURAL_W, height: REACTOR_NATURAL_H, transformOrigin: 'top left',
    x: seat.left, y: seat.top + (reduced ? 0 : seat.height * RISE_LIFT_SHARE),
    scale: reduced ? scale : scale * RISE_SCALE_FROM,
    // Painted at (almost) zero, never `visibility: hidden`: the layer rasters the face BEFORE its first visible frame.
    opacity: 0.002, visibility: 'visible',
  });
  await whenPainted(1, PROBE_TICK_FALLBACK_MS, owner);
  await whenPainted(1, PROBE_TICK_FALLBACK_MS, owner);
  if (signal?.aborted === true || owner.ended !== undefined) {
    return;
  }
  const rise = gsap.to(face, {opacity: 1, y: seat.top, scale, duration: motionMs(t.riseMs) / 1000, ease: 'power3.out'});
  await owner.wait(motion('a reacting card rising at its seat', rise), {
    bound: {ms: motionCeilingMs(t.riseMs) + RISE_SLACK_MS},
    // (Told in the call that ends the wait — the bound's own act, never a step after the await.)
    onSettle: (risen) => {
      if (risen.status === 'bound') {
        rise.progress(1);
      }
    },
  });
}

/** RECEDE — the face lets go: opacity → 0, a drift down, a hair of scale. Resolves on completion or interrupt. */
export function recedeReactor(face: HTMLElement, seat: RectLike | undefined, t: ReactionTempo, reduced: boolean): Promise<void> {
  gsap.killTweensOf(face);
  const drop = seat === undefined || reduced ? 0 : seat.height * RECEDE_DROP_SHARE;
  return new Promise<void>((resolve) => {
    gsap.to(face, {
      autoAlpha: 0, y: `+=${drop}`, scale: reduced ? '+=0' : `*=${RECEDE_SCALE_TO}`,
      duration: motionMs(t.recedeMs) / 1000, ease: 'power2.in', onComplete: resolve, onInterrupt: resolve,
    });
  });
}

/**
 * THE WHY — the effect row that fired wears a one-shot kant for the read beat (`[data-reaction-row]`, a `@keyframes`
 * that ends on its own; its length is the beat's). On a face that prints no such row nothing is marked.
 */
export function markReactionRow(face: HTMLElement | undefined, printedEffect: number | undefined, specs: ReadonlyArray<ResourceTransferSpec>, ms: number): HTMLElement | undefined {
  if (face === undefined) {
    return undefined;
  }
  const row = effectRowFor(face, printedEffect, specs);
  if (row === undefined) {
    return undefined;
  }
  row.removeAttribute('data-reaction-row');
  void row.offsetWidth;
  row.style.setProperty('--con-reaction-row-ms', `${Math.max(240, Math.round(ms))}ms`);
  row.setAttribute('data-reaction-row', '1');
  // A RELEASE (the mark stands on a face this module does not own): it comes off after its beat, or when the game
  // screen leaves.
  consoleSessionScope().guarantee(Math.max(240, Math.round(ms)) + 80, 'the reaction row\'s one-shot kant comes off', () => {
    row.removeAttribute('data-reaction-row');
    row.style.removeProperty('--con-reaction-row-ms');
  });
  return row;
}

/** Every tween of the seated faces runs at this time scale from now on (a HURRY — never a kill). */
export function paceReactorTweens(timeScale: number): void {
  for (const face of cardReactionState.faces) {
    const el = reactorEl(face.key);
    if (el !== undefined) {
      gsap.getTweensOf(el).forEach((tween) => tween.timeScale(timeScale));
    }
  }
}

/** Kill every tween of the seated faces (an abort) — the layer unmounts them next. */
export function killReactorTweens(): void {
  for (const face of cardReactionState.faces) {
    const el = reactorEl(face.key);
    if (el !== undefined) {
      gsap.killTweensOf(el);
    }
  }
}
