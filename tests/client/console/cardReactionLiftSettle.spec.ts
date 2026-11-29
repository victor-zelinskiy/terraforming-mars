import {expect} from 'chai';
import {gsap} from 'gsap';
import {CardName} from '@/common/cards/CardName';
import {Resource} from '@/common/Resource';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {CardReactionRecord} from '@/common/models/CardReactionModel';
import {clearPanelRewardHold, transferTrailTail} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {cutCardReactions, hurryCardReactions, resetCardReactions, seedCardReactionHolds, snapshotRailHolds} from '@/client/console/cardReaction/cardReactionDirector';
import {cardReactionState, registerCardReactionStage} from '@/client/console/cardReaction/cardReactionStage';
import {reactionIdentitySnapshot, reactionIdentityVerdicts, resetReactionIdentity} from '@/client/console/cardReaction/reactionIdentity';
import {liftInPlace, registerReactorPlace, resetReactorPlaces, settleInPlace} from '@/client/console/cardReaction/reactorPlaces';
import {resetReactionTold} from '@/client/console/cardReaction/reactionToldOnStage';
import {startReactorPlace} from '@/client/components/console/consoleStartSceneState';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';

/*
 * CI's game 599 (#199) with the reaction witness armed: `[reaction-identity] foreign face — foreign-face:Poseidon×2 (a face
 * lifted in its place that no rise of the chain declared)`. Poseidon answers its own first-action colony IN ITS PLACE in
 * the opening, and the autopilot's B «Свернуть» presses come 0.6 – 1.2 s apart: a hurry, then the cut. Two roads, both
 * placed here BY STATE, on the real start place (`startReactorPlace`) and the real lift (`liftInPlace` / `settleInPlace`):
 *
 *  · ROAD 1 — THE CUT'S SETTLE WINDOW. The cut settles every face lifted in its place — a TWEEN, whose end takes the lift
 *    mark off — and in the same synchronous half it dropped every declaration. Until the tween ended the face wore the
 *    mark with nothing declared: the witness's two states. The same window stood under a cut that lands inside the
 *    step's OWN settle (the recede's), and under a cut while a faceless place settles (road 2's cure).
 *    THE LAW: the declaration of a lift ends with its SETTLE, never before it.
 *  · ROAD 2 — A PLACE THAT LIFTED, THEN SHOWS NO FACE. The start lifts the corporation's face; minimised during the 220 ms
 *    lift, it reports no visible face — the director let the declaration go and rose at the stage, and nobody ever asked
 *    the place to settle what it lifted: the lift stayed for good.
 *    THE LAW: a place that lifted settles what it lifted before the stage rise.
 *
 * The kernel's clock is manual (a beat of the chain waits for a frame of it); GSAP's clock is HELD or slowed where a
 * settle must still be in flight. What is asserted is the identity verdicts and the declaration — the sentinel's and
 * the witness's own reading — and the lift mark on the face.
 */
const BLUE = 'blue';
const POSEIDON = CardName.POSEIDON;

function view(reactions: ReadonlyArray<CardReactionRecord>): PlayerViewModel {
  return {id: 'p-viewer', thisPlayer: {color: BLUE, tableau: []}, game: {cardReactions: reactions}} as unknown as PlayerViewModel;
}

function record(seq: number, card: CardName): CardReactionRecord {
  return {seq, root: {}, owner: BLUE, kind: 'card', card, channel: 'card-played', printedEffect: 0,
    impacts: [{kind: 'production', resource: Resource.MEGACREDITS, amount: 1, to: BLUE}]};
}

/** Poseidon's face on the product's own hook, in the document. */
function faceOf(card: CardName): HTMLElement {
  const el = document.createElement('div');
  el.setAttribute('data-reaction-home', card);
  document.body.appendChild(el);
  return el;
}

type Asked = {lift: number, settle: number};

/**
 * THE START'S OWN PLACE (`startReactorPlace` — it settles the element IT lifted, once, and looks nothing up), over a face
 * that stands at once. `folded` is the opening minimised: the start shows no face from then on. `onLift` / `onSettle`
 * run as the place lifts / settles (a spec folds the opening during the lift, holds GSAP's clock on the settle).
 */
function startPlace(face: HTMLElement, folded: () => boolean, hooks: {onLift?: () => void, onSettle?: () => void} = {}): {asked: Asked, off: () => void} {
  const asked: Asked = {lift: 0, settle: 0};
  const off = registerReactorPlace(startReactorPlace({
    standsIn: (c) => c === POSEIDON,
    face: (_c, wait) => Promise.resolve(wait || !folded() ? face : undefined),
    visibleFace: () => (folded() ? undefined : face),
    lift: (el) => {
      asked.lift++;
      const lifting = liftInPlace(el);
      hooks.onLift?.();
      return lifting;
    },
    settle: (el) => {
      asked.settle++;
      const settling = settleInPlace(el);
      hooks.onSettle?.();
      return settling;
    },
  }));
  return {asked, off};
}

/**
 * THE REACTION LAYER, MOUNTED (the layer's own hooks: `.con-reaction__face` with the face's card and key, painted at a
 * real size): a reactor risen at the stage is a face the identity readers see. `seatedWhile` records the place's face
 * lift mark at the moment the layer seats each reactor — the instant one card could stand in two places.
 */
function mountedStage(placeFace: HTMLElement): {seatedWhile: Array<string | null>, sync: () => void, off: () => void} {
  const host = document.createElement('div');
  host.className = 'con-reaction';
  document.body.appendChild(host);
  const els = new Map<string, HTMLElement>();
  const seatedWhile: Array<string | null> = [];
  const off = registerCardReactionStage({
    faceEl: (key) => {
      const face = cardReactionState.faces.find((f) => f.key === key);
      if (face === undefined) {
        return null;
      }
      let el = els.get(key);
      if (el === undefined) {
        el = document.createElement('div');
        el.className = 'con-reaction__face';
        el.setAttribute('data-reaction-key', key);
        el.setAttribute(face.warm === true ? 'data-reaction-warm' : 'data-reaction-card', face.name);
        el.getBoundingClientRect = () => ({left: 1400, top: 300, width: 320, height: 460, right: 1720, bottom: 760, x: 1400, y: 300, toJSON: () => ({})}) as DOMRect;
        host.appendChild(el);
        els.set(key, el);
        seatedWhile.push(placeFace.getAttribute('data-reaction-lifted'));
      }
      return el;
    },
    stageRect: () => ({left: 0, top: 0, width: 1920, height: 1080}),
  });
  /** The layer's v-for: a face unseated leaves the DOM. */
  const sync = (): void => {
    for (const [key, el] of els) {
      if (!cardReactionState.faces.some((f) => f.key === key)) {
        el.remove();
        els.delete(key);
      }
    }
  };
  return {seatedWhile, sync, off: () => {
    off();
    host.remove();
  }};
}

/** A chain at the CALM tempo plays for real: the lift, the read beat, the settle beat — seconds of the beats' own clock. */
const CHAIN_BUDGET_MS = 20_000;

describe('THE DECLARATION OF A LIFT ENDS WITH ITS SETTLE — and a place that lifted settles what it lifted (CI\'s game 599)', () => {
  let clock: ManualFlowClock;
  const cleanups: Array<() => void> = [];
  const realTick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 5));
  /** Frames of the kernel's clock while real time passes (a beat measures `performance.now`, a tween rides GSAP's ticker). */
  const drive = async (until: () => boolean, maxMs = 4000): Promise<boolean> => {
    const end = performance.now() + maxMs;
    while (!until() && performance.now() < end) {
      clock.advance(16);
      await realTick();
    }
    return until();
  };
  const verdicts = (): Array<string> => reactionIdentityVerdicts(document).map((v) => `${v.kind}:${v.card} (${v.why})`);
  const declared = (): Array<string> => reactionIdentitySnapshot().declared
    .map((d) => `${d.card}:${d.via}${d.settling === true ? ':settling' : ''}`);
  const lifted = (el: HTMLElement): boolean => el.hasAttribute('data-reaction-lifted');
  const trail = (): Array<string> => transferTrailTail(120).map((e) => e.ev);
  /** The 599 gesture: B «Свернуть» — a hurry (a pace), the same gesture inside the window, then the second hurry: the cut. */
  const hurryThenCut = (): void => {
    const realNow = performance.now;
    const t0 = realNow.call(performance);
    try {
      hurryCardReactions('press');
      performance.now = () => t0 + 500;
      hurryCardReactions('press');
      performance.now = () => t0 + 5000;
      hurryCardReactions('press');
    } finally {
      performance.now = realNow;
    }
  };

  beforeEach(() => {
    clock = createManualClock(0);
    setFlowClock(clock);
  });

  afterEach(() => {
    gsap.globalTimeline.timeScale(1);
    gsap.globalTimeline.resume();
    cleanups.splice(0).reverse().forEach((fn) => fn());
    resetCardReactions();
    resetReactionTold();
    resetReactionIdentity();
    resetReactorPlaces();
    clearPanelRewardHold();
    setFlowClock(undefined);
  });

  it('ROAD 1 · the cut in the settle beat: the face the cut is settling stays DECLARED (settling) until its settle has ended — the witness reads it as the chain\'s, never as a foreign lift', async () => {
    let folded = false;
    const face = faceOf(POSEIDON);
    cleanups.push(() => face.remove());
    const place = startPlace(face, () => folded);
    cleanups.push(place.off);
    seedCardReactionHolds(view([]), view([record(599, POSEIDON)]), snapshotRailHolds());
    // THE STATE: risen in the start, its token landed, nothing has asked the place to settle — the step's settle beat.
    expect(await drive(() => cardReactionState.chain?.landed === 1 && place.asked.settle === 0), 'the chain stands in its settle beat').eq(true);
    expect(declared(), 'risen in its place').deep.eq([`${POSEIDON}:place`]);
    // B «Свернуть» folds the opening and is the chain's second hurry: the CUT. Its own settle of the lifted face is in
    // flight (GSAP's clock held) — the mark outlives the decision to settle.
    gsap.globalTimeline.pause();
    folded = true;
    hurryThenCut();
    expect(trail(), 'the cut came').to.include('reaction:cut');
    expect(place.asked.settle, 'the cut settles the face lifted in its place').eq(1);
    expect(lifted(face), 'the face still wears the lift — its settle is in flight').eq(true);
    expect(verdicts(), 'a face the cut is settling is the chain\'s (CI\'s game 599: «foreign-face:Poseidon … no rise of the chain declared»)').deep.eq([]);
    expect(declared(), 'declared as SETTLING through the cut').deep.eq([`${POSEIDON}:place:settling`]);
    // The settle's own end takes the declaration with the mark.
    gsap.globalTimeline.resume();
    expect(await drive(() => !lifted(face)), 'the settle ends').eq(true);
    expect(declared(), 'the declaration ended with its settle').deep.eq([]);
    expect(verdicts()).deep.eq([]);
    expect(place.asked.settle, 'asked once — by the cut').eq(1);
  }).timeout(CHAIN_BUDGET_MS);

  it('ROAD 1 · a cut INSIDE the step\'s own settle (its recede): the declaration is the settle\'s, so the cut does not take it — no foreign lift while the recede\'s settle runs', async () => {
    const face = faceOf(POSEIDON);
    cleanups.push(() => face.remove());
    const place = startPlace(face, () => false);
    cleanups.push(place.off);
    seedCardReactionHolds(view([]), view([record(600, POSEIDON)]), snapshotRailHolds());
    expect(await drive(() => cardReactionState.chain?.landed === 1 && place.asked.settle === 0), 'the chain stands in its settle beat').eq(true);
    // GSAP slowed fifty times: the recede's settle (200 ms of motion) stands ten seconds long.
    gsap.globalTimeline.timeScale(0.02);
    expect(await drive(() => place.asked.settle === 1), 'the step recedes: its place is asked to settle').eq(true);
    expect(lifted(face), 'its settle is in flight').eq(true);
    cutCardReactions('press:again');
    expect(place.asked.settle, 'the cut does not settle a face its run already settles').eq(1);
    expect(verdicts(), 'the recede\'s settle is still the chain\'s after the cut').deep.eq([]);
    expect(declared()).deep.eq([`${POSEIDON}:place:settling`]);
    gsap.globalTimeline.timeScale(1);
    expect(await drive(() => !lifted(face)), 'the settle ends').eq(true);
    expect(declared(), 'the declaration ended with its settle').deep.eq([]);
  }).timeout(CHAIN_BUDGET_MS);

  it('ROAD 1 · BOUNDED BY ITS EVENT: a settle KILLED under a cut takes its declaration with it at once — a declaration never outlives the settle that carries it', async () => {
    const face = faceOf(POSEIDON);
    cleanups.push(() => face.remove());
    const place = startPlace(face, () => false);
    cleanups.push(place.off);
    seedCardReactionHolds(view([]), view([record(601, POSEIDON)]), snapshotRailHolds());
    expect(await drive(() => cardReactionState.chain?.landed === 1 && place.asked.settle === 0), 'the chain stands in its settle beat').eq(true);
    gsap.globalTimeline.pause();
    cutCardReactions('press:again');
    expect(declared(), 'settling').deep.eq([`${POSEIDON}:place:settling`]);
    // Somebody kills the settle (a later lift of the element, an unmount's kill): its `onInterrupt` takes the mark off.
    gsap.killTweensOf(face);
    expect(lifted(face), 'the killed settle takes the mark off').eq(false);
    expect(declared(), 'and the declaration with it').deep.eq([]);
    // A lift nobody declared on the same face from here is FOREIGN — the window closed with its settle.
    face.setAttribute('data-reaction-lifted', '1');
    expect(verdicts(), 'a lift nobody declared after the settle is foreign').deep.eq([`foreign-face:${POSEIDON} (a face lifted in its place that no rise of the chain declared)`]);
    face.removeAttribute('data-reaction-lifted');
  }).timeout(CHAIN_BUDGET_MS);

  it('ROAD 2 · minimised during its lift: the start lifted, then shows no face — the place is asked to settle what it lifted BEFORE the reactor rises at the stage; no lift is left standing', async () => {
    let folded = false;
    let holdOnSettle = false;
    const face = faceOf(POSEIDON);
    cleanups.push(() => face.remove());
    // The opening is minimised during the 220 ms lift: from the lift's first frame the start reports no visible face.
    const place = startPlace(face, () => folded, {
      onLift: () => {
        folded = true;
      },
      onSettle: () => {
        if (holdOnSettle) {
          gsap.globalTimeline.pause();
        }
      },
    });
    cleanups.push(place.off);
    holdOnSettle = true;
    seedCardReactionHolds(view([]), view([record(602, POSEIDON)]), snapshotRailHolds());
    const settling = await drive(() => place.asked.settle === 1 || (trail().includes('reaction:place-faceless') && cardReactionState.phase === 'idle'));
    expect(place.asked.lift, 'the start lifted the face').eq(1);
    expect(trail(), 'the place showed no face after its lift').to.include('reaction:place-faceless');
    expect(settling && place.asked.settle === 1, `the place is asked to settle what it lifted (asked ${JSON.stringify(place.asked)}, phase ${cardReactionState.phase}, lifted ${lifted(face)})`).eq(true);
    // THE STATE: the place's settle in flight (GSAP held) — the face is still the chain's, declared as settling.
    expect(verdicts(), 'the face the place is settling is the chain\'s').deep.eq([]);
    expect(declared(), 'declared as settling').deep.eq([`${POSEIDON}:place:settling`]);
    holdOnSettle = false;
    gsap.globalTimeline.resume();
    expect(await drive(() => cardReactionState.phase === 'idle' && !lifted(face), 8000), `the chain plays out (phase ${cardReactionState.phase})`).eq(true);
    expect(lifted(face), 'no lift is left standing (CI\'s game 599, road 2: `lifted=true settles=0`)').eq(false);
    expect(place.asked.settle, 'settled once').eq(1);
    expect(declared()).deep.eq([]);
    expect(verdicts()).deep.eq([]);
  }).timeout(CHAIN_BUDGET_MS);

  it('ROAD 2 · WITH THE LAYER MOUNTED: the reactor is seated at the stage only once the place\'s face has come down — one card is never in two places, and no state reads otherwise', async () => {
    let folded = false;
    const face = faceOf(POSEIDON);
    cleanups.push(() => face.remove());
    const place = startPlace(face, () => folded, {
      onLift: () => {
        folded = true;
      },
    });
    cleanups.push(place.off);
    const stage = mountedStage(face);
    cleanups.push(stage.off);
    const mark = transferTrailTail(1)[0];
    const since = (): Array<string> => {
      const tail = transferTrailTail(120);
      return tail.slice(tail.indexOf(mark) + 1).map((e) => e.ev);
    };
    const seen = new Set<string>();
    const look = (): void => {
      stage.sync();
      verdicts().forEach((v) => seen.add(v));
    };
    seedCardReactionHolds(view([]), view([record(604, POSEIDON)]), snapshotRailHolds());
    const played = await drive(() => {
      look();
      return since().includes('reaction:rise') && cardReactionState.phase === 'idle';
    }, 12_000);
    look();
    expect(played, `the chain rose at the stage and played out (phase ${cardReactionState.phase}, trail ${since().join(' ')})`).eq(true);
    expect(since(), 'the place showed no face after its lift').to.include('reaction:place-faceless');
    expect(place.asked, 'the place lifted, and was asked to settle what it lifted').deep.eq({lift: 1, settle: 1});
    expect(stage.seatedWhile, 'seated ONCE, after the place\'s face came down (its lift mark off)').deep.eq([null]);
    expect([...seen].filter((v) => v.startsWith('two-instances')), 'never one card lifted in its place AND painted in the layer').deep.eq([]);
    expect([...seen], 'no identity verdict in any state of the chain').deep.eq([]);
    expect(lifted(face)).eq(false);
    expect(declared()).deep.eq([]);
  }).timeout(CHAIN_BUDGET_MS);

  it('ROAD 2 · a cut while the faceless place settles: the settle is the chain\'s through the cut, the stage never rises for the cut run, and the lift comes off', async () => {
    let folded = false;
    let holdOnSettle = true;
    const face = faceOf(POSEIDON);
    cleanups.push(() => face.remove());
    const place = startPlace(face, () => folded, {
      onLift: () => {
        folded = true;
      },
      onSettle: () => {
        if (holdOnSettle) {
          gsap.globalTimeline.pause();
        }
      },
    });
    cleanups.push(place.off);
    seedCardReactionHolds(view([]), view([record(603, POSEIDON)]), snapshotRailHolds());
    expect(await drive(() => place.asked.settle === 1 || cardReactionState.phase === 'idle'), 'the faceless place settles').eq(true);
    expect(place.asked.settle, `asked to settle (${JSON.stringify(place.asked)})`).eq(1);
    cutCardReactions('press:again');
    expect(place.asked.settle, 'the cut asks nothing more of it').eq(1);
    expect(verdicts(), 'still the chain\'s through the cut').deep.eq([]);
    expect(declared()).deep.eq([`${POSEIDON}:place:settling`]);
    holdOnSettle = false;
    gsap.globalTimeline.resume();
    expect(await drive(() => !lifted(face)), 'the settle ends').eq(true);
    await drive(() => false, 300);
    expect(declared(), 'nothing declared — the cut run rose nowhere').deep.eq([]);
    expect(trail().slice(trail().lastIndexOf('reaction:cut')), 'nothing of the cut run rises after the cut').not.to.include('reaction:rise');
    expect(verdicts()).deep.eq([]);
  }).timeout(CHAIN_BUDGET_MS);
});
