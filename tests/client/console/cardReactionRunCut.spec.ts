import {expect} from 'chai';
import {gsap} from 'gsap';
import {CardName} from '@/common/cards/CardName';
import {Resource} from '@/common/Resource';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {CardReactionRecord} from '@/common/models/CardReactionModel';
import {ResourceTransferSpec} from '@/client/console/resourceTransfer/resourceTransferModel';
import {
  beginPanelRewardHold, clearPanelRewardHold, declareHeldAnswers, heldProduction, transferTrailTail,
} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {
  cardReactionAnswerFlight, cutCardReactions, hurryCardReactions, resetCardReactions, seedCardReactionHolds, snapshotRailHolds,
} from '@/client/console/cardReaction/cardReactionDirector';
import {cardReactionState} from '@/client/console/cardReaction/cardReactionStage';
import {reactionIdentitySnapshot, resetReactionIdentity} from '@/client/console/cardReaction/reactionIdentity';
import {liftInPlace, registerReactorPlace, resetReactorPlaces, settleInPlace} from '@/client/console/cardReaction/reactorPlaces';
import {resetReactionTold} from '@/client/console/cardReaction/reactionToldOnStage';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';

/*
 * A CUT RUN NEVER ACTS AGAIN (FREEZE ZERO · B2 — the box's game 3025 on the pin `74910b95e2`, `fp-count2`, class
 * `reaction-identity/foreign-face/stranded-lift`, the harness's `reactionFaceGuard` red). Poseidon answered its own
 * first-action colony IN ITS PLACE in the opening; the player's B «Свернуть» was the chain's second hurry and CUT it
 * inside the standalone step's settle beat. The cut settled the lifted face (its place's first settle). The step's
 * continuation then came back from its beat and RECEDED — with no look at whether its run still stood — and asked the
 * place a second time; the place had consumed its memory of the lift and found no face in a scene that was folding;
 * the identity sentinel read the face that was still inside the CUT's own settle tween as «stranded» and printed a
 * fixed sentence about another face nobody had settled. A dead run had acted.
 *
 * The same construction stood in the attached flight (the attack's M1): its rises and its recedes start through a
 * delayed call that fired whatever had happened meanwhile — a rise after a cut lifted a face nobody would ever settle.
 * And the cut comes by a NAVIGATION as well as by a press (M2).
 *
 * Every red here is placed BY STATE, on clocks the spec holds: the kernel's clock is manual (a beat of the chain waits
 * for a frame of it, so a chain observed in its settle beat stays there until the spec advances it); GSAP's clock is
 * held (paused, or slowed) where a tween or a staggered call must still be in flight at the cut.
 */
const BLUE = 'blue';
const POSEIDON = CardName.POSEIDON;

function view(reactions: ReadonlyArray<CardReactionRecord>): PlayerViewModel {
  return {id: 'p-viewer', thisPlayer: {color: BLUE, tableau: []}, game: {cardReactions: reactions}} as unknown as PlayerViewModel;
}

function record(seq: number, card: CardName, impacts: CardReactionRecord['impacts']): CardReactionRecord {
  return {seq, root: {}, owner: BLUE, kind: 'card', card, channel: 'card-played', printedEffect: 0, impacts};
}

/** A card face on the product's own hook, in the document. */
function faceOf(card: CardName): HTMLElement {
  const el = document.createElement('div');
  el.setAttribute('data-reaction-home', card);
  document.body.appendChild(el);
  return el;
}

type Asked = {emerge: number, settle: number, signals: Array<AbortSignal | undefined>};

/**
 * A place with THE START's semantics, as the pin and today's head write it (`ConsoleStartScene.vue` — the lifted face
 * remembered; the settle consumes the memory, then falls back to a look-up that finds nothing once the scene folds).
 * The director's law must hold for any place: a cut run asks a place NOTHING more.
 */
function startLikePlace(card: CardName, face: HTMLElement, folded: () => boolean): {asked: Asked, off: () => void} {
  const lifted = new Map<CardName, HTMLElement>();
  const asked: Asked = {emerge: 0, settle: 0, signals: []};
  const off = registerReactorPlace({
    id: `start-like:${card}`,
    standsIn: (c) => c === card,
    emergeTarget: async (c, signal?: AbortSignal) => {
      asked.emerge++;
      asked.signals.push(signal);
      lifted.set(c, face);
      await liftInPlace(face);
    },
    settleTarget: async (c) => {
      asked.settle++;
      const el = lifted.get(c);
      lifted.delete(c);
      const shown = el?.isConnected === true ? el : folded() ? undefined : face;
      if (shown !== undefined) {
        await settleInPlace(shown);
      }
    },
    emergedFaceEl: (c) => (c === card && !folded() ? face : undefined),
  });
  return {asked, off};
}

/** A chain at the CALM tempo plays for real: the lift, the read beat, the settle beat — seconds of the beats' own clock. */
const CHAIN_BUDGET_MS = 20_000;

describe('A CUT RUN NEVER ACTS AGAIN — every continuation of a reaction run is the run\'s, and dies with it', () => {
  let clock: ManualFlowClock;
  let warned: Array<string>;
  let realWarn: typeof console.warn;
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
  const identityLines = (from: number): Array<string> => warned.slice(from).filter((line) => line.includes('[reaction-identity]'));
  const trailSinceCut = (): Array<string> => {
    const trail = transferTrailTail(120).map((e) => e.ev);
    return trail.slice(trail.lastIndexOf('reaction:cut'));
  };
  /** The second hurry — by a PRESS (the box's game 3025: B «Свернуть» 736 ms after the first) or by a NAVIGATION (M2). */
  const secondHurry = (road: 'press' | 'navigation'): void => {
    const realNow = performance.now;
    const t0 = realNow.call(performance);
    try {
      hurryCardReactions('press'); // the first hurry: a pace
      performance.now = () => t0 + 500;
      hurryCardReactions('press'); // the same gesture (inside the window) — the press is the player's
      performance.now = () => t0 + (road === 'press' ? 5000 : 900);
      hurryCardReactions(road); // the second hurry: the cut — a navigation 400 ms after the player's press rides it
    } finally {
      performance.now = realNow;
    }
  };

  beforeEach(() => {
    clock = createManualClock(0);
    setFlowClock(clock);
    warned = [];
    realWarn = console.warn;
    console.warn = (...args: Array<unknown>) => {
      warned.push(args.map(String).join(' '));
    };
  });

  afterEach(() => {
    gsap.globalTimeline.timeScale(1);
    gsap.globalTimeline.resume();
    console.warn = realWarn;
    cleanups.splice(0).reverse().forEach((fn) => fn());
    resetCardReactions();
    resetReactionTold();
    resetReactionIdentity();
    resetReactorPlaces();
    clearPanelRewardHold();
    setFlowClock(undefined);
  });

  for (const road of ['press', 'navigation'] as const) {
    it(`the box's game 3025 — a STANDALONE step cut inside its settle beat (by a ${road}) never recedes: the place is asked once (by the cut), no identity line is said`, async () => {
      let folded = false;
      const face = faceOf(POSEIDON);
      cleanups.push(() => face.remove());
      const place = startLikePlace(POSEIDON, face, () => folded);
      cleanups.push(place.off);
      // Poseidon's +1 M€ production for its own colony — nobody declares it: the STANDALONE chain plays it.
      seedCardReactionHolds(view([]), view([record(3025, POSEIDON, [{kind: 'production', resource: Resource.MEGACREDITS, amount: 1, to: BLUE}])]),
        snapshotRailHolds());
      expect(heldProduction('megacredits'), 'the row is held for the chain').eq(1);
      // THE STATE: the token has touched down (the row released, the chain counts it landed) and nothing has asked the
      // place to settle — the step is in its settle beat, and stays there: its next look is a frame of the spec's clock.
      const inSettleBeat = await drive(() => cardReactionState.chain?.landed === 1 && place.asked.settle === 0);
      expect(inSettleBeat, `the chain reached its settle beat (phase ${cardReactionState.phase}, landed ${cardReactionState.chain?.landed}, settles ${place.asked.settle})`).eq(true);
      expect(heldProduction('megacredits'), 'the token has landed').eq(0);
      expect(place.asked.emerge, 'it rose IN ITS PLACE').eq(1);
      expect(reactionIdentitySnapshot().declared.map((d) => `${d.card}:${d.via}`), 'declared in its place').deep.eq([`${POSEIDON}:place`]);
      // B «Свернуть» folds the opening (the place shows no face from here) and is the chain's second hurry; the cut's own
      // settle of the lifted face is still IN FLIGHT (GSAP's clock held) — the mark outlives the decision to settle.
      gsap.globalTimeline.pause();
      folded = true;
      const from = warned.length;
      secondHurry(road);
      expect(trailSinceCut()[0], 'the cut').eq('reaction:cut');
      expect(place.asked.settle, 'the cut settles the face lifted in its place').eq(1);
      // The settle beat would have run out here (240 ms of it, frames given).
      await drive(() => false, 700);
      expect(place.asked.settle, `a cut run asks its place nothing more (trail since the cut: ${trailSinceCut().join(' ')})`).eq(1);
      expect(identityLines(from), 'no identity line about a face the cut itself is settling').deep.eq([]);
      expect(trailSinceCut(), 'nothing of the cut run speaks after the cut').not.to.include('reaction:stranded-lift');
    }).timeout(CHAIN_BUDGET_MS);
  }

  /** Two reactors a host holds the rows of (the play's rail half) — Hartlan Heating's six heat, Media Group's three M€. */
  const seedTwoAttached = (): void => {
    const answer: Array<ResourceTransferSpec> = [{channel: 'stock', resource: 'heat', amount: 6}, {channel: 'stock', resource: 'megacredits', amount: 3}];
    beginPanelRewardHold(answer);
    declareHeldAnswers(answer);
    seedCardReactionHolds(view([]), view([
      record(901, CardName.HARTLAN_HEATING, [{kind: 'stock', resource: Resource.HEAT, amount: 6, to: BLUE}]),
      record(902, CardName.MEDIA_GROUP, [{kind: 'stock', resource: Resource.MEGACREDITS, amount: 3, to: BLUE}]),
    ]), snapshotRailHolds());
  };
  const declaredCards = (): Array<string> => reactionIdentitySnapshot().declared.map((d) => d.card);

  it('M1 · the attached flight\'s STAGGERED RISE: a reactor whose turn had not come at the cut never rises after it — and the one that had is settled once, by the cut', async () => {
    const hartlan = faceOf(CardName.HARTLAN_HEATING);
    const media = faceOf(CardName.MEDIA_GROUP);
    cleanups.push(() => hartlan.remove(), () => media.remove());
    const first = startLikePlace(CardName.HARTLAN_HEATING, hartlan, () => false);
    const second = startLikePlace(CardName.MEDIA_GROUP, media, () => false);
    cleanups.push(first.off, second.off);
    seedTwoAttached();
    const flight = cardReactionAnswerFlight({rows: ['stock:heat', 'stock:megacredits']});
    expect(flight, 'the host gets the flight').is.not.undefined;
    // GSAP's clock slowed fifty times: the second reactor's turn (80 ms of motion) stands four seconds away.
    gsap.globalTimeline.timeScale(0.02);
    void flight?.prepare?.();
    // THE STATE: the first reactor has risen in its place, the second one's turn has not come.
    const between = await drive(() => declaredCards().includes(CardName.HARTLAN_HEATING));
    expect(between, 'the first reactor rose').eq(true);
    expect(second.asked.emerge, 'the second one\'s turn has not come yet').eq(0);
    const from = warned.length;
    cutCardReactions('press:again');
    expect(first.asked.settle, 'the cut settles the face lifted in its place').eq(1);
    gsap.globalTimeline.timeScale(1);
    await drive(() => false, 600);
    expect(second.asked.emerge, 'a reactor of a cut flight never rises after the cut').eq(0);
    expect(declaredCards(), 'nothing is declared after the cut').deep.eq([]);
    expect(Array.from(document.querySelectorAll('[data-reaction-lifted]')).map((el) => el.getAttribute('data-reaction-home')), 'no face stands lifted').deep.eq([]);
    expect(first.asked.settle, 'the risen one is settled ONCE — by the cut').eq(1);
    expect(identityLines(from)).deep.eq([]);
    flight?.onDone?.();
  }).timeout(CHAIN_BUDGET_MS);

  it('M1 · the attached flight\'s STAGGERED RECEDE: a face whose turn had not come at the cut is settled by the cut alone — never receded again after it', async () => {
    const hartlan = faceOf(CardName.HARTLAN_HEATING);
    const media = faceOf(CardName.MEDIA_GROUP);
    cleanups.push(() => hartlan.remove(), () => media.remove());
    const first = startLikePlace(CardName.HARTLAN_HEATING, hartlan, () => false);
    const second = startLikePlace(CardName.MEDIA_GROUP, media, () => false);
    cleanups.push(first.off, second.off);
    seedTwoAttached();
    const flight = cardReactionAnswerFlight({rows: ['stock:heat', 'stock:megacredits']});
    let prepared = false;
    void flight?.prepare?.().then(() => {
      prepared = true;
    });
    expect(await drive(() => prepared), 'both reactors rose and were read').eq(true);
    expect(declaredCards().sort(), 'both stand in their places').deep.eq([CardName.HARTLAN_HEATING, CardName.MEDIA_GROUP].sort());
    // The host's tokens have landed: the flight is done — its settle beat, then the faces recede a beat apart.
    gsap.globalTimeline.timeScale(0.02);
    flight?.onDone?.();
    // THE STATE: the first face has begun its recede (its place asked to settle), the second one's turn has not come.
    const between = await drive(() => first.asked.settle === 1);
    expect(between, 'the first face recedes').eq(true);
    expect(second.asked.settle, 'the second one\'s turn has not come yet').eq(0);
    const from = warned.length;
    cutCardReactions('press:again');
    expect(second.asked.settle, 'the cut settles the face still raised').eq(1);
    gsap.globalTimeline.timeScale(1);
    await drive(() => false, 600);
    expect(second.asked.settle, 'a face of a cut flight is never receded again after the cut').eq(1);
    expect(first.asked.settle, 'the first face is not asked again either').eq(1);
    expect(identityLines(from), 'no identity line after the cut').deep.eq([]);
  }).timeout(CHAIN_BUDGET_MS);

  /*
   * A CUT RUN LEAVES NOTHING THE NEXT RUN STEPS ON. The cut ended the chain while its step still waited in its settle
   * beat; the old continuation kept the chain's «a standalone chain is running» flag up until its own last wait came
   * back — and a chain seeded meanwhile (the next response's reaction) found the flag up, did not start, and the old
   * run's ending would not start it either (it was not the current run any more): the new reactor's row stayed HELD —
   * the rail showing the value before the gain — until some later reaction came along (invariant 16).
   */
  it('a reaction seeded while a cut run still waits in its beat plays AT ONCE — the next run is never stranded behind a dead one', async () => {
    const face = faceOf(POSEIDON);
    cleanups.push(() => face.remove());
    const place = startLikePlace(POSEIDON, face, () => false);
    cleanups.push(place.off);
    seedCardReactionHolds(view([]), view([record(3030, POSEIDON, [{kind: 'production', resource: Resource.MEGACREDITS, amount: 1, to: BLUE}])]),
      snapshotRailHolds());
    expect(await drive(() => cardReactionState.chain?.landed === 1 && place.asked.settle === 0), 'the first chain is in its settle beat').eq(true);
    cutCardReactions('press:again');
    // THE STATE: the cut run's step still waits for the spec's next frame. The next response brings another reaction.
    const tharsis = faceOf(CardName.THARSIS_REPUBLIC);
    cleanups.push(() => tharsis.remove());
    const next = startLikePlace(CardName.THARSIS_REPUBLIC, tharsis, () => false);
    cleanups.push(next.off);
    seedCardReactionHolds(view([]), view([record(3031, CardName.THARSIS_REPUBLIC, [{kind: 'stock', resource: Resource.STEEL, amount: 2, to: BLUE}])]),
      snapshotRailHolds());
    expect(cardReactionState.phase, 'the new chain starts at once').not.eq('idle');
    const played = await drive(() => next.asked.emerge === 1 && cardReactionState.phase === 'idle');
    expect(played, `the new reactor rose and its chain played out (phase ${cardReactionState.phase}, asked ${JSON.stringify(next.asked.emerge)})`).eq(true);
  }).timeout(CHAIN_BUDGET_MS);

  /*
   * …AND A CUT FLIGHT DOES NOT COUNT INTO THE NEXT ONE. «A host flight stands on the stage» was a counter written by
   * hand: the cut zeroed it, the next flight raised it — and the cut flight's own ending, called by its host after the
   * cut, lowered it again. The standalone chain then read «nobody on the stage» while the next flight's faces stood,
   * and rose into the same slots (P82 · H5/H7).
   */
  it('a host flight\'s ending AFTER its run was cut takes nothing from the next flight: a standalone chain still waits for the faces that stand', async () => {
    const hartlan = faceOf(CardName.HARTLAN_HEATING);
    const media = faceOf(CardName.MEDIA_GROUP);
    const poseidon = faceOf(POSEIDON);
    cleanups.push(() => hartlan.remove(), () => media.remove(), () => poseidon.remove());
    const one = startLikePlace(CardName.HARTLAN_HEATING, hartlan, () => false);
    const two = startLikePlace(CardName.MEDIA_GROUP, media, () => false);
    const alone = startLikePlace(POSEIDON, poseidon, () => false);
    cleanups.push(one.off, two.off, alone.off);
    const attach = (seq: number, card: CardName, spec: ResourceTransferSpec, impact: CardReactionRecord['impacts'][number]) => {
      beginPanelRewardHold([spec]);
      declareHeldAnswers([spec]);
      seedCardReactionHolds(view([]), view([record(seq, card, [impact])]), snapshotRailHolds());
      return cardReactionAnswerFlight({rows: [`${spec.channel}:${spec.resource}`]});
    };
    const first = attach(911, CardName.HARTLAN_HEATING, {channel: 'stock', resource: 'heat', amount: 6}, {kind: 'stock', resource: Resource.HEAT, amount: 6, to: BLUE});
    let ready = false;
    void first?.prepare?.().then(() => {
      ready = true;
    });
    expect(await drive(() => ready), 'the first flight stands').eq(true);
    cutCardReactions('press:again');
    const second = attach(912, CardName.MEDIA_GROUP, {channel: 'stock', resource: 'megacredits', amount: 3}, {kind: 'stock', resource: Resource.MEGACREDITS, amount: 3, to: BLUE});
    ready = false;
    void second?.prepare?.().then(() => {
      ready = true;
    });
    expect(await drive(() => ready), 'the second flight stands').eq(true);
    // The FIRST flight's host lets it go now — after its run was cut.
    first?.onDone?.();
    await drive(() => false, 600);
    // A reaction nobody holds: the standalone chain must wait for the second flight's faces to let the stage go.
    seedCardReactionHolds(view([]), view([record(913, POSEIDON, [{kind: 'production', resource: Resource.MEGACREDITS, amount: 1, to: BLUE}])]), snapshotRailHolds());
    await drive(() => alone.asked.emerge > 0, 600);
    expect(alone.asked.emerge, 'the chain does not rise into a stage a host flight still holds').eq(0);
    expect(cardReactionState.waitingOnOther, 'it waits for the host flight').eq(true);
    second?.onDone?.();
  }).timeout(CHAIN_BUDGET_MS);

  it('the place\'s own WAIT is the run\'s: a place asked to bring a reactor forward is handed the run\'s signal, aborted at the cut — a place that waits for its face never lifts for a run that ended', async () => {
    let arrive: () => void = () => {};
    const arrived = new Promise<void>((resolve) => {
      arrive = resolve;
    });
    const asked: Array<AbortSignal | undefined> = [];
    const off = registerReactorPlace({
      id: 'waiting',
      standsIn: (c) => c === POSEIDON,
      // The start's bounded wait for a corporation's face it is still bringing.
      emergeTarget: (_c, signal?: AbortSignal) => {
        asked.push(signal);
        return arrived;
      },
      settleTarget: async () => {},
      emergedFaceEl: () => undefined,
    });
    cleanups.push(off);
    seedCardReactionHolds(view([]), view([record(3026, POSEIDON, [{kind: 'production', resource: Resource.MEGACREDITS, amount: 1, to: BLUE}])]),
      snapshotRailHolds());
    expect(await drive(() => asked.length === 1), 'the place was asked for its face').eq(true);
    cutCardReactions('press:again');
    arrive();
    await drive(() => false, 100);
    expect(asked[0], 'the place holds the run\'s signal').is.not.undefined;
    expect(asked[0]?.aborted, 'aborted by the cut').eq(true);
  }).timeout(CHAIN_BUDGET_MS);
});
