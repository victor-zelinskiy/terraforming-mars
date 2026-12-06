import {expect} from 'chai';
import {gsap} from 'gsap';
import {CardName} from '@/common/cards/CardName';
import {Resource} from '@/common/Resource';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {CardReactionRecord} from '@/common/models/CardReactionModel';
import {ResourceTransferSpec} from '@/client/console/resourceTransfer/resourceTransferModel';
import {beginPanelRewardHold, clearPanelRewardHold, declareHeldAnswers, heldStock, transferTrailTail} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {
  cardReactionAnswerFlight, cutCardReactions, hurryCardReactions, resetCardReactions, seedCardReactionHolds, snapshotRailHolds,
} from '@/client/console/cardReaction/cardReactionDirector';
import {cardReactionState} from '@/client/console/cardReaction/cardReactionStage';
import {reactionIdentitySnapshot, reactionIdentityVerdicts, resetReactionIdentity} from '@/client/console/cardReaction/reactionIdentity';
import {liftInPlace, registerReactorPlace, resetReactorPlaces, settleInPlace} from '@/client/console/cardReaction/reactorPlaces';
import {resetReactionTold} from '@/client/console/cardReaction/reactionToldOnStage';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {installMotionClock, MotionClock} from '../testing/motionClock';

/** The clocks a row waits on — the kernel's and GSAP's, driven by the row (`motionClock`), never the wall's. */
let motion: MotionClock;

/*
 * A CUT RUN NEVER ACTS AGAIN — CUT AT EVERY TICK (FREEZE ZERO · B2, the box's game 3025; the law's own attack, PROBE A – D).
 * The by-name states of `cardReactionRunCut.spec` put the cut where a beat WAITS — in a task. The cut also comes inside a
 * task's microtasks: a watcher's navigation hurry runs in Vue's flush, the layer's unmount, an orphaned end. A run that
 * asked itself when its awaited work SETTLED, not where its body CONTINUED, let a cut queued between the two through:
 *  · on the 3025 road itself the cut run asked Poseidon's place to settle a second time (the cut at 0 – 1 microtasks
 *    after the settle beat's last frame);
 *  · on the way to the rise the dead run declared a reactor after the cut and left it in `liveRisen` — the NEXT
 *    chain's first press, with nothing on screen, turned into a hurry (PL-1799, M4 of game 3025's own road) — and a place
 *    that does not wait lifted a face after the cut that nobody settled (a stranded lift, invariant 16);
 *  · a dead body that came back between two of its waits took the queue of the reaction seeded in the cut's own turn:
 *    the next chain found it empty, and the dead one, refused by the phase's writer, let the rows go with its batch —
 *    held for good, the rail showing the value before the gain.
 *  · and the cut's OWN settle of a face lifted in its place is a tween — the face wears its lift until the tween ends —
 *    while the cut dropped every declaration in its synchronous half: the face stood lifted with nothing declared, and
 *    the identity witness read it as a lift nobody declared (CI's game 599, `foreign-face:Poseidon` — LAW C). A face the
 *    cut is settling stays declared as SETTLING until its settle ends.
 * So the cut is swept over EVERY microtask of each road — the property, never a chosen instant. What is asserted is by
 * state: what the place is asked after the cut, what stays declared (never a standing reactor — only a face mid-settle,
 * and only until its settle ends), what the identity verdicts say right after the cut, what the next chain gets.
 */
const BLUE = 'blue';

function view(reactions: ReadonlyArray<CardReactionRecord>): PlayerViewModel {
  return {id: 'p-viewer', thisPlayer: {color: BLUE, tableau: []}, game: {cardReactions: reactions}} as unknown as PlayerViewModel;
}

function record(seq: number, card: CardName, impacts: CardReactionRecord['impacts']): CardReactionRecord {
  return {seq, root: {}, owner: BLUE, kind: 'card', card, channel: 'card-played', printedEffect: 0, impacts};
}

/** Where the cut stands for an ask of a place: before it, inside its own synchronous half, after it. */
type When = 'before' | 'cut' | 'after';
let now: When = 'before';

/** THE CUT, its synchronous half marked — whatever a place is asked inside it is the cut's own (its one settle). */
function cut(reason: string, then?: () => void): void {
  now = 'cut';
  try {
    cutCardReactions(reason);
  } finally {
    now = 'after';
  }
  then?.();
}

/** `fn` in a microtask queued `k` microtasks deep from now (in the same task). */
function inMicrotask(k: number, fn: () => void): void {
  queueMicrotask(() => (k === 0 ? fn() : inMicrotask(k - 1, fn)));
}

/** Every microtask queued so far — and the ones they queue — runs (no task, no frame of any clock passes). */
async function drainMicrotasks(n = 400): Promise<void> {
  for (let i = 0; i < n; i++) {
    await Promise.resolve();
  }
}

type Asks = Array<{what: 'emerge' | 'settle', when: When}>;

/**
 * A place on the product's own lift: it WAITS for nothing (`honours` false — the DOM's own place, the first action's
 * seat), or it is told the run's end by the run's signal (`honours` true — the start's).
 */
function countingPlace(card: CardName, honours: boolean): {asks: Asks, face: HTMLElement, off: () => void} {
  const face = document.createElement('div');
  face.setAttribute('data-reaction-home', card);
  document.body.appendChild(face);
  const asks: Asks = [];
  const off = registerReactorPlace({
    id: `counting:${card}`,
    standsIn: (c) => c === card,
    emergeTarget: async (_c, signal?: AbortSignal) => {
      asks.push({what: 'emerge', when: now});
      if (honours && signal?.aborted === true) {
        return;
      }
      await liftInPlace(face);
    },
    // The settle ITSELF, as the start's place answers it: its promise names the face it marked — the one face the
    // declaration's hand-over adopts (a settle wrapped in an `async` body hands over none: the face reads as foreign).
    settleTarget: () => {
      asks.push({what: 'settle', when: now});
      return settleInPlace(face);
    },
    emergedFaceEl: (c) => (c === card ? face : undefined),
  });
  return {asks, face, off: () => {
    off();
    face.remove();
  }};
}

const afterCut = (asks: Asks): Array<string> => asks.filter((a) => a.when === 'after').map((a) => a.what);

/** A mark in the transfer trail (its last event — the trail is a bounded ring, so a mark is an event, never an index). */
const trailMark = (): unknown => transferTrailTail(1)[0];
/** The trail's events after `mark` (all it holds when the mark has left the ring). */
const trailAfter = (mark: unknown): Array<string> => {
  const tail = transferTrailTail(60);
  return tail.slice(tail.indexOf(mark as typeof tail[number]) + 1).map((e) => e.ev);
};
const declared = (): Array<string> => reactionIdentitySnapshot().declared
  .map((d) => `${d.card}:${d.via}${d.settling === true ? ':settling' : ''}`);
/** The identity verdicts on the live DOM against the declaration — the sentinel's and the witness's reading. */
const verdicts = (): Array<string> => reactionIdentityVerdicts(document).map((v) => `${v.kind}:${v.card} (${v.why})`);
/**
 * WHAT A CUT LEAVES DECLARED: never a standing reactor — only a face lifted in its place that the cut (or its run's own
 * recede) is SETTLING right now, wearing its settle; and the settle's own end takes it. `faces` are the places' faces.
 */
function expectOnlySettlingDeclared(faces: ReadonlyArray<HTMLElement>, what: string): void {
  const listed = declared();
  expect(listed.filter((d) => !d.endsWith(':settling')), `${what}: no standing reactor stays declared`).deep.eq([]);
  for (const d of listed) {
    const card = d.split(':')[0];
    const face = faces.find((f) => f.getAttribute('data-reaction-home') === card);
    expect(face?.getAttribute('data-reaction-lifted'), `${what}: ${d} is a face mid-settle`).eq('settling');
  }
  // The settle's own end (its tween run to the end) takes the declaration with the mark.
  faces.forEach((face) => gsap.getTweensOf(face).forEach((tween) => tween.progress(1)));
  expect(faces.filter((f) => f.hasAttribute('data-reaction-lifted')).map((f) => f.getAttribute('data-reaction-home')), `${what}: no face stays lifted`).deep.eq([]);
  expect(declared(), `${what}: nothing stays declared once the settles ended`).deep.eq([]);
}

/** The deepest microtask the sweeps cut at — past the rise on every road (checked: the last cut finds the place asked). */
const DEPTHS = 72;

describe('A CUT RUN NEVER ACTS AGAIN — a cut at every microtask of the chain\'s road', () => {
  beforeEach(() => {
    motion = installMotionClock({pageNow: true});
  });
  let clock: ManualFlowClock;
  const cleanups: Array<() => void> = [];
  beforeEach(() => {
    now = 'before';
    clock = createManualClock(0);
    setFlowClock(clock);
  });
  afterEach(() => {
    gsap.globalTimeline.resume();
    cleanups.splice(0).reverse().forEach((fn) => fn());
    resetCardReactions();
    resetReactionTold();
    resetReactionIdentity();
    resetReactorPlaces();
    clearPanelRewardHold();
    setFlowClock(undefined);
  });

  /*
   * THE STANDALONE CHAIN, FROM ITS SEED TO ITS RISE — and the reaction seeded in the cut's own turn (the next response;
   * it rises nowhere here — no layer is mounted — so nothing of it stands on screen): nothing of the cut run is asked,
   * declared or kept; the next chain plays its OWN reaction; a press with nothing on screen is no hurry; and the next
   * cut lets every row go.
   */
  afterEach(() => {
    motion.uninstall();
  });

  for (const honours of [false, true]) {
    for (let k = 0; k <= DEPTHS; k++) {
      it(`seed → rise · a place that ${honours ? 'is told by the run\'s signal' : 'waits for nothing'} · the cut ${k} microtasks after the seed`, async () => {
        const poseidon = countingPlace(CardName.POSEIDON, honours);
        cleanups.push(poseidon.off);
        seedCardReactionHolds(view([]), view([record(4000 + k, CardName.POSEIDON, [{kind: 'production', resource: Resource.MEGACREDITS, amount: 1, to: BLUE}])]),
          snapshotRailHolds());
        inMicrotask(k, () => cut('navigation:again', () => {
          seedCardReactionHolds(view([]), view([record(5000 + k, CardName.THARSIS_REPUBLIC, [{kind: 'stock', resource: Resource.STEEL, amount: 2, to: BLUE}])]),
            snapshotRailHolds());
        }));
        await drainMicrotasks();
        expect(now, 'the cut came').eq('after');
        expect(afterCut(poseidon.asks), `a cut run asks its place nothing after the cut (asked: ${JSON.stringify(poseidon.asks)})`).deep.eq([]);
        // The cut's own settle is still in flight (no task has passed): a face it settles is the chain's (LAW C).
        expect(verdicts(), 'no identity verdict while the cut\'s own settle runs').deep.eq([]);
        // Every face the cut run lifted before the cut, the cut settled.
        const emerged = poseidon.asks.filter((a) => a.what === 'emerge').length;
        const settled = poseidon.asks.filter((a) => a.what === 'settle').length;
        expect(settled, 'no face of the cut run is left lifted').to.be.at.least(emerged);
        expectOnlySettlingDeclared([poseidon.face], 'the cut run');
        // The next chain plays ITS reaction (its row still held — its token has not flown)…
        const trail = transferTrailTail(60).map((e) => e.ev);
        const next = {phase: cardReactionState.phase, chain: cardReactionState.chain?.cards, held: heldStock('steel'), sinceCut: trail.slice(trail.lastIndexOf('reaction:cut')).join(' ')};
        // …nothing of it stands on screen, and nothing the cut run kept may say otherwise (PL-1799)…
        const before = trailMark();
        hurryCardReactions('press');
        const press = trailAfter(before).filter((e) => e.startsWith('reaction:hurry'));
        // …and the next cut lets go of every row a chain held — none is left held with no chain to fly it.
        cut('press:again');
        expect(heldStock('steel'), `nothing stays held past a cut (the next chain was ${JSON.stringify(next)})`).eq(0);
        expect(next.phase, `the next chain plays (the trail since the cut: ${next.sinceCut})`).not.eq('idle');
        expect(next.chain, 'the chain on the state is the next one').deep.eq([CardName.THARSIS_REPUBLIC]);
        expect(next.held, 'the next reaction\'s row is held for its token').eq(2);
        expect(press, 'a press with nothing on stage is ignored').deep.eq(['reaction:hurry-ignored']);
      });
    }
  }

  it('the sweep reaches past the rise (anti-vacuous): the last cut finds the cut run\'s reactor asked for and lifted — and settled by the cut alone', async () => {
    const poseidon = countingPlace(CardName.POSEIDON, false);
    cleanups.push(poseidon.off);
    seedCardReactionHolds(view([]), view([record(4999, CardName.POSEIDON, [{kind: 'production', resource: Resource.MEGACREDITS, amount: 1, to: BLUE}])]),
      snapshotRailHolds());
    inMicrotask(DEPTHS, () => cut('navigation:again'));
    await drainMicrotasks();
    expect(poseidon.asks, 'risen before the cut, settled by the cut').deep.eq([{what: 'emerge', when: 'before'}, {what: 'settle', when: 'cut'}]);
  });

  /*
   * THE HOST FLIGHT'S PREPARE — its places' arrival, its plan, its staggered rises: a cut at any microtask of it leaves
   * nothing of the flight asked, declared or said.
   */
  for (let k = 0; k <= DEPTHS; k++) {
    it(`a host flight's prepare · the cut ${k} microtasks after it began`, async () => {
      const hartlan = countingPlace(CardName.HARTLAN_HEATING, false);
      const media = countingPlace(CardName.MEDIA_GROUP, false);
      cleanups.push(hartlan.off, media.off);
      const answer: Array<ResourceTransferSpec> = [{channel: 'stock', resource: 'heat', amount: 6}, {channel: 'stock', resource: 'megacredits', amount: 3}];
      beginPanelRewardHold(answer);
      declareHeldAnswers(answer);
      seedCardReactionHolds(view([]), view([
        record(7000 + 2 * k, CardName.HARTLAN_HEATING, [{kind: 'stock', resource: Resource.HEAT, amount: 6, to: BLUE}]),
        record(7001 + 2 * k, CardName.MEDIA_GROUP, [{kind: 'stock', resource: Resource.MEGACREDITS, amount: 3, to: BLUE}]),
      ]), snapshotRailHolds());
      const flight = cardReactionAnswerFlight({rows: ['stock:heat', 'stock:megacredits']});
      expect(flight, 'the host gets the flight').is.not.undefined;
      void flight?.prepare?.();
      let cutMark: unknown;
      inMicrotask(k, () => {
        cut('press:again');
        cutMark = trailMark();
      });
      await drainMicrotasks();
      expect(now, 'the cut came').eq('after');
      expect([...afterCut(hartlan.asks), ...afterCut(media.asks)], 'a cut flight asks its places nothing after the cut').deep.eq([]);
      expect(verdicts(), 'no identity verdict while the cut\'s own settles run').deep.eq([]);
      const spoken = trailAfter(cutMark).filter((e) => e.startsWith('reaction:'));
      expect(spoken, 'nothing of the cut flight speaks after the cut').deep.eq([]);
      expectOnlySettlingDeclared([hartlan.face, media.face], 'the cut flight');
      flight?.onDone?.();
    });
  }

  /*
   * THE BOX'S GAME 3025 — the standalone step in its SETTLE BEAT, the beat's time up on the frame the spec gives it, and
   * the cut queued in that frame's microtasks (a navigation hurry from a watcher's flush): the place is asked to settle
   * once at every depth — by the step's recede when the beat ran out first, by the cut otherwise, never by both.
   */
  for (let k = 0; k <= 8; k++) {
    it(`the box's game 3025 · the settle beat's last frame, the cut ${k} microtasks into it: the place is asked to settle once, never after the cut`, async () => {
      const poseidon = countingPlace(CardName.POSEIDON, true);
      cleanups.push(poseidon.off);
      const realNow = performance.now;
      try {
        seedCardReactionHolds(view([]), view([record(3025, CardName.POSEIDON, [{kind: 'production', resource: Resource.MEGACREDITS, amount: 1, to: BLUE}])]),
          snapshotRailHolds());
        // Frames of the kernel's clock while real time passes, until the step stands in its settle beat: the token has
        // landed and nothing has asked the place to settle.
        const end = realNow.call(performance) + 6000;
        const inSettleBeat = (): boolean => cardReactionState.chain?.landed === 1 && poseidon.asks.every((a) => a.what !== 'settle');
        while (!inSettleBeat() && realNow.call(performance) < end) {
          clock.advance(16);
          await motion.advance(5);
        }
        expect(inSettleBeat(), `in the settle beat (phase ${cardReactionState.phase}, landed ${cardReactionState.chain?.landed})`).eq(true);
        // The cut's own settle must still be in flight when the dead run would come back (GSAP's clock held).
        gsap.globalTimeline.pause();
        // The beat's last frame: its time is up on THIS frame (the beat measures `performance.now`)…
        const t0 = realNow.call(performance);
        performance.now = () => t0 + 100_000;
        clock.advance(64);
        // …and the cut comes in that frame's microtasks.
        inMicrotask(k, () => cut('navigation:again'));
        await drainMicrotasks(60);
        expect(now, 'the cut came').eq('after');
        // Once: by the step's own recede when its beat ran out before the cut came, else by the cut — never after it.
        const settles = poseidon.asks.filter((a) => a.what === 'settle').map((a) => a.when);
        expect(settles.length, `the place is asked to settle once (asked: ${settles.join(', ')})`).eq(1);
        expect(afterCut(poseidon.asks), 'a cut run asks its place nothing after the cut').deep.eq([]);
        // Whichever settled it — the step's recede or the cut — that settle is in flight (GSAP held): still the chain's.
        expect(verdicts(), `no identity verdict while the face settles (settled by: ${settles.join(', ')})`).deep.eq([]);
        expect(declared(), 'the face is declared as settling').deep.eq([`${CardName.POSEIDON}:place:settling`]);
      } finally {
        performance.now = realNow;
      }
    }).timeout(12_000);
  }
});
