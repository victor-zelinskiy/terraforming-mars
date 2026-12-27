import {markRaw, reactive} from 'vue';
import {CardName} from '@/common/cards/CardName';
import {CardDrawRevealSource} from '@/common/models/CardDrawRevealModel';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {ParliamentRulingAnswerModel} from '@/common/models/ParliamentModel';
import {isReduxParty, ReduxParty} from '@/common/parliament/ParliamentTypes';
import {drawnCardsState, DrawnCardEntry} from '@/client/components/drawnCards/drawnCardsState';
import {playerOwnedHolds, registerAnimationHoldSupplier} from '@/client/components/presentation/animationHold';
import {consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import {RATING_RAIL_KEY, ResourceTransferSpec, TOUCHDOWN_TICK_GAP_MS, railRowKey} from '@/client/console/resourceTransfer/resourceTransferModel';
import {beginPanelRewardHold, declareHeldAnswers, noteTransferTrail, releasePanelRewardHold, runResourceTransfers} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {cardReactionAnswerFlight} from '@/client/console/cardReaction/cardReactionDirector';
import {rectOf} from './parliamentFlights';
import {allianceImpulseState} from './allianceImpulse';
import {consoleParliamentUi, parliamentFlow} from './consoleParliamentFlow';
import {generationSceneRisesIntoSitting} from '@/client/console/generationScene/generationScene';
import {until} from '@/client/console/kernel/flowScope';
import {parliamentDrawTaken} from './parliamentDraw';
import {sittingBaselineOf} from './sittingBaseline';
import {sittingRiseOwed} from './sittingRise';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {netEnded} from '@/client/diagnostics/netEnded';
import {flowClock} from '@/client/console/kernel/flowClock';
import {pageStarvedNow} from '@/client/console/kernel/frameWitness';
import {declareStory, Story} from '@/client/console/story/storyBook';
import {endReleased, StoryRelease} from '@/client/console/story/storyRelease';
import {waveUnits} from '@/client/console/story/waveUnits';
import {runToldTransfers} from '@/client/console/resourceTransfer/toldTransfers';
import {motionCeilingMs} from '@/client/components/motion/motionTokens';
import {beginCeilingWait, CeilingWait} from '@/client/console/waitGraph/ceilingWait';
import {motionSpan} from '@/client/console/session/sessionWaits';
import {consoleMotionMs} from '@/client/console/composables/useConsoleReducedMotion';

/*
 * A CARD ANSWERS A CHANGE OF POWER (Turmoil Redux — TR62 Tharsis Alliance: «draw a card when either of those parties
 * becomes ruling»). The server draws at the sitting's ENACTMENT and names the batch `{type: 'ruling-change', cardName,
 * party}` (never the card's name here — the source's TYPE is the contract). The batch arrives with the response that
 * answered the sitting's first gate, while the director still has the Agenda, the support and the enactment to play,
 * so its one honest presentation is the TAIL OF THE ENACTMENT TACT: once the seals have changed places, the batch is
 * HANDED to the Parliament's draw stage («ПРИЁМКА», `parliamentDraw.ts` — the owner, 2026-11-02): the card leaves the
 * project deck's pile into the embedded reveal standing in the sitting (Tharsis Alliance's face on its hero), the
 * player takes it («Взять» → the hand dock, the counter ticking on the touchdown), and the tail WAITS for that take
 * before the ratings and the walk go on. (It used to fly face down straight into the dock with no reveal at all — a
 * card the player never saw, and the rising fan painted over the dock it landed in.)
 *
 * THE PARK. While a sitting stands whose enactment has not been told yet, such a batch is presented NOWHERE (the same
 * law and shape as the Agenda card's park: scoped to the batch type it parks, never «the reveal»): the deck-draw scene
 * waits, the reveal queue skips it, it is not a live result-modal. The section OPENS the park when its sitting stands
 * (`openRulingChangePark`) and the enactment's tail CLOSES it with the delivery (`deliverRulingChangeDraws`); a sitting
 * the viewer never watches (a reload past the enactment, a bot-only table) never opens it — the batch then takes the
 * ordinary road (the deck-draw scene and the received-cards reveal). The park is BOUNDED (`PARK_NET_MS`, named): a
 * walk that never reaches the enactment releases the batch to that ordinary road, never to nowhere.
 *
 * A RATING ANSWER (TR63 Eden Alliance: «gain 1 TR when either of those parties becomes ruling») rides the same tail.
 * The server MEASURES every card's answer around its hook into the sitting's summary (`rulingAnswers`: the rating it
 * raised, the cards it drew, the stock the table paid back in the same call — the Greens' M€ for that rating). SEED, in
 * the apply block (`seedRulingChangeAnswers` ← `seedParliamentSittingHolds`): a viewer's NEW rating answer, with the
 * sitting ON SCREEN, holds the rating cell and the table's answer on the rail (`committed − held`); off screen it ticks
 * with the commit. DELIVER, at the enactment's tail: the token is born on the seal of the party that came to power —
 * the cause on the screen — flies to the rating cell and ticks it on the touchdown; the table's answer ticks one beat
 * after (a reaction never before its reason). The hold is named and bounded (`ruling-change-rating-owed`).
 *
 * A PRODUCTION answer (TR64 Promethean Alliance: «gain 2 M€ production when either of those parties becomes ruling») is
 * the same tail with a production token: born on the same seal, landing on the row's PRODUCTION badge, the badge ticking
 * on the touchdown. A card that answers with both rides one group (the rating first, then the production).
 */

/**
 * The park's safety: a sitting that never reaches its enactment tact lets the batch go to the ordinary road.
 *
 * WHOSE THIRTY SECONDS (the owner, 2026-11-19 — «смотри с точки зрения опыта игрока»). The sitting is a ceremony with
 * a cause and an answer: the seals change places, THEN the alliance's card answers and a card leaves the deck inside
 * the sitting. Counted on the wall from the server's response, this net ended on the PLAYER's time — a plate they had
 * not opened yet, a board they were reading, cards they had not taken — and the answer was shown by the ordinary
 * reveal on the board: the effect before its cause, outside the ceremony, a surface nobody pressed for (ten tables of
 * 606 in one cell the night it was first counted). No card leaves the ceremony for the player's time.
 *
 * So the net counts ONLY THE SITTING'S OWN TIME: its stage stands on screen, the page paints, and something of the
 * walk is playing — not every standing hold waiting for the player (a table's answer mid-chain is theirs too) — and
 * it counts ON ONE PAGE: a page turned is the walk moving, and the count starts again (a slow device walks slowly; it
 * is not a walk that stopped). What is left for it is a walk that stands still on its own stage for thirty seconds.
 * A sitting that cannot rise at all is a STUCK SCREEN — the liveness arbiter's, which acts on a question nobody serves
 * and presses that reach nothing, never on a player who is reading; past its ladder the last line rebuilds the page,
 * and a rebuilt page opens no park (the batch takes the ordinary road, as after any reload past the enactment). No rung
 * of its own: the ladder is being retired (the architecture's debt ledger), and the door into the Parliament already
 * does not wait for a batch the sitting parked (`screenHandoff` — PARLIAMENT_DOOR).
 */
const PARK_NET_MS = 30_000;
/** The park's clock looks this often (the kernel's tick, owned by the session). */
const PARK_CLOCK_TICK_MS = 500;
/**
 * The tail waits at most this long for the alliance's impulse (the seals' own answer to the change comes first) to
 * START. An impulse already IN THE AIR is waited for to its landing (FLAKE ZERO Ф4, class N): counted from the tail's
 * start, this bound also covered the spark's flight, and on a slow renderer (two still measurements of the seals, a
 * painted frame at each end of the flight) it ran out mid-flight — the card left the deck under the spark in the air,
 * the two objects moving at once.
 */
export const IMPULSE_WAIT_MS = 1_600;
/** …and the hard ceiling of the whole wait, flight included. */
export const IMPULSE_FLIGHT_MAX_MS = 6_000;

/** THE STORIES of the tail (FREEZE ZERO, stage 8): the answer of a card, and the table's answer to it — each a held row. */
const RULING_RATING_STORY = declareStory('token:ruling-rating', {
  says: 'a card answers the change of power: its token leaves the seal of the party that came to it for the rail',
  witness: 'touchdown',
  measured: true,
});
const RULING_TABLE_ANSWER_STORY = declareStory('token:ruling-table-answer', {
  says: 'the table answers that rating: its token leaves the party\'s charter for the rail',
  witness: 'touchdown',
  measured: true,
});

export const rulingChangeDrawState = reactive({
  /** The sitting key whose enactment has not been told yet — the park stands while it is set. */
  owedKey: undefined as string | undefined,
  /** A delivery in flight (the tail is telling the batches / the ratings) — a batch stays parked until it is handed over. */
  delivering: false,
  /** The tail has HANDED the batch to the draw stage — the park lets it present (and the player take it). */
  handedOver: false,
  /**
   * WHAT the delivery in flight is (the band's line for the enactment's tail — «Альянс Тарсиса · карта ·
   * «Марс вперёд» у власти»): the card that answered, the party that came to power, the cards it drew.
   */
  presenting: undefined as {card: CardName, party: ReduxParty, count?: number, tr?: number, production?: number} | undefined,
  /** The viewer's RATING answers owed to the tail (seeded on screen, their rows held) — in the server's order. */
  ratings: [] as Array<RulingRatingOwed>,
});

/** ONE rating / production answer owed to the enactment's tail: its key, the card, the party come to power, the held rows. */
export type RulingRatingOwed = {
  key: string;
  card: CardName;
  party: ReduxParty;
  /** The tokens born on the seal — the rating (`stock` · `rating`), then the production the card raised (`production` · M€). */
  specs: ReadonlyArray<ResourceTransferSpec>;
  /** The table's answer in the same call (the Greens' M€) — held with the rating, released one beat after its touchdown. */
  reactions: ReadonlyArray<ResourceTransferSpec>;
  /** Its promise — `undefined` once the story is over (its end is heard, whoever said it). */
  story?: Story;
};

/** The structural identity of an answer — the sitting's generation, the card, the party, the seat. */
function rulingAnswerKey(generation: number, answer: ParliamentRulingAnswerModel): string {
  return `${generation}:${answer.player}:${answer.card}:${answer.party}`;
}

/** The answers of the viewer the RESPONSE added (absent from `before`'s summary of the same generation). Pure. */
export function newViewerRulingAnswers(before: PlayerViewModel | undefined, after: PlayerViewModel): Array<{key: string, answer: ParliamentRulingAnswerModel}> {
  const viewer = after.thisPlayer?.color;
  const phase = after.game.parliament?.phase;
  const was = sittingBaselineOf(before, after);
  if (viewer === undefined || phase === undefined || was === undefined || was.generation !== phase.generation) {
    return [];
  }
  const known = new Set((was.summary?.rulingAnswers ?? []).map((a) => rulingAnswerKey(was.generation, a)));
  return (phase.summary?.rulingAnswers ?? [])
    .filter((answer) => answer.player === viewer)
    .map((answer) => ({key: rulingAnswerKey(phase.generation, answer), answer}))
    .filter(({key}) => !known.has(key));
}

/**
 * The rail rows an answer holds: the tokens born on the seal (the rating, then each production step the card raised —
 * positive moves only) and the table's stock answer to the rating (positive moves only). A draw-only answer holds
 * nothing here (its cards ride the intake).
 */
export function ratingAnswerSpecs(answer: ParliamentRulingAnswerModel): {specs: Array<ResourceTransferSpec>, reactions: Array<ResourceTransferSpec>} | undefined {
  if (!isReduxParty(answer.party)) {
    return undefined;
  }
  const specs: Array<ResourceTransferSpec> = [];
  if ((answer.tr ?? 0) > 0) {
    specs.push({channel: 'stock', resource: RATING_RAIL_KEY, amount: answer.tr ?? 0});
  }
  for (const [resource, amount] of Object.entries(answer.production ?? {})) {
    if ((amount ?? 0) > 0) {
      specs.push({channel: 'production', resource, amount: amount ?? 0});
    }
  }
  if (specs.length === 0) {
    return undefined;
  }
  const reactions: Array<ResourceTransferSpec> = Object.entries(answer.stock ?? {})
    .filter(([, amount]) => (amount ?? 0) > 0)
    .map(([resource, amount]) => ({channel: 'stock', resource, amount: amount ?? 0}));
  return {specs, reactions};
}

/** The band's numbers for an owed answer — the rating and the M€ production it carries. */
function presentedAmounts(rating: RulingRatingOwed): {tr?: number, production?: number} {
  const tr = rating.specs.find((s) => s.channel === 'stock' && s.resource === RATING_RAIL_KEY)?.amount;
  const production = rating.specs.filter((s) => s.channel === 'production').reduce((sum, s) => sum + s.amount, 0);
  return {...(tr === undefined ? {} : {tr}), ...(production > 0 ? {production} : {})};
}

/**
 * SEED — the apply block (the SAME synchronous block as the view apply): the viewer's new rating answers are held on
 * the rail while the sitting is ON SCREEN (its stage stands); off screen, or under reduced motion, the counters tick
 * with the commit.
 */
export function seedRulingChangeAnswers(before: PlayerViewModel | undefined, after: PlayerViewModel | undefined): void {
  // The sitting is over: a rating no stage is telling has nowhere left to be told — and THE PARK'S LIFE IS THE SITTING'S
  // (the server's word, in the apply block — CI Autopilot game 1127): a card parked for the enactment's tail has no tail
  // left once the phase is gone, however it ended (a close from another device, the early close, a sitting the player
  // never opened). Kept, it was a reveal nobody could ever present, and every hand-over waited on it to its ceiling:
  // the draft's entry 45 s, the finale's 45 s — and the card itself was never shown.
  if (after !== undefined && after.game.parliament?.phase === undefined) {
    releaseOrphanRulingRatings({reason: 'host-gone', what: 'the sitting was over before its enactment told it'});
    letRulingChangeParkGo();
  }
  if (after === undefined || consoleReducedMotionActive() || !(consoleParliamentUi.stageStanding || generationSceneRisesIntoSitting(after) || sittingRiseOwed())) {
    return;
  }
  for (const {key, answer} of newViewerRulingAnswers(before, after)) {
    const specs = ratingAnswerSpecs(answer);
    if (specs === undefined || rulingChangeDrawState.ratings.some((owed) => owed.key === key)) {
      continue;
    }
    beginPanelRewardHold([...specs.specs, ...specs.reactions]);
    // THE TABLE'S ANSWER IS DECLARED (iteration 6 of «СРАБАТЫВАНИЕ КАРТЫ»): the Greens' record of it ATTACHES to this
    // tail — the tail flies it off the party's charter (`deliverRating`); undeclared, the chain would fly a second one
    // over this raw hold (the seeder's `standaloneOverRawHold` class).
    declareHeldAnswers([...specs.specs, ...specs.reactions]);
    rulingChangeDrawState.ratings.push(promiseRating({key, card: answer.card, party: answer.party, ...specs}));
  }
}

/**
 * THE PROMISE of an answer's tokens. Its stage is the sitting's: while the sitting is not on screen (its plate is the
 * door, the player folded it for the board) nothing can tell it, and that is the player's own screen — a proof the book
 * keeps over the owed life, never a word of ours.
 */
function promiseRating(rating: RulingRatingOwed): RulingRatingOwed {
  const story = markRaw(RULING_RATING_STORY.open({
    units: rating.specs.length,
    stage: {
      coveredByPlayer: () => (consoleParliamentUi.stageStanding || sittingRiseOwed() ? undefined : 'the sitting is not open — its plate is the door'),
      // (Its turn is the enactment's tail: while the sitting still rises, or walks towards it at the player's pace, nobody owes it yet.)
      turn: () => rulingChangeDrawState.delivering ? {open: 'the enactment\'s tail was being told'} :
        {waits: consoleParliamentUi.stageStanding ? 'the sitting has not come to its enactment' : 'the sitting is still rising'},
    },
  }));
  rating.story = story;
  story.scope.onEnd(() => {
    rating.story = undefined;
  });
  return rating;
}

/** «Eden Alliance · Unity: rating +1» — an answer in its line's words. */
function describeRating(rating: RulingRatingOwed): string {
  return `${rating.card} · ${rating.party}: ${rating.specs.map((spec) => `${spec.channel} ${spec.resource} +${spec.amount}`).join(', ')}`;
}

/** Release every owed rating at once (the stage ended, a reset) — the counters tick, honestly late, and the release says whose doing it is. */
export function releaseRulingRatings(release: StoryRelease): void {
  for (const rating of rulingChangeDrawState.ratings.splice(0)) {
    rating.specs.forEach((spec) => releasePanelRewardHold(spec));
    rating.reactions.forEach((spec) => releasePanelRewardHold(spec));
    if (rating.story !== undefined) {
      endReleased(rating.story, release, 'ticked', describeRating(rating));
    }
  }
}

/** THE HOLD's CEILING let them go: the registry's line is its own, the stories end by it. */
function releaseRulingRatingsByNet(): void {
  rulingChangeDrawState.ratings.forEach((rating) => rating.story?.untoldBy('ceiling', 'ticked', 'hold:ruling-change-rating-owed', 'logical'));
  releaseRulingRatings({reason: 'ceiling', what: 'the hold came to its ceiling'});
}

/**
 * THE RATING CLAIMS THE FOREGROUND ONLY WHILE ITS CONSUMER STANDS — the sitting's stage (whose enactment's tail
 * delivers it) or the delivery in flight. Seeded while the sitting is merely AHEAD of the seat (the soft gates: the
 * last pass was another seat's, the whole chain arrived by poll / WS, the plate opens the sitting), a blocking claim
 * deadlocked the plate itself — the plate waits for a free foreground, the rating waits for the stage the plate opens
 * (field 2026-10-24 / 25: ~22 s of an empty board, «the foreground claimed to be busy with NOTHING rendered», then
 * «the sitting 9:9 never told its enactment»). The parliament ledger's own law (`parliamentRewardBeat`'s
 * `awaitingStage`): the rows stay held for the walk, the claim stands up with the stage.
 */
export function rulingRatingClaimsForeground(): boolean {
  return rulingChangeDrawState.ratings.length > 0 && (consoleParliamentUi.stageStanding || rulingChangeDrawState.delivering);
}

/**
 * The tail will never be told for these ratings — the sitting is gone (or was re-read past its enactment) and no stage
 * stands to deliver them: the counters tick now, honestly late, never held for a walk that cannot come.
 */
export function releaseOrphanRulingRatings(release: StoryRelease): void {
  if (!consoleParliamentUi.stageStanding) {
    releaseUntoldRulingRatings(release);
  }
}

/**
 * THE CHANGE OF POWER HAS PAID AND THE SITTING'S DOOR IS STILL SHUT: rows of the rail wait for a tail the player has not opened. The sitting's
 * rewards keep the same question (`parliamentRewardBeat.sittingRewardsBehindTheDoor`), and the shell lets both go by one law.
 */
export function rulingRatingsBehindTheDoor(): boolean {
  return rulingChangeDrawState.ratings.length > 0 && !consoleParliamentUi.stageStanding && !rulingChangeDrawState.delivering;
}

/** The stage stands but will not tell the tail again (a re-read, a told enactment): owed ratings tick now — unless in flight. */
export function releaseUntoldRulingRatings(release: StoryRelease): void {
  // A delivery in flight owns its rows: its touchdowns release them (a second release would double-tick a counter).
  if (!rulingChangeDrawState.delivering) {
    releaseRulingRatings(release);
  }
}

// A rating owed to the tail holds the foreground — the next prompt waits for its own story. Bounded by the registry's
// ceiling, whose `expire` releases the counters honestly.
registerAnimationHoldSupplier('ruling-change-rating-owed', rulingRatingClaimsForeground, {
  // Waits for the PLAYER — never judged as a still motion (`motionWitness.ts`): the enactment may pause on a table's answer.
  waitsFor: 'player',
  diagnose: () => rulingChangeDrawState.ratings.map((owed) => owed.key),
  expire: releaseRulingRatingsByNet,
});

/** The park's net — its cancel (the timer and the silent release at the session's end). */
let net: (() => void) | undefined;

function clearNet(): void {
  if (net !== undefined) {
    net();
    net = undefined;
  }
}

/** Is `source` a card's answer to a change of power — the batch type this module presents. */
export function isRulingChangeDraw(source: CardDrawRevealSource | undefined): boolean {
  return source?.type === 'ruling-change';
}

/**
 * THE PARK: a ruling-change batch is presented nowhere while the sitting still owes its enactment tact, or while the
 * tail has not handed it over yet (the alliance's impulse plays first) — once handed over it presents in the stage.
 */
export function rulingChangeParksReveal(source: CardDrawRevealSource | undefined): boolean {
  return isRulingChangeDraw(source) && !rulingChangeDrawState.handedOver &&
    (rulingChangeDrawState.owedKey !== undefined || rulingChangeDrawState.delivering);
}

/** The section's sitting stands and its enactment is still to be told (`key` — the sitting's own key). */
export function openRulingChangePark(key: string): void {
  if (rulingChangeDrawState.owedKey === key) {
    return;
  }
  rulingChangeDrawState.owedKey = key;
  clearNet();
  // A NET over a sitting that never tells its enactment (a bound, never a beat), counted on THE SITTING'S OWN TIME
  // (`PARK_NET_MS`). It is a tick of the session — and a session that ends under the park lets it go SILENTLY (the
  // park is module state: left standing, it would hold the next game's batch with no net at all).
  const owner = consoleSessionScope();
  let stood = 0;
  let last = flowClock().now();
  let page = parliamentFlow.sittingPage;
  const stopClock = owner.every(PARK_CLOCK_TICK_MS, 'a sitting\'s enactment (the park\'s clock)', () => {
    const now = flowClock().now();
    // (A tick that came late — a page that slept — is one tick's worth, never the whole sleep.)
    const passed = Math.min(now - last, PARK_CLOCK_TICK_MS * 2);
    last = now;
    if (parliamentFlow.sittingPage !== page) {
      page = parliamentFlow.sittingPage;
      stood = 0;
    }
    if (sittingPlaysByItself()) {
      stood += passed;
    }
    if (stood < PARK_NET_MS) {
      return true;
    }
    releaseUntoldPark(key, 'the walk stood still on its own stage');
    return false;
  });
  const forget = owner.defer(() => releaseUntoldPark(key, undefined));
  net = () => {
    stopClock();
    forget();
  };
}

/**
 * IS THIS SECOND THE SITTING'S OWN — its stage on screen, the page painting, the walk playing by itself? Off screen
 * (the plate not opened, the Parliament minimized, another surface in front), on a page that does not paint, and
 * while everything that stands waits for the player (`playerOwnedHolds` — a table's answer, a take), it is not.
 */
function sittingPlaysByItself(): boolean {
  return consoleParliamentUi.stageStanding && pageStarvedNow() === undefined && playerOwnedHolds() === undefined;
}

/**
 * The park lets the batch go to the ordinary road with its enactment untold. `why` — said (the net: the walk stood
 * still on its own stage); `undefined` — the session ended under the park: the same release, unsaid.
 */
function releaseUntoldPark(key: string, why: string | undefined): void {
  clearNet();
  if (rulingChangeDrawState.owedKey === key && !rulingChangeDrawState.delivering) {
    if (why !== undefined) {
      netEnded('ruling-change-draw:untold-enactment',
        `the sitting ${key} never told its enactment — the batch takes the ordinary road (${why}; the sitting ${consoleParliamentUi.stageStanding ? 'stands on screen' : 'is not on screen'})`);
    }
    rulingChangeDrawState.owedKey = undefined;
    // …and a rating owed to that same tail, with no stage to tell it, ticks with the batch.
    releaseOrphanRulingRatings({reason: 'ceiling', what: 'the sitting never told its enactment'});
  }
}

/**
 * THE ENACTMENT WAS TOLD WITHOUT ITS TAIL — its page cut mid-play and told at rest (`sittingDirector` — «свернуть» landed
 * inside it), a reopening that starts past it, the sitting's close answered: nothing will ever deliver the parked card
 * into the draw stage now. It takes the ordinary road AT ONCE (FREEZE ZERO — the fifth hundred's game 1401: the park
 * stood its thirty seconds of net under a results page, holding the screen's hand-over into the draft with it), and a
 * rating owed to the same tail ticks with it. `key` — the sitting the walk knows (`undefined`: whichever is owed).
 */
export function letRulingChangeParkGo(key?: string): void {
  if (rulingChangeDrawState.owedKey === undefined || rulingChangeDrawState.delivering || (key !== undefined && rulingChangeDrawState.owedKey !== key)) {
    return;
  }
  clearNet();
  rulingChangeDrawState.owedKey = undefined;
  releaseOrphanRulingRatings({reason: 'superseded', what: 'the enactment was told without its tail'});
}

/** The park lets go with nothing delivered (the sitting left, the game switched): the ordinary road takes the batch. */
export function closeRulingChangePark(): void {
  clearNet();
  rulingChangeDrawState.owedKey = undefined;
}

/**
 * The alliance's impulse is over for the tail: nothing owed and nothing in the air — or none STARTED within
 * `IMPULSE_WAIT_MS` (the chamber could not show it: it stays owed to the next time the seals are seen). A spark in the
 * air keeps the wait to its landing; `IMPULSE_FLIGHT_MAX_MS` bounds it all. Ceilings, never scaled down.
 *
 * BOUND TO ITS EVENTS (the wall-poll worklist — `ceilingPollRatchet.spec`): it was a probe-tick poll on a deadline of
 * its own. It waits on the kernel for the impulse's own edges — the spark taking off or landing, the owed list
 * emptying, the chamber saying it cannot show one (`allianceImpulseState` is reactive) — each look bounded by what is
 * left of its bound; a look that wakes re-reads the state where the tail resumes.
 */
async function waitAllianceImpulseLanded(): Promise<void> {
  const clock = flowClock();
  const started = clock.now();
  const startMs = motionCeilingMs(IMPULSE_WAIT_MS);
  const hardMs = Math.max(startMs, motionCeilingMs(IMPULSE_FLIGHT_MAX_MS));
  const owner = consoleSessionScope();
  const settled = (flying: boolean): boolean => allianceImpulseState.pending.size === 0 && !flying;
  // …AND NOTHING TO WAIT FOR: no spark in the air and the chamber KNOWS it cannot show one now (covered by a viewer or
  // a panel, or not on screen at all) — the impulse stays owed to the next time the seals are seen, and the card goes on
  // at once (the box's game 1439 waited 1.6 s for a start that could not come, and said a ceiling).
  const unshowable = (flying: boolean): boolean => !flying &&
    (allianceImpulseState.prospect === 'covered' || allianceImpulseState.prospect === 'unmounted');
  let wait: CeilingWait | undefined;
  for (;;) {
    const flying = allianceImpulseState.flying > 0;
    if (settled(flying)) {
      wait?.met();
      return;
    }
    if (unshowable(flying)) {
      noteTransferTrail('ruling-change:impulse-owed', {prospect: allianceImpulseState.prospect, pending: [...allianceImpulseState.pending]});
      wait?.met();
      return;
    }
    const elapsed = clock.now() - started;
    if (wait !== undefined && elapsed >= hardMs) {
      wait.ceiling();
      return;
    }
    if (wait !== undefined && !flying && elapsed >= startMs) {
      // Not a lost signal: the chamber did not show the impulse now (covered, not at rest) — it stays owed.
      wait.ceiling('the chamber did not show the impulse in time — it stays owed to the next time the seals are seen',
        {limit: `its ${startMs} ms for the impulse to start`, afterMs: Math.round(elapsed)});
      return;
    }
    // A wait that has to wait is a node of the wait graph; its ceiling ending it is said (`ceilingWait.ts`).
    wait ??= beginCeilingWait({
      id: 'ruling-change:alliance-impulse', owner: 'rulingChangeDraw', what: 'the alliance\'s impulse landed', maxMs: hardMs,
      detail: `the impulse to start within ${startMs} ms`,
    });
    // In the air: up to the hard bound. Not yet started: up to the start bound.
    const left = Math.max(0, (flying ? hardMs : startMs) - elapsed);
    const result = await owner.wait(until('the alliance\'s impulse — taking off, landing, or past showing', () => {
      const now = allianceImpulseState.flying > 0;
      return now !== flying || settled(now) || unshowable(now);
    }), {bound: {ms: left, quiet: 'said by the ceiling line'}});
    if (result.status === 'cancelled' || result.status === 'cycle') {
      wait.end(); // the session ended under the tail: nobody waits any more, nothing is said
      return;
    }
  }
}

/** The batches the delivery owes: the viewer's own ruling-change draws still standing. */
function owedBatches(): Array<DrawnCardEntry> {
  return drawnCardsState.events.filter((e) => isRulingChangeDraw(e.source) && !e.dismissed && !e.acking && e.cards.length > 0);
}

/**
 * THE ENACTMENT'S TAIL: every owed ruling-change batch is HANDED to the Parliament's draw stage in turn — the park lets
 * it go, the deck deals it into the embedded reveal, and the tail WAITS for the player's take (every card taken, or the
 * batch gone — `parliamentDrawTaken`); then the owed ratings fly. A batch the Parliament cannot host (no stage in this
 * pose — the readiness net refused it) takes the ordinary reveal, and the tail waits for its take all the same.
 * Nothing owed — the park simply closes.
 */
export async function deliverRulingChangeDraws(): Promise<void> {
  clearNet();
  const batches = owedBatches();
  if (batches.length === 0 && rulingChangeDrawState.ratings.length === 0) {
    rulingChangeDrawState.owedKey = undefined;
    return;
  }
  rulingChangeDrawState.delivering = true;
  rulingChangeDrawState.owedKey = undefined;
  // `delivering` parks every ruling-change draw (`rulingChangeParksReveal`): from the moment it is up, EVERY road out
  // lowers it — the impulse's wait included (it stood outside the `finally`: a throw there parked the draws for the
  // rest of the session — `flagLatchGuard`).
  try {
    // THE ORDER OF THE TAIL: the seals change places → the alliance's impulse (a road the new government opened) → the
    // card. Two objects never move at once; the wait is bounded and the batch stays parked through it.
    await waitAllianceImpulseLanded();
    for (const batch of batches) {
      const source = batch.source;
      rulingChangeDrawState.presenting = source?.type === 'ruling-change' && isReduxParty(source.party) ?
        {card: source.cardName, party: source.party, count: batch.cards.length} : undefined;
      rulingChangeDrawState.handedOver = true;
      await parliamentDrawTaken(batch.id);
    }
    rulingChangeDrawState.handedOver = false;
    for (const rating of rulingChangeDrawState.ratings.slice()) {
      rulingChangeDrawState.presenting = {card: rating.card, party: rating.party, ...presentedAmounts(rating)};
      await deliverRating(rating);
    }
  } finally {
    rulingChangeDrawState.delivering = false;
    rulingChangeDrawState.handedOver = false;
    rulingChangeDrawState.presenting = undefined;
  }
}

/**
 * ONE rating / production answer: the tokens are born on the seal of the party that came to power (the cause on screen
 * — the card that answered stands in nobody's view here), fly to the rating cell / the production badge and tick each
 * on its own touchdown; the table's answer ticks one beat after. A seal that cannot be measured degrades honestly: the
 * rows tick at once.
 */
async function deliverRating(rating: RulingRatingOwed): Promise<void> {
  const seal = rectOf(document.querySelector(`.con-parl__party[data-party="${rating.party}"] .con-pseal__seal`));
  const origin = seal === undefined ? undefined : {x: seal.left + seal.width / 2, y: seal.top + seal.height / 2};
  const done = () => {
    rulingChangeDrawState.ratings = rulingChangeDrawState.ratings.filter((owed) => owed.key !== rating.key);
  };
  // The CARD's own record of this rating (Eden Alliance's TR at a change of power) is attached here by the declaration:
  // claimed and finished at once — TR63's choreography keeps the SEAL as the token's birth place (the cause on screen),
  // and the chain must not fly a second rating over this tail's hold.
  cardReactionAnswerFlight({rows: rating.specs.map((spec) => railRowKey(spec))})?.onDone?.();
  if (origin === undefined) {
    rating.specs.forEach((spec) => releasePanelRewardHold(spec));
    rating.reactions.forEach((spec) => releasePanelRewardHold(spec));
    rating.story?.untold('no-source', 'ticked', `${describeRating(rating)} — the party's seal is not on the table to be born on`);
    done();
    return;
  }
  rating.story?.telling();
  const units = rating.story === undefined ? undefined : waveUnits(rating.story, rating.specs, describeRating(rating));
  await runResourceTransfers({
    specs: rating.specs,
    source: {},
    origins: rating.specs.map(() => origin),
    arrival: 'auto',
    onArrive: (spec) => releasePanelRewardHold(spec),
    onDegrade: units?.degraded,
    onTouchdown: units?.touchedDown,
  });
  units?.close();
  // The table's answer — one beat after its reason's touchdown, never with it.
  if (rating.reactions.length > 0) {
    await motionSpan(consoleMotionMs(TOUCHDOWN_TICK_GAP_MS));
    await deliverTableAnswer(rating);
  }
  done();
}

/**
 * THE TABLE'S ANSWER TO THE RATING (iteration 6 — a PARTY is a reactor): the record of it is ATTACHED to this tail
 * (declared at the seed), so the Greens' CHARTER comes forward at the rail's edge, each token is born on the charter's
 * printed icon and the row ticks on its own touchdown; nothing attached (reduced motion, a reload, no record) or no
 * place to be born → the rows tick at once, as before.
 */
async function deliverTableAnswer(rating: RulingRatingOwed): Promise<void> {
  const flight = cardReactionAnswerFlight({owes: rating.reactions});
  const ticked = (what: string): void => {
    rating.reactions.forEach((spec) => releasePanelRewardHold(spec));
    RULING_TABLE_ANSWER_STORY.untold('no-source', 'ticked', `${describeRating(rating)} — ${what}`, {units: rating.reactions.length});
  };
  if (flight === undefined) {
    ticked('no record of the table\'s answer is attached to this tail');
    return;
  }
  try {
    await flight.prepare?.();
    const tokens = rating.reactions.flatMap((spec) => flight.tokensOf?.(spec) ?? [spec]);
    const origins = tokens.map((spec) => flight.originOf(spec));
    if (!origins.every((o) => o !== undefined)) {
      ticked('the charter that answers has no printed icon on screen to be born on');
      return;
    }
    await runToldTransfers(RULING_TABLE_ANSWER_STORY, `the table's answer to ${describeRating(rating)}`, {
      specs: tokens,
      source: {},
      origins,
      arrival: 'auto',
      onArrive: (spec) => releasePanelRewardHold(spec),
    });
  } finally {
    flight.onLeft();
    flight.onDone?.();
  }
}

/** Full reset (game switch, test cleanup). */
export function resetRulingChangeDraw(): void {
  clearNet();
  rulingChangeDrawState.owedKey = undefined;
  rulingChangeDrawState.delivering = false;
  rulingChangeDrawState.handedOver = false;
  rulingChangeDrawState.presenting = undefined;
  releaseRulingRatings({cut: 'left'});
}
