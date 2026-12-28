import {expect} from 'chai';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {CardName} from '@/common/cards/CardName';
import {CardResource} from '@/common/CardResource';
import {Resource} from '@/common/Resource';
import {CardReactionRecord} from '@/common/models/CardReactionModel';
import {RailAnswerFlight} from '@/client/console/resourceTransfer/railReward';
import {ResourceTransferSpec} from '@/client/console/resourceTransfer/resourceTransferModel';
import {
  beginPanelRewardHold, clearPanelRewardHold, declareHeldAnswers, heldCardResource, heldProduction, heldStock, releasePanelRewardHold, surfaceHoldsTokens,
  transferTrailTail,
} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {
  cardReactionAnswerFlight, cardReactionHurried, cardReactionPending, cardReactionTellsTableAnswer, cardReactionWaitsForTheBoard, composeAnswerFlights, cutCardReactions, exactShare, hurryCardReactions, markReactionCause,
  openReactionSeedBlock, reactionDeclarationBlock, reserveCardReaction, resetCardReactions, rivalReactionPending, rivalSpecsOf, seedCardReactionHolds, snapshotRailHolds,
} from '@/client/console/cardReaction/cardReactionDirector';
import {reactionGroupOf} from '@/client/console/cardReaction/cardReactionModel';
import {cardReactionState, registerCardReactionStage} from '@/client/console/cardReaction/cardReactionStage';
import {reactionToldOnStage, resetReactionTold} from '@/client/console/cardReaction/reactionToldOnStage';
import {activeAnimationHoldLabels} from '@/client/components/presentation/animationHold';
import {reduceMotionOverrideState} from '@/client/utils/reducedMotion';
import {reactionIdentitySnapshot, resetReactionIdentity} from '@/client/console/cardReaction/reactionIdentity';
import {registerReactorPlace, resetReactorPlaces} from '@/client/console/cardReaction/reactorPlaces';
import {cardReactionScopeState} from '@/client/console/cardReaction/cardReactionScope';
import {installMotionClock, MotionClock} from '../testing/motionClock';
import {storyBookSnapshot} from '@/client/console/story/storyBook';
import {unbalanced} from '@/common/diagnostics/stories';

/*
 * «СРАБАТЫВАНИЕ КАРТЫ — ОДИН ФРЕЙМВОРК» — the director's two shapes without a stage: a record whose rows a host
 * holds is ATTACHED (the host's flight asks for the reactor; the tokens are the record's shares; a missing face
 * degrades by name, nothing hangs); a record nobody holds is STANDALONE (held here, released by the chain — or at
 * once by A / B); a record is claimed once; reduced motion holds nothing.
 */
const BLUE = 'blue';

function record(seq: number, over: Partial<CardReactionRecord> = {}): CardReactionRecord {
  return {
    seq, root: {}, owner: BLUE, kind: 'corporation', card: CardName.HARTLAN_HEATING, channel: 'card-played',
    impacts: [{kind: 'stock', resource: Resource.HEAT, amount: 6, to: BLUE}, {kind: 'production', resource: Resource.MEGACREDITS, amount: 1, to: BLUE}],
    ...over,
  };
}

function view(reactions: ReadonlyArray<CardReactionRecord>, id = 'p-viewer'): PlayerViewModel {
  return {
    id,
    thisPlayer: {color: BLUE, tableau: []},
    game: {cardReactions: reactions},
  } as unknown as PlayerViewModel;
}

/** A face SEATED at the stage (no stage in this bundle: the layer's own state, stood by hand) — a reaction on screen. */
function standFaceOnStage(seq: number, card: CardName = CardName.HARTLAN_HEATING): void {
  cardReactionState.faces = [{key: `stood-${seq}`, name: card, seq, kind: 'corporation', seat: {left: 0, top: 0, width: 300, height: 420}, warm: false} as typeof cardReactionState.faces[number]];
}

describe('cardReactionDirector — attached to a host, or standalone', () => {
  afterEach(() => {
    // EVERY STORY OF THE REACTIONS IS ENDED ONCE, whatever the test did to the chain (a cut mid-flight, no stage, a hurry):
    // what the book counted balances, and nothing stands open under a chain that is over.
    const book = storyBookSnapshot();
    expect(unbalanced(book.tally, book.open), 'the story book of the reactions').deep.eq([]);
    reduceMotionOverrideState.enabled = false;
    cardReactionScopeState.scope = 'mine';
    resetCardReactions();
    resetReactionTold();
    resetReactionIdentity();
    clearPanelRewardHold();
  });

  it('a record nobody holds is held HERE (the rows keep their pre-reaction value) and a CUT releases it at once', () => {
    const before = snapshotRailHolds();
    seedCardReactionHolds(view([]), view([record(1)]), before);
    expect(heldStock('heat'), 'the heat row is held for the chain').eq(6);
    expect(heldProduction('megacredits')).eq(1);
    expect(cardReactionPending()).is.true;
    cutCardReactions();
    expect(heldStock('heat')).eq(0);
    expect(heldProduction('megacredits')).eq(0);
    expect(cardReactionPending()).is.false;
  });

  it('a HURRY is a pace, never a cut (the owner, 2026-10-27): the first press keeps every hold and the chain; the same gesture reported twice is one hurry; a LATER second press completes at once', () => {
    const before = snapshotRailHolds();
    seedCardReactionHolds(view([]), view([record(60)]), before);
    expect(heldStock('heat')).eq(6);
    // The chain stands ON STAGE — a face seated (stood here by hand: no stage in this bundle). A hurry is a press while a
    // reaction is on screen; a press while the chain still waits is the next test's.
    cardReactionState.phase = 'paying';
    standFaceOnStage(60);
    hurryCardReactions('press');
    expect(cardReactionHurried(), 'hurried').is.true;
    expect(cardReactionState.hurried).is.true;
    expect(heldStock('heat'), 'nothing released — the chain still plays, at the hurry pace').eq(6);
    expect(cardReactionPending()).is.true;
    // A press that opens a sheet reports as a press AND a navigation — within the window it is ONE gesture.
    hurryCardReactions('navigation');
    expect(heldStock('heat'), 'still held').eq(6);
    expect(cardReactionPending()).is.true;
    // A later press is the SECOND hurry: the cut.
    const realNow = performance.now;
    performance.now = () => realNow.call(performance) + 5000;
    try {
      hurryCardReactions('press');
    } finally {
      performance.now = realNow;
    }
    expect(heldStock('heat'), 'released at once').eq(0);
    expect(cardReactionPending()).is.false;
    expect(cardReactionHurried(), 'the hurry is forgotten with the chain').is.false;
  });

  it('P64 · PL-1799 — NOTHING ON STAGE, NOTHING TO HURRY: presses and navigations while the chain still WAITS (a sitting\'s gates, a decision) answer that surface — the chain keeps its holds, is not hurried, and a later press is no cut', () => {
    const before = snapshotRailHolds();
    seedCardReactionHolds(view([]), view([record(61, {card: CardName.TERRAFORMING_DEAL, kind: 'card', channel: 'tr-increase',
      impacts: [{kind: 'stock', resource: Resource.MEGACREDITS, amount: 4, to: BLUE}]})]), before);
    expect(cardReactionState.phase, 'the chain waits for what stands before it').eq('waiting');
    // (Counted from this test's own mark: the trail is a bounded ring, and an earlier spec's events leave it meanwhile.)
    const mark = transferTrailTail(1)[0];
    const count = (ev: string, reason?: RegExp) => transferTrailTail(80).slice(transferTrailTail(80).indexOf(mark) + 1).filter((e) => e.ev === ev &&
      (reason === undefined || reason.test(String((e.detail as {reason?: string} | undefined)?.reason)))).length;
    const ignoredBefore = count('reaction:hurry-ignored');
    const cutsBefore = count('reaction:cut', /again/);
    expect(heldStock('megacredits')).eq(4);
    const realNow = performance.now;
    try {
      // The sitting opens (a navigation), then two gate answers seconds apart — the old road: hurry, then CUT.
      hurryCardReactions('navigation');
      performance.now = () => realNow.call(performance) + 5000;
      hurryCardReactions('press');
      performance.now = () => realNow.call(performance) + 10000;
      hurryCardReactions('press');
    } finally {
      performance.now = realNow;
    }
    expect(cardReactionHurried(), 'never hurried unseen').is.false;
    expect(heldStock('megacredits'), 'the row stays held for the chain\'s own story').eq(4);
    expect(cardReactionPending(), 'the chain is still owed').is.true;
    expect(count('reaction:hurry-ignored') - ignoredBefore, 'named — the product navigation, then the waiting chain once').eq(2);
    expect(count('reaction:cut', /again/) - cutsBefore, 'no cut').eq(0);
    // PLANNED is not SHOWN: `rising` is written when the chain is planned, before any face is seated — a press then
    // (the sitting's «adjourn») is still not about the reaction.
    cardReactionState.phase = 'rising';
    hurryCardReactions('press');
    expect(cardReactionHurried(), 'phase rising with no face on screen — no hurry').is.false;
    // Once a face stands the press is the player's: the pace, then the cut — the law of the test above.
    standFaceOnStage(61, CardName.TERRAFORMING_DEAL);
    hurryCardReactions('press');
    expect(cardReactionHurried(), 'a press while it plays hurries').is.true;
  });

  it('P64 · PL-1799 — THE PRODUCT MOVED THE SCREEN, NOT THE PLAYER: a navigation with no press of the player in its gesture window (the sitting back from the board story) is no hurry while the chain plays; the player press is, and its own navigation rides it', () => {
    seedCardReactionHolds(view([]), view([record(62)]), snapshotRailHolds());
    cardReactionState.phase = 'paying';
    standFaceOnStage(62);
    const realNow = performance.now;
    try {
      hurryCardReactions('navigation');
      expect(cardReactionHurried(), 'a navigation nobody pressed for spends no pace').is.false;
      performance.now = () => realNow.call(performance) + 3000;
      hurryCardReactions('press');
      expect(cardReactionHurried(), 'the player press is the pace').is.true;
      performance.now = () => realNow.call(performance) + 3200;
      hurryCardReactions('navigation');
      expect(cardReactionPending(), 'the press own navigation is the same gesture — no cut').is.true;
      expect(heldStock('heat'), 'still held').eq(6);
    } finally {
      performance.now = realNow;
    }
  });

  it('TOLD BY THE SCENE (iteration 4): an OWN record this block admits is marked for the feed by its chain root, seat and source — a rival\'s is not, no stage marks nothing, reduced motion marks nothing', () => {
    const LAW = 'RDX_GREENS_FORESTRY_SUPPORT' as CardName;
    const law = record(70, {kind: 'resolution', card: LAW, root: {actionId: 700, player: BLUE}, channel: 'tile-placed', impacts: [
      {kind: 'stock', resource: Resource.MEGACREDITS, amount: 4, to: BLUE}, {kind: 'stock', resource: Resource.PLANTS, amount: 2, to: BLUE},
    ]});
    const rival = record(71, {owner: 'red', root: {actionId: 701, player: 'red'}, impacts: [{kind: 'stock', resource: Resource.HEAT, amount: 6, to: 'red'}]});
    // No stage mounted: nothing can be played, so nothing is told — the feed keeps the card.
    seedCardReactionHolds(view([]), view([law]), snapshotRailHolds());
    expect(reactionToldOnStage(700, BLUE, LAW), 'no stage — not told').is.false;
    cutCardReactions();
    const unregister = registerCardReactionStage({faceEl: () => null, stageRect: () => ({left: 0, top: 0, width: 1920, height: 1080})});
    try {
      seedCardReactionHolds(view([]), view([record(72, {kind: 'resolution', card: LAW, root: {actionId: 702, player: BLUE}, channel: 'tile-placed', impacts: law.impacts}), rival]), snapshotRailHolds());
      expect(reactionToldOnStage(702, BLUE, LAW), 'the law\'s payout is the scene\'s to tell').is.true;
      expect(reactionToldOnStage(702, BLUE, 'RDX_OTHER'), 'another source under the same root is not').is.false;
      expect(reactionToldOnStage(703, BLUE, LAW), 'another chain is not').is.false;
      expect(reactionToldOnStage(701, 'red', CardName.HARTLAN_HEATING), 'a rival\'s reaction keeps its card').is.false;
      // ATTACHED: a host that DECLARED the rows plays the reactor only when it ASKS for the flight — told at the claim,
      // never at the attach (a declared row nobody asks for keeps the feed's card).
      cutCardReactions();
      resetReactionTold();
      const answer: Array<ResourceTransferSpec> = [{channel: 'stock', resource: 'megacredits', amount: 4}, {channel: 'stock', resource: 'plants', amount: 2}];
      beginPanelRewardHold(answer);
      declareHeldAnswers(answer);
      seedCardReactionHolds(view([]), view([record(75, {kind: 'resolution', card: LAW, root: {actionId: 705, player: BLUE}, channel: 'tile-placed', impacts: law.impacts})]), snapshotRailHolds());
      expect(cardReactionPending(), 'nothing of ours stands — the host holds the rows').is.false;
      expect(reactionToldOnStage(705, BLUE, LAW), 'attached — the host declared the rows: it presents the payout; told at the seed (PL-1090: timely for the feed)').is.true;
      const flight = cardReactionAnswerFlight({rows: ['stock:megacredits', 'stock:plants']});
      expect(flight, 'the host gets the flight').is.not.undefined;
      flight?.onDone?.();
      cutCardReactions();
      reduceMotionOverrideState.enabled = true;
      seedCardReactionHolds(view([]), view([record(74, {root: {actionId: 704, player: BLUE}})]), snapshotRailHolds());
      expect(reactionToldOnStage(704, BLUE, CardName.HARTLAN_HEATING), 'reduced motion plays nothing — the feed tells it').is.false;
    } finally {
      unregister();
    }
  });

  it('a hurry with nothing playing is nothing', () => {
    hurryCardReactions('press');
    expect(cardReactionHurried()).is.false;
    expect(cardReactionState.hurried).is.false;
  });

  it('a record whose rows a host holds AS A PROMISED ANSWER is ATTACHED — nothing held here; the host\'s flight takes it, with the record\'s own tokens', async () => {
    const before = snapshotRailHolds();
    const risesUntold = storyBookSnapshot().tally['card:reactor-rise']?.untold['not-measured@painted'] ?? 0;
    // The host (the play's rail half) seeded its answer in this very block — and DECLARED it as the table's answer.
    const answer: Array<ResourceTransferSpec> = [{channel: 'stock', resource: 'heat', amount: 6}, {channel: 'production', resource: 'megacredits', amount: 1}];
    beginPanelRewardHold(answer);
    declareHeldAnswers(answer);
    seedCardReactionHolds(view([]), view([record(2)]), before);
    expect(heldStock('heat'), 'held by the host, not twice').eq(6);
    expect(cardReactionPending(), 'nothing of ours stands').is.false;
    const flight = cardReactionAnswerFlight({rows: ['stock:heat', 'production:megacredits']});
    expect(flight, 'the host gets a flight').is.not.undefined;
    await flight?.prepare?.();
    // No stage in this bundle: the reactor cannot be painted — the group degrades BY NAME and the tokens tick.
    expect(cardReactionState.degraded).to.include(CardName.HARTLAN_HEATING);
    // …and it is a story of the book, said in every build (stage 8) — until 2026-12-25 a line of the development build alone.
    expect(storyBookSnapshot().tally['card:reactor-rise']?.untold['not-measured@painted'] ?? 0, 'the reactor did not come forward').to.be.greaterThan(risesUntold);
    const tokens = flight?.tokensOf?.({channel: 'stock', resource: 'heat', amount: 6}) ?? [];
    expect(tokens.map((t) => t.amount), 'a wave of six off the printed heat').deep.eq([1, 1, 1, 1, 1, 1]);
    expect(flight?.originOf(tokens[0]), 'no face → no birth place (the row ticks)').is.undefined;
    flight?.onDone?.();
    // A second ask finds nothing — the record was claimed by the first flight.
    expect(cardReactionAnswerFlight({rows: ['stock:heat']})).is.undefined;
  });

  it('P64 · GF — A PLACE THAT SHOWS NO FACE IS NO PLACE: a registered host that promises the card but paints no face (the start shelf parked behind the same play\'s draw) hands the reactor to the stage — born on the stage face, never ticking with no cause', async () => {
    const deal = CardName.TERRAFORMING_DEAL;
    const emerged: Array<string> = [];
    const unplace = registerReactorPlace({
      id: 'faceless',
      standsIn: (card) => card === deal,
      emergeTarget: async (card) => {
        emerged.push(card);
      },
      settleTarget: async () => {},
      emergedFaceEl: () => undefined,
    });
    const face = document.createElement('div');
    document.body.appendChild(face);
    const unstage = registerCardReactionStage({faceEl: () => face, stageRect: () => ({left: 0, top: 0, width: 1920, height: 1080})});
    try {
      const answer: Array<ResourceTransferSpec> = [{channel: 'stock', resource: 'megacredits', amount: 6}];
      beginPanelRewardHold(answer);
      declareHeldAnswers(answer);
      seedCardReactionHolds(view([]), view([record(80, {kind: 'card', card: deal, channel: 'tr-increase', printedEffect: 0,
        impacts: [{kind: 'stock', resource: Resource.MEGACREDITS, amount: 6, to: BLUE}]})]), snapshotRailHolds());
      const flight = cardReactionAnswerFlight({rows: ['stock:megacredits']});
      expect(flight, 'the host gets the flight').is.not.undefined;
      await flight?.prepare?.();
      expect(emerged, 'the place was asked first').deep.eq([deal]);
      const trail = transferTrailTail(40).map((e) => e.ev);
      expect(trail, 'the faceless place is named in the trail').to.include('reaction:place-faceless');
      expect(trail, '…and the reactor rose at the stage').to.include('reaction:rise');
      const declared = reactionIdentitySnapshot().declared.filter((d) => d.card === deal);
      expect(declared.map((d) => d.via), 'ONE live reactor, at the stage — the place\'s declaration is let go').deep.eq(['seat']);
      expect(cardReactionState.degraded ?? '', 'nothing degraded — the stage face is the birth place').not.to.include(deal);
      flight?.onDone?.();
    } finally {
      unstage();
      unplace();
      face.remove();
      resetReactorPlaces();
    }
  }).timeout(20_000); // (the face is waited for in real time: a budget, never a timing)

  /*
   * THE FACE OWES ITS SURFACE THE TOKENS IT IS ABOUT TO BEAR (FREEZE ZERO · #184 — CI's autopilot on `c975ec4ff6`, game
   * 11: Poseidon's reaction to its own first-action colony rose IN its place in the start, held its read beat, and the
   * player's B collapsed the start in that beat — the token was born over a surface that was gone,
   * `transfer/surface-folded/birth/production/megacredits`). Nothing was registered on the surface between the rise
   * and the first token's birth, so the collapse (`collapseWorkspace` — it waits for a band surface that HOLDS tokens)
   * saw a clear surface. The face owes them from the moment it is known — before its effect row is lit — until the last
   * has LEFT it; then the surface is clear again.
   */
  it('#184 — a reactor risen IN ITS PLACE owes its surface the tokens: the surface holds them through the read beat, and is clear once the chain is over', async () => {
    // (The chain's clocks — the kernel's, GSAP's and the page's now — under the row's hand: it walks to each state.)
    const motion = installMotionClock({pageNow: true});
    try {
      await risenInItsPlace(motion);
    } finally {
      motion.uninstall();
    }
  });

  async function risenInItsPlace(motion: MotionClock): Promise<void> {
    const corp = CardName.POSEIDON;
    const surface = document.createElement('div');
    surface.className = 'con-ws';
    const seat = document.createElement('div');
    surface.appendChild(seat);
    document.body.appendChild(surface);
    const unplace = registerReactorPlace({
      id: 'start-seat',
      standsIn: (card) => card === corp,
      emergeTarget: async () => {},
      settleTarget: async () => {},
      emergedFaceEl: (card) => card === corp ? seat : undefined,
    });
    const stageFace = document.createElement('div');
    document.body.appendChild(stageFace);
    const unstage = registerCardReactionStage({faceEl: () => stageFace, stageRect: () => ({left: 0, top: 0, width: 1920, height: 1080})});
    // (THIS reactor's rise — the trail outlives a test, and an earlier one's rise of the same card stands in it: read
    // only what came after this test's own mark. The trail is a bounded ring — the mark is an event, never an index.)
    const mark = transferTrailTail(1)[0];
    const risen = () => {
      const tail = transferTrailTail(80);
      return tail.slice(tail.indexOf(mark) + 1).some((e) => e.ev === 'reaction:rise' && (e.detail as {card?: string} | undefined)?.card === corp);
    };
    try {
      seedCardReactionHolds(view([]), view([record(84, {kind: 'corporation', card: corp, printedEffect: 0,
        impacts: [{kind: 'production', resource: Resource.MEGACREDITS, amount: 1, to: BLUE}]})]), snapshotRailHolds());
      await motion.until(risen, 'the reactor rose in its place', 6_000);
      expect(reactionIdentitySnapshot().declared.filter((d) => d.card === corp).map((d) => d.via), 'in its place, not at the stage').deep.eq(['place']);
      expect(surfaceHoldsTokens(surface), 'the read beat: the surface holds the tokens its face owes').eq(true);
      await motion.until(() => cardReactionState.phase === 'idle', 'the chain played out', 12_000);
      expect(surfaceHoldsTokens(surface), 'the tokens left: the surface is clear').eq(false);
    } finally {
      unstage();
      unplace();
      surface.remove();
      stageFace.remove();
      resetReactorPlaces();
    }
  }

  /** This page lays its boxes out (jsdom gives every one 0×0, and a page like that has no place to wait for). Returns the undo. */
  function pageLaysOut(): () => void {
    document.body.getBoundingClientRect = () => ({left: 0, top: 0, width: 1920, height: 1080, right: 1920, bottom: 1080, x: 0, y: 0}) as DOMRect;
    return () => {
      delete (document.body as {getBoundingClientRect?: unknown}).getBoundingClientRect;
    };
  }

  /*
   * A CHAIN THAT WAITS FOR ITS PLACE HOLDS NOBODY (CI's autopilot, the bottle's game 300018, 2026-12-25): the satellite a reaction
   * pays stood under the workspace of an action, the action asked its next question, and the question's plate rises only over a
   * page with no animation standing — the chain's hold stood, and the two waited for each other for twelve seconds.
   */
  it('a reaction with nowhere to land yet stands in nobody\'s way: no hold while it waits, and it plays once its place is seen', async () => {
    const restore = pageLaysOut();
    const motion = installMotionClock({pageNow: true});
    const stageFace = document.createElement('div');
    document.body.appendChild(stageFace);
    const unstage = registerCardReactionStage({faceEl: () => stageFace, stageRect: () => ({left: 0, top: 0, width: 1920, height: 1080})});
    const held = (): boolean => activeAnimationHoldLabels().some((label) => label.startsWith('card-reaction'));
    let satellite: HTMLElement | undefined;
    try {
      seedCardReactionHolds(view([]), view([record(91, {kind: 'card', card: CardName.MEDICAL_INSTITUTE, printedEffect: 0,
        impacts: [{kind: 'card-resource', resource: CardResource.MICROBE, amount: 1, target: CardName.PSYCHROPHILES, to: BLUE}]})]), snapshotRailHolds());
      await motion.until(() => cardReactionState.waitsForPlace, 'the chain waits for its place', 20_000);
      expect(cardReactionPending(), 'it is still owed').to.equal(true);
      for (let ms = 0; ms < 6_000; ms += 500) {
        await motion.advance(500);
        expect(held(), `nothing of it plays: no hold stands (${ms} ms)`).to.equal(false);
      }
      satellite = document.createElement('div');
      satellite.className = 'con-res-aux__cell';
      satellite.dataset.auxResource = 'microbe';
      satellite.getBoundingClientRect = () => ({left: 40, top: 600, width: 60, height: 60, right: 100, bottom: 660, x: 40, y: 600}) as DOMRect;
      document.body.appendChild(satellite);
      await motion.until(() => cardReactionState.phase !== 'waiting', 'the board is back: the card answers', 5_000);
      expect(cardReactionState.phase).to.not.equal('idle');
      expect(held(), '…and a chain that plays holds the feed as ever').to.equal(true);
    } finally {
      cutCardReactions();
      unstage();
      satellite?.remove();
      stageFace.remove();
      restore();
      motion.uninstall();
    }
  });

  it('…and on a page that lays nothing out it waits for no place: the card answers at once (the pilot\'s game 315012)', async () => {
    const motion = installMotionClock({pageNow: true});
    const stageFace = document.createElement('div');
    document.body.appendChild(stageFace);
    const unstage = registerCardReactionStage({faceEl: () => stageFace, stageRect: () => ({left: 0, top: 0, width: 1920, height: 1080})});
    let waited = false;
    try {
      seedCardReactionHolds(view([]), view([record(92, {kind: 'card', card: CardName.MEDICAL_INSTITUTE, printedEffect: 0,
        impacts: [{kind: 'card-resource', resource: CardResource.MICROBE, amount: 1, target: CardName.PSYCHROPHILES, to: BLUE}]})]), snapshotRailHolds());
      await motion.until(() => {
        waited ||= cardReactionState.waitsForPlace;
        return cardReactionState.phase !== 'idle' && cardReactionState.phase !== 'waiting';
      }, 'the card answers', 20_000);
      expect(waited).to.equal(false);
    } finally {
      cutCardReactions();
      unstage();
      stageFace.remove();
      motion.uninstall();
    }
  });

  /*
   * THE PHASE BELONGS TO THE RUN THAT WROTE IT (the bottle's opening 500002, 2026-12-26): the last prelude paid two answers — one
   * flown by its host, one that waited for the board to land on. The host's flight wrote `receding` over the chain's `waiting`
   * and never gave it back, because the chain still stood; the start waited for a reaction «receding» for good, the reaction for
   * the board the start covered, and the first action's question behind both.
   */
  it('a host\'s flight that ends gives the stage back to the chain that waits: the word on the state is the waiting chain\'s again', async () => {
    const restore = pageLaysOut();
    const motion = installMotionClock({pageNow: true});
    const stageFace = document.createElement('div');
    document.body.appendChild(stageFace);
    const unstage = registerCardReactionStage({faceEl: () => stageFace, stageRect: () => ({left: 0, top: 0, width: 1920, height: 1080})});
    try {
      const before = snapshotRailHolds();
      const answer: Array<ResourceTransferSpec> = [{channel: 'stock', resource: 'heat', amount: 6}, {channel: 'production', resource: 'megacredits', amount: 1}];
      beginPanelRewardHold(answer);
      declareHeldAnswers(answer);
      seedCardReactionHolds(view([]), view([record(93), record(94, {kind: 'card', card: CardName.MEDICAL_INSTITUTE, printedEffect: 0,
        impacts: [{kind: 'card-resource', resource: CardResource.MICROBE, amount: 1, target: CardName.PSYCHROPHILES, to: BLUE}]})]), before);
      await motion.until(() => cardReactionState.waitsForPlace, 'the chain waits for its place', 20_000);
      expect(cardReactionWaitsForTheBoard(), 'no workspace owes its leave to it').to.equal(true);
      const flight = cardReactionAnswerFlight({rows: ['stock:heat', 'production:megacredits']});
      expect(flight, 'the host gets its flight').is.not.undefined;
      let prepared = false;
      void Promise.resolve(flight?.prepare?.()).then(() => {
        prepared = true;
      });
      await motion.until(() => prepared, 'the host\'s reactor stands on the stage', 20_000);
      expect(cardReactionTellsTableAnswer(), 'the answer is being told').to.equal(true);
      expect(cardReactionWaitsForTheBoard(), 'and a workspace waits for it').to.equal(false);
      flight?.onDone?.();
      await motion.until(() => cardReactionState.faces.every((f) => f.warm === true), 'the host\'s reactor has left the stage', 20_000);
      await motion.advance(1_000);
      expect(cardReactionState.waitsForPlace, 'the chain still waits').to.equal(true);
      expect(cardReactionState.phase).to.equal('waiting');
      expect(cardReactionWaitsForTheBoard(), 'the workspace that covers the board may leave').to.equal(true);
      expect(cardReactionTellsTableAnswer(), 'and the next question may stand').to.equal(false);
    } finally {
      cutCardReactions();
      unstage();
      stageFace.remove();
      restore();
      motion.uninstall();
    }
  });

  /*
   * THE CARD THAT PAYS IS ON STAGE (CI's autopilot, the browser's game 300008, 2026-12-25): a neighbour's tile pays the owner of
   * Lava Flows 1 M€ the card never prints. The card rose, a number changed, the card left — «nothing on screen to be born on».
   */
  it('a token the reactor prints no icon for is born off the reactor\'s own face — never out of nothing', async () => {
    const motion = installMotionClock({pageNow: true});
    const stageFace = document.createElement('div');
    stageFace.getBoundingClientRect = () => ({left: 300, top: 100, width: 300, height: 420, right: 600, bottom: 520, x: 300, y: 100}) as DOMRect;
    document.body.appendChild(stageFace);
    const unstage = registerCardReactionStage({faceEl: () => stageFace, stageRect: () => ({left: 0, top: 0, width: 1920, height: 1080})});
    const untold = (why: string): number => Object.entries(storyBookSnapshot().tally['token:card-reaction']?.untold ?? {})
      .reduce((sum, [column, n]) => column.startsWith(why) ? sum + n : sum, 0);
    const before = {source: untold('no-source'), destination: untold('no-destination')};
    try {
      seedCardReactionHolds(view([]), view([record(92, {kind: 'card', card: CardName.LAVA_FLOWS_ARES, channel: 'tile-adjacency',
        impacts: [{kind: 'stock', resource: Resource.MEGACREDITS, amount: 1, to: BLUE}]})]), snapshotRailHolds());
      await motion.until(() => !cardReactionPending(), 'the chain played out', 30_000);
      expect(untold('no-source') - before.source, 'the card that pays is where its token comes from').to.equal(0);
      // (The control: the flight was asked for — with no rail in this page it is the LANDING that has no place.)
      expect(untold('no-destination') - before.destination).to.equal(1);
    } finally {
      cutCardReactions();
      unstage();
      stageFace.remove();
      motion.uninstall();
    }
  });

  /*
   * THE FACE SAYS WHAT IS STORED ON THE CARD (the census of the lost network, question 110, 2026-12-27: Hospitals rose with
   * a «0» over four diseases). A rise took its model from the view its CALLER handed it, and of a dozen callers one did: the
   * face warmed with the live model was taken over by a face without one. The model is read off the view on screen, always.
   */
  describe('the risen face carries the card\'s live model', () => {
    const holding = (reactions: ReadonlyArray<CardReactionRecord>, resources: number): PlayerViewModel => {
      const model = view(reactions) as unknown as {thisPlayer: {tableau: Array<unknown>}};
      model.thisPlayer.tableau = [{name: CardName.HOSPITALS, resources}];
      return model as unknown as PlayerViewModel;
    };
    const gained = (seq: number) => record(seq, {kind: 'card', card: CardName.HOSPITALS, channel: 'tile-placed',
      impacts: [{kind: 'stock', resource: Resource.MEGACREDITS, amount: 1, to: BLUE}]});
    /** What the capsule of every face that ROSE was given to print (`none` = no model: it prints 0). */
    const risenWith = (seen: Set<string>): void => cardReactionState.faces.filter((face) => face.warm !== true)
      .forEach((face) => seen.add(String(face.card?.resources ?? 'none')));
    const onStage = async (body: (motion: MotionClock) => Promise<void>): Promise<void> => {
      const motion = installMotionClock({pageNow: true});
      const stageFace = document.createElement('div');
      stageFace.getBoundingClientRect = () => ({left: 300, top: 100, width: 300, height: 420, right: 600, bottom: 520, x: 300, y: 100}) as DOMRect;
      document.body.appendChild(stageFace);
      const unstage = registerCardReactionStage({faceEl: () => stageFace, stageRect: () => ({left: 0, top: 0, width: 1920, height: 1080})});
      try {
        await body(motion);
      } finally {
        cutCardReactions();
        unstage();
        stageFace.remove();
        motion.uninstall();
      }
    };

    it('in a chain of its own — and it is the view on screen NOW, not the one the reaction came with', async () => {
      await onStage(async (motion) => {
        seedCardReactionHolds(holding([], 3), holding([gained(95)], 4), snapshotRailHolds());
        // Another answer arrived before the chain rose, with no reaction in it: a disease was spent.
        seedCardReactionHolds(holding([gained(95)], 4), holding([gained(95)], 3), snapshotRailHolds());
        const seen = new Set<string>();
        await motion.until(() => {
          risenWith(seen);
          return !cardReactionPending();
        }, 'the chain played out', 30_000);
        expect([...seen]).to.deep.eq(['3']);
      });
    });

    it('in the flight of a host that names no view', async () => {
      await onStage(async (motion) => {
        const answer: Array<ResourceTransferSpec> = [{channel: 'stock', resource: 'megacredits', amount: 1}];
        beginPanelRewardHold(answer);
        declareHeldAnswers(answer);
        seedCardReactionHolds(holding([], 3), holding([gained(96)], 4), snapshotRailHolds());
        const flight = cardReactionAnswerFlight({rows: ['stock:megacredits']});
        let prepared = false;
        void flight?.prepare?.()?.then(() => {
          prepared = true;
        });
        const seen = new Set<string>();
        await motion.until(() => {
          risenWith(seen);
          return prepared;
        }, 'the reactor rose', 30_000);
        flight?.onDone?.();
        expect([...seen]).to.deep.eq(['4']);
      });
    });
  });

  /*
   * A RISE BELONGS TO THE CHAIN IT STARTED IN (FREEZE ZERO, stage 1 — CI's CPU x4 pass on `field-start-sbp-triton`,
   * 8 runs of 8, 2026-11-17). The start promised the corporation's face and waited for it — eight seconds on a machine
   * four times slower; the chain was cut meanwhile (every face unseated, every declaration cleared); the wait came
   * back faceless and the rise seated the reactor at the stage of a chain that no longer existed. Nobody ever receded
   * it: the face stood on the board for the rest of the game, and the next chain's reactor rose into the same slot
   * on top of it («stacked-faces: Proteus+Greens … overlap 100 %»).
   * (Since the box's game 3025 — A CUT RUN NEVER ACTS AGAIN — the rise does not come back at all: its wait is the run's
   * step, and the place is TOLD, through the run's signal, that the run it waits for has ended. The trail's old
   * `reaction:rise-after-cut` named a continuation that no longer exists; the spec reads the signal instead.)
   */
  it('A RISE THAT COMES BACK AFTER A CUT SEATS NOTHING: a place whose wait outlived its chain leaves no reactor on the stage', async () => {
    const motion = installMotionClock({pageNow: true});
    try {
      await riseAfterACut(motion);
    } finally {
      motion.uninstall();
    }
  });

  async function riseAfterACut(motion: MotionClock): Promise<void> {
    const deal = CardName.TERRAFORMING_DEAL;
    let letTheWaitEnd: () => void = () => undefined;
    let asked = false;
    let told: AbortSignal | undefined;
    const waited = new Promise<void>((resolve) => {
      letTheWaitEnd = resolve;
    });
    const unplace = registerReactorPlace({
      id: 'slow',
      standsIn: (card) => card === deal,
      // The start's bounded wait for a face that is not coming yet.
      emergeTarget: (_card, signal?: AbortSignal) => {
        asked = true;
        told = signal;
        return waited;
      },
      settleTarget: async () => {},
      emergedFaceEl: () => undefined,
    });
    const face = document.createElement('div');
    document.body.appendChild(face);
    const unstage = registerCardReactionStage({faceEl: () => face, stageRect: () => ({left: 0, top: 0, width: 1920, height: 1080})});
    try {
      const answer: Array<ResourceTransferSpec> = [{channel: 'stock', resource: 'megacredits', amount: 6}];
      beginPanelRewardHold(answer);
      declareHeldAnswers(answer);
      seedCardReactionHolds(view([]), view([record(81, {kind: 'card', card: deal, channel: 'tr-increase', printedEffect: 0,
        impacts: [{kind: 'stock', resource: Resource.MEGACREDITS, amount: 6, to: BLUE}]})]), snapshotRailHolds());
      const flight = cardReactionAnswerFlight({rows: ['stock:megacredits']});
      const prepared = flight?.prepare?.();
      // The rise has asked its place and waits (bounded here: a place never asked is the test's own failure)…
      await motion.until(() => asked, 'the place was asked for its face', 2_000);
      // …and the chain is cut under that wait (a second hurry, the ceiling, the screen leaving).
      cutCardReactions('the chain ended under the wait');
      // …then the place's wait comes back, faceless.
      letTheWaitEnd();
      await motion.drive(Promise.resolve(prepared), 'the prepared answer');
      await Promise.resolve();
      const trail = transferTrailTail(40).map((e) => e.ev);
      expect(told?.aborted, 'the place was told its run ended').eq(true);
      expect(trail.slice(trail.lastIndexOf('reaction:cut')), 'nothing rose after the cut').not.to.include('reaction:rise');
      expect(reactionIdentitySnapshot().declared.filter((d) => d.card === deal), 'no reactor is declared').deep.eq([]);
      expect(cardReactionState.faces.filter((f) => f.name === deal), 'and no face stands on the stage').deep.eq([]);
    } finally {
      unstage();
      unplace();
      face.remove();
      resetReactorPlaces();
    }
  }

  it('a host\'s OWN promise on the row (undeclared — a standard project\'s production step) never absorbs the reaction: it is standalone, held HERE on top', () => {
    const before = snapshotRailHolds();
    // The placement scene holds the city's own +1 M€ production; Tharsis' +1 on the same row is the RECORD's.
    beginPanelRewardHold([{channel: 'production', resource: 'megacredits', amount: 1}]);
    seedCardReactionHolds(view([]), view([record(30, {card: CardName.THARSIS_REPUBLIC, impacts: [
      {kind: 'production', resource: Resource.MEGACREDITS, amount: 1, to: BLUE}, {kind: 'stock', resource: Resource.MEGACREDITS, amount: 3, to: BLUE},
    ]})]), before);
    expect(heldProduction('megacredits'), 'the host\'s own step AND the reaction\'s share').eq(2);
    expect(heldStock('megacredits')).eq(3);
    expect(cardReactionPending(), 'the chain owns the share').is.true;
    expect(cardReactionAnswerFlight({rows: ['production:megacredits']}), 'nothing attached for a host to ask for').is.undefined;
    cutCardReactions();
    expect(heldProduction('megacredits'), 'the host\'s own hold stands untouched').eq(1);
  });

  it('a foreign scene\'s belt-and-braces clear (a tile scene\'s «safety» at its end) keeps the chain\'s holds — released only by its own touchdowns, A / B or the ceiling', () => {
    const before = snapshotRailHolds();
    seedCardReactionHolds(view([]), view([record(41)]), before);
    expect(heldStock('heat')).eq(6);
    clearPanelRewardHold();
    expect(heldStock('heat'), 'kept across the clear').eq(6);
    expect(heldProduction('megacredits'), 'kept across the clear').eq(1);
    cutCardReactions();
    clearPanelRewardHold();
    expect(heldStock('heat'), 'nothing kept once released').eq(0);
  });

  it('a foreign owner\'s LATE release after the clear takes nothing from the keeper (the staged seal\'s +3 production landing after the tile scene\'s safety)', () => {
    const before = snapshotRailHolds();
    seedCardReactionHolds(view([]), view([record(42)]), before); // heat 6 + 1 M€ production held here
    beginPanelRewardHold([{channel: 'production', resource: 'megacredits', amount: 3}]); // the seal's own
    expect(heldProduction('megacredits')).eq(4);
    clearPanelRewardHold(); // the tile scene's safety: the seal's 3 dropped, the keeper's 1 re-seeded
    expect(heldProduction('megacredits')).eq(1);
    releasePanelRewardHold({channel: 'production', resource: 'megacredits', amount: 3}); // the seal's token lands late
    expect(heldProduction('megacredits'), 'the keeper\'s row survives a foreign over-release').eq(1);
    cutCardReactions();
    expect(heldProduction('megacredits'), 'the keeper lets go on its own hurry').eq(0);
  });

  it('a declaration never outlives its block — an answer declared for one response does not attribute the next one\'s record', () => {
    const before = snapshotRailHolds();
    declareHeldAnswers([{channel: 'stock', resource: 'heat', amount: 6}]);
    seedCardReactionHolds(view([]), view([]), before); // the block with the declaration — no record
    seedCardReactionHolds(view([]), view([record(31)]), before); // the next block — the record stands alone
    expect(heldStock('heat'), 'held here, not attributed to a stale declaration').eq(6);
    expect(cardReactionPending()).is.true;
  });

  /*
   * TWO CARDS ANSWER ONE ROW IN ONE RESPONSE, and the host promised ONE of them (a trade: Venus Trade Hub's 3 M€; another card
   * paid 2 beside it). The 2 stood first in line, took the declared three, and the Hub was held a second time: «the scenes of
   * one answer hold +6, the server paid +5» — the autopilot's game 281001.
   */
  for (const byName of [true, false]) {
    it(`an answer declared ${byName ? 'in its card\'s name' : 'by its row alone'} finds its own record past another card's on the row — the row is held once`, () => {
      const mc = (seq: number, card: CardName, amount: number) => record(seq, {card, impacts: [{kind: 'stock', resource: Resource.MEGACREDITS, amount, to: BLUE}]});
      const before = snapshotRailHolds();
      const answer: Array<ResourceTransferSpec> = [{channel: 'stock', resource: 'megacredits', amount: 3}];
      beginPanelRewardHold(answer);
      declareHeldAnswers(answer, byName ? CardName.VENUS_TRADE_HUB : undefined);
      seedCardReactionHolds(view([]), view([mc(80, CardName.MARTIAN_FIBER, 2), mc(81, CardName.VENUS_TRADE_HUB, 3)]), before);
      expect(heldStock('megacredits'), 'the server paid five').eq(5);
      expect(cardReactionAnswerFlight({rows: ['stock:megacredits']})?.tokensOf?.(answer[0])?.reduce((sum, token) => sum + token.amount, 0), 'the host flies the Hub\'s').eq(3);
      cutCardReactions();
      expect(heldStock('megacredits'), 'the other card\'s share goes with its own chain').eq(3);
    });
  }

  it('whose share a declaration is: the records that make it up exactly, the most of them, else nobody\'s', () => {
    const takers = (...amounts: ReadonlyArray<number>) => amounts.map((amount, at) => ({at, amount}));
    const share = (amounts: ReadonlyArray<number>, amount: number) => exactShare(takers(...amounts), amount)?.map((taker) => taker.at);
    expect(share([2, 3], 3)).deep.eq([1]);
    expect(share([2, 3], 5)).deep.eq([0, 1]);
    expect(share([3, 1, 2], 3), 'both of the smaller before the one').deep.eq([1, 2]);
    expect(share([3, 3], 3), 'alike: the first in line').deep.eq([0]);
    expect(share([2, 2], 3)).eq(undefined);
    expect(share([], 3)).eq(undefined);
  });

  it('a held answer the reactors do not fully cover keeps the rest as one ticking token', () => {
    const before = snapshotRailHolds();
    const answer: Array<ResourceTransferSpec> = [{channel: 'stock', resource: 'megacredits', amount: 5}];
    beginPanelRewardHold(answer);
    declareHeldAnswers(answer);
    seedCardReactionHolds(view([]), view([record(3, {impacts: [{kind: 'stock', resource: Resource.MEGACREDITS, amount: 3, to: BLUE}]})]), before);
    const flight = cardReactionAnswerFlight();
    const tokens = flight?.tokensOf?.({channel: 'stock', resource: 'megacredits', amount: 5}) ?? [];
    expect(tokens.reduce((s, t) => s + t.amount, 0)).eq(5);
    expect(tokens[tokens.length - 1].amount, 'the party\'s 2 M€ the record does not name').eq(2);
  });

  it('P90 · EF — a held answer handed over as UNIT specs is split by the RECORDS\' shares, never all to the first group on the row', () => {
    const before = snapshotRailHolds();
    const answer: Array<ResourceTransferSpec> = [{channel: 'stock', resource: 'megacredits', amount: 5}];
    beginPanelRewardHold(answer);
    declareHeldAnswers(answer);
    seedCardReactionHolds(view([]), view([
      record(60, {kind: 'party', card: 'Greens' as CardName, channel: 'tr-increase', impacts: [{kind: 'stock', resource: Resource.MEGACREDITS, amount: 2, to: BLUE}]}),
      record(61, {kind: 'card', card: CardName.VENUS_TRADE_HUB, channel: 'trade', impacts: [{kind: 'stock', resource: Resource.MEGACREDITS, amount: 3, to: BLUE}]}),
    ]), before);
    const flight = cardReactionAnswerFlight();
    // The dock's rail module holds the answer as five unit specs: each call must take from what is still OWED.
    for (let i = 0; i < 5; i++) {
      flight?.tokensOf?.({channel: 'stock', resource: 'megacredits', amount: 1});
    }
    const splits = transferTrailTail(40).filter((e) => e.ev === 'reaction:split').slice(-5).map((e) => (e.detail as {to: Array<string>}).to.join(','));
    expect(splits).deep.eq(['Greens:1', 'Greens:1', 'Venus Trade Hub:1', 'Venus Trade Hub:1', 'Venus Trade Hub:1']);
  });

  it('a record is claimed ONCE — an echo frame seeds nothing; a rival\'s record is not the viewer\'s', () => {
    const before = snapshotRailHolds();
    const r = record(4);
    seedCardReactionHolds(view([]), view([r]), before);
    cutCardReactions();
    seedCardReactionHolds(view([]), view([r]), before);
    expect(heldStock('heat'), 'the echo held nothing').eq(0);
    seedCardReactionHolds(view([]), view([record(5, {owner: 'red'})]), before);
    expect(cardReactionPending()).is.false;
  });

  it('a RIVAL\'s record (PL-1057): nothing of the viewer\'s is held, its compact rise beside the seat chip is OWED — the gains addressed to that seat as its tokens; A / B lets it go', () => {
    cardReactionScopeState.scope = 'all';
    const before = snapshotRailHolds();
    const rival = record(50, {owner: 'red', card: CardName.THARSIS_REPUBLIC, impacts: [
      {kind: 'production', resource: Resource.MEGACREDITS, amount: 1, to: 'red'}, {kind: 'stock', resource: Resource.MEGACREDITS, amount: 3, to: 'red'},
      {kind: 'draw', amount: 1, to: 'red'},
    ]});
    expect(rivalSpecsOf(reactionGroupOf(rival, BLUE)), 'the rival\'s stock and production — never a draw').deep.eq([
      {channel: 'production', resource: 'megacredits', amount: 1}, {channel: 'stock', resource: 'megacredits', amount: 3},
    ]);
    seedCardReactionHolds(view([]), view([rival]), before);
    expect(heldStock('megacredits'), 'nothing of the viewer\'s held').eq(0);
    expect(heldProduction('megacredits')).eq(0);
    expect(rivalReactionPending(), 'the rival\'s rise is owed').is.true;
    expect(cardReactionPending()).is.true;
    cutCardReactions();
    expect(rivalReactionPending()).is.false;
    expect(cardReactionPending()).is.false;
  });

  it('THE SCOPE (2026-11-07): by default a rival\'s reactor paying only its own seat is NOT owed; one whose record reaches the viewer still is', () => {
    expect(cardReactionScopeState.scope, 'the default scope').eq('mine');
    const before = snapshotRailHolds();
    const own: CardReactionRecord['impacts'] = [{kind: 'stock', resource: Resource.MEGACREDITS, amount: 3, to: 'red'}];
    seedCardReactionHolds(view([]), view([record(60, {owner: 'red', card: CardName.THARSIS_REPUBLIC, impacts: own})]), before);
    expect(rivalReactionPending(), 'red\'s own gain does not rise on the viewer\'s screen').is.false;
    expect(cardReactionPending()).is.false;
    seedCardReactionHolds(view([]), view([record(61, {owner: 'red', card: CardName.THARSIS_REPUBLIC, impacts: [
      ...own, {kind: 'stock', resource: Resource.MEGACREDITS, amount: -2, to: BLUE},
    ]})]), before);
    expect(rivalReactionPending(), 'a reactor that reaches the viewer still rises').is.true;
    cutCardReactions();
  });

  it('reduced motion claims the record and holds nothing', () => {
    reduceMotionOverrideState.enabled = true;
    const before = snapshotRailHolds();
    seedCardReactionHolds(view([]), view([record(6)]), before);
    expect(heldStock('heat')).eq(0);
    expect(cardReactionPending()).is.false;
    expect(cardReactionAnswerFlight()).is.undefined;
  });

  it('the first view of a seat is not a reaction (a reload), and a draw-only record has nothing for the rail', () => {
    const before = snapshotRailHolds();
    seedCardReactionHolds(undefined, view([record(7)]), before);
    expect(cardReactionPending()).is.false;
    seedCardReactionHolds(view([]), view([record(8, {impacts: [{kind: 'draw', amount: 1, to: BLUE}]})]), before);
    expect(cardReactionPending()).is.false;
  });

  describe('composeAnswerFlights — the reactor first, the cause\'s own birth as the fallback', () => {
    const point = {x: 1, y: 2};
    const flight = (origin: boolean, log: Array<string>, name: string): RailAnswerFlight => ({
      originOf: () => (origin ? point : undefined),
      onLeft: () => log.push(`${name}:left`),
      prepare: async () => {
        log.push(`${name}:prepare`);
      },
      onDone: () => log.push(`${name}:done`),
    });

    it('the primary answers; the fallback takes what it declines; prepare / onLeft / onDone reach both', async () => {
      const log: Array<string> = [];
      const both = composeAnswerFlights(flight(false, log, 'reactor'), flight(true, log, 'tag'));
      expect(both?.originOf({channel: 'stock', resource: 'heat', amount: 1})).eq(point);
      await both?.prepare?.();
      both?.onLeft();
      both?.onDone?.();
      expect(log).deep.eq(['reactor:prepare', 'tag:prepare', 'reactor:left', 'tag:left', 'reactor:done', 'tag:done']);
    });

    it('one side alone is itself; neither is nothing', () => {
      const log: Array<string> = [];
      const only = flight(true, log, 'x');
      expect(composeAnswerFlights(only, undefined)).eq(only);
      expect(composeAnswerFlights(undefined, only)).eq(only);
      expect(composeAnswerFlights(undefined, undefined)).is.undefined;
    });
  });

  it('RESERVED (TR78 — «ОТВЕТ СТОЛА»): a host that plays a record ITSELF reserves it before the seed — an unfiltered claim (the play scene\'s) skips it, a row claim without the name skips it, only a flight asking under the same name takes it, once', () => {
    const before = snapshotRailHolds();
    const answer: Array<ResourceTransferSpec> = [{channel: 'stock', resource: 'heat', amount: 6}, {channel: 'production', resource: 'megacredits', amount: 1}];
    beginPanelRewardHold(answer);
    declareHeldAnswers(answer);
    reserveCardReaction(9, 'stage');
    seedCardReactionHolds(view([]), view([record(9)]), before);
    expect(cardReactionPending(), 'attached — nothing of ours standalone').is.false;
    expect(cardReactionAnswerFlight(), 'the unfiltered claim skips the reserved group').is.undefined;
    expect(cardReactionAnswerFlight({rows: ['stock:heat']}), 'a row claim without the name skips it too').is.undefined;
    expect(cardReactionAnswerFlight({rows: ['stock:heat'], reserved: 'other'}), 'another name is not this reservation').is.undefined;
    const flight = cardReactionAnswerFlight({rows: ['stock:heat'], reserved: 'stage'});
    expect(flight, 'the reserving host\'s flight takes it').is.not.undefined;
    flight?.onDone?.();
    expect(cardReactionAnswerFlight({rows: ['stock:heat'], reserved: 'stage'}), 'claimed once').is.undefined;
  });

  it('A DECLARED CARD-RESOURCE ROW IS ATTRIBUTED WITH NOTHING HELD (TR78 — the live pick\'s receive told the answer with the commit held): the record attaches, the chain holds nothing, no second scene; reserved as TOLD, no flight ever takes it', () => {
    const before = snapshotRailHolds();
    declareHeldAnswers([{channel: 'card-resource', resource: 'fighter', amount: 1, targetCard: CardName.MARS_ARMY_SHIPS}]);
    reserveCardReaction(10, 'told');
    seedCardReactionHolds(view([]), view([record(10, {
      card: CardName.ARWIND_INC, channel: 'agenda-step',
      impacts: [{kind: 'card-resource', resource: CardResource.FIGHTER, amount: 1, target: CardName.MARS_ARMY_SHIPS, to: BLUE}],
    })]), before);
    expect(heldCardResource('fighter'), 'nothing held here — the scene flew it').eq(0);
    expect(cardReactionPending(), 'no standalone chain for an answer already told').is.false;
    expect(cardReactionAnswerFlight(), 'and no host\'s flight takes it').is.undefined;
    expect(cardReactionAnswerFlight({rows: ['card-resource:fighter']})).is.undefined;
  });

  it('markReactionCause — a one-shot attribute on the cause, never on nothing', () => {
    const el = document.createElement('span');
    markReactionCause(el);
    expect(el.getAttribute('data-reaction-cause')).eq('1');
    markReactionCause(undefined);
    markReactionCause(null);
  });
  // ── P82 · «ПОДНИМАЕТСЯ ТОЛЬКО ТА КАРТА, ЧТО СРАБОТАЛА» — § STALE (H1) ──

  it('STALE · a group an EARLIER answer attached and nobody claimed is never risen by a later press\'s flight — the host takes its OWN answer; the stale one is let go, by name, once its rows are no longer held', () => {
    const mediaGroup = (seq: number) => record(seq, {kind: 'card', card: CardName.MEDIA_GROUP, impacts: [{kind: 'stock', resource: Resource.MEGACREDITS, amount: 3, to: BLUE}]});
    // ANSWER 1: a host that flies the answer ITSELF (the scale step's beat, a remote landing's income, the patent sale —
    // «never the chain's second flight») declares it; nobody ever asks for a flight.
    openReactionSeedBlock();
    const told: Array<ResourceTransferSpec> = [{channel: 'stock', resource: 'megacredits', amount: 3}];
    beginPanelRewardHold(told);
    declareHeldAnswers(told);
    seedCardReactionHolds(view([]), view([mediaGroup(4)]), snapshotRailHolds());
    // …and it touches down on its own.
    releasePanelRewardHold(told[0]);
    // ANSWER 2: the next press — a play whose hero declares ITS answer (Hartlan) and asks with its block.
    const heldBefore = snapshotRailHolds();
    openReactionSeedBlock();
    const block = reactionDeclarationBlock();
    const answer: Array<ResourceTransferSpec> = [{channel: 'stock', resource: 'heat', amount: 6}, {channel: 'production', resource: 'megacredits', amount: 1}];
    beginPanelRewardHold(answer);
    declareHeldAnswers(answer);
    seedCardReactionHolds(view([mediaGroup(4)]), view([mediaGroup(4), record(5)]), heldBefore);
    expect(reactionIdentitySnapshot().letGo.map((l) => `${l.card}:${l.why}`), 'the stale group is let go, by name').deep.eq([`${CardName.MEDIA_GROUP}:expired`]);
    const flight = cardReactionAnswerFlight({block});
    expect(flight, 'the hero gets its flight').is.not.undefined;
    const tokens = flight?.tokensOf?.({channel: 'stock', resource: 'megacredits', amount: 3}) ?? [];
    expect(tokens.map((t) => t.amount), 'nothing of Media Group\'s rides this flight — the 3 M€ keep their own tick').deep.eq([3]);
    flight?.onDone?.();
  });

  it('STALE · a group whose rows a host STILL holds is not let go (its scene may still ask) — but a flight of ANOTHER answer never takes it', () => {
    const before = snapshotRailHolds();
    openReactionSeedBlock();
    const first = reactionDeclarationBlock();
    const answer: Array<ResourceTransferSpec> = [{channel: 'stock', resource: 'heat', amount: 6}, {channel: 'production', resource: 'megacredits', amount: 1}];
    beginPanelRewardHold(answer);
    declareHeldAnswers(answer);
    seedCardReactionHolds(view([]), view([record(2)]), before);
    // A second answer arrives while the first host's scene still plays (its rows held).
    const heldBefore = snapshotRailHolds();
    openReactionSeedBlock();
    const second = reactionDeclarationBlock();
    const other: Array<ResourceTransferSpec> = [{channel: 'stock', resource: 'megacredits', amount: 3}];
    beginPanelRewardHold(other);
    declareHeldAnswers(other);
    seedCardReactionHolds(view([record(2)]), view([record(2), record(3, {kind: 'card', card: CardName.MEDIA_GROUP, impacts: [{kind: 'stock', resource: Resource.MEGACREDITS, amount: 3, to: BLUE}]})]), heldBefore);
    expect(reactionIdentitySnapshot().letGo, 'nothing let go — the first host still holds its rows').deep.eq([]);
    expect(cardReactionAnswerFlight({block: second, rows: ['stock:heat']}), 'the second answer\'s flight never takes the first answer\'s group').is.undefined;
    const own = cardReactionAnswerFlight({block: first});
    expect(own, 'the first host still gets its own').is.not.undefined;
    own?.onDone?.();
  });

  it('STALE · an ask with neither a block nor rows reads the NEWEST answer only — never every group on record', () => {
    const before = snapshotRailHolds();
    const answer: Array<ResourceTransferSpec> = [{channel: 'stock', resource: 'heat', amount: 6}, {channel: 'production', resource: 'megacredits', amount: 1}];
    beginPanelRewardHold(answer);
    declareHeldAnswers(answer);
    seedCardReactionHolds(view([]), view([record(2)]), before);
    beginPanelRewardHold(answer);
    declareHeldAnswers(answer);
    seedCardReactionHolds(view([record(2)]), view([record(2), record(3, {card: CardName.THARSIS_REPUBLIC})]), snapshotRailHolds());
    const flight = cardReactionAnswerFlight();
    expect(flight).is.not.undefined;
    const tokens = flight?.tokensOf?.({channel: 'stock', resource: 'heat', amount: 12}) ?? [];
    expect(tokens.reduce((n, t) => n + (t.amount ?? 0), 0), 'one answer\'s 6 as the reactor\'s wave, the rest one ticking token').eq(12);
    expect(tokens.filter((t) => t.amount === 1).length, 'six tokens of ONE group — not twelve of two').eq(6);
    flight?.onDone?.();
  });
});
