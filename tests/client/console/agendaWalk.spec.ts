import {expect} from 'chai';
import {Color} from '@/common/Color';
import {CardName} from '@/common/cards/CardName';
import {PartyName} from '@/common/turmoil/PartyName';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {ParliamentAdvanceModel, ParliamentModel} from '@/common/models/ParliamentModel';
import {markerTimings} from '@/client/console/hydroMarker/hydroMarkerModel';
import {
  agendaWalkBonuses, agendaWalkFlow, agendaWalkHostFor, agendaWalkSeatOf, answersPerRatingStep, agendaWalkLiveIn, agendaWalkOwedTo, agendaWalkReactions, detectAgendaWalk, dropAgendaWalkPromise,
  promiseAgendaWalk, questBeforeWalk, releaseAgendaWalkHolds, releaseAgendaWalkQuest, resetAgendaWalkFlow, seedAgendaWalkHolds, takeQueuedAgendaWalk,
} from '@/client/console/parliament/agendaWalk';
import {heldStock} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {ResourceTransferSpec} from '@/client/console/resourceTransfer/resourceTransferModel';
import {
  AGENDA_BEAT_GAP_MS, AGENDA_SEGMENT_MS, AGENDA_WALK_HOLD_BASE_MS, AGENDA_WALK_HOLD_STEP_MS, AgendaWalkLeg, AgendaWalkPause, agendaWalkBudgetMs,
  agendaWalkHoldMs, agendaWalkPlan, runAgendaWalk,
} from '@/client/console/parliament/agendaWalkDirector';
import {
  finishParliamentFlights, hurriedParliamentWait, killParliamentFlights, scheduleHurriedParliamentBeat, setParliamentFlightsHurried,
} from '@/client/console/parliament/parliamentFlights';
import {parliamentHolds, resetParliamentHolds} from '@/client/console/parliament/parliamentDisplayHolds';
import {
  agendaCardInPlayersHands, agendaCardOwed, markAgendaCardLifted, parliamentAgendaBonusHeld, parliamentParksReveal, parliamentRewardState, queueAgendaBonuses, RATING_RAIL_KEY,
  resetParliamentRewards,
} from '@/client/console/parliament/parliamentRewardBeat';
import {collectWaitNodes} from '@/client/console/waitGraph/waitGraph';
import {agendaWalkMotion, deliverAgendaStepReward} from '@/client/console/parliament/agendaWalkDirector';
import {abortBoardCardBonus, boardCardBonusState, resetBoardCardBonus} from '@/client/console/boardCardBonus/consoleBoardCardBonus';
import {drawnCardsState, reconcileDrawnCards} from '@/client/components/drawnCards/drawnCardsState';
import {releaseInFlight} from '@/client/console/handDock/handDeliveryState';
import {CardModel} from '@/common/models/CardModel';
import {parliamentCrumbCommitted, parliamentCrumbStage, parliamentFlow, resetParliamentFlow, WALK_SEAT_STAGE_KEY} from '@/client/console/parliament/consoleParliamentFlow';
import {descendWorkspaceFrame, enterWorkspace, pushWorkspaceFrame, resetWorkspaceStack} from '@/client/console/consoleWorkspaceStack';
import {agendaWalkForYouAnnotation, agendaWalkNextRows, agendaWalkWhy, agendaWalkWhyRow, branchHostsParliamentStep, heroRewardEffectsOf, nextRowText, playCommitVerb, playDoorOf, RowTranslator} from '@/client/console/consolePlayCardComposer';
import {AGENDA_WALK_SEAT_STEP_STAGE, AGENDA_WALK_STEP_STAGE} from '@/client/console/consoleTaskRouter';
import {ActionPreviewBranch, AgendaWalkModel} from '@/common/models/ActionPreviewModel';
import {thresholdBreakdown} from '@/common/parliament/resolutionCounts';
import {FlowScope, waitTable} from '@/client/console/kernel/flowScope';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {installMotionClock, MotionClock} from '../testing/motionClock';
import {registerRevealTakeOffer} from '@/client/components/console/consoleRevealOverlayState';

/*
 * «КАРЬЕРА» — a card's WALK of the Agenda track (TR04 Minority Representation),
 * the PURE half: what the answer carried is detected by its RECORD (never a
 * title), its holds are seeded only when somebody is there to play them, the
 * workspace's conclusion reads the walk as an owed step and then as a live
 * outcome, and the director's PLAN is one leg per recorded step — the first
 * charging, the last releasing — with N = 1 costing exactly the sitting's own
 * beat.
 */
const BLUE = 'blue' as Color;
const RED = 'red' as Color;
const A = 'RDX_GREENS_AQUIFER_CONTEST#0';
const CARD = CardName.MINORITY_REPRESENTATION;

function model(over: Partial<ParliamentModel> = {}): ParliamentModel {
  return {
    slots: [{instance: A, resolution: 'RDX_GREENS_AQUIFER_CONTEST', party: PartyName.GREENS, votes: [], totalVotes: 0, isWinning: true, tiePriority: 1, viewerVotes: 0}],
    rulingParty: PartyName.GREENS, popularSupport: {}, deckSize: 10, discardSize: 0, neutralSupply: 14, botMode: 'none',
    players: [BLUE, RED].map((color) => ({
      color, participates: true, lobby: true, reserve: 5, onResolutions: 0,
      chairman: false, agenda: color === BLUE ? 1 : 3, influence: color === BLUE ? 1 : 2, access: [], partyActionUses: {}, resolutionActionUses: 0,
    })),
    ...over,
  } as unknown as ParliamentModel;
}

function view(parliament: ParliamentModel, generation = 3): PlayerViewModel {
  return {
    thisPlayer: {color: BLUE},
    players: [{color: BLUE, name: 'Blue'}, {color: RED, name: 'Red'}],
    game: {generation, parliament},
  } as unknown as PlayerViewModel;
}

/** The walk TR04 makes from step 1: the TR of step 2, then the influence of step 3. */
const WALK: ParliamentAdvanceModel = {seq: 5, player: BLUE, from: 1, to: 3, steps: [{to: 2, bonus: 'tr'}, {to: 3}], reason: 'card', card: CARD, generation: 3};
/** The ruling Greens' answer to a rating step — 2 M€ (PL-002). */
const MC2: ResourceTransferSpec = {channel: 'stock', resource: 'megacredits', amount: 2};

/** A view of the SEAT's own rail (M€ and the rating) beside the parliament model — what the rail-reward verdict reads. */
function seatView(megacredits: number, terraformRating: number, over: Partial<ParliamentModel> = {}): PlayerViewModel {
  const v = view(model(over));
  (v as unknown as {thisPlayer: Record<string, unknown>}).thisPlayer = {color: BLUE, megacredits, terraformRating, tableau: []};
  (v as unknown as {id: string}).id = 'p-blue';
  return v;
}

function pair(after: Partial<ParliamentAdvanceModel> = {}) {
  const before = view(model({lastAdvance: {seq: 4, player: RED, from: 0, to: 1, steps: [{to: 1}], reason: 'phase', generation: 2}} as never));
  const walked = view(model({lastAdvance: {...WALK, ...after}} as never));
  return {before, after: walked};
}

function resetAll(): void {
  resetAgendaWalkFlow();
  resetParliamentHolds();
  resetParliamentRewards();
  resetParliamentFlow();
  resetWorkspaceStack();
  resetBoardCardBonus();
  reconcileDrawnCards([]);
  agendaWalkMotion.awaitingCard = undefined;
}

/**
 * A Parliament with its Agenda track ON SCREEN (the cover scene's one precondition), torn down by the caller: its FRAME
 * stands on stage (the stack's own fact — a Parliament folded away is still in the document for its whole leave) and
 * its section stands in the document.
 */
function trackOnScreen(): HTMLElement {
  enterWorkspace('parliament', {anchor: {type: 'always'}});
  const parl = document.createElement('div');
  parl.className = 'con-parl';
  const track = document.createElement('div');
  track.setAttribute('data-parl-agenda', '');
  parl.appendChild(track);
  document.body.appendChild(parl);
  return parl;
}

/** The server dealt the card step's batch with the answer: ONE reveal of `source: agenda`. */
function agendaBatch(name: CardName, id = 41): void {
  reconcileDrawnCards([{id, source: {type: 'agenda'}, segments: [{source: {type: 'agenda'}, count: 1}], cards: [{name} as CardModel]}]);
}

/** A walk across TWO card steps: one batch per step, each named by its step (the server's `source.step`). */
function agendaBatches(batches: ReadonlyArray<{step: number, name: CardName, id: number}>): void {
  reconcileDrawnCards(batches.map(({step, name, id}) => ({id, source: {type: 'agenda', step}, segments: [{source: {type: 'agenda', step}, count: 1}], cards: [{name} as CardModel]})));
}

/** The hand the card was played from, with its descent standing (the composer's home). */
function handDescended(): void {
  enterWorkspace('hand', {anchor: {type: 'always'}});
  descendWorkspaceFrame('hand', CARD, 'Playing', {type: 'always'});
}

describe('«КАРЬЕРА» — a card\'s walk of the Agenda track (the pure half)', () => {
  beforeEach(resetAll);
  after(resetAll);

  describe('DETECT — the record, never a title', () => {
    it('the viewer\'s own card walk whose serial GREW; never an echo, a first view, a rival\'s or the quest\'s', () => {
      const {before, after} = pair();
      expect(detectAgendaWalk(before, after)).deep.include({seq: 5, player: BLUE, from: 1, to: 3, reason: 'card', card: CARD});
      expect(detectAgendaWalk(after, after), 'the same record twice (an echo frame)').is.undefined;
      expect(detectAgendaWalk(undefined, after), 'a first view — a reload has nothing to move from').is.undefined;
      expect(detectAgendaWalk(before, pair({player: RED}).after), 'a rival\'s walk is the tier\'s watcher\'s').is.undefined;
      expect(detectAgendaWalk(before, pair({reason: 'quest'}).after), 'the quest\'s step is «ПРЕДСЕДАТЕЛЬСТВО»\'s').is.undefined;
      expect(detectAgendaWalk(before, pair({reason: 'phase'}).after), 'the phase\'s step is the sitting\'s').is.undefined;
    });
  });

  describe('SEED — only when somebody is there to play it', () => {
    it('the HAND with its descent standing hosts it: the marker is held on its old step, one bonus per paying step is owed, the promise is kept', () => {
      handDescended();
      promiseAgendaWalk(CARD, 'hand');
      expect(agendaWalkHostFor()).eq('hand');
      const {before, after} = pair();
      seedAgendaWalkHolds(before, after);
      expect(agendaWalkFlow.owed).deep.include({seq: 5, player: BLUE, from: 1, to: 3, card: CARD, generation: 3, host: 'hand'});
      expect(agendaWalkFlow.promised, 'the record IS the answer').is.undefined;
      expect(parliamentHolds.agendaAwaits, 'the marker stands on its OLD step until the walk moves it').deep.eq({player: BLUE, from: 1, to: 3});
      expect(parliamentRewardState.agendaBonuses.map((b) => [b.step, b.kind])).deep.eq([[2, 'tr']]);
      expect(parliamentRewardState.agendaBonuses[0].spec).deep.eq({channel: 'stock', resource: RATING_RAIL_KEY, amount: 1});
      // An echo frame seeds nothing twice.
      seedAgendaWalkHolds(after, after);
      expect(parliamentRewardState.agendaBonuses).has.lengthOf(1);
    });

    it('a SECOND walk arriving while one PLAYS waits its turn (ledger HC): the playing walk is never reset; its end seeds the next, in place', () => {
      handDescended();
      const {before, after} = pair();
      seedAgendaWalkHolds(before, after);
      agendaWalkFlow.live = true;
      agendaWalkFlow.beat = 'walk';
      const second = view(model({lastAdvance: {...WALK, seq: 6, from: 3, to: 4, steps: [{to: 4}]}} as never));
      seedAgendaWalkHolds(after, second);
      expect(agendaWalkFlow.owed?.seq, 'the walk in front is still the one playing').eq(5);
      expect(agendaWalkFlow.live).is.true;
      expect(parliamentHolds.agendaAwaits).deep.eq({player: BLUE, from: 1, to: 3});
      agendaWalkFlow.beat = 'done';
      expect(takeQueuedAgendaWalk(), 'the next walk is owed now').is.true;
      expect(agendaWalkFlow.owed).deep.include({seq: 6, from: 3, to: 4});
      expect(agendaWalkFlow.live).is.false;
      expect(parliamentHolds.agendaAwaits, 'the marker waits on the step the first walk left it').deep.eq({player: BLUE, from: 3, to: 4});
      expect(takeQueuedAgendaWalk(), 'the queue is empty').is.false;
    });

    it('wait graph R5 — a SECOND walk arriving while the first is OWED but not opened yet waits its turn: the owed record is never overwritten', () => {
      handDescended();
      const {before, after} = pair();
      seedAgendaWalkHolds(before, after);
      expect(agendaWalkFlow.live, 'the host has not opened the pose yet').is.false;
      const second = view(model({lastAdvance: {...WALK, seq: 6, from: 3, to: 4, steps: [{to: 4}]}} as never));
      seedAgendaWalkHolds(after, second);
      expect(agendaWalkFlow.owed?.seq, 'the first record is still the owed one').eq(5);
      expect(parliamentHolds.agendaAwaits, 'the marker is held for the FIRST walk').deep.eq({player: BLUE, from: 1, to: 3});
      expect(parliamentRewardState.agendaBonuses.map((b) => b.step), 'the first walk\'s bonus is not flushed').deep.eq([2]);
      expect(agendaWalkOwedTo('hand'), 'the hand still owes the first walk').is.true;
      // The first walk plays and ends: the queued record becomes the owed one, in place.
      agendaWalkFlow.live = true;
      agendaWalkFlow.beat = 'done';
      expect(takeQueuedAgendaWalk()).is.true;
      expect(agendaWalkFlow.owed).deep.include({seq: 6, from: 3, to: 4});
      expect(takeQueuedAgendaWalk()).is.false;
    });

    it('a record arriving after the walk in front is DONE is seeded at once (nothing to wait for)', () => {
      handDescended();
      const {before, after} = pair();
      seedAgendaWalkHolds(before, after);
      agendaWalkFlow.live = true;
      agendaWalkFlow.beat = 'done';
      const second = view(model({lastAdvance: {...WALK, seq: 6, from: 3, to: 4, steps: [{to: 4}]}} as never));
      seedAgendaWalkHolds(after, second);
      expect(agendaWalkFlow.owed?.seq).eq(6);
      expect(takeQueuedAgendaWalk(), 'nothing was queued').is.false;
    });

    it('a Parliament standing ON ITS OWN hosts it (its tier\'s watcher plays the record)', () => {
      enterWorkspace('parliament', {anchor: {type: 'always'}});
      expect(agendaWalkHostFor()).eq('parliament');
      const {before, after} = pair();
      seedAgendaWalkHolds(before, after);
      expect(agendaWalkFlow.owed?.host).eq('parliament');
      expect(parliamentHolds.agendaAwaits).is.not.undefined;
    });

    it('the START hosting a Parliament step (TRP1 — a Prelude\'s vote) hosts it: the walk continues in that step, never a Parliament «on its own»', () => {
      enterWorkspace('start', {anchor: {type: 'phase', phase: 'start'}});
      pushWorkspaceFrame({kind: 'parliament', subject: '', stage: 'Voting', phase: 'committed', serves: ['party'], anchor: {type: 'prompt', promptType: 'party'}});
      expect(agendaWalkHostFor()).eq('start');
      const {before, after} = pair();
      seedAgendaWalkHolds(before, after);
      expect(agendaWalkFlow.owed?.host).eq('start');
      expect(agendaWalkOwedTo('start'), 'owed to the start — its frame stands for it').is.true;
      expect(parliamentHolds.agendaAwaits).is.not.undefined;
    });

    it('the START alone (the grant asked nothing — the record rode the play\'s own answer) hosts it as a scene step of its own', () => {
      enterWorkspace('start', {anchor: {type: 'phase', phase: 'start'}});
      expect(agendaWalkHostFor()).eq('start');
      const {before, after} = pair();
      seedAgendaWalkHolds(before, after);
      expect(agendaWalkFlow.owed?.host).eq('start');
      expect(agendaWalkLiveIn('start')).is.false;
    });

    it('NOBODY there: no hold is seeded (a hold nobody would consume freezes the track), the promise is dropped, the state just updates', () => {
      promiseAgendaWalk(CARD, 'hand');
      expect(agendaWalkHostFor()).is.undefined;
      const {before, after} = pair();
      seedAgendaWalkHolds(before, after);
      expect(agendaWalkFlow.owed).is.undefined;
      expect(agendaWalkFlow.promised).is.undefined;
      expect(parliamentHolds.agendaAwaits).is.undefined;
      expect(parliamentRewardState.agendaBonuses).deep.eq([]);
    });

    it('the CHAIRMAN QUEST the walk\'s TR closed keeps its old face — open, at its old progress — until the walk\'s rewards have landed; a quest the walk left alone holds nothing', () => {
      const quest = (progress: Record<string, number>, completedBy?: Color, generation = 3) => ({
        definition: {goal: {kind: 'tr'}, count: 3}, source: 'starter', generation, progress, ...(completedBy === undefined ? {} : {completedBy}),
      });
      const before = view(model({lastAdvance: {seq: 4, player: RED, from: 0, to: 1, steps: [{to: 1}], reason: 'phase', generation: 2}, quest: quest({blue: 2})} as never));
      const after = view(model({lastAdvance: WALK, quest: quest({blue: 3}, BLUE)} as never));
      handDescended();
      seedAgendaWalkHolds(before, after);
      const held = parliamentHolds.questWalkBefore;
      expect(held, 'the quest the walk closed is held').is.not.undefined;
      expect(held?.completedBy, '…open — never «✓ Выполнено» over a marker that has not moved').is.undefined;
      expect(held?.progress.find((row) => row.color === BLUE)?.value, '…at its old progress').eq(2);
      releaseAgendaWalkQuest();
      expect(parliamentHolds.questWalkBefore, 'the rewards landed: the server\'s answer reads').is.undefined;
      // Every other ending lets it go too (the section unmounts, the motion is cut). The first walk has played by now —
      // a record still owed and not opened would QUEUE the next one instead of being overwritten (wait graph R5).
      agendaWalkFlow.live = true;
      agendaWalkFlow.beat = 'done';
      seedAgendaWalkHolds(before, view(model({lastAdvance: {...WALK, seq: 6}, quest: quest({blue: 3}, BLUE)} as never)));
      expect(parliamentHolds.questWalkBefore).is.not.undefined;
      releaseAgendaWalkHolds('unmount');
      expect(parliamentHolds.questWalkBefore).is.undefined;
      // Nothing to hold: the walk left the quest as it was, or the quest is another generation's.
      expect(questBeforeWalk(view(model({quest: quest({blue: 1})} as never)), view(model({quest: quest({blue: 1})} as never)))).is.undefined;
      expect(questBeforeWalk(view(model({quest: quest({blue: 2}, undefined, 2)} as never)), after)).is.undefined;
      expect(questBeforeWalk(undefined, after), 'a first view has nothing to move from').is.undefined;
    });

    it('the bonuses of a walk, in the walk\'s order: a TR step holds a rating, a card step parks a reveal, an influence step owes nothing', () => {
      const bonuses = agendaWalkBonuses({player: BLUE, from: 5, to: 8, steps: [{to: 6, bonus: 'tr'}, {to: 7, bonus: 'card'}, {to: 8}]}, 4);
      expect(bonuses.map((b) => [b.step, b.kind, b.generation])).deep.eq([[6, 'tr', 4], [7, 'card', 4]]);
      expect(bonuses[0].reactions, 'no answer promised — none held').is.undefined;
      const answered = agendaWalkBonuses({player: BLUE, from: 5, to: 7, steps: [{to: 6, bonus: 'tr'}, {to: 7, bonus: 'card'}]}, 4, [MC2]);
      expect(answered[0].reactions, 'the table\'s answer rides the TR step\'s entry').deep.eq([MC2]);
      expect(answered[1].reactions, '…never a card step\'s').is.undefined;
    });

    it('PL-151 — a COUNTED walk over TWO ratings (TR42 from 0): each TR step carries ITS share of the answer, never the first one all of it', () => {
      const record = {player: BLUE, from: 0, to: 5, steps: [{to: 1}, {to: 2, bonus: 'tr' as const}, {to: 3}, {to: 4, bonus: 'tr' as const}, {to: 5}]};
      const MC4 = {...MC2, amount: 4};
      const bonuses = agendaWalkBonuses(record, 4, [MC4]);
      expect(bonuses.map((b) => [b.step, b.kind, b.reactions?.map((r) => r.amount)])).deep.eq([[2, 'tr', [2]], [4, 'tr', [2]]]);
      // An answer that does not divide by the ratings is never split by a guess: it rides the LAST rating, whole.
      const MC3 = {...MC2, amount: 3};
      expect(agendaWalkBonuses(record, 4, [MC3]).map((b) => b.reactions?.map((r) => r.amount))).deep.eq([undefined, [3]]);
      expect(answersPerRatingStep([MC4], 0), 'no rating — no share').deep.eq([]);
    });

    it('THE TABLE\'S ANSWER (PL-002): the promised reactions are held with the TR step only when the two views agree — the rating by the walk\'s steps, the M€ by the answer plus the price', () => {
      const record = {player: BLUE, from: 5, to: 7, steps: [{to: 6, bonus: 'tr' as const}, {to: 7, bonus: 'card' as const}]};
      const rail = {reactions: [MC2], known: {'stock:megacredits': -6}};
      const views = (mcBefore: number, mcAfter: number, trBefore: number, trAfter: number) => ({
        before: seatView(mcBefore, trBefore),
        after: seatView(mcAfter, trAfter),
      });
      // The Greens paid 2 for the rating, the card cost 6: 20 → 16, the rating 20 → 21.
      const agree = views(20, 16, 20, 21);
      expect(agendaWalkReactions(record, rail, agree.before, agree.after)).deep.eq([MC2]);
      // The M€ moved otherwise (something else paid too): no answer is held — the row ticks with the commit.
      const other = views(20, 18, 20, 21);
      expect(agendaWalkReactions(record, rail, other.before, other.after)).deep.eq([]);
      // The rating did not move by the walk's step: nothing is held at all.
      const noTr = views(20, 16, 20, 20);
      expect(agendaWalkReactions(record, rail, noTr.before, noTr.after)).deep.eq([]);
      // No TR step in the walk (6 → 8: a card, then influence), no promise, or an empty one: nothing.
      expect(agendaWalkReactions({player: BLUE, from: 6, to: 8, steps: [{to: 7, bonus: 'card'}, {to: 8}]}, rail, agree.before, agree.after)).deep.eq([]);
      expect(agendaWalkReactions(record, undefined, agree.before, agree.after)).deep.eq([]);
      expect(agendaWalkReactions(record, {reactions: [], known: {}}, agree.before, agree.after)).deep.eq([]);
    });

    it('SEED carries the promised answer onto the TR step\'s entry — verified against the two views — and the M€ row is held with the rating', () => {
      handDescended();
      promiseAgendaWalk(CARD, 'hand', {reactions: [MC2], known: {'stock:megacredits': -6}});
      const before = seatView(20, 20, {lastAdvance: {seq: 4, player: RED, from: 0, to: 1, steps: [{to: 1}], reason: 'phase', generation: 2}});
      const after = seatView(16, 21, {lastAdvance: {...WALK, from: 5, to: 7, steps: [{to: 6, bonus: 'tr'}, {to: 7, bonus: 'card'}]}});
      seedAgendaWalkHolds(before, after);
      expect(agendaWalkFlow.promised, 'the promise is spent').is.undefined;
      const tr = parliamentRewardState.agendaBonuses.find((b) => b.kind === 'tr');
      expect(tr?.reactions, 'the answer rides the TR step').deep.eq([MC2]);
      expect(heldStock(RATING_RAIL_KEY), 'the rating is held').eq(1);
      expect(heldStock('megacredits'), 'and so is the table\'s answer — the M€ row reads without it until the chip has landed').eq(2);
    });
  });

  describe('THE CONCLUSION reads the walk — owed, then live', () => {
    it('a PROMISED walk is an owed step until the record arrives; a seeded walk stays owed until the pose opens; a playing walk is a live outcome; a done walk holds nothing', () => {
      promiseAgendaWalk(CARD, 'hand');
      expect(agendaWalkOwedTo('hand'), 'promised, not arrived').is.true;
      expect(agendaWalkOwedTo('parliament'), 'owed to the hand, not to a Parliament').is.false;
      expect(agendaWalkLiveIn('hand')).is.false;
      handDescended();
      const {before, after} = pair();
      seedAgendaWalkHolds(before, after);
      expect(agendaWalkOwedTo('hand'), 'arrived, the pose not opened yet (the landing ritual still playing)').is.true;
      agendaWalkFlow.live = true;
      agendaWalkFlow.beat = 'walk';
      expect(agendaWalkOwedTo('hand')).is.false;
      expect(agendaWalkLiveIn('hand'), 'the marker moving — a live outcome').is.true;
      agendaWalkFlow.beat = 'read';
      expect(agendaWalkLiveIn('hand'), 'the read beat is the walk\'s too').is.true;
      agendaWalkFlow.beat = 'done';
      expect(agendaWalkLiveIn('hand'), 'done — the flow may leave').is.false;
      expect(agendaWalkOwedTo('hand')).is.false;
    });

    it('a refused play drops the promise: nothing is owed', () => {
      promiseAgendaWalk(CARD, 'hand');
      dropAgendaWalkPromise();
      expect(agendaWalkOwedTo('hand')).is.false;
    });

    /*
     * THE WALK AS A WAIT NAMES WHOM IT WAITS FOR (the monkey's seed of the day on CI, 2026-11-22 — `d20261122:red-lawyers`,
     * the repeat on the arbiter's look law, run 45041099603): the player read the information screen over the walk's
     * card step, and at forty seconds the graph filed `wait-graph/overdue/flow:walk` — a motion's bound over a
     * player's reading.
     */
    it('the walk\'s wait is its own motion, bounded — and the PLAYER\'s, unbounded, while a card of its step stands before them', () => {
      handDescended();
      const {before, after} = pair();
      seedAgendaWalkHolds(before, after);
      const node = () => collectWaitNodes(Date.now()).find((n) => n.id.startsWith('flow:walk#'));
      expect(node()?.targets.map((t) => t.kind), 'owed, the pose not opened: the host owes it — a motion').deep.eq(['motion']);
      expect(node()?.boundMs).eq(12_000);
      // (Cards drawn by the same answer stand before the player, and the host opens its pose behind them: their reading has no bound.)
      let offered = true;
      const off = registerRevealTakeOffer(() => offered);
      expect([node()?.targets.map((t) => t.kind), node()?.boundMs]).deep.eq([['player'], undefined]);
      offered = false;
      expect(node()?.boundMs, 'taken: the host owes it again').eq(12_000);
      off();
      agendaWalkFlow.live = true;
      agendaWalkFlow.beat = 'walk';
      expect(node()?.targets.map((t) => t.kind), 'the marker moving').deep.eq(['motion']);
      expect(node()?.boundMs).eq(40_000);

      // The marker locked on a CARD step: owed, its cover not lifted — still the scene's motion.
      resetParliamentRewards();
      queueAgendaBonuses([{generation: 3, player: BLUE, step: 7, kind: 'card'}]);
      agendaBatches([{step: 7, name: CardName.FISH, id: 71}]);
      expect(agendaCardInPlayersHands(), 'the cover has not lifted').is.false;
      expect(node()?.targets.map((t) => t.kind)).deep.eq(['motion']);

      // The cover lifted and the batch stands for «Взять»: the next leg waits for the PLAYER — no bound over a reading.
      markAgendaCardLifted(7);
      expect(agendaCardInPlayersHands()).is.true;
      expect(node()?.targets, 'the take is the player\'s, and the batch is its own surface').deep.eq([{kind: 'player', what: 'the card of the walk\'s step is taken', accepts: true}]);
      expect(node()?.boundMs, 'a player\'s reading has no bound').is.undefined;

      // The batch left the queue (taken — the card flies to the dock): a motion again, bounded.
      reconcileDrawnCards([]);
      expect(agendaCardInPlayersHands()).is.false;
      expect(node()?.targets.map((t) => t.kind)).deep.eq(['motion']);
      expect(node()?.boundMs).eq(40_000);
      agendaWalkFlow.beat = 'done';
      expect(node(), 'done — nothing waits').is.undefined;
    });

    describe('TR76 — the play took the CHAIR before its walk («КРЕСЛО» → «КАРЬЕРА»)', () => {
      /** The same walk, with the chair passing from `from` (or nobody) to `to` in the very response. */
      function seatPair(from: Color | undefined, to: Color | undefined) {
        const {before, after} = pair();
        (before.game.parliament as {chairman?: Color}).chairman = from;
        (after.game.parliament as {chairman?: Color}).chairman = to;
        return {before, after};
      }
      const seatOf = (from: Color | undefined, to: Color | undefined) => {
        const {before, after} = seatPair(from, to);
        return agendaWalkSeatOf(before, after);
      };

      it('a rival unseated for the viewer: the hand seeds the chair on its previous holder and the return of the outgoing delegate; the owed walk carries the seat', () => {
        handDescended();
        const {before, after} = seatPair(RED, BLUE);
        expect(agendaWalkSeatOf(before, after)).deep.eq({from: RED, to: BLUE});
        seedAgendaWalkHolds(before, after);
        expect(agendaWalkFlow.owed?.seat).deep.eq({from: RED, to: BLUE});
        expect(parliamentHolds.chairAwaits, 'the chair keeps its previous holder until the beat lifts the cube').deep.eq({from: RED, to: BLUE});
        expect(parliamentHolds.returns.get(RED), 'the outgoing reserve keeps its old count until the touchdown').eq(1);
        expect(parliamentHolds.agendaAwaits, 'the walk is held as before').deep.eq({player: BLUE, from: 1, to: 3});
        releaseAgendaWalkHolds('unmount');
        expect(parliamentHolds.chairAwaits).is.undefined;
        expect(parliamentHolds.returns.has(RED)).is.false;
      });

      it('no seat beat: a chair taken from NOBODY, kept by the viewer, taken by a rival, or a Parliament standing on its own (its watcher plays only the walk)', () => {
        expect(seatOf(undefined, BLUE), 'from an empty chair').is.undefined;
        expect(seatOf(BLUE, BLUE), 'kept').is.undefined;
        expect(seatOf(BLUE, RED), 'to a rival').is.undefined;
        enterWorkspace('parliament', {anchor: {type: 'always'}});
        const {before, after} = seatPair(RED, BLUE);
        seedAgendaWalkHolds(before, after);
        expect(agendaWalkFlow.owed?.host).eq('parliament');
        expect(agendaWalkFlow.owed?.seat).is.undefined;
        expect(parliamentHolds.chairAwaits).is.undefined;
      });
    });

    it('RELEASE lets every hold go at once (the section unmounts, the motion is cut) and forgets the walk', () => {
      handDescended();
      const {before, after} = pair();
      seedAgendaWalkHolds(before, after);
      agendaWalkFlow.live = true;
      releaseAgendaWalkHolds('unmount');
      expect(parliamentHolds.agendaAwaits).is.undefined;
      expect(parliamentRewardState.agendaBonuses).deep.eq([]);
      expect(agendaWalkFlow.owed).is.undefined;
      expect(agendaWalkFlow.live).is.false;
    });
  });

  describe('THE PLAN — one leg per recorded step', () => {
    // The walk's beats ride the motion clock (`parliamentBeat.ts`): the rows drive it, never the wall clock.
    let motion: MotionClock;
    beforeEach(() => {
      motion = installMotionClock();
    });
    afterEach(() => {
      motion.uninstall();
    });
    it('N = 2: the first leg charges, the last releases; N = 1 is the sitting\'s own beat', () => {
      const legs = agendaWalkPlan({player: BLUE, from: 1, to: 3, steps: [{to: 2, bonus: 'tr'}, {to: 3}]});
      expect(legs.map((l) => [l.from, l.to, l.charge, l.last])).deep.eq([[1, 2, true, false], [2, 3, false, true]]);
      expect(legs[0].step).deep.eq({to: 2, bonus: 'tr'});
      const one = agendaWalkPlan({player: BLUE, from: 1, to: 2, steps: [{to: 2, bonus: 'tr'}]});
      expect(one.map((l) => [l.from, l.to, l.charge, l.last])).deep.eq([[1, 2, true, true]]);
      // A record with no steps (an older reader's one-step move) is one leg.
      expect(agendaWalkPlan({player: BLUE, from: 4, to: 5, steps: []}).map((l) => [l.from, l.to])).deep.eq([[4, 5]]);
      expect(agendaWalkPlan({player: BLUE, from: 12, to: 12, steps: []})).deep.eq([]);
    });

    it('THE BUDGET: N = 1 is the lead plus the shared glide (the v4 window 700–1450 ms); N = 2 adds the gap and a leg that does not charge', () => {
      const t = markerTimings();
      const leg = t.liftMs + t.glideMs + t.arriveMinMs + t.lockMs;
      const one = agendaWalkBudgetMs({player: BLUE, from: 1, to: 2, steps: [{to: 2, bonus: 'tr'}]});
      expect(one).eq(AGENDA_SEGMENT_MS + t.chargeMs + leg + t.pulseMs);
      expect(one).to.be.within(700, 1450);
      const two = agendaWalkBudgetMs({player: BLUE, from: 1, to: 3, steps: [{to: 2, bonus: 'tr'}, {to: 3}]});
      expect(two).eq(one + AGENDA_BEAT_GAP_MS + AGENDA_SEGMENT_MS + leg);
      expect(two, 'the walk itself, before the TR chip\'s flight, stays well inside the 4 s budget').to.be.lessThan(3000);
      expect(agendaWalkHoldMs({player: BLUE, from: 1, to: 2, steps: [{to: 2}]})).eq(AGENDA_WALK_HOLD_BASE_MS);
      expect(agendaWalkHoldMs({player: BLUE, from: 1, to: 3, steps: [{to: 2}, {to: 3}]})).eq(AGENDA_WALK_HOLD_BASE_MS + AGENDA_WALK_HOLD_STEP_MS);
    });

    it('THE ORDER: lead → leg → landing → reward (waited for) → gap → lead → leg → landing → release → landed; the last step\'s reward is the caller\'s', async () => {
      const trail: Array<string> = [];
      const record = {player: BLUE, from: 1, to: 3, steps: [{to: 2, bonus: 'tr' as const}, {to: 3}]};
      let rewardDone: (() => void) | undefined;
      const handle = runAgendaWalk(record, {
        onLead: (leg: AgendaWalkLeg) => trail.push(`lead:${leg.from}→${leg.to}`),
        glide: (leg, onLocked) => {
          trail.push(`glide:${leg.to}${leg.charge ? ':charge' : ''}`);
          onLocked();
        },
        onStep: (leg) => trail.push(`step:${leg.to}`),
        rewardStep: (leg, done) => {
          trail.push(`reward:${leg.to}`);
          rewardDone = done;
        },
        release: (onGone) => {
          trail.push('release');
          onGone();
        },
        onLanded: () => trail.push('landed'),
      });
      expect(handle.active()).is.true;
      await motion.advance(AGENDA_SEGMENT_MS + 120);
      expect(trail).deep.eq(['lead:1→2', 'glide:2:charge', 'step:2', 'reward:2']);
      // The next segment WAITS for the reward to land — a hold, never a clock.
      await motion.advance(AGENDA_BEAT_GAP_MS + AGENDA_SEGMENT_MS + 120);
      expect(trail, 'nothing moved while the chip was in the air').deep.eq(['lead:1→2', 'glide:2:charge', 'step:2', 'reward:2']);
      rewardDone?.();
      await motion.advance(AGENDA_BEAT_GAP_MS + AGENDA_SEGMENT_MS + 160);
      expect(trail).deep.eq(['lead:1→2', 'glide:2:charge', 'step:2', 'reward:2', 'lead:2→3', 'glide:3', 'step:3', 'release', 'landed']);
      expect(handle.active()).is.false;
      handle.skip();
    });

    it('SKIP tears the beats down: nothing fires after it', async () => {
      const trail: Array<string> = [];
      const handle = runAgendaWalk({player: BLUE, from: 1, to: 2, steps: [{to: 2}]}, {
        onLead: () => trail.push('lead'),
        glide: (_leg, onLocked) => {
          trail.push('glide');
          onLocked();
        },
        rewardStep: (_leg, done) => done(),
        release: (onGone) => onGone(),
        onLanded: () => trail.push('landed'),
      });
      handle.skip();
      handle.skip();
      await motion.advance(AGENDA_SEGMENT_MS + 120);
      expect(trail).deep.eq(['lead']);
      expect(handle.active()).is.false;
    });

    it('SET DOWN EARLY (nowhere to glide, a ceiling, a walk displaced): every step crossed without a leg gives its reward, in order, once (#421)', async () => {
      const record = {player: BLUE, from: 5, to: 8, steps: [{to: 6, bonus: 'tr' as const}, {to: 7, bonus: 'card' as const}, {to: 8}]};
      const play = (land: number) => {
        const trail: Array<string> = [];
        const rewards: Array<() => void> = [];
        const handle = runAgendaWalk(record, {
          pause: () => Promise.resolve(true),
          onLead: () => {},
          glide: (leg, onLocked) => {
            trail.push(`glide:${leg.to}`);
            if (leg.to === land) {
              handle.land(); // (the tier's own ending: the marker is set down on the last step, its owner goes on)
              trail.push('set down');
            } else {
              onLocked();
            }
          },
          rewardStep: (leg, done, walk) => {
            trail.push(`reward:${leg.to}${walk.ended === undefined ? '' : ' (the walk is over)'}`);
            rewards.push(done);
            done();
          },
          release: (onGone) => onGone(),
          onLanded: () => trail.push('landed'),
        });
        return {trail, handle};
      };
      const first = play(6);
      await motion.advance(400);
      expect(first.trail).deep.eq(['glide:6', 'reward:6 (the walk is over)', 'reward:7 (the walk is over)', 'set down']);
      first.handle.land();
      expect(first.trail.length, 'once').eq(4);
      const second = play(7);
      await motion.advance(400);
      expect(second.trail, 'what has been given is not given twice').deep.eq(['glide:6', 'reward:6', 'glide:7', 'reward:7 (the walk is over)', 'set down']);
      const whole = play(0);
      await motion.advance(400);
      whole.handle.land();
      expect(whole.trail, 'a walk that landed owes nothing').deep.eq(['glide:6', 'reward:6', 'glide:7', 'reward:7', 'glide:8', 'landed']);
    });

    it('THE CLOCK is the caller\'s: the lead and the gaps are pauses a director hands in, waits of the walk\'s run; the waits for a lock and a landing stay real', async () => {
      const trail: Array<string> = [];
      const asked: Array<number> = [];
      const owners: Array<string> = [];
      const pause: AgendaWalkPause = (walk, ms) => {
        asked.push(ms);
        owners.push(walk.id);
        return Promise.resolve(true);
      };
      let rewardDone: (() => void) | undefined;
      runAgendaWalk({player: BLUE, from: 1, to: 3, steps: [{to: 2, bonus: 'tr'}, {to: 3}]}, {
        pause,
        onLead: (leg) => trail.push(`lead:${leg.to}`),
        glide: (leg, onLocked) => {
          trail.push(`glide:${leg.to}`);
          onLocked();
        },
        rewardStep: (leg, done) => {
          trail.push(`reward:${leg.to}`);
          rewardDone = done;
        },
        release: (onGone) => {
          trail.push('release');
          onGone();
        },
        onLanded: () => trail.push('landed'),
      });
      expect(asked, 'the lead asked the caller\'s clock — in the very call that started the walk').deep.eq([AGENDA_SEGMENT_MS]);
      await motion.advance(0);
      expect(trail, 'the reward\'s landing is still waited for').deep.eq(['lead:2', 'glide:2', 'reward:2']);
      rewardDone?.();
      await motion.advance(0);
      expect(asked, 'the gap and the next lead too').deep.eq([AGENDA_SEGMENT_MS, AGENDA_BEAT_GAP_MS, AGENDA_SEGMENT_MS]);
      expect(trail).deep.eq(['lead:2', 'glide:2', 'reward:2', 'lead:3', 'glide:3', 'release', 'landed']);
      expect(new Set(owners).size, 'every pause is a wait of ONE run').eq(1);
      expect(owners[0], '…the walk\'s').to.match(/agenda-walk-phrase/);
    });

    it('«ДОЖАТЬ» owns the sitting\'s clock: an armed hurry fires a beat at once, a pending beat goes with the flights (once), a killed one never', () => {
      const trail: Array<string> = [];
      setParliamentFlightsHurried(false);
      const pending = scheduleHurriedParliamentBeat(1000, () => trail.push('pending'));
      const dropped = scheduleHurriedParliamentBeat(1000, () => trail.push('dropped'));
      dropped.kill();
      finishParliamentFlights();
      expect(trail).deep.eq(['pending']);
      finishParliamentFlights();
      expect(trail, 'fired once').deep.eq(['pending']);
      setParliamentFlightsHurried(true);
      scheduleHurriedParliamentBeat(1000, () => trail.push('armed'));
      expect(trail).deep.eq(['pending', 'armed']);
      setParliamentFlightsHurried(false);
      pending.kill();
    });
  });

  /*
   * A WAIT ON THE HURRIED CLOCK ALWAYS ENDS (`hurriedParliamentWait`). A hurried beat is dropped UNFIRED by a silent
   * teardown of the flights — right for a callback, fatal for a promise a scene awaits: the sitting's receipt stood in
   * «present» for the card-receive hold's whole 35 s (the autopilot in a real browser, game 56 — finding #137). It is a
   * wait of its OWNER (FREEZE ZERO, stage 3): the clock, «ДОЖАТЬ» or the teardown meet it; the owner's end ends it.
   */
  describe('a WAIT on the hurried clock always ends — the clock, «ДОЖАТЬ», the teardown, or its owner\'s end', () => {
    const settled = (wait: Promise<boolean>): {done: boolean, came: boolean | undefined} => {
      const state: {done: boolean, came: boolean | undefined} = {done: false, came: undefined};
      void wait.then((came) => {
        state.done = true;
        state.came = came;
      });
      return state;
    };
    // The beats ride the motion clock: the rows drive it (`advance(0)` only settles the chains).
    let motion: MotionClock;
    let owner: FlowScope;
    beforeEach(() => {
      motion = installMotionClock();
      owner = consoleSessionScope().open('scene', 'hurried-wait-row');
    });
    afterEach(() => {
      owner.end();
      setParliamentFlightsHurried(false);
      killParliamentFlights();
      motion.uninstall();
    });
    const tick = (ms: number): Promise<void> => motion.advance(ms);
    const rowsOfOwner = (): Array<string> => waitTable().filter((row) => row.owner === owner.id).map((row) => `${row.family} «${row.what}»`);

    it('its time on the motion clock meets it — a declared beat of its owner while it stands', async () => {
      const wait = settled(hurriedParliamentWait(owner, 300, 'a spec beat'));
      expect(rowsOfOwner(), 'a row of its owner').deep.eq(['motion «a spec beat»']);
      await tick(250);
      expect(wait.done, 'still waiting').is.false;
      await tick(80);
      expect(wait).deep.eq({done: true, came: true});
      expect(rowsOfOwner()).deep.eq([]);
    });

    it('an armed hurry ends it at once', async () => {
      setParliamentFlightsHurried(true);
      const wait = settled(hurriedParliamentWait(owner, 60_000, 'a spec beat'));
      await tick(0);
      expect(wait).deep.eq({done: true, came: true});
    });

    it('«ДОЖАТЬ» pressed mid-wait ends it with the flights', async () => {
      const wait = settled(hurriedParliamentWait(owner, 60_000, 'a spec beat'));
      await tick(0);
      expect(wait.done, 'still waiting').is.false;
      finishParliamentFlights();
      await tick(0);
      expect(wait).deep.eq({done: true, came: true});
    });

    it('THE SILENT TEARDOWN drops the beat unfired — and the wait HEARS it: over at once, as under «дожать»', async () => {
      const wait = settled(hurriedParliamentWait(owner, 60_000, 'a spec beat'));
      await tick(0);
      expect(wait.done, 'premise: the beat stands').is.false;
      killParliamentFlights();
      await tick(0);
      expect(wait, 'the teardown is heard — no net to wait out').deep.eq({done: true, came: true});
    });

    it('its OWNER\'s end ends it — `false` — and takes the beat back: nothing fires after', async () => {
      const wait = settled(hurriedParliamentWait(owner, 300, 'a spec beat'));
      await tick(0);
      owner.end({how: 'cancelled', reason: 'the row ends the owner'});
      await tick(0);
      expect(wait).deep.eq({done: true, came: false});
      expect(rowsOfOwner()).deep.eq([]);
      // …and an owner already gone waits for nothing.
      expect(await hurriedParliamentWait(owner, 300, 'a spec beat'), 'an ended owner').eq(false);
    });

    it('…while a bare hurried beat awaited as a promise never ends after the same teardown (what the receipt did)', async () => {
      const wait = settled(new Promise<boolean>((resolve) => {
        scheduleHurriedParliamentBeat(5, () => resolve(true));
      }));
      killParliamentFlights();
      await tick(250);
      expect(wait.done, 'nobody resolves it — the hold stood to its ceiling').is.false;
    });
  });

  describe('THE CARD STEP\'S REWARD (TR37) — the cover scene armed at the marker\'s LOCK, `done` on the card\'s TOUCHDOWN', () => {
    const root = () => document.createElement('div');

    it('the marker locked on ⑦: the scene is armed off THAT node at once (`landed`), the walk holds stand down, and the next leg waits for the card to land in the dock', () => {
      const parl = trackOnScreen();
      try {
        agendaBatch(CardName.FISH);
        queueAgendaBonuses([{generation: 3, player: BLUE, step: 7, kind: 'card'}, {generation: 3, player: BLUE, step: 8, kind: 'tr', spec: {channel: 'stock', resource: RATING_RAIL_KEY, amount: 1}}]);
        let done = 0;
        deliverAgendaStepReward(root(), 3, 7, () => done++);
        expect(boardCardBonusState.active, 'the cover scene is armed').is.true;
        expect(boardCardBonusState.source).deep.eq({kind: 'agenda-step', step: 7, landed: true});
        expect(agendaWalkMotion.awaitingCard, 'the take is the player\'s: the holds stand down').eq(7);
        expect(done, 'the next leg WAITS').eq(0);
        expect(agendaCardOwed(7), 'the step is owed until the card has landed').is.true;
        // Another card landing in the dock (an unrelated intake) is not this step's.
        releaseInFlight(CardName.BIRDS);
        expect(done).eq(0);
        // THE TOUCHDOWN of the batch's own card: the step is paid, the walk goes on, the holds stand up again.
        releaseInFlight(CardName.FISH);
        expect(done, 'done on the touchdown').eq(1);
        expect(agendaCardOwed(7)).is.false;
        expect(agendaWalkMotion.awaitingCard).is.undefined;
        expect(parliamentRewardState.agendaBonuses.map((b) => b.step), 'the TR step is still queued for its own leg').deep.eq([8]);
        releaseInFlight(CardName.FISH);
        expect(done, 'a later touchdown of the same name is nobody\'s').eq(1);
      } finally {
        parl.remove();
      }
    });

    it('the scene dies before its cover lifts (no measurable node): the park lets the batch go so the standard draw presents it, and the walk still waits for the touchdown', () => {
      const parl = trackOnScreen();
      try {
        agendaBatch(CardName.FISH);
        queueAgendaBonuses([{generation: 3, player: BLUE, step: 7, kind: 'card'}]);
        let done = 0;
        deliverAgendaStepReward(root(), 3, 7, () => done++);
        expect(parliamentParksReveal({type: 'agenda'}), 'parked while the cover is still to lift').is.true;
        expect(parliamentAgendaBonusHeld(), 'the ledger holds until the lift').is.true;
        abortBoardCardBonus('instant', 'no-source-icon');
        expect(parliamentParksReveal({type: 'agenda'}), 'the scene is gone: the park may not outlive it').is.false;
        expect(parliamentAgendaBonusHeld(), 'a lifted card step holds nothing — the take is the player\'s').is.false;
        expect(done, 'the walk still waits for the card to land').eq(0);
        expect(agendaCardOwed(7)).is.true;
        releaseInFlight(CardName.FISH);
        expect(done).eq(1);
      } finally {
        parl.remove();
      }
    });

    /* THE FIELD WALK (2026-10-25 — TR42 «Верность Зелёным» at TR 45, steps 6 → 10: ⑦ a card, ⑩ a card): the park was read
     * over «ANY card step not lifted», so step ⑩'s entry kept step ⑦'s batch parked while ⑦'s cover was lifting — the
     * scene found no slot to land in, degraded, no «Взять» was ever offered, and the walk waited for a touchdown that
     * could not come (the Parliament frozen). The park and the delivery are scoped to the batch's own STEP. */
    it('TWO card steps: each batch is parked and presented on its own step — the lift of 7 frees its batch while 10 stays parked', () => {
      const parl = trackOnScreen();
      try {
        agendaBatches([{step: 7, name: CardName.FISH, id: 51}, {step: 10, name: CardName.BIRDS, id: 52}]);
        queueAgendaBonuses([
          {generation: 3, player: BLUE, step: 7, kind: 'card'},
          {generation: 3, player: BLUE, step: 9, kind: 'tr', spec: {channel: 'stock', resource: RATING_RAIL_KEY, amount: 1}},
          {generation: 3, player: BLUE, step: 10, kind: 'card'},
        ]);
        expect(parliamentParksReveal({type: 'agenda', step: 7}), 'before the lock both are parked').is.true;
        expect(parliamentParksReveal({type: 'agenda', step: 10})).is.true;
        let done = 0;
        deliverAgendaStepReward(root(), 3, 7, () => done++);
        expect(boardCardBonusState.source).deep.eq({kind: 'agenda-step', step: 7, landed: true});
        abortBoardCardBonus('instant', 'no-source-icon');
        expect(parliamentParksReveal({type: 'agenda', step: 7}), '⑦ lifted: its batch is free to be taken').is.false;
        expect(parliamentParksReveal({type: 'agenda', step: 10}), '⑩ is still ahead of the marker').is.true;
        expect(done).eq(0);
        releaseInFlight(CardName.BIRDS);
        expect(done, 'the card of 10 is not the touchdown of 7').eq(0);
        releaseInFlight(CardName.FISH);
        expect(done).eq(1);
        expect(parliamentRewardState.agendaBonuses.map((b) => b.step), 'only ⑨ and ⑩ are still owed').deep.eq([9, 10]);
        // ⑩'s delivery takes ⑩'s batch, never the first agenda batch in the queue.
        let done10 = 0;
        deliverAgendaStepReward(root(), 3, 10, () => done10++);
        expect(boardCardBonusState.source).deep.eq({kind: 'agenda-step', step: 10, landed: true});
        releaseInFlight(CardName.BIRDS);
        expect(done10).eq(1);
      } finally {
        parl.remove();
      }
    });

    it('a LIFTED card step whose batch no longer stands for the player is held again — the registry ceiling bounds a take that cannot come', () => {
      queueAgendaBonuses([{generation: 3, player: BLUE, step: 7, kind: 'card', lifted: true}]);
      expect(parliamentAgendaBonusHeld(), 'no batch of ⑦ before the player: nothing takes it — the ledger holds (and its ceiling nets it)').is.true;
      agendaBatches([{step: 7, name: CardName.FISH, id: 61}]);
      expect(parliamentAgendaBonusHeld(), 'the batch stands: the take belongs to the player, the ledger stands down').is.false;
    });

    it('a flush (the section unmounts, the motion is cut) ends the wait honestly', () => {
      const parl = trackOnScreen();
      try {
        agendaBatch(CardName.FISH);
        queueAgendaBonuses([{generation: 3, player: BLUE, step: 7, kind: 'card'}]);
        let done = 0;
        deliverAgendaStepReward(root(), 3, 7, () => done++);
        expect(done).eq(0);
        resetParliamentRewards();
        expect(done, 'the entry left the queue — the walk goes on').eq(1);
        expect(agendaWalkMotion.awaitingCard).is.undefined;
      } finally {
        parl.remove();
      }
    });

    it('nothing to lift — no batch (an empty deck), no track on screen, or another scene owning the layer: released at once, honestly', () => {
      queueAgendaBonuses([{generation: 3, player: BLUE, step: 7, kind: 'card'}]);
      let done = 0;
      deliverAgendaStepReward(root(), 3, 7, () => done++);
      expect(done, 'no track on screen — the standard draw presents it').eq(1);
      expect(boardCardBonusState.active).is.false;
      expect(agendaCardOwed(7), 'paid at once').is.false;

      const parl = trackOnScreen();
      try {
        queueAgendaBonuses([{generation: 3, player: BLUE, step: 7, kind: 'card'}]);
        deliverAgendaStepReward(root(), 3, 7, () => done++);
        expect(done, 'no batch to lift (the deck was empty) — at once').eq(2);
        expect(boardCardBonusState.active).is.false;

        agendaBatch(CardName.FISH);
        queueAgendaBonuses([{generation: 3, player: BLUE, step: 7, kind: 'card'}]);
        boardCardBonusState.active = true; // another scene owns the layer
        deliverAgendaStepReward(root(), 3, 7, () => done++);
        expect(done, 'the layer is taken — at once').eq(3);
        expect(agendaWalkMotion.awaitingCard).is.undefined;
      } finally {
        parl.remove();
      }
      expect(drawnCardsState.events, 'the batch is untouched — the standard draw presents it').has.lengthOf(1);
    });

    it('a step that pays no card (a TR step, nothing owed) never touches the scene', () => {
      const parl = trackOnScreen();
      try {
        agendaBatch(CardName.FISH);
        let done = 0;
        deliverAgendaStepReward(root(), 3, 8, () => done++);
        expect(done, 'nothing owed → at once').eq(1);
        expect(boardCardBonusState.active).is.false;
      } finally {
        parl.remove();
      }
    });
  });

  describe('THE COMPOSER\'S «next» ROWS of the walk — the stage named, the cut named, nothing promised at the end (К-R2, TR37)', () => {
    const walk = (walked: number, printed = 2): AgendaWalkModel => ({from: 12 - walked, to: 12, printed, walked, steps: [], influence: {current: 4, resulting: 5}});

    it('two steps: the stage line in the plural; one: in its own words; a cut: the stage line AND «N of M · end of the track»', () => {
      expect(agendaWalkNextRows(walk(2))).deep.eq([{key: 'Agenda — the marker walks ${0} step(s) in the Parliament', params: ['2']}]);
      expect(agendaWalkNextRows(walk(1))).deep.eq([
        {key: 'Agenda — the marker walks 1 step in the Parliament'},
        {key: '${0} of ${1} · end of the track', params: ['1', '2']},
      ]);
      expect(agendaWalkNextRows(walk(1, 1)), 'a printed walk of one that walks one — no cut').deep.eq([{key: 'Agenda — the marker walks 1 step in the Parliament'}]);
    });

    it('at the END of the track (walked 0) ONLY the cut speaks — a stage line promising a walk of 0 steps would announce a stage nobody enters', () => {
      expect(agendaWalkNextRows(walk(0))).deep.eq([{key: '${0} of ${1} · end of the track', params: ['0', '2']}]);
    });

    // TR42 Green Allegiance — the steps are COUNTED («1 per set of 5 TR over 20»): the server's breakdown rides the walk.
    const sets = (value: number, from: number, walked?: number): AgendaWalkModel => {
      const basis = thresholdBreakdown('terraformRating', value, 20, 5);
      const moved = walked ?? basis.sets;
      return {from, to: from + moved, printed: basis.sets, walked: moved, steps: [], influence: {current: 1, resulting: 1}, basis};
    };
    const why = (value: number, n: number, toNext: number) => ({key: 'Agenda steps by TR:', parts: [
      {key: 'TR ${0}', params: [String(value)]},
      {key: 'threshold ${0}', params: ['20']},
      {key: '${0} complete set(s)', params: [String(n)]},
      {key: '${0} to the next set', params: [String(toNext)]},
    ]});

    it('PL-156 — a COUNTED walk: the «next» rows are the stage and the cut only; the WHY is its own row (the inspector) and its own reading (the composer)', () => {
      expect(agendaWalkNextRows(sets(33, 1)), 'TR 33: two sets').deep.eq([{key: 'Agenda — the marker walks ${0} step(s) in the Parliament', params: ['2']}]);
      expect(agendaWalkNextRows(sets(25, 1)), 'TR 25: one set').deep.eq([{key: 'Agenda — the marker walks 1 step in the Parliament'}]);
      expect(agendaWalkNextRows(sets(35, 10, 2)), 'TR 35 from 10: three sets, the track takes two — the cut named').deep.eq([
        {key: 'Agenda — the marker walks ${0} step(s) in the Parliament', params: ['2']},
        {key: '${0} of ${1} · end of the track', params: ['2', '3']},
      ]);
      expect(agendaWalkNextRows(sets(23, 1)), 'the zero: no stage, no cut — nothing «next» at all (PL-118)').deep.eq([]);
      expect(agendaWalkWhyRow(sets(33, 1))).deep.eq(why(33, 2, 2));
      expect(agendaWalkWhyRow(sets(25, 1))).deep.eq(why(25, 1, 5));
      expect(agendaWalkWhyRow(sets(45, 0))).deep.eq(why(45, 5, 5));
      expect(agendaWalkWhyRow(walk(2)), 'a printed walk has no why').is.undefined;
    });

    it('ZERO counted steps: ONE why row naming the zero and how far the first set is', () => {
      expect(agendaWalkWhyRow(sets(23, 1))).deep.eq({key: 'The Agenda marker stays:', parts: [
        {key: 'TR ${0}', params: ['23']},
        {key: 'threshold ${0}', params: ['20']},
        {key: 'no complete set of ${0}', params: ['5']},
        {key: '${0} to the first set', params: ['2']},
      ]});
      expect(agendaWalkWhyRow(sets(14, 1))?.parts?.[3], 'the solo start: 11 to the first set').deep.eq({key: '${0} to the first set', params: ['11']});
    });

    it('THE COMPOSER «ПОЧЕМУ» (PL-156, M1) reads the server breakdown — the count, the threshold, the set, the distance; a zero is named', () => {
      expect(agendaWalkWhy(sets(33, 1))).deep.eq({zero: false, value: 33, over: 20, step: 5, sets: 2, toNext: 2});
      expect(agendaWalkWhy(sets(23, 1))).deep.eq({zero: true, value: 23, over: 20, step: 5, sets: 0, toNext: 2});
      expect(agendaWalkWhy(walk(2)), 'a printed walk reads nothing').is.undefined;
      expect(agendaWalkWhy(undefined)).is.undefined;
    });

    // A transparent translator: the key with its params spliced in — the shape, not the language, is under test.
    const t: RowTranslator = {text: (key) => key, params: (key, params) => params.reduce((s, p, i) => s.replace('${' + i + '}', p), key)};

    it('a row with a READING reads «key a · b · c» — the composer\'s and the inspector\'s one translation', () => {
      expect(nextRowText(agendaWalkWhyRow(sets(33, 1))!, t)).eq('Agenda steps by TR: TR 33 · threshold 20 · 2 complete set(s) · 2 to the next set');
      expect(nextRowText({key: 'Agenda — the marker walks 1 step in the Parliament'}, t)).eq('Agenda — the marker walks 1 step in the Parliament');
    });

    it('PL-157 — a walk of ZERO steps hosts no Parliament step (the warm mount is not armed for it); a moving walk does', () => {
      const branch = (w: AgendaWalkModel): ActionPreviewBranch => ({index: -1, title: '', available: true, renderKeys: [], effects: [], steps: [{kind: 'agendaWalk', walk: w}]});
      expect(branchHostsParliamentStep(branch(sets(33, 1))), 'TR 33: two steps').is.true;
      expect(branchHostsParliamentStep(branch(sets(23, 1))), 'TR 23: the named zero').is.false;
      expect(branchHostsParliamentStep(branch(walk(0))), 'the end of the track (TR37 at ⑫)').is.false;
      expect(branchHostsParliamentStep(undefined)).is.false;
    });

    it('THE INSPECTOR\'S «ДЛЯ ВАС» is the composer\'s rows, one per line, in a note block (last in the panel — no anchor)', () => {
      const block = agendaWalkForYouAnnotation(sets(33, 1), t);
      expect(block).deep.include({id: 'group:you', kind: 'note', labelKey: 'For you'});
      expect(block.rows.map((row) => row.params?.[0])).deep.eq([
        'Agenda steps by TR: TR 33 · threshold 20 · 2 complete set(s) · 2 to the next set',
        'Agenda — the marker walks 2 step(s) in the Parliament',
      ]);
      expect(agendaWalkForYouAnnotation(sets(23, 1), t).rows.map((row) => row.params?.[0]), 'the named zero, alone')
        .deep.eq(['The Agenda marker stays: TR 23 · threshold 20 · no complete set of 5 · 2 to the first set']);
      expect(agendaWalkForYouAnnotation(walk(1), t).rows, 'a printed walk cut at the end: the stage and the cut').has.lengthOf(2);
    });
  });

  describe('THE CRUMB and THE COMPOSER', () => {
    it('the walk\'s stage is the track\'s own word, past the commit — the same key the hosted frame is pushed with', () => {
      parliamentFlow.stage = 'walk';
      expect(parliamentCrumbStage('', '')).eq('Agenda track');
      expect(parliamentCrumbStage('', '')).eq(AGENDA_WALK_STEP_STAGE);
      expect(parliamentCrumbCommitted()).is.true;
    });

    it('TR76 — a walk whose play took the chair names that beat first: «КРЕСЛО», the key the hosted frame is pushed with', () => {
      parliamentFlow.stage = 'walk';
      expect(parliamentCrumbStage('', '', WALK_SEAT_STAGE_KEY)).eq('Seat');
      expect(WALK_SEAT_STAGE_KEY).eq(AGENDA_WALK_SEAT_STEP_STAGE);
      expect(parliamentCrumbStage('', '', ''), 'once the delegate sits down').eq(AGENDA_WALK_STEP_STAGE);
    });

    it('the SHOW step is not a door: the CTA stays «Play card», the play submits as any other', () => {
      const walk: AgendaWalkModel = {from: 1, to: 3, printed: 2, walked: 2, steps: [{to: 2, kind: 'tr'}, {to: 3, kind: 'influence', level: 2}], influence: {current: 1, resulting: 2}};
      const branch = {index: -1, title: '', available: true, renderKeys: [], effects: [], steps: [{kind: 'agendaWalk', walk}]} as unknown as ActionPreviewBranch;
      expect(playDoorOf(branch)).is.undefined;
      expect(playCommitVerb(playDoorOf(branch))).eq('Play card');
    });

    it('the landing scene delivers NONE of the walk\'s chips — the TR, the draw, the track and the influence are the walk\'s own; a branch with no walk keeps every chip', () => {
      const walk: AgendaWalkModel = {from: 5, to: 7, printed: 2, walked: 2, steps: [{to: 6, kind: 'tr'}, {to: 7, kind: 'card'}], influence: {current: 3, resulting: 3}};
      const effects = [
        {direction: 'gain', icon: 'agenda', amount: 2, current: 5, resulting: 7},
        {direction: 'gain', icon: 'tr', amount: 1, current: 20, resulting: 21},
        {direction: 'gain', icon: 'cards', amount: 1, note: 'draw'},
        {direction: 'gain', icon: 'influence', amount: 1, current: 1, resulting: 2},
        {direction: 'gain', icon: 'megacredits', amount: 3, current: 0, resulting: 3},
        {direction: 'cost', icon: 'tr', amount: 1, current: 20, resulting: 19},
      ];
      const withWalk = {index: -1, title: '', available: true, renderKeys: [], effects, steps: [{kind: 'agendaWalk', walk}]} as unknown as ActionPreviewBranch;
      expect(heroRewardEffectsOf(withWalk).map((e) => `${e.direction}:${e.icon}`)).deep.eq(['gain:megacredits', 'cost:tr']);
      const plain = {...withWalk, steps: []} as unknown as ActionPreviewBranch;
      expect(heroRewardEffectsOf(plain)).deep.eq(effects);
      expect(heroRewardEffectsOf(undefined)).deep.eq([]);
    });
  });
});
