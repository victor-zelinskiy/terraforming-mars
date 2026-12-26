/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE SITTING DIRECTOR (Turmoil Redux — docs/TURMOIL_REDUX_PARLIAMENT_ASSEMBLY.md
 * §6; docs/TURMOIL_REDUX_PARLIAMENT_SITTING_V2.md) — the ONE owner of the
 * sitting's timelines. A page's beats (`sittingBeats.ts`) become GSAP master
 * timelines under NAMED animation holds (`parliament-sitting:<stage>[/<beat>]`),
 * and every object on them MOVES from a real, measured place to a real,
 * measured place — from the state the DISPLAY HOLDS still show
 * (`parliamentDisplayHolds.ts`, seeded with the response) to the state the
 * model already carries:
 *
 *   ВЕРДИКТ   — the winning card lights IN ITS SLOT (the table is exactly as
 *               voted — nothing is parked, nothing has moved), the delegate
 *               number pulses, the winner row reveals.
 *   ПРИНЯТИЕ  — three beats IN TURN, each under its own hold, the next one
 *               starting only once the previous has landed (≥ 250 ms apart):
 *               ПОВЕСТКА — the reached segment of the track lights, the
 *               marker GLIDES from its old step (where the hold keeps it) to
 *               the new one, the step pulses, the influence ticks, the
 *               step's TR bonus leaves the step for the rail;
 *               ПОДДЕРЖКА — party by party in the summary's order, the
 *               plaque lighting as it accepts, the neutral cubes leaving the
 *               supply ≥ 90 ms apart, the parties ≥ 180 ms apart, the whole
 *               opposition tier in view for it (the stage steps out of the
 *               way — never a peek at 8 %);
 *               ПРИНЯТИЕ — one phrase: the old law leaves the government for
 *               the discard, the winner FLIPs out of its slot into the
 *               government (its slot stays as an empty outline in its own
 *               place), its delegates go home by owner, the ruling party's
 *               plaque rises from the opposition row into the government
 *               while the old ruler's descends (one DOM instance per party —
 *               a FLIP, the row re-laid out after the landing), and the
 *               chairman quest RELEASES (closed, with its outcome) → the new
 *               one REVEALS.
 *   НАГРАДА   — the wave of what the law paid this seat (`beatReward`), from
 *               the carrier card's printed graphic to the rail.
 *   ОБНОВЛЕНИЕ — the SERVER'S JOURNAL, event by event, all of it on the
 *               table (`beatRenewal`): each loser's delegates go home per
 *               owner and the card is TURNED OVER and carried onto the
 *               discard pile; an empty deck is the discard turning over into
 *               a new deck (a visible event of its own); a revealed card that
 *               does not fit comes to its slot, is read, and goes back to the
 *               discard; each fresh resolution is DEALT off the deck's top
 *               with a real 3D turn onto its waiting place; a party's support
 *               cubes leave THEIR OWN PLAQUE's sockets one by one for the
 *               card; every free delegate returns to the lobby. A card that
 *               left and was dealt straight back goes the whole way — the
 *               rules have no «the same card stays» exception, and neither
 *               does the tact.
 *   ИТОГИ     — the results card REVEALS in its panel (the body swapped to
 *               it on the page turn).
 *
 * A DURING A BEAT = «дожать»: the current run and every flight of the stage
 * are driven to their resting pose (`progress(1)`), and every beat still to
 * come plays instantly — never a skipped stage, never a proxy left in the
 * air. Reduced motion = the resting poses at once, the same stages, the same
 * A presses. Perf-lite plays the same timelines: transform / opacity only.
 *
 * Every beat is BOUNDED and NAMED: the hold's ceiling calls `expire`, which
 * ends the wedge (kills the flights, releases the display holds of THAT
 * stage, releases the peek) rather than merely masking it; `diagnose` names
 * what was still in the air. Durations go through the motion scale; no
 * wall-clock timer anywhere (`parliamentNoTimers.spec.ts`).
 */
import {gsap} from 'gsap';
import {bannerCubeHeld, releaseBannerCube, releaseHeldBannerCubes} from './bannerCubeScene';
import {answerSupportPlaceOnce, answeringSupportPlaces, endSupportPlaceAnswer} from './supportPlaceAnswer';
import {abortBannerCubeStage, BANNER_STAGE_TOTAL_MS, playBannerCubeStage} from './bannerCubeStage';
import {nextTick, reactive, ref} from 'vue';
import {Color} from '@/common/Color';
import {ParliamentModel, ParliamentPhaseSummaryModel} from '@/common/models/ParliamentModel';
import {ReduxParty} from '@/common/parliament/ParliamentTypes';
import {AnimationHold, beginAnimationHold} from '@/client/components/presentation/animationHold';
import {motionCeilingMs, motionMs} from '@/client/components/motion/motionTokens';
import {motionNetGuarantee, motionSpan} from '@/client/console/session/sessionWaits';
import {resolutionPremiumVmById} from '@/client/components/premiumCard/resolutionPremiumVm';
import {consoleMotionMs, consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import {probeTick} from '@/client/console/probeTick';
import {createFlowSignal, FlowScope, motion, polled, settled, signalled, until, waitTable} from '@/client/console/kernel/flowScope';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {descendCascade} from '@/client/console/surfaceMotion/workspaceDescend';
import {resolveActionCommitAnchors, resolveGainIconOrigins, runActionCommitMotion} from '@/client/console/consoleActionCommitMotion';
import {ResourceTransferSpec, TransferPoint, railRowKey} from '@/client/console/resourceTransfer/resourceTransferModel';
import {cardReactionAnswerFlight} from '@/client/console/cardReaction/cardReactionDirector';
import {flyLedgerRows, LEDGER_READ_MS, LEDGER_ROW_GAP_MS, LedgerWaveRow} from '@/client/console/colonyLedger/colonyLedgerWave';
import {AgendaMove, ParliamentViewVm} from './consoleParliamentModel';
import {SittingStage} from './consoleSittingFlow';
import {enactedCardEl} from './consoleResolutionPayout';
import {SupportMark, SupportSource, supportSceneOf, SupportWaveEntry} from './supportScene';
import {parliamentHolds, releaseEnactmentHolds, releaseRenewalHolds, renewalHeld} from './parliamentDisplayHolds';
import {
  agendaAnswerSettled, flushAgendaBonus, flushParliamentRewards, markAgendaBonusLanded, markRewardLanded, OwedReward, parliamentRewardState, takeAgendaBonus,
  takeOwedRewards,
} from './parliamentRewardBeat';
import {
  CUBE_FLIGHT_MS, DEAL_FLIGHT_MS, DEAL_STAGGER_MS, dealResolutionCard, dropFlight, ENACT_MOVE_MS, finishParliamentFlights, flightEl, flightRegistered,
  flyCardOffTable, flyDelegate, killParliamentFlights, LEAVE_CARRY_MS, LEAVE_TURN_LEAD_MS, nextFlightId, placeFigureRect, pushCardFlight, rectOf,
  hurriedParliamentWait, registerFlightHandle, RESHUFFLE_MS, riseToken, runReshuffle, setParliamentFlightsHurried, TOKEN_RISE_MS,
} from './parliamentFlights';
import {iconClassFor} from '@/client/components/modalInputs/optionIcons';
import {cardResourceIconKey} from './influenceYieldModel';
import {scheduleParliamentBeat} from './parliamentBeat';
import {oweWaveSeries, trackWave} from './waveSeries';
import {Rect, runCardDealFlight} from './consoleParliamentVoteMotion';
import {SittingBeat} from './sittingBeats';
import {BandRenewalCue} from './parliamentBand';
import {ParliamentRenewalEventModel} from '@/common/models/ParliamentModel';
import {AGENDA_BEAT_GAP_MS, AgendaWalkHooks, AgendaWalkRecordLike, deliverAgendaStepReward} from './agendaWalkDirector';
import {careerGrantState, careerWalksOwed, releaseCareerGrantWalks, takeCareerWalk} from './careerGrantBeat';
import {endTableReceipt, markReceiptSpecLanded, releaseTableReceipts, TableReceipt, tableReceiptState, tableReceiptsOwed, takeTableReceipt} from './tableReceiptBeat';
import {ANSWER_HOLD_CEILING_MS, endTableAnswer, playTableAnswer, TABLE_ANSWER_BUDGET_MS, tableAnswerOwedTo, takeTableAnswer} from './tableAnswerBeat';
import {runCardReceive} from '@/client/console/cardReceive/cardReceiveDirector';
import {externalDrawState, isExternalDrawBusy} from '@/client/console/externalDraw/consoleExternalDraw';
import {isHandDeliveryActive} from '@/client/console/handDock/handDeliveryDirector';
import {beginCeilingWait} from '@/client/console/waitGraph/ceilingWait';
import {letRulingChangeParkGo} from '@/client/console/parliament/rulingChangeDraw';
import {FlightStage, flightNotBegun, runToldTransfers} from '@/client/console/resourceTransfer/toldTransfers';
import {playersOwnScreen} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {workspaceFrameParked} from '@/client/console/consoleWorkspaceStack';
import {declareStory} from '@/client/console/story/storyBook';

/** What of this module is promised as a flight of tokens (FREEZE ZERO, stage 8): not flown, it is said — by whose it was. */
const SITTING_AGENDA_STEP_STORY = declareStory('token:sitting-agenda-step', {
  says: 'the sitting\'s step of the Agenda pays: its token leaves the reached step for the rail',
  witness: 'touchdown',
  measured: true,
});
const SITTING_REWARD_STORY = declareStory('token:sitting-reward', {
  says: 'the enacted law pays this seat: tokens leave its printed icons (or the ruling party\'s plaque) for the rail',
  witness: 'touchdown',
  measured: true,
});
const TABLE_RECEIPT_STORY = declareStory('token:table-receipt', {
  says: 'the law pays the cards of the table: tokens leave its printed icon for their capsules',
  witness: 'touchdown',
  measured: true,
});

// ── the storyboard's budget (base ms; §6, v2) ───────────────────────────────
const VERDICT_LIGHT_MS = 220;
const VERDICT_PULSE_MS = 180;
const VERDICT_BADGE_MS = 260;
/**
 * THE VERDICT'S READ (the soft gates, decision Р1): the verdict is a page of the director — no gate stands at it any
 * more, so the reading the gate used to give it is the page's own tail (the storyboard's ~3 s stage with the light,
 * the pulse and the badge). A position on the beat's own timeline — A «дожать» ends it with the beat.
 */
const VERDICT_READ_MS = 2200;
/** The pause between the enactment's beats — the next starts only once the previous has LANDED. */
const BEAT_GAP_MS = 250;
/**
   * ПОВЕСТКА: the reached segment lights before the marker leaves; the glide's own length is the SHARED marker
   * director's (charge → lift → glide → lock → pulse ≈ 1.07 s — the same phrase the hydro track's marker
   * speaks, and a console-wide object language is not worth trimming for one beat's budget). So this lead is
   * the only part of the beat that is ours: v4 cut it from 240 ms, which is what kept the beat near 1.2 s.
   */
const AGENDA_SEGMENT_MS = 150; // the phrase's own lead (`agendaWalkDirector.AGENDA_SEGMENT_MS`) — kept here as the beat's budget term
const AGENDA_GLIDE_BUDGET_MS = 900;
/** ПОДДЕРЖКА: cube by cube, party by party. The row is already standing (v4 — there is no tier to bring in). */
const SUPPORT_CUBE_STAGGER_MS = 90;
const SUPPORT_PARTY_GAP_MS = 150;
/** ПРИНЯТИЕ. */
const DISCARD_MS = 320;
const RETURN_STAGGER_MS = 70;
const PLAQUE_FLIP_MS = 420;
const QUEST_RELEASE_MS = 180;
const QUEST_REVEAL_MS = 260;
/** ОБНОВЛЕНИЕ. */
/** A loser's delegates go home one every step; the card lifts once its last cube has visibly LEFT its place (not landed). */
const LEAVE_RETURN_STAGGER_MS = 70;
const LEAVE_CUBE_DEPART_MS = 200;
/** A card's answer to a leave is READ before the next move (the token rises over the reserve meanwhile). */
const CARD_EFFECT_READ_MS = 520;
/** The second loser starts turning this long after the first (one hand, two cards). */
const LEAVE_CARD_STAGGER_MS = 160;
/** The dealer squares the new deck before the first card comes off it — and the stack's landing (a GSAP timeline plus its birth tick) trails the storyboard's arithmetic by a couple of frames. */
const RESHUFFLE_SETTLE_MS = 160;
/**
 * THE QUICK SEARCH (Парламент v8 § 8, the owner's point 10 — «перебор колоды затянут»): a revealed card that does not
 * fit never travels to the slot and is never held up to be read — it turns face-up right over the deck and goes on an
 * arc into the discard (`QUICK_REJECT_MS`), and the NEXT refusal starts while it is still in the air
 * (`QUICK_REJECT_STEP_MS`): the series reads as one quick riffle, the whole search ≤ 0.6 s; the band names the refusal
 * once for the run. Only the card that FITS makes the full path to its slot.
 */
const QUICK_REJECT_MS = 420;
const QUICK_REJECT_STEP_MS = 90;
/** An empty slot is named for a beat. */
const EMPTY_READ_MS = 320;
/** The support cubes onto a fresh card, one by one. */
const SEAT_STAGGER_MS = 80;
const LOBBY_STAGGER_MS = 90;
/** The tact's own ceiling — above its longest storyboard (two losers with delegates, a reshuffle, two rejects, three deals and their support ≈ 8 s) by a wide margin; a ceiling, never an expected length. */
const RENEWAL_HOLD_CEILING_MS = 24_000;
/** ИТОГИ. */
const CLOSING_MS = 300;
/** The reward page's own reveal (the reading rows cascade — RELEASE → UNFOLD → REVEAL). */
const REWARD_REVEAL_MS = 260;
/** The carrier card's ACTION COMMIT impulse hands the wave off at `COMMIT_HANDOFF_AT_MS` (≈460); the wave itself ≈ pop + arc + settle. */
const REWARD_IMPULSE_MS = 460;
const REWARD_WAVE_MS = 900;
/** The ruling party's answer leaves its plaque once the resolution's own chips have landed — surfaces in turn. */
const REACTION_GAP_MS = 120;
/** A LEVY's breath (a budget): the loss has left the rail and landed on the law before the payout starts back — one paragraph, three parts in turn. */
const LEVY_BREATH_MS = 260;
/** The winner's tile RECEIPT (the frame back from the board): the «received» pose is READ before the next step takes the page. */
const RECEIPT_DWELL_MS = 1500;
/** A reward page that only READS (a resolution with no payout): long enough for the sentence to be read. */
const QUIET_REWARD_DWELL_MS = 900;
/** A payout the rail told before the sitting was opened: nothing flies, and the whole formula is read — as long as the verdict's line is. */
const TOLD_REWARD_DWELL_MS = VERDICT_READ_MS;
/** A compact beat (resume / review) runs at half length, no dwell. */
const COMPACT = 0.5;
/** A beat's hold ceiling — above the longest beat (the renewal ≈ 2.4 s, the enactment's phrase ≈ 2.4 s) by a wide margin. */
const STAGE_HOLD_CEILING_MS = 12_000;
/**
 * КАРЬЕРА (a law's step of the Career for every seat — Reds Budget): the law's printed insignia answers before each
 * seat's marker leaves (the impulse — the cause before the effect), then the shared walk phrase (lead + glide ≈ 1.2 s),
 * the step's bonus on its landing, a gap, the next seat. Five seats with a card step each stay well under the
 * ceiling, which is a ceiling, never an expected length (a card step's take is the player's and stands the walk's own
 * hold down — the take is never on this clock).
 */
const CAREER_IMPULSE_MS = 320;
const CAREER_SEAT_BUDGET_MS = 1500;
const CAREER_HOLD_CEILING_MS = 40_000;
/**
 * КВИТАНЦИЯ СТОЛА (Sponsored Projects): the receipt's own bounds. The take of the draw goes FIRST — the receipt
 * stands only once its cards have left for the hand (`RECEIPT_READY_WAIT_MS`, a bound over a delivery that never
 * reports, not a beat); the pane's entrance is the stage's zone phrase (`RECEIPT_PANE_WAIT_MS` bounds its report);
 * the lift and the settle are the card-receive director's PRESENT / RETURN, the read its READ.
 */
const RECEIPT_HOLD_CEILING_MS = 24_000;
const RECEIPT_READY_WAIT_MS = 9000;
const RECEIPT_PANE_WAIT_MS = 1600;
const RECEIPT_LIFT_MS = 200;
const RECEIPT_READ_MS = 900;
const RECEIPT_LEAVE_WAIT_MS = 1200;

/** What the director is doing — read by the tiers (the poses) and the specs. */
export const sittingMotion = reactive({
  /** The stage whose beats are playing ('' at rest). */
  stage: '' as SittingStage | '',
  /**
   * The beat of the stage that is playing ('' at rest / a one-beat stage) — `career`: the reward stage's walks of the Career;
   * `receipt`: the receipt of the table (Sponsored Projects — a card payout that asked nobody).
   */
  beat: '' as '' | 'agenda' | 'support' | 'enact' | 'banner' | 'career' | 'receipt' | 'answer',
  /**
   * …and WHICH WAVE of the support beat is in the air ('' between waves). The two waves obey two different
   * rules — the parties nobody spoke for take from the supply, the unenacted resolutions send their own —
   * and the reading band names the rule of the wave the player is watching, never both at once.
   */
  supportWave: '' as '' | 'absent' | 'lost',
  /** The stage steps out of the way: the opposition tier is in full view (the support beat lands on its places). */
  /** The winning card's slot, lit for the verdict (its instance; '' = none). */
  litSlot: '' as string,
  /** The party whose plaque is ACCEPTING support right now ('' = none). */
  /** The Agenda segment the marker is crossing (its steps light). */
  agendaSegment: undefined as AgendaMove | undefined,
  /** The results card has been REVEALED (its rows cascaded in) — hidden until then while its page opens. */
  resultsRevealed: false,
  /** THE RENEWAL EVENT NOW PLAYING (the band reads it); undefined between events and at rest. */
  renewal: undefined as BandRenewalCue | undefined,
  /**
   * THE TACT'S OWN CONFESSIONS: a renewal event whose flight had no measurable source or destination
   * settled its holds WITHOUT a flight, and says so here (one line per event). A live scene must never
   * add to it — the probe reads it; «дожать» and reduced motion legitimately do (the poses at once).
   */
  renewalDegraded: [] as Array<string>,
  /**
   * THE LEDGER ROW NOW PAYING (Colonial Affairs): the tile whose chips are in the air — the ledger marks that
   * one row by weight (never a blink); '' between rows and at rest. The rows go IN TURN, in the server's order.
   */
  colonyRow: '' as string,
  /**
   * THE GOVERNMENT IS CHANGING HANDS RIGHT NOW (v4 §2.2). The two plaques travel between the government's
   * slot and the opposition row, which are two TIERS: their path crosses the other tier's own objects, and
   * the ruler block, the ruling row and the government plate all CLIP their content by design. So for the
   * length of the swap the travelling tiles are the top-most things on the screen and nothing clips them
   * (`.con-parl--swapping`) — without it the rising tile was cut to the slot it was flying INTO and the
   * move read as the substitution the whole rework exists to remove.
   */
  swapping: false,
});

export type SittingDirectorContext = {
  /** The section's root — every measurement is scoped to it. */
  root: HTMLElement;
  view: ParliamentViewVm;
  model: ParliamentModel | undefined;
  summary: ParliamentPhaseSummaryModel;
  viewer: Color | undefined;
  /** The Agenda tier's own glide (it registers its own hold); `onLanded` fires when the marker has settled on its step. */
  /** The tier's walk (`ConsoleParliamentAgenda.playAgendaWalk`) — the sitting's step is a walk of ONE. */
  playAgendaWalk?: (record: AgendaWalkRecordLike, hooks: AgendaWalkHooks) => void;
  /**
   * «ИСТРЕБИТЕЛЬ» (TR78 Arwind Inc.) — THE CHAIN IS PAUSED AT THE CAREER, read LIVE (the server's `phase.pending`): a
   * card of the winner's table answers its step with a question, and the support and the enactment have not run. The
   * enactment page then stops after its ПОВЕСТКА (`onCareerTold`), and the walk comes back to it once the answer has
   * landed — `agendaTold` then skips the beat that already played.
   */
  careerPaused?: () => boolean;
  agendaTold?: boolean;
  onCareerTold?: () => void;
};

type StageRun = {
  stage: SittingStage;
  master: gsap.core.Timeline;
  /**
   * The run's hold — and its SCOPE is the beat's (`hold.scope`): it ends with the beat, whatever ends it (the run at
   * rest, «дожать»'s rest, the hold's ceiling, a kill, the session leaving), so a wait the beat owns ends with it.
   * (`undefined` only while `runBeat` builds the master — no beat's call has run yet.)
   */
  hold: AnimationHold | undefined;
  /** Flights launched by this run (their ids) — «дожать» drives them to rest. */
  flights: Set<string>;
  /** Waves / glides in the air the run launched — the run rests once they have touched down. */
  pending: number;
  /** What an abort must tear down beside the flights (the carrier card's commit impulse, a plaque FLIP). */
  kills: Array<() => void>;
  /** The Agenda CARD bonus taken by this run's glide — its parked reveal is released when the run is at rest. */
  releaseAgendaCard?: boolean;
  /**
   * The run is AT REST or CUT. Every way it gets there ends its hold's scope too (`settle` and a kill release the hold;
   * the hold's ceiling and the session's end drop it, then run its `expire`) — so every wait of the run (`runBeat`'s
   * storyboard and its flights, a beat's own walks) has ended with it. (Wait graph R4: the run's `await` in
   * `playSittingStage`, and the section's `runWalk` above it, is never left suspended — a kill that only dropped the
   * module's pointer once left `walking` raised for the section's life.)
   */
  finished: boolean;
};

/**
 * ONE PLAY of a stage (`playSittingStage`) — its own identity (wait graph R4). A killed play's continuation resolves
 * (its run's promise, its gap) and reads THIS record to learn it was cut: it never plays the next beat of a stage a new
 * play now owns, even the same stage replayed (a global `stagePlaying === stage` cannot tell the two apart).
 *
 * `scope` is the play's run in the flow tree (`scene:parliament-sitting#n`): the pauses BETWEEN its beats are its own
 * (`gap`), so the kill that cuts the play — or its session leaving — ends every one of them at once (FREEZE ZERO,
 * stage 3: no hand-kept list of pending gaps for a kill to remember).
 */
type StagePlay = {stage: SittingStage, killed: boolean, scope: FlowScope<'scene'>};

let run: StageRun | undefined;
let play: StagePlay | undefined;
/** The STAGE whose beats are playing (a multi-beat stage spans several runs) and whether A asked to hurry it. */
let stagePlaying: SittingStage | '' = '';
let hurry = false;

const s = (baseMs: number): number => motionMs(baseMs) / 1000;

export function sittingMotionActive(): boolean {
  return stagePlaying !== '' || (run !== undefined && !run.finished);
}

/**
 * WHERE THE DIRECTOR STANDS — diagnostics only (`__conReady().sitting`): the stage it plays and its beat, the play's own
 * stage (a CUT one is gone), the run's beat and whether it is at rest, and how many pauses between beats are pending. A
 * stage that never comes to rest is read by it — which beat, or which pause between two.
 */
export function sittingDirectorDiag(): {stage: string, beat: string, play: string, run: string, gaps: number} {
  const playing = play;
  return {
    stage: stagePlaying, beat: sittingMotion.beat, play: playing === undefined ? '' : `${playing.stage}${playing.killed ? '/killed' : ''}`,
    run: run === undefined ? '' : `${run.stage}${run.finished ? '/finished' : ''}`,
    // (The play's scope owns nothing but its gaps — each one a row of the wait table while it stands.)
    gaps: playing === undefined ? 0 : waitTable().filter((row) => row.owner === playing.scope.id).length,
  };
}

/** The label the hold carries — the e2e reads the registry by it. */
export function sittingHoldLabel(stage: SittingStage, beat = ''): string {
  return beat === '' ? `parliament-sitting:${stage}` : `parliament-sitting:${stage}/${beat}`;
}

// ── measured places ────────────────────────────────────────────────────────

function governmentCardRect(root: HTMLElement): Rect | undefined {
  return rectOf(root.querySelector('[data-parl-gov] .con-parl__gov-card .pcard') ?? root.querySelector('[data-parl-gov] .con-parl__gov-card'));
}

function deckRect(root: HTMLElement): Rect | undefined {
  return rectOf(root.querySelector('[data-parl-deck-top]')) ?? rectOf(root.querySelector('[data-parl-deck]'));
}

/** The DISCARD pile's top card — where a card that leaves the table lands (the old law, a loser, a revealed card that does not fit). */
function discardRect(root: HTMLElement): Rect | undefined {
  return rectOf(root.querySelector('[data-parl-discard-top]')) ?? rectOf(root.querySelector('[data-parl-discard]')) ?? deckRect(root);
}

function slotFaceRect(root: HTMLElement, instance: string): Rect | undefined {
  return rectOf(root.querySelector(`.con-parl__slot[data-instance="${instance}"] .con-parl__card .pcard`) ??
    root.querySelector(`.con-parl__slot[data-instance="${instance}"] .con-parl__card`));
}

function itemsOf(root: HTMLElement, selector: string): Array<HTMLElement> {
  return Array.from(root.querySelectorAll<HTMLElement>(selector));
}

/** A face-up proxy standing still over `at`. Returns its id, or undefined when nothing is measurable. */
async function parkFace(resolutionId: string, at: Rect | undefined): Promise<string | undefined> {
  const face = resolutionPremiumVmById(resolutionId);
  if (at === undefined || face === undefined || at.width < 4) {
    return undefined;
  }
  const id = nextFlightId('sit-park');
  pushCardFlight({id, width: Math.round(at.width), height: Math.round(at.height), face, faceUp: true});
  await nextTick();
  const proxy = flightEl(id);
  if (proxy === null || proxy === undefined) {
    dropFlight(id);
    return undefined;
  }
  gsap.set(proxy, {x: at.left, y: at.top, scale: 1, transformOrigin: '50% 50%', autoAlpha: 1});
  return id;
}

/**
 * A parked face-up proxy LEAVES THE TABLE for the discard pile (the old law,
 * a loser): turned over where it lies, then carried onto the pile — the
 * physical exit (`flyCardOffTable`). `onLift` fires as the card starts to
 * turn; `onGone` on the touchdown (the pile is one card thicker there).
 * Nothing measurable → the holds settle at once and the tact says so.
 */
function flyToDiscard(runState: StageRun, ctx: SittingDirectorContext, id: string, delayMs: number, hooks: {onLift?: () => void, onGone?: () => void, degrade?: string} = {}): void {
  const flown = flyCardOffTable({
    id, to: discardRect(ctx.root), delayMs,
    onLift: hooks.onLift,
    onLanded: () => {
      runState.flights.delete(id);
      hooks.onGone?.();
    },
  });
  if (flown) {
    runState.flights.add(id);
  } else if (hooks.degrade !== undefined) {
    noteDegraded(hooks.degrade);
  }
}

/** A renewal event settled its holds WITHOUT its flight (no measurable source / destination) — confessed, never silent. */
function noteDegraded(what: string): void {
  if (hurry || consoleReducedMotionActive()) {
    return;
  }
  sittingMotion.renewalDegraded.push(what);
  console.warn(`[parliament] renewal: ${what} — settled without a flight`);
}

/** The pile shown grows by a card on the discard (a landing there). */
function landOnDiscard(): void {
  const h = parliamentHolds;
  if (h.pile !== undefined) {
    h.pile.discard++;
    // The old law's landing outside a renewal: the piles read live from here.
    if (!h.renewalSeeded) {
      h.pile = undefined;
    }
  }
}

// ── ВЕРДИКТ ────────────────────────────────────────────────────────────────

/** The winning card lights IN ITS SLOT, the delegate number pulses, the winner row reveals; a tie's phrase last. */
function beatVerdict(tl: gsap.core.Timeline, ctx: SittingDirectorContext, k: number): number {
  const root = ctx.root;
  let at = 0;
  tl.call(() => {
    sittingMotion.litSlot = ctx.summary.winner.instance;
  }, undefined, at);
  at += s(VERDICT_LIGHT_MS) * k;
  // v4 §2.1: the verdict reads ON THE TABLE — the winning card's own delegate count, its badge and the
  // winner's chip beside it. There is no panel over the row to pulse.
  const winnerSlot = '.con-parl__slot[data-instance="' + ctx.summary.winner.instance + '"]';
  const number = root.querySelector<HTMLElement>(winnerSlot + ' .con-parl__tally-num');
  if (number !== null) {
    tl.fromTo(number, {scale: 1}, {scale: 1.22, duration: s(VERDICT_PULSE_MS) * k * 0.5, ease: 'power2.out', transformOrigin: '50% 50%'}, at);
    tl.to(number, {scale: 1, duration: s(VERDICT_PULSE_MS) * k * 0.5, ease: 'power2.in', clearProps: 'transform,transformOrigin'}, at + s(VERDICT_PULSE_MS) * k * 0.5);
  }
  at += s(VERDICT_PULSE_MS) * k;
  const rows = itemsOf(root, winnerSlot + ' .con-parl__slot-win, ' + winnerSlot + ' [data-parl-leader]');
  if (rows.length > 0) {
    descendCascade(tl, rows, s(VERDICT_BADGE_MS) * k, s(120) * k, at);
  }
  // The read: the verdict stands lit on the table before the walk turns to the enactment.
  return at + s(VERDICT_BADGE_MS) * k + (rows.length > 1 ? s(120) * k : 0) + s(VERDICT_READ_MS) * k;
}

// ── ПРИНЯТИЕ · ПОВЕСТКА ────────────────────────────────────────────────────

/**
 * THE AGENDA STEP'S TR BONUS — the marker has settled on its step: the +1 TR
 * the server paid leaves that very step (its printed rating glyph) for the
 * rail's score cell, which has held the old rating until this touchdown.
 * Nothing owed → nothing flies; an unmeasurable step releases the hold at
 * once (honestly late, never lost).
 */
function launchAgendaBonus(runState: StageRun, ctx: SittingDirectorContext): void {
  const bonus = takeAgendaBonus(ctx.summary.generation);
  if (bonus === undefined) {
    return;
  }
  const spec = bonus.spec;
  if (bonus.kind === 'card' || spec === undefined) {
    // A CARD step: the reward is the reveal batch PARKED since the response arrived — released once this
    // run is at REST (the marker settled), which lets the card-bonus scene lift the cover off this very step.
    if (runState.finished) {
      markAgendaBonusLanded();
    } else {
      runState.releaseAgendaCard = true;
    }
    return;
  }
  const step = ctx.root.querySelector<HTMLElement>(`.con-parl__step[data-step="${bonus.step}"]`);
  const node = step?.querySelector<HTMLElement>('.con-parl__step-res') ?? step?.querySelector<HTMLElement>('.con-parl__step-node') ?? step;
  const r = node?.getBoundingClientRect();
  if (node === null || node === undefined || r === undefined || r.width < 2) {
    flightNotBegun(SITTING_AGENDA_STEP_STORY, 'not-measured', `step ${bonus.step}: the track shows no such step to be born on`);
    flushAgendaBonus('unmeasurable-step', 'phase');
    return;
  }
  if (runState.finished) {
    flushAgendaBonus('stage-finished', 'phase');
    return;
  }
  // The beat is AT REST only once the step's own chip AND THE TABLE'S ANSWER to it have landed (the ruling Greens' M€
  // — `summary.agenda.answer`, released a beat after the chip's touchdown): ПОДДЕРЖКА never starts under the charter's
  // tokens — the surfaces go in turn.
  trackWave(runState, runToldTransfers(SITTING_AGENDA_STEP_STORY, `step ${bonus.step}`, {
    specs: [spec],
    source: {point: {x: r.left + r.width / 2, y: r.top + r.height / 2}},
    arrival: 'auto',
    onArrive: () => markAgendaBonusLanded(),
  }).then(() => agendaAnswerSettled(bonus.step)));
}

/**
 * ПОВЕСТКА: the reached segment lights, the marker glides from its old step to the new one, the step's bonus
 * follows the arrival. ONE step of the ONE walk (`agendaWalkDirector` — the segment's lead and the shared glide
 * are the phrase's own, so the beat's budget is the lead plus the glide, as it always was).
 */
function beatAgenda(tl: gsap.core.Timeline, ctx: SittingDirectorContext, k: number, runState: StageRun): number {
  const agenda = ctx.summary.agenda;
  const move: AgendaMove | undefined = parliamentHolds.agendaAwaits ??
    (agenda !== undefined && agenda.to !== agenda.from ? {player: agenda.player, from: agenda.from, to: agenda.to} : undefined);
  if (move === undefined || ctx.playAgendaWalk === undefined) {
    tl.call(() => {
      parliamentHolds.agendaAwaits = undefined;
      // The ENACTMENT's own bonus only: a law's steps of the Career stay owed to the reward stage's КАРЬЕРА beat.
      flushAgendaBonus('no-glide', 'phase');
    }, undefined, 0.01);
    return 0;
  }
  const walk = ctx.playAgendaWalk;
  const record: AgendaWalkRecordLike = {
    player: move.player, from: move.from, to: move.to,
    steps: [agenda?.bonus === undefined ? {to: move.to} : {to: move.to, bonus: agenda.bonus, ...(agenda.vetoed === true ? {vetoed: true as const} : {})}],
  };
  // The walk is the beat's OWN work: the master's arithmetic ends before the marker settles, so the run counts
  // the glide as airborne until its landing — the bonus then leaves the reached step. Its lead rides the clock
  // «дожать» fires at once (as the master's own call did before the walk became one phrase): a press mid-lead
  // moves the marker NOW; the glide itself plays to its lock, as ever.
  // …and it starts WITH the beat, not on the master's first tick: the lead's clock and the master's then read the
  // same ticker time, so the marker leaves on the very tick the master's own `call` at 150 ms used to send it (a
  // `call` at 0.01 started the lead one tick late: +28 ms on the beat, measured A/B against the v4 window).
  runState.pending++;
  walk(record, {
    pause: hurriedParliamentWait,
    onLanded: () => {
      sittingMotion.agendaSegment = undefined;
      parliamentHolds.agendaAwaits = undefined;
      launchAgendaBonus(runState, ctx);
      runState.pending = Math.max(0, runState.pending - 1);
    },
  });
  return (s(AGENDA_SEGMENT_MS) + s(AGENDA_GLIDE_BUDGET_MS)) * k;
}

// ── ПРИНЯТИЕ · ПОДДЕРЖКА ───────────────────────────────────────────────────

/** The support cubes of ONE party leave the neutral supply for the party's next free places, cube by cube. */
/** The roll call's pace: one party named every step — a reading rhythm, left to right, no returns. */
const ROLL_STEP_MS = 70;
const ROLL_TAIL_MS = 100;
const SUPPORT_SETTLE_MS = 170;

/** Where a support cube comes FROM, as a place on screen (v3 В3) — never the centre of the screen. */
function supportSourceRect(root: HTMLElement, source: SupportSource, to: Rect | undefined): Rect | undefined {
  if (source.from === 'supply') {
    return placeFigureRect(root, '[data-parl-neutral-cube]');
  }
  const selector = source.from === 'ribbon' ?
    `.con-parl__slot[data-instance="${source.instance}"] .con-parl__ribbon` :
    `.con-parl__slot[data-instance="${source.instance}"] .con-parl__card`;
  const host = rectOf(root.querySelector(selector));
  if (host === undefined || to === undefined) {
    return host;
  }
  // A cube leaves the card (or its ribbon) at the CUBE's own size, from the middle of that object.
  return {left: host.left + host.width / 2 - to.width / 2, top: host.top + host.height / 2 - to.height / 2, width: to.width, height: to.height};
}

/**
 * THE ROLL CALL's mark: the object that speaks for a party answers ONCE, on its own — a short mechanical
 * press of the card, nothing else on screen moves (v3, law 1). The party's tile gains its WORD in the same
 * call; the word is written into the reserved row, never flashed.
 */
function markRollSource(root: HTMLElement, mark: SupportMark, runState: StageRun, k: number): void {
  const el = mark.kind === 'slot' ?
    root.querySelector<HTMLElement>(`.con-parl__slot[data-instance="${mark.instance}"] .con-parl__card`) :
    mark.kind === 'government' ? root.querySelector<HTMLElement>('.con-parl__gov-card') : null;
  if (el === null || runState.finished) {
    return;
  }
  const tw = gsap.fromTo(el, {scale: 1}, {
    scale: 1.014, duration: s(ROLL_STEP_MS) * k, ease: 'sine.inOut', yoyo: true, repeat: 1,
    transformOrigin: '50% 50%', clearProps: 'transform,transformOrigin',
    onInterrupt: () => gsap.set(el, {clearProps: 'transform,transformOrigin'}),
  });
  runState.kills.push(() => {
    tw.kill();
    gsap.set(el, {clearProps: 'transform,transformOrigin'});
  });
}

/**
 * THE TOUCHDOWN ANSWER (v3, law 1): the ONE socket that received the cube grows denser for a moment —
 * a one-shot CSS animation that ends on its own. No tile changes colour, no neighbour lights, nothing
 * repeats; the counter under it ticks in the same frame because the hold is consumed here.
 */
function answerSupportPlace(root: HTMLElement, party: ReduxParty, index: number): void {
  const el = root.querySelector<HTMLElement>(`[data-parl-support="${party}"] [data-support-place="${index + 1}"]`);
  if (el === null) {
    return;
  }
  // ONE SOCKET ANSWERS AT A TIME — by construction, not by rhythm. The answer runs 280 ms while the scene lands
  // a cube every ≥ 90 ms and the next party's wave ~220 ms after the last one, so two sockets of two parties
  // were lit together (`console-parliament-sitting-v3` measured Unity#1 + Scientists#1 for 60 ms). The earlier
  // answer is in its settling tail by then (the peak is at 38 %), so ending it here is not a visible cut.
  root.querySelectorAll<HTMLElement>(answeringSupportPlaces('landed')).forEach((other) => {
    if (other !== el) {
      endSupportPlaceAnswer(other, 'landed');
    }
  });
  // An ATTRIBUTE, never a class: the caller consumes `supportIncoming` in this same task, which flips the socket's
  // bound `--on`, and Vapor rewrites a non-root element's `className` whole on that flush (`supportPlaceAnswer.ts`).
  answerSupportPlaceOnce(el, 'landed');
}

/** ONE wave: this party's cubes, each from its own place, one every `SUPPORT_CUBE_STAGGER_MS`. */
function launchSupportWave(runState: StageRun, ctx: SittingDirectorContext, wave: SupportWaveEntry, k: number): void {
  const root = ctx.root;
  const holds = parliamentHolds;
  const places = itemsOf(root, `[data-parl-support="${wave.party}"] .con-pseal__support-place`);
  const total = ctx.view.parties.find((p) => p.party === wave.party)?.support ?? 0;
  const incoming = holds.supportIncoming.get(wave.party) ?? wave.cubes.length;
  // The places these cubes take: the ones after the cubes the plaque already shows (live − incoming).
  const base = Math.max(0, Math.min(places.length, total) - incoming);
  let launched = 0;
  wave.cubes.forEach((cube, n) => {
    const index = wave.overflow === true ? places.length - 1 : Math.min(places.length - 1, base + n);
    const to = rectOf(places[index]);
    const from = supportSourceRect(root, cube, to);
    const landed = (): void => {
      if (wave.overflow === true) {
        return;
      }
      answerSupportPlace(root, wave.party, index);
      const left = (holds.supportIncoming.get(wave.party) ?? 0) - 1;
      if (left <= 0) {
        holds.supportIncoming.delete(wave.party);
      } else {
        holds.supportIncoming.set(wave.party, left);
      }
    };
    const id = flyDelegate('neutral', from, to, n * SUPPORT_CUBE_STAGGER_MS * k, () => {
      landed();
      if (wave.overflow === true && from !== undefined && to !== undefined) {
        // FULL: the places answer as full and the cube goes home — the discard is shown, never merely logged.
        answerSupportPlace(root, wave.party, index);
        const back = flyDelegate('neutral', to, from, 0, () => undefined);
        if (back !== undefined) {
          runState.flights.add(back);
        }
      }
    });
    if (id !== undefined) {
      runState.flights.add(id);
      launched++;
    }
  });
  if (launched === 0) {
    holds.supportIncoming.delete(wave.party);
  }
}

/**
 * ПОДДЕРЖКА — ONE scene in three beats (v3 В3), all of it in the row, the voting area and the neutral
 * supply: ① the ROLL CALL — each card of the table and then the government mark their party, and the
 * party's tile gains the word that says why it stands where it stands; ② the two parties nobody spoke
 * for take a cube from the SUPPLY; ③ every unenacted card sends its own cube to its party, plus a second
 * one off its delegate ribbon when a player voted there. The enacted card gives nothing and shows it.
 */
function beatSupport(tl: gsap.core.Timeline, ctx: SittingDirectorContext, k: number, runState: StageRun): number {
  const holds = parliamentHolds;
  const root = ctx.root;
  const slots = (holds.heldSlots ?? ctx.view.slots).map((slot) => ({instance: slot.instance, party: slot.party}));
  // THE GOVERNMENT SPEAKS ONLY THROUGH A CARD. The scene's «ruling» mark is the enacted card's party
  // (rulebook p.11: the support step reads the parties «present on any card in the Voting Area or
  // Enacted slot»); generation 1's starting-rule Greens hold NO card, so the government marks nothing
  // for them, and the server's «absent» record pays them a cube from the supply like any other absent
  // party — onto the sockets their plaque keeps in the government (`rulesByCard`).
  const rulerByCard = holds.rulerBefore !== undefined ? holds.rulerBeforeByCard === true : ctx.view.enacted !== undefined;
  const scene = supportSceneOf(ctx.summary, slots, rulerByCard ? (holds.rulerBefore ?? ctx.view.rulingParty) : undefined);
  const waves = scene.waves.filter((wave) => wave.overflow === true || (holds.supportIncoming.get(wave.party) ?? 0) > 0);
  if (waves.length === 0) {
    tl.call(() => {
      holds.supportIncoming.clear();
      holds.supportPool = 0;
    }, undefined, 0.01);
    return 0;
  }
  // …and it opens AT ONCE: v3 waited for the stage panel to step out of the way; in v4 the table never left.
  let at = 0;
  for (const entry of scene.roll) {
    tl.call(() => {
      holds.rollStatus.set(entry.party, entry.status);
      markRollSource(root, entry.mark, runState, k);
    }, undefined, at);
    at += s(ROLL_STEP_MS) * k;
  }
  at += s(ROLL_TAIL_MS) * k;
  for (const wave of waves) {
    tl.call(() => {
      sittingMotion.supportWave = wave.status;
      // The wave lifts off: the supply lets go of the cubes it was still counting for it.
      if (wave.overflow !== true) {
        holds.supportPool = Math.max(0, holds.supportPool - (holds.supportIncoming.get(wave.party) ?? 0));
      }
      launchSupportWave(runState, ctx, wave, k);
    }, undefined, at);
    at += s((wave.cubes.length - 1) * SUPPORT_CUBE_STAGGER_MS + SUPPORT_PARTY_GAP_MS) * k;
  }
  at += s(SUPPORT_SETTLE_MS) * k;
  // The roll call's words are the SCENE's, not the tiles' own state: they leave with it.
  tl.call(() => {
    holds.rollStatus.clear();
    holds.supportIncoming.clear();
    holds.supportPool = 0;
    sittingMotion.supportWave = '';
  }, undefined, at);
  return at;
}

// ── ПРИНЯТИЕ · ПРИНЯТИЕ ────────────────────────────────────────────────────

/** Every party tile's rect right now, by party (the plaques' FLIP measures them before the government changes). */
function partyRects(root: HTMLElement): Map<string, Rect> {
  const out = new Map<string, Rect>();
  for (const el of itemsOf(root, '.con-parl__party[data-party]')) {
    const r = rectOf(el);
    if (r !== undefined) {
      out.set(el.getAttribute('data-party') ?? '', r);
    }
  }
  return out;
}

/**
 * A PLAQUE'S FLIP ACROSS SIZES (Парламент v8): the dais seats a MEDALLION (tall) and a bench a ROW (wide) — one DOM
 * instance in two shapes. The generic FLIP (top-left, scale by width) started the riser as a 1.5× medallion spilling
 * over the benches and the effects panel, and the descender as a sliver in the dais' corner (the 1080 storyboard).
 * Here the box is fitted INSIDE the place it left (`min` of the two ratios) and centred on it: the medallion lifts off
 * the bench at the bench's height and grows into the dais; the row leaves the dais at the dais' width and widens onto
 * its bench. A same-size tile of the re-laid row gets scale 1 — a pure move, as before.
 */
function plaqueFlipFrom(el: HTMLElement, from: Rect): {x: number, y: number, scale: number} | undefined {
  const to = el.getBoundingClientRect();
  if (to.width < 10 || to.height < 10) {
    return undefined;
  }
  const scale = Math.min(from.width / to.width, from.height / to.height);
  if (!isFinite(scale) || scale <= 0) {
    return undefined;
  }
  // The section may be zoomed (TV): a transform is in the element's own px.
  const effZoom = el.offsetWidth > 0 ? to.width / el.offsetWidth : 1;
  return {
    x: ((from.left + from.width / 2) - (to.left + to.width / 2)) / effZoom,
    y: ((from.top + from.height / 2) - (to.top + to.height / 2)) / effZoom,
    scale,
  };
}

/** The government CHANGES: the new ruler's tile rises into the government, the old one descends into the row, the row re-lays out — one FLIP each. */
function flipPlaques(runState: StageRun, root: HTMLElement, before: Map<string, Rect>, k: number): void {
  const tl = gsap.timeline();
  // THE POSE FIRST, the measurements after: it lifts the clips the two objects are about to cross.
  sittingMotion.swapping = true;
  const settlePose = () => {
    sittingMotion.swapping = false;
    // …and the two plaques ARRIVE: only now does each take the state of the place it landed in (the
    // ruler's tile loses its EMPTY support sockets here, the descending one gets them back — never in flight;
    // a standing cube travels with its tile and never blinks).
    parliamentHolds.rulerSettling = undefined;
    parliamentHolds.rulerBeforeByCard = undefined;
  };
  for (const el of itemsOf(root, '.con-parl__party[data-party]')) {
    const from = before.get(el.getAttribute('data-party') ?? '');
    if (from === undefined) {
      continue;
    }
    const delta = plaqueFlipFrom(el, from);
    if (delta === undefined || (Math.abs(delta.x) < 0.5 && Math.abs(delta.y) < 0.5 && Math.abs(delta.scale - 1) < 0.002)) {
      continue;
    }
    gsap.set(el, {x: delta.x, y: delta.y, scale: delta.scale, transformOrigin: '50% 50%'});
    tl.to(el, {x: 0, y: 0, scale: 1, duration: s(PLAQUE_FLIP_MS) * k, ease: 'power3.inOut', clearProps: 'transform,transformOrigin', overwrite: 'auto'}, 0);
  }
  runState.kills.push(() => {
    tl.kill();
    gsap.set(itemsOf(root, '.con-parl__party[data-party]'), {clearProps: 'transform,transformOrigin'});
    settlePose();
  });
  // (Counted in flight by the beat that decided it, before its hop — #254; given back here, at its end.)
  tl.eventCallback('onComplete', () => {
    runState.pending = Math.max(0, runState.pending - 1);
    settlePose();
  });
}

/** ПРИНЯТИЕ: the old law leaves, the winner FLIPs into the government, the delegates go home, the plaques change places, the quest turns over. */
function beatEnactMove(tl: gsap.core.Timeline, ctx: SittingDirectorContext, k: number, runState: StageRun): number {
  const root = ctx.root;
  const holds = parliamentHolds;
  const summary = ctx.summary;
  let at = 0;
  const old = holds.govBefore?.enacted;
  const winner = summary.winner.instance;
  // The old law's landing on the discard pile is told ONCE — by its flight, or by the abort below.
  let discardTold = old === undefined;
  const tellDiscard = (): void => {
    if (!discardTold) {
      discardTold = true;
      landOnDiscard();
    }
  };
  /** The new law governs: the government stops awaiting it, the winner's slot is freed. */
  const settle = (): void => {
    holds.govAwaits = undefined;
    holds.liftedFaces.delete(winner);
    if (holds.heldSlots !== undefined && holds.heldSlots.some((slot) => slot.instance === winner)) {
      holds.vacated.add(winner);
    }
    sittingMotion.litSlot = '';
  };
  // AN ABORTED MOVE LEAVES NOTHING SUSPENDED (the law of `killSittingMotion`; the cut enactment's holds are released by
  // `tellEnactmentAtRest`): what THIS move would have told is told by the cut — the old law gone, the pile ticking ONCE
  // (its flight or this, never both), the new law governing.
  runState.kills.push(() => {
    holds.govBefore = undefined;
    tellDiscard();
    settle();
  });
  // (1) The old law leaves the government for the DISCARD PILE (turned over, carried, landed — the pile ticks) —
  //     the government then shows the NEW card, its face waiting.
  if (old !== undefined) {
    tl.call(() => {
      const rect = governmentCardRect(root);
      void parkFace(old.resolutionId, rect).then((id) => {
        holds.govBefore = undefined;
        if (id === undefined || runState.finished) {
          if (id !== undefined) {
            dropFlight(id);
          }
          tellDiscard();
          return;
        }
        flyToDiscard(runState, ctx, id, 0, {onGone: tellDiscard});
        settleIfHurried();
      });
    }, undefined, at);
    at += s(DISCARD_MS * 0.55) * k;
  } else {
    tl.call(() => {
      holds.govBefore = undefined;
    }, undefined, at);
  }
  // (2) The winner moves from its slot into the government — one visible card (the slot's face waits under the proxy).
  const moveMs = ENACT_MOVE_MS * k;
  tl.call(() => {
    const from = slotFaceRect(root, winner);
    void nextTick().then(async () => {
      const to = governmentCardRect(root);
      if (from === undefined || to === undefined || runState.finished) {
        settle();
        return;
      }
      const id = await parkFace(summary.winner.resolution, from);
      const proxy = id === undefined ? undefined : flightEl(id);
      if (id === undefined || proxy === null || proxy === undefined || runState.finished) {
        if (id !== undefined) {
          dropFlight(id);
        }
        settle();
        return;
      }
      holds.liftedFaces.add(winner);
      sittingMotion.litSlot = '';
      proxy.classList.add('con-parl__flight--lit');
      const handle = runCardDealFlight({proxy, from, to, durationMs: moveMs, onLanded: () => {
        settle();
        runState.flights.delete(id);
        probeTick(() => dropFlight(id));
      }});
      registerFlightHandle(id, handle);
      runState.flights.add(id);
    });
  }, undefined, at);
  at += s(moveMs + 40) * k;
  // (3) The delegates go home by OWNER — from the card's centre in the government, each at its reserve's own size.
  tl.call(() => {
    const card = governmentCardRect(root);
    let i = 0;
    for (const [owner, count] of Array.from(holds.returns.entries())) {
      const to = placeFigureRect(root, owner === 'neutral' ? '[data-parl-neutral-cube]' : `[data-parl-seat-reserve="${owner}"]`);
      const from = card === undefined || to === undefined ? undefined :
        {left: card.left + card.width / 2 - to.width / 2, top: card.top + card.height / 2 - to.height / 2, width: to.width, height: to.height};
      for (let n = 0; n < count; n++) {
        const delay = i * RETURN_STAGGER_MS * k;
        i++;
        const id = flyDelegate(owner, from, to, delay, () => {
          const left = (holds.returns.get(owner) ?? 0) - 1;
          if (left <= 0) {
            holds.returns.delete(owner);
          } else {
            holds.returns.set(owner, left);
          }
        });
        if (id !== undefined) {
          runState.flights.add(id);
        }
      }
    }
    if (i === 0) {
      holds.returns.clear();
    }
  }, undefined, at);
  const returnCount = Array.from(holds.returns.values()).reduce((a, b) => a + b, 0);
  at += returnCount > 0 ? s(480 + (returnCount - 1) * RETURN_STAGGER_MS) * k : 0;
  // (4) The government CHANGES: the plaques change places (one DOM instance per party, a FLIP each).
  const rulerChanges = holds.rulerBefore !== undefined && holds.rulerBefore !== ctx.view.rulingParty;
  tl.call(() => {
    if (!rulerChanges || runState.finished) {
      holds.rulerBefore = undefined;
      holds.rulerBeforeByCard = undefined;
      holds.rulerSettling = undefined;
      return;
    }
    const before = partyRects(root);
    // The two tiles are about to TRAVEL: each keeps the state of the place it is leaving until it lands
    // (`rulerSettling`), while `rulerBefore` has to go now — the FLIP measures them in their new places.
    holds.rulerSettling = holds.rulerBefore;
    holds.rulerBefore = undefined;
    // THE FLIP IS OWED FROM HERE (#254): counted in flight before the hop, so the run cannot settle in it. It was counted
    // only once it started: in this one hop the run read nothing in flight, its timeline was over, and it settled; the hop
    // then started nothing, nobody cleared `rulerSettling`, the chamber never came to rest and its alliance's impulse was
    // never shown. The flip's own end gives the count back; a run cut before the flip could start releases the pose here.
    runState.pending++;
    void nextTick().then(() => {
      if (runState.finished) {
        runState.pending = Math.max(0, runState.pending - 1);
        holds.rulerSettling = undefined;
        holds.rulerBeforeByCard = undefined;
        return;
      }
      flipPlaques(runState, root, before, k);
    });
  }, undefined, at);
  if (rulerChanges) {
    at += s(PLAQUE_FLIP_MS + 60) * k;
  }
  // (5) The chairman quest: the old block RELEASES (closed, with its outcome) → the new one UNFOLDS and REVEALS.
  tl.call(() => {
    const quest = root.querySelector<HTMLElement>('[data-parl-quest]');
    const swap = () => {
      holds.questBefore = undefined;
      void nextTick().then(() => {
        const fresh = root.querySelector<HTMLElement>('[data-parl-quest]');
        if (fresh === null || runState.finished) {
          if (fresh !== null) {
            gsap.set(fresh, {clearProps: 'transform,transformOrigin,opacity,visibility'});
          }
          return;
        }
        // IT COMES FROM THE CARD (v3 В2): the quest is printed on the resolution that just landed above it,
        // so the new block UNFOLDS downward out of that edge — never a panel fading in beside it.
        const tw = gsap.fromTo(fresh, {autoAlpha: 0, scaleY: 0.82, y: -4, transformOrigin: '50% 0%'},
          {autoAlpha: 1, scaleY: 1, y: 0, duration: s(QUEST_REVEAL_MS) * k, ease: 'expo.out', clearProps: 'transform,transformOrigin,opacity,visibility'});
        runState.kills.push(() => {
          tw.kill();
          gsap.set(fresh, {clearProps: 'transform,transformOrigin,opacity,visibility'});
        });
      });
    };
    if (quest === null || runState.finished) {
      swap();
      return;
    }
    // …and the old one FOLDS INTO that same edge before it: one object leaves where the next arrives.
    const out = gsap.to(quest, {autoAlpha: 0, scaleY: 0.86, y: -2, transformOrigin: '50% 0%', duration: s(QUEST_RELEASE_MS) * k, ease: 'power2.in', onComplete: swap});
    runState.kills.push(() => {
      out.kill();
      gsap.set(quest, {clearProps: 'transform,transformOrigin,opacity,visibility'});
    });
  }, undefined, at);
  at += s(QUEST_RELEASE_MS + QUEST_REVEAL_MS) * k;
  return at;
}

// ── НАГРАДА ────────────────────────────────────────────────────────────────

/** The ruling party's plaque in the government — the source of the party's ANSWER (the law is the party's, never the resolution's). */
function rulerPlaqueEl(root: HTMLElement): HTMLElement | undefined {
  return root.querySelector<HTMLElement>('[data-parl-ruler] .con-pseal') ?? root.querySelector<HTMLElement>('[data-parl-ruler]') ?? undefined;
}

/** The birth points of `specs` on `el`'s printed graphic (the carrier card, the ruler's formula) — the address's own icons. */
function iconOriginsOn(el: HTMLElement, specs: ReadonlyArray<ResourceTransferSpec>): Array<TransferPoint | undefined> {
  return resolveGainIconOrigins(resolveActionCommitAnchors(el, undefined), specs);
}

/** The sitting's own stage: the player's look over it, and the player's «свернуть» under a wave about to leave (#503). */
const SITTING_WAVE_STAGE: FlightStage = {
  coveredByPlayer: playersOwnScreen,
  takenDown: () => (workspaceFrameParked('parliament') ? 'collapse' : undefined),
};

/** One wave: `rewards`' chips from their origins on `sourceEl` to their rail rows; each touchdown releases its own hold. */
function launchWave(runState: StageRun, rewards: ReadonlyArray<OwedReward>, sourceEl: HTMLElement, sourceSelector: string): Promise<void> {
  const specs = rewards.map((r) => r.spec);
  const bySpec = new Map<ResourceTransferSpec, OwedReward>(rewards.map((r) => [r.spec, r]));
  const wave = runToldTransfers(SITTING_REWARD_STORY, specs.map(railRowKey).join(', '), {
    specs,
    origins: iconOriginsOn(sourceEl, specs),
    source: {selectors: [sourceSelector]},
    arrival: 'auto',
    onArrive: (spec) => {
      const reward = bySpec.get(spec);
      if (reward !== undefined) {
        markRewardLanded(reward);
      }
    },
  }, SITTING_WAVE_STAGE);
  trackWave(runState, wave);
  return wave;
}

/**
 * НАГРАДА: what the law just paid THIS seat arrives by its ADDRESS
 * (`rewardAddress.ts`). With records OWED: the carrier card's ACTION COMMIT
 * impulse — the mechanical fix, the light band over its printed effect, the
 * ring on the result icon — hands off to the WAVE: each chip is born on the
 * card's own icon of its unit, flies to its rail row and ticks the counter on
 * contact (the panel hold seeded with the record releases per touchdown, the
 * delta chip rides that transition). A LEVY (a budget's «lose 10 M€» — a
 * `loss` delivery) goes FIRST and the other way: its chip is born on the
 * rail row, ticks the counter as it LEAVES, and lands on the law's own
 * negative tile; then a breath; then the seat's GAINS one wave at a time in
 * the server's order (the M€ payout, then the production step) — the three
 * parts of one seat read as one paragraph, never on top of each other. The
 * ruling party's ANSWER (a `reaction` record) leaves the party's plaque in
 * the government AFTER the resolution's own chips have landed — surfaces in
 * turn. With nothing owed: the page's own reveal (the reading rows cascade).
 * A carrier that is not on screen releases every hold at once — the counters
 * tick, honestly late, never lost.
 */
function beatReward(tl: gsap.core.Timeline, ctx: SittingDirectorContext, k: number, runState: StageRun): number {
  const root = ctx.root;
  // (The take is ONE debt of the Parliament's surface: a fold waits for its last wave — `takeOwedRewards`.)
  const owed = takeOwedRewards(root.closest('.con-ws'));
  if (owed.length === 0) {
    // NOTHING FLIES, SO THE BEAT IS A READ (v5). The reward's whole reading is the BAND's line — the payout
    // formula, the ruling party's answer, a skip with its reason — and the band brings it in by its own
    // crossfade. The beat spends its time letting that line be read, never re-animating it.
    let at = s(REWARD_REVEAL_MS) * k;
    // THE TILE'S RECEIPT: the frame is back from the board and the line says what the winner's tile did — it is
    // READ for a beat before the walk goes on.
    if (parliamentRewardState.receiptShowing) {
      at += s(RECEIPT_DWELL_MS) * k;
    }
    // …AND A BEAT WHOSE WHOLE CONTENT IS A READING MUST BE READABLE (v4's own finding, kept). A resolution that
    // pays nothing still leaves something behind — the effect that now stands, or the action to take — and the
    // band is the only place that says so. With only the crossfade to spend, that beat stood 271 ms (measured)
    // and the walk moved on: a reading nobody can read is not a reading. «Дожать» still drives it to its
    // end, because the dwell is part of the beat's own timeline.
    if (root.querySelector('[data-parl-band-quiet]') !== null) {
      at += s(QUIET_REWARD_DWELL_MS) * k;
    }
    // …AND A PAYOUT TOLD BEFORE THE DOOR WAS OPENED (the player stayed in a screen of their own, or before the plate): its tokens have
    // nothing left to say, and the band's formula is the only place that says what the rail has long counted. With the crossfade alone the
    // page stood 0.4 s, and on the couch the line was never seen (`console-parliament-shut-door`, 2026-12-26).
    if (parliamentRewardState.toldAhead) {
      parliamentRewardState.toldAhead = false;
      at += s(TOLD_REWARD_DWELL_MS) * k;
    }
    // …AND A LEDGER IS A READING TOO (Colonial Affairs): a row per tile with its state — when it stands in the zone
    // with no hosted step over it (the steps are over, the rows read what they paid), the page dwells long enough
    // to read four rows before the walk goes on.
    if (root.querySelector('[data-sit-ledger]') !== null && root.querySelector('[data-sit-zone-step]') === null) {
      at += s(LEDGER_READ_MS) * k;
    }
    return at;
  }
  const card = enactedCardEl();
  // WHERE EACH RECORD LEAVES FROM (`rewardFlightSourceOf`): the carrier card's printed icon, a LEDGER ROW's
  // bonus cell (a record that names its colony — Colonial Affairs), the ruling party's plaque.
  const own = owed.filter((r) => r.delivery.source === 'card-icon');
  // THE LOSSES (a levy) and THE GAINS of the carrier card, told apart by the address's direction.
  const losses = own.filter((r) => r.delivery.direction === 'loss');
  const gains = own.filter((r) => r.delivery.direction !== 'loss');
  const rows = ledgerRowGroups(owed.filter((r) => r.delivery.source === 'colony-row'));
  const reactions = owed.filter((r) => r.delivery.source === 'party-plaque');
  const release = (list: ReadonlyArray<OwedReward>) => list.forEach((r) => markRewardLanded(r));
  if (card === undefined) {
    release(owed);
    return 0;
  }
  const cardSelector = '[data-parl-sit-hero] .con-parl__gov-card .pcard, .con-parl [data-parl-gov-carry] .con-parl__gov-card .pcard';
  /**
   * THE LEDGER'S ROWS PAY IN TURN, in the server's order: the row is marked, its chips leave the printed bonus
   * of that tile (its own icon in the cell), land on their rail rows — the counter ticks on the touchdown — and
   * only then the next tile pays. A row that is not on screen (the ledger folded under a step, a reload) releases
   * its holds at once: the counter ticks, honestly late, never lost. The wave itself is the SHARED one
   * (`colonyLedger/colonyLedgerWave.ts` — a card paying the same bonuses plays it in its own composer); the
   * sitting hands in its records and its row mark.
   */
  const rewardOfSpec = new Map<ResourceTransferSpec, OwedReward>(
    rows.flatMap((g) => g.rewards.map((r): [ResourceTransferSpec, OwedReward] => [r.spec, r])));
  const rewardsOf = (row: LedgerWaveRow): Array<OwedReward> =>
    row.specs.map((spec) => rewardOfSpec.get(spec)).filter((r): r is OwedReward => r !== undefined);
  const flyRows = (then: () => void): void => flyLedgerRows({
    root,
    scope: SITTING_LEDGER_SCOPE,
    rows: rows.map((g) => ({colony: g.colony, specs: g.rewards.map((r) => r.spec)})),
    finished: () => runState.finished,
    onRow: (colony) => {
      sittingMotion.colonyRow = colony;
    },
    onArrive: (spec) => {
      const reward = rewardOfSpec.get(spec);
      if (reward !== undefined) {
        markRewardLanded(reward);
      }
    },
    onRelease: (row) => release(rewardsOf(row)),
    track: (wave) => trackWave(runState, wave),
  }, then);
  const flyReactions = () => {
    if (reactions.length === 0) {
      return;
    }
    // THE PARTY'S RECORD IS CLAIMED AND FINISHED (the enactment tail's own idiom — `rulingChangeDraw`): the answer
    // was declared at the seed, so the framework attached it to these rows; the wave tells it off the ruler's plaque
    // (the government's standing object) and the chain never rises the charter a second time at the rail's edge.
    cardReactionAnswerFlight({rows: [...new Set(reactions.map((r) => railRowKey(r.spec)))]})?.onDone?.();
    const plaque = rulerPlaqueEl(root);
    if (plaque === undefined || runState.finished) {
      release(reactions);
      return;
    }
    const emblem = plaque.querySelector<HTMLElement>('.con-pseal__emblem');
    if (emblem !== null) {
      gsap.fromTo(emblem, {scale: 1}, {
        scale: 1.14, duration: s(160), ease: 'sine.out', yoyo: true, repeat: 1, transformOrigin: '50% 50%', clearProps: 'transform,transformOrigin',
        onInterrupt: () => gsap.set(emblem, {clearProps: 'transform,transformOrigin'}),
      });
    }
    void launchWave(runState, reactions, plaque, '[data-parl-ruler] .con-pseal__formula, [data-parl-ruler]');
  };
  let at = 0;
  if (own.length > 0 || rows.length > 0) {
    // THE CARD FIXES FIRST (the one universal ACTION COMMIT): its impulse hands off to the wave — from the card's
    // own icons for a plain payout, from the LEDGER'S ROWS in turn for the colony bonuses (each row a wave of
    // its own), then the party's answer. Surfaces in turn: nothing of the next leaves before the previous landed.
    const first = losses[0] ?? gains[0] ?? rows[0]?.rewards[0];
    tl.call(() => {
      if (runState.finished) {
        release(own);
        rows.forEach((g) => release(g.rewards));
        return;
      }
      // (THE WHOLE PARAGRAPH IS ONE DEBT of the run — the impulse, the levy, each gain, the rows, the party's answer: between two
      //  of them nothing is in the air, and the beat is not over. `waveSeries.ts`.)
      const told = oweWaveSeries(runState);
      let handedOff = false;
      const handle = runActionCommitMotion({
        cardWrapEl: card,
        ctaEl: undefined,
        actionNode: undefined,
        kind: 'resources',
        firstResource: first?.spec.resource,
        onHandoff: () => {
          handedOff = true;
          const afterOwn = () => flyRows(() => {
            void nextTick(() => probeTick(() => {
              flyReactions();
              told();
            }));
          });
          // THE GAINS IN TURN: one wave per record in the server's order — the next leaves only once the
          // previous one has landed. A run driven to its end («дожать») releases what is still to fly.
          const flyGains = (index: number, then: () => void): void => {
            const reward = gains[index];
            if (reward === undefined) {
              then();
              return;
            }
            if (runState.finished) {
              release(gains.slice(index));
              then();
              return;
            }
            void launchWave(runState, [reward], card, cardSelector).then(() => {
              void nextTick(() => probeTick(() => flyGains(index + 1, then)));
            });
          };
          const gainsThenRest = () => flyGains(0, afterOwn);
          if (losses.length === 0) {
            gainsThenRest();
            return;
          }
          // THE LEVY LEAVES FIRST — the chips leave the rail for the law's own tile (the counter ticks at the
          // departure), then a BREATH, then the payout comes back: the printed order, one paragraph.
          void launchWave(runState, losses, card, cardSelector).then(() => {
            let fired = false;
            const fire = () => {
              if (!fired) {
                fired = true;
                void nextTick(() => probeTick(gainsThenRest));
              }
            };
            const breath = scheduleParliamentBeat(LEVY_BREATH_MS, fire);
            // «Дожать» skips the breath, never the gains: they release through `flyGains` itself.
            runState.kills.push(() => {
              breath.kill();
              fire();
            });
          });
        },
        onSettled: () => {
          if (!handedOff) {
            // The impulse was torn down before its handoff (an abort): the wave never left, so nothing else will
            // release these records.
            release(own);
            rows.forEach((g) => release(g.rewards));
            release(reactions);
            sittingMotion.colonyRow = '';
            told();
          }
        },
      });
      runState.kills.push(handle.kill);
    }, undefined, at);
    at += s(REWARD_IMPULSE_MS) * k;
    // The levy's wave and its breath, then one wave per gain — in turn.
    if (losses.length > 0) {
      at += s(REWARD_WAVE_MS + LEVY_BREATH_MS) * k;
    }
    at += s(REWARD_WAVE_MS) * k * gains.length;
    at += s(REWARD_WAVE_MS + LEDGER_ROW_GAP_MS) * k * rows.length;
    if (reactions.length > 0) {
      at += s(REACTION_GAP_MS + REWARD_WAVE_MS) * k;
    }
  } else {
    tl.call(flyReactions, undefined, at);
    at += s(REWARD_WAVE_MS) * k;
  }
  return at;
}

/** The owed records of the ledger, grouped by TILE in the order the server paid them (a tile's records stay together). */
function ledgerRowGroups(rewards: ReadonlyArray<OwedReward>): Array<{colony: string, rewards: Array<OwedReward>}> {
  const out: Array<{colony: string, rewards: Array<OwedReward>}> = [];
  for (const reward of rewards) {
    const colony = reward.outcome.colony ?? '';
    const group = out.find((g) => g.colony === colony);
    if (group === undefined) {
      out.push({colony, rewards: [reward]});
    } else {
      group.rewards.push(reward);
    }
  }
  return out;
}

/** WHERE the sitting's ledger stands — the scope its rows are looked up under (the reward stage's body). */
const SITTING_LEDGER_SCOPE = '[data-parl-sitting]';

// ── НАГРАДА · КАРЬЕРА ──────────────────────────────────────────────────────

/**
 * THE IMPULSE of a seat's walk: the law's printed CAREER INSIGNIA (the face's `b.agendaStep(n)`) answers on the
 * carried card — a short swell and back — before the marker leaves: «why did the marker move» is answered by the
 * law, on the law. Nothing measurable (the card folded, a face without the glyph) → no impulse, the walk still plays.
 */
function pulseCareerInsignia(runState: StageRun, k: number): void {
  const icon = enactedCardEl()?.querySelector<HTMLElement>('.pcard-ic[style*="agenda-step"]');
  if (icon === null || icon === undefined || runState.finished) {
    return;
  }
  // A one-shot press of the printed insignia — a crisp gold RING, never a blurred halo (the console strips every
  // `filter`, and light is no state); the SOURCE itself reads by material for the whole beat — the card's gold keyline
  // and its «КАРЬЕРА» word (PL-784, `ConsoleParliamentGovernment.careerSource`), never by this 320 ms alone.
  const clear = () => gsap.set(icon, {clearProps: 'transform,transformOrigin,boxShadow,borderRadius'});
  const tw = gsap.fromTo(icon, {scale: 1, borderRadius: '50%', boxShadow: '0 0 0 0 rgba(255, 196, 92, 0)'}, {
    scale: 1.5, boxShadow: '0 0 0 0.12em rgba(255, 196, 92, 0.9)',
    duration: s(CAREER_IMPULSE_MS / 2) * k, ease: 'sine.out',
    yoyo: true, repeat: 1, transformOrigin: '50% 50%', onComplete: clear, onInterrupt: clear,
  });
  runState.kills.push(() => {
    tw.kill();
    clear();
  });
}

/**
 * КАРЬЕРА: the steps of the Career a LAW granted the seats (Reds Budget — every seat, the bot's too), walked IN TURN
 * in the seat order after the seat's own wave has landed — one phrase per seat, never two markers at once: the
 * insignia's impulse → the seat's hold handed to the tier's walk (the TR04 phrase: the lead lights ONE segment, the
 * marker glides and locks) → the step's bonus on its landing (the viewer's TR chip off the step to the rail, a card
 * lifted off the step into the dock; another seat's lands with no chip — its rail is not on this screen) → a gap →
 * the next seat. The walks are the PHASE'S records (`careerGrantBeat.ts`), never `lastAdvance`. «Дожать» drives
 * every wait at once (the hurried clock); an abort releases the walking seat's hold and every hold still owed.
 *
 * THE WALKS ARE A RUN OF THE BEAT (FREEZE ZERO, stage 3): `the career walks`, a child of the beat's hold scope — every
 * wait of a seat's phrase (its lead, its walk's landing with the step's bonus, the gap after it) is a row of it, so
 * whatever ends the beat ends them at once, and the run's end is the walks' ONE ending: done — the seats have walked;
 * anything else — the hold's ceiling, a kill, the session leaving — releases what is still owed (`abort`). The chain
 * was a function that re-armed itself on the hurried clock, ended only by a kill: the tier's `skip()` (its unmount)
 * never calls the landing hook, so a walk that never landed stood until the beat's ceiling — whose `expire` runs no
 * kill — and left the run's wave counted, the walking seat's marker held and the walk's phase standing after the beat
 * had come to rest.
 */
function beatCareer(tl: gsap.core.Timeline, ctx: SittingDirectorContext, k: number, runState: StageRun): number {
  const count = careerGrantState.owed.length;
  const walkAgenda = ctx.playAgendaWalk;
  if (count === 0 || walkAgenda === undefined) {
    tl.call(() => {
      releaseCareerGrantWalks();
      flushAgendaBonus('no-glide');
    }, undefined, 0.01);
    return 0;
  }
  runState.pending++;
  let finished = false;
  const finish = (): void => {
    if (finished) {
      return;
    }
    finished = true;
    careerGrantState.current = undefined;
    runState.pending = Math.max(0, runState.pending - 1);
  };
  const abort = (): void => {
    const walking = careerGrantState.current;
    if (walking !== undefined && parliamentHolds.agendaAwaits?.player === walking.player) {
      parliamentHolds.agendaAwaits = undefined;
    }
    releaseCareerGrantWalks();
    flushAgendaBonus('stage-finished');
    finish();
  };
  runState.kills.push(abort);
  tl.call(() => {
    const beat = runState.hold?.scope;
    if (beat === undefined || runState.finished) {
      abort();
      return;
    }
    void beat.run('the career walks', async (walks) => {
      for (;;) {
        const walk = takeCareerWalk();
        if (walk === undefined) {
          return true;
        }
        careerGrantState.current = {...walk, phase: 'impulse'};
        pulseCareerInsignia(runState, k);
        if (!await hurriedParliamentWait(walks, CAREER_IMPULSE_MS * k, `the career insignia's impulse before the walk of ${walk.player}`) || runState.finished) {
          return false;
        }
        // The seat's marker leaves its hold for the tier's walk — the one-walk hold the phrase moves leg by leg.
        parliamentHolds.agendaGrantAwaits.delete(walk.player);
        parliamentHolds.agendaAwaits = {player: walk.player, from: walk.from, to: walk.to};
        careerGrantState.current = {...walk, phase: 'walk'};
        // THE WALK LANDS — and the step's bonus with it (the viewer's): one wait of the walks, armed before the walk
        // starts. A walk that never lands (its tier gone) stands only as long as the beat does.
        const landed = createFlowSignal();
        const touchdown = walks.wait(signalled(`the career walk of ${walk.player} to step ${walk.to}, its bonus landed`, landed),
          {bound: {ms: SIT_WAIT_WALL_NET_MS, quiet: 'the beat ends it first — its hold\'s ceiling, a kill, the session leaving'}});
        walkAgenda({player: walk.player, from: walk.from, to: walk.to, steps: walk.steps}, {
          pause: hurriedParliamentWait,
          // An intermediate step pays the VIEWER's rail only; another seat's lands with no chip.
          rewardStep: (leg, done, run) => (walk.viewer ? deliverAgendaStepReward(ctx.root, walk.generation, leg.to, done, run) : done()),
          onLanded: () => {
            // (A landing after the beat ended tells nothing: the walks' end released the holds and flushed the bonus.)
            if (walks.ended !== undefined) {
              return;
            }
            careerGrantState.current = {...walk, phase: 'landed'};
            if (walk.viewer) {
              deliverAgendaStepReward(ctx.root, walk.generation, walk.to, () => landed.emit());
            } else {
              landed.emit();
            }
          },
        });
        if ((await touchdown).status !== 'met' || runState.finished) {
          return false;
        }
        if (!await hurriedParliamentWait(walks, AGENDA_BEAT_GAP_MS * k, 'the gap after a seat\'s walk of the career') || runState.finished) {
          return false;
        }
      }
    }).then((outcome) => {
      if (outcome.status === 'done' && outcome.value) {
        finish();
      } else {
        abort();
      }
    });
  }, undefined, 0);
  return s(count * (CAREER_IMPULSE_MS + CAREER_SEAT_BUDGET_MS + AGENDA_BEAT_GAP_MS)) * k;
}

// ── ОТВЕТ СТОЛА (TR78) ──────────────────────────────────────────────────────

/**
 * THE TABLE ANSWERS THE STEP OF THE CAREER (TR78 Arwind Inc.): the receipt owed to the sitting for `cause` plays on
 * the answer stage — a LAYER of the reward chassis the section opens for it (`sittingAnswerUp`): the asker lifted in
 * its place, the units born on its printed icon landing on their capsules in turn, the read, the stage folding. The
 * beat's whole work is the module's (`tableAnswerBeat.playTableAnswer`); the run waits for it to end.
 */
function beatTableAnswer(tl: gsap.core.Timeline, runState: StageRun, cause: 'phase' | 'resolution'): number {
  const answer = takeTableAnswer('sitting', cause);
  if (answer === undefined) {
    return 0;
  }
  runState.pending++;
  let over = false;
  const finish = (): void => {
    if (over) {
      return;
    }
    over = true;
    runState.pending = Math.max(0, runState.pending - 1);
  };
  runState.kills.push(() => {
    endTableAnswer();
    finish();
  });
  tl.call(() => {
    void playTableAnswer(answer, {alive: () => !runState.finished, hurried: () => hurry}).then(finish, finish);
  }, undefined, 0.01);
  return s(TABLE_ANSWER_BUDGET_MS);
}

// ── НАГРАДА · КВИТАНЦИЯ СТОЛА ──────────────────────────────────────────────

/**
 * Wait (on the probe clock, never a wall-clock timer) until `ready()` — or the bound, on the motion clock: `true` the
 * condition came, `false` the bound did. The wait is the BEAT's (`beat` — its hold's scope): whatever ends the beat ends
 * it at once (`false`).
 */
function waitUntil(runState: StageRun, beat: FlowScope, ready: () => boolean, maxMs: number, node: {id: string, what: string, standing: () => string}): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    if (runState.finished || beat.ended !== undefined) {
      resolve(false);
      return;
    }
    if (ready()) {
      resolve(true);
      return;
    }
    // (A ref: the look below waits on it — the bound, a kill or the condition, whichever ends the wait first.)
    const over = ref(false);
    // A wait that has to wait is a node of the wait graph; its bound ending it is said (`ceilingWait.ts`).
    // (Its bound is the ceiling it really arms below — `motionCeilingMs(maxMs)`, scaled up on a slower motion setting — so the
    // graph and the line both read the wait's own bound: `ceilingWaitGuard`.)
    const wait = beginCeilingWait({id: node.id, owner: 'sittingDirector', what: node.what, maxMs: motionCeilingMs(maxMs), detail: node.standing()});
    const end = (ok: boolean): void => {
      if (!over.value) {
        over.value = true;
        cancelBound();
        resolve(ok);
      }
    };
    // THE BOUND IS A CEILING, never a beat (FLAKE ZERO Ф4, class N): a Parliament beat is motion-scaled — halved under
    // the functional e2e's `?motion=0.5` and capped to a blink under reduced motion — while what it bounds (the drawn
    // cards reaching the hand, the receipt pane's entrance and leave) takes a machine's frames, not the setting's.
    // `motionCeilingMs` scales up with a slower setting and never down.
    const cancelBound = motionNetGuarantee(motionCeilingMs(maxMs), `the sitting's wait — ${node.what} (its ceiling)`, () => {
      wait.update(node.standing());
      wait.ceiling();
      end(false);
    });
    runState.kills.push(() => {
      wait.end();
      end(false);
    });
    // A ROW OF THE BEAT's WAIT TABLE (the ceiling-poll worklist — `ceilingPollRatchet.spec`): it was a probe-tick
    // poll. The condition reads the stage's DOM and its states — re-read on the kernel's clock (`polledMs`, a frame) as
    // well as on any reactive edge; the BOUND stays the motion-clock ceiling above (a beat's ceiling, never the wall's),
    // with a wall net far over it for a page whose animation clock never moves. The beat's end cancels it.
    void beat.wait(until(node.what, () => over.value || runState.finished || ready(), {polledMs: SIT_WAIT_LOOK_MS}),
      {bound: {ms: Math.max(motionCeilingMs(maxMs) * 4, SIT_WAIT_WALL_NET_MS), quiet: 'the motion-clock ceiling above ends it first'}}).then((result) => {
      if (over.value) {
        return;
      }
      if (runState.finished || result.status === 'cancelled' || result.status === 'cycle') {
        wait.end();
        end(false);
        return;
      }
      if (ready()) {
        wait.met();
        end(true);
        return;
      }
      wait.update(node.standing());
      wait.ceiling();
      end(false);
    });
  });
}
/** One look at a sitting's condition (a frame). */
const SIT_WAIT_LOOK_MS = 16;
/** The wall net over a sitting's wait whose motion clock never moves (a page that paints nothing). */
const SIT_WAIT_WALL_NET_MS = 60_000;

/** The draw's take has left the stage: no hosted step in the zone, no external draw in flight, no card flying to the hand. */
function receiptStageClear(root: HTMLElement): boolean {
  return root.querySelector('[data-sit-zone-step]') === null && !isExternalDrawBusy() && !externalDrawState.committing && !isHandDeliveryActive();
}

/** The law's printed «?» — the WILD icon the face prints for «a resource of the card's own kind» (`b.wild(1)`, `wild.png`). */
function receiptSourceIcon(card: HTMLElement): HTMLElement | undefined {
  const icons = Array.from(card.querySelectorAll<HTMLElement>('.pcard-ic')).filter((el) => (el.style.backgroundImage ?? '').includes('wild.png'));
  return icons.find((el) => el.getBoundingClientRect().width > 4);
}

function centerOf(el: Element | null | undefined): TransferPoint | undefined {
  if (el === null || el === undefined) {
    return undefined;
  }
  const r = el.getBoundingClientRect();
  return r.width > 4 && r.height > 4 ? {x: r.left + r.width / 2, y: r.top + r.height / 2} : undefined;
}

/** WHERE a receipt card's token lands: its face's own capsule (`.pcard__res`), else the face itself. */
function receiptLandingOf(root: HTMLElement, card: string): TransferPoint | undefined {
  const cell = root.querySelector<HTMLElement>(`[data-sit-receipt] [data-receipt-card="${card}"]`);
  return centerOf(cell?.querySelector('.pcard__res')) ?? centerOf(cell?.querySelector('.pcard'));
}

/**
 * КВИТАНЦИЯ СТОЛА: a card payout that ASKED NOBODY (Sponsored Projects — +1 of its own kind on every card that already
 * holds a resource), shown where the seat's cards are not otherwise on screen. In turn, after the seat's wave and the
 * Career: the draw's take leaves first (its cards fly to the hand) → the receipt stands in the zone (the seat's
 * RECEIVING cards as one row of faces, each with its capsule and its points) → the law fixes (the ACTION COMMIT's
 * impulse over its printed graphic, landing on the «?») → ONE scene of the card-receive director (the fifth host,
 * `resolution`): PRESENT the row lifts as one object · PAY a token per card born on the «?» wearing ITS card's kind,
 * landing on that card's capsule IN TURN (the wave's own ladder), each capsule, the satellite and the card's points
 * ticking on its own touchdown · READ · RETURN → the receipt leaves (the zone's fold) and the walk goes on. A run
 * driven to its end («дожать») or aborted releases every held counter at once.
 */
/** The sitting's record names a cube still held off its banner (its flight is owed — Septem Tribus:redux). */
function bannerCubesOwed(ctx: SittingDirectorContext): boolean {
  return (ctx.summary.bannerCubes ?? []).some((cube) => bannerCubeHeld(cube.party, cube.player));
}

/**
 * «КУБ НА ЗНАМЯ» — the cube is the work of a CARD, so the CARD stands up first (the owner, 2026-10-25): the
 * corporation rises in the voting table's own cell (the bills recede under it), its printed effect fixes, the cube is
 * born on the card's printed cube glyph and carried onto the banner of the party that has just come to power, one read,
 * and the card goes back down — the table returns as it was (`bannerCubeStage.playBannerCubeStage`, one phrase per cube
 * of the record, in its order). The run is AT REST only once the last card has gone back down; a kill (or the stage's
 * ceiling) shows every cube where it stands and takes the card away at once.
 */
function beatBanner(tl: gsap.core.Timeline, ctx: SittingDirectorContext, k: number, runState: StageRun): number {
  const cubes = (ctx.summary.bannerCubes ?? []).filter((cube) => bannerCubeHeld(cube.party, cube.player));
  if (cubes.length === 0) {
    return 0;
  }
  runState.pending++;
  let over = false;
  const done = (): void => {
    if (!over) {
      over = true;
      runState.pending = Math.max(0, runState.pending - 1);
    }
  };
  runState.kills.push(() => {
    abortBannerCubeStage();
    for (const cube of cubes) {
      releaseBannerCube(cube.party, cube.player);
    }
    done();
  });
  tl.call(() => {
    void playBannerCubeStage(cubes.map((cube) => ({party: cube.party, color: cube.player, card: cube.card})), {origin: 'effect'}).then(done);
  }, undefined, 0);
  return s(BANNER_STAGE_TOTAL_MS) * k * cubes.length;
}

function beatReceipt(tl: gsap.core.Timeline, ctx: SittingDirectorContext, k: number, runState: StageRun): number {
  if (!tableReceiptsOwed()) {
    return 0;
  }
  const root = ctx.root;
  runState.pending++;
  let over = false;
  const finish = (): void => {
    if (over) {
      return;
    }
    over = true;
    runState.pending = Math.max(0, runState.pending - 1);
  };
  const abort = (): void => {
    releaseTableReceipts();
    finish();
  };
  runState.kills.push(abort);
  const leave = async (beat: FlowScope): Promise<void> => {
    tableReceiptState.phase = 'leave';
    // The pane folds down (the zone's own phrase); the field folds back once the receipt is no longer owed.
    endTableReceipt();
    await waitUntil(runState, beat, () => root.querySelector('[data-sit-receipt]') === null, RECEIPT_LEAVE_WAIT_MS,
      {id: 'sitting:receipt-leave', what: 'the receipt pane leaving the table',
        standing: () => `receipt pane ${root.querySelector('[data-sit-receipt]') !== null ? 'still in the DOM' : 'gone'} · phase ${tableReceiptState.phase || 'none'} · ` +
          `${tableReceiptState.owed.length} receipts owed`});
  };
  const play = async (receipt: TableReceipt, beat: FlowScope): Promise<void> => {
    // THE PANE STANDS (its entrance is the zone's layer phrase) — the wave measures capsules that have stopped moving.
    // (Its ceiling lets the receipt play on an entrance that never reported — only the beat's end stops it here.)
    await waitUntil(runState, beat, () => tableReceiptState.paneIn, RECEIPT_PANE_WAIT_MS,
      {id: 'sitting:receipt-pane', what: 'the entrance of the receipt pane',
        standing: () => `receipt ${receipt.key} of ${receipt.player} · ${receipt.cards.length} cards · pane node ` +
          `${root.querySelector('[data-sit-receipt]') !== null ? 'in the DOM' : 'absent'}, entrance ${tableReceiptState.paneIn ? 'played' : 'not played'}`});
    if (runState.finished || beat.ended !== undefined) {
      return;
    }
    const card = enactedCardEl();
    const sourceIcon = card === undefined ? undefined : receiptSourceIcon(card);
    // THE LAW FIXES FIRST: the impulse over its printed graphic lands on the «?» — the cause before the effect.
    tableReceiptState.phase = 'impulse';
    // THE IMPULSE IS A WAIT OF THE BEAT (FREEZE ZERO, stage 3): it ends on the motion's handoff (or its settle) — or
    // the moment the BEAT ends, whatever ends it: the hold's ceiling (which runs no kill), a kill, the session leaving.
    // It was a promise only the motion's own callbacks resolved — on GSAP's clock: a ceiling that came while GSAP did
    // not tick left this continuation suspended past its beat, to wake on a later tick and sweep a receipt that was no
    // longer its own. The wait is armed BEFORE the motion starts (a card that is not on screen settles it at once).
    const landed = createFlowSignal();
    const impulse = beat.wait(signalled('the receipt law\'s commit impulse', landed, 'motion'),
      {bound: {ms: SIT_WAIT_WALL_NET_MS, quiet: 'the beat ends it first — its hold\'s ceiling, a kill, the session leaving'}});
    const handle = runActionCommitMotion({
      cardWrapEl: card,
      ctaEl: undefined,
      actionNode: undefined,
      kind: 'resources',
      firstResource: 'wild',
      onHandoff: () => landed.emit(),
      onSettled: () => landed.emit(),
    });
    // …and the motion goes WITH the beat: its end takes the impulse off the card (its latch lands — nobody chained on
    // «the impulse has landed» is left behind it).
    beat.defer(() => handle.kill());
    const fixed = await impulse;
    if (fixed.status !== 'met') {
      handle.kill();
    }
    if (runState.finished || fixed.status !== 'met') {
      return;
    }
    const origin = centerOf(sourceIcon);
    await runCardReceive({
      host: 'resolution',
      card: receipt.key,
      readMs: RECEIPT_READ_MS * k,
      alive: () => !runState.finished && root.isConnected,
      present: async () => {
        tableReceiptState.phase = 'present';
        // (A wait of the BEAT that hears the teardown — `hurriedParliamentWait`: a teardown of the flights inside this
        // lift used to leave the scene in «present» for the receive hold's whole 35 s. A beat that ended under the lift
        // ends it at once: the scene degrades, what it held ticks.)
        const lifted = await hurriedParliamentWait(beat, RECEIPT_LIFT_MS * k, `the receipt ${receipt.key}: its card lifts`);
        return lifted && root.querySelector('[data-sit-receipt] [data-receipt-card]') !== null;
      },
      pay: async () => {
        tableReceiptState.phase = 'pay';
        const wave = runToldTransfers(TABLE_RECEIPT_STORY, receipt.key, {
          specs: receipt.specs,
          ...(origin === undefined ? {} : {origins: receipt.specs.map(() => origin)}),
          source: {selectors: ['[data-parl-sit-hero] .con-parl__gov-card .pcard', '[data-parl-sit-hero]']},
          arrival: 'auto',
          destinationOf: (spec) => (spec.targetCard === undefined ? undefined : receiptLandingOf(root, spec.targetCard)),
          onArrive: (spec) => markReceiptSpecLanded(spec),
        });
        trackWave(runState, wave);
        await wave;
        tableReceiptState.phase = 'read';
        return true;
      },
      ret: async () => {
        tableReceiptState.phase = 'return';
        await hurriedParliamentWait(beat, RECEIPT_LIFT_MS * k, `the receipt ${receipt.key}: its card returns`);
      },
      // Every way out (done, degraded, aborted, reduced): what is still held ticks now — never lost.
      release: () => receipt.specs.forEach((spec) => markReceiptSpecLanded(spec)),
    });
  };
  tl.call(() => {
    // THE BEAT's SCOPE (its hold's): every wait of the receipt below is ITS row, and ends with it.
    const beat = runState.hold?.scope;
    if (beat === undefined || runState.finished) {
      abort();
      return;
    }
    void (async () => {
      // A receipt whose step did not come to its end (the beat ended under it, or its net) — what it held ticks now.
      let cut = false;
      try {
        // THE TAKE GOES FIRST: the draw's surface leaves the zone and its cards reach the hand before the receipt stands.
        await waitUntil(runState, beat, () => receiptStageClear(root), RECEIPT_READY_WAIT_MS,
          {id: 'sitting:receipt-ready', what: 'the take of the draw leaving the stage',
            standing: () => `zone step ${root.querySelector('[data-sit-zone-step]') !== null ? 'still standing' : 'gone'} · external draw ` +
              `${isExternalDrawBusy() ? 'busy' : 'idle'}${externalDrawState.committing ? ' committing' : ''} · hand delivery ${isHandDeliveryActive() ? 'flying' : 'idle'}`});
        while (!runState.finished && tableReceiptState.owed.length > 0) {
          const receipt = takeTableReceipt();
          if (receipt === undefined) {
            break;
          }
          // ONE RECEIPT IS ONE STEP OF THE BEAT: the walk goes on when it has played — or the moment the beat ends
          // (its hold's ceiling, a kill, the session leaving), never left awaiting a motion the beat no longer owns.
          const step = await beat.wait(settled(`the receipt ${receipt.key}`, play(receipt, beat)),
            {bound: {ms: SIT_WAIT_WALL_NET_MS, quiet: 'the beat ends it first — its hold\'s ceiling, a kill, the session leaving'}});
          if (step.status === 'met' && !step.value.ok) {
            throw step.value.error;
          }
          if (step.status !== 'met') {
            cut = true;
            break;
          }
          if (runState.finished) {
            break;
          }
          await leave(beat);
        }
      } finally {
        if (runState.finished || cut) {
          releaseTableReceipts();
        }
        finish();
      }
    })();
  }, undefined, 0);
  return s(RECEIPT_LIFT_MS * 2 + RECEIPT_READ_MS) * k;
}

// ── ОБНОВЛЕНИЕ ─────────────────────────────────────────────────────────────

/** The table is released to the LIVE model: the held slots, the vacated / departed outlines, the lifted faces — all let go. */
function releaseTable(): void {
  const holds = parliamentHolds;
  holds.heldSlots = undefined;
  holds.vacated.clear();
  holds.departed.clear();
  holds.liftedFaces.clear();
  holds.winnerSlot = undefined;
}

/** «Дожать» pressed while a launch waited for its tick: the flights born since are driven to rest too. */
function settleIfHurried(): void {
  if (hurry) {
    finishParliamentFlights();
  }
}

/** The renewal's cue for the band: the event now playing (the band's line changes with the index). */
function cueOf(index: number, event: ParliamentRenewalEventModel): BandRenewalCue {
  switch (event.kind) {
  case 'leave': return {index, kind: 'leave', resolution: event.resolution, party: event.party, returned: event.returned};
  case 'reshuffle': return {index, kind: 'reshuffle', count: event.size};
  case 'reject': return {index, kind: 'reject', resolution: event.resolution, party: event.party, reason: event.reason};
  case 'deal': return {index, kind: 'deal', resolution: event.resolution, party: event.party};
  case 'support': return {index, kind: 'support', party: event.party, count: event.count};
  case 'empty': return {index, kind: 'empty'};
  case 'lobby': return {index, kind: 'lobby', player: event.player};
  case 'card-effect': return {index, kind: 'card-effect', player: event.player, card: event.card, resource: event.resource, count: event.count};
  }
}

/** The LIVE slot's face element for `instance` (its card waits hidden under the dealt proxy). */
function liveFaceEl(root: HTMLElement, instance: string): HTMLElement | null {
  return root.querySelector<HTMLElement>(`.con-parl__slot[data-instance="${instance}"] .con-parl__card .pcard`) ??
    root.querySelector<HTMLElement>(`.con-parl__slot[data-instance="${instance}"] .con-parl__card`);
}


/**
 * A LOSER'S DELEGATES GO HOME — off the card's own ribbon (the held slot,
 * as voted), one cube per delegate, to its owner's reserve or the neutral
 * supply; the ribbon's cube hides the frame the proxy stands over it, the
 * reserve grows on the touchdown. Returns the number launched.
 */
function launchLeaveReturns(
  runState: StageRun, ctx: SittingDirectorContext, event: Extract<ParliamentRenewalEventModel, {kind: 'leave'}>, k: number,
  /** The cards that ANSWER this leave (the journal's `card-effect` records right after it): each rises at the landing of its owner's LAST cube. */
  answers: ReadonlyArray<CardEffectEvent> = [],
): number {
  const root = ctx.root;
  const holds = parliamentHolds;
  const held = (holds.heldSlots ?? ctx.view.slots).find((slot) => slot.instance === event.instance);
  let i = 0;
  for (const entry of event.returned) {
    // The owner's cubes off THIS card, counted down to the touchdown of the last one — the answer's own moment.
    let inFlight = entry.count;
    const owned = answers.filter((a) => a.player === entry.owner);
    const seqs = (held?.votes ?? []).filter((v) => v.owner === entry.owner).map((v) => v.seq).slice(0, entry.count);
    const to = placeFigureRect(root, entry.owner === 'neutral' ? '[data-parl-neutral-cube]' : `[data-parl-seat-reserve="${entry.owner}"]`);
    for (let n = 0; n < entry.count; n++) {
      const seq = seqs[n];
      const key = seq === undefined ? undefined : `${event.instance}#${seq}`;
      const cube = seq === undefined ? null :
        root.querySelector(`.con-parl__slot[data-instance="${event.instance}"] .con-parl__ribbon [data-seq="${seq}"]`);
      const from = rectOf(cube) ?? rectOf(root.querySelector(`.con-parl__slot[data-instance="${event.instance}"] .con-parl__ribbon`));
      const delay = i * LEAVE_RETURN_STAGGER_MS * k;
      i++;
      const landed = () => {
        // The cube is home: its place on the (gone) card is no longer anybody's — a card dealt straight back
        // carries NEW seqs, and a stale key would send the support beat looking for a place that does not exist.
        if (key !== undefined) {
          holds.hiddenCubes.delete(key);
        }
        const left = (holds.renewalReturns.get(entry.owner) ?? 0) - 1;
        if (left <= 0) {
          holds.renewalReturns.delete(entry.owner);
        } else {
          holds.renewalReturns.set(entry.owner, left);
        }
        // The LAST of this owner's cubes off this card is home: the card that answered the leave speaks HERE,
        // over the very place the cube just landed on — never earlier, never from a synthetic dealer.
        if (--inFlight <= 0) {
          for (const answer of owned) {
            launchCardEffectToken(runState, ctx, answer);
          }
        }
      };
      const id = flyDelegate(entry.owner, from, to, delay, landed, {onLifted: () => {
        if (key !== undefined) {
          holds.hiddenCubes.add(key);
        }
      }});
      if (id === undefined) {
        noteDegraded(`return of ${entry.owner} delegate off ${event.resolution}`);
      } else {
        runState.flights.add(id);
      }
    }
  }
  return i;
}

type CardEffectEvent = Extract<ParliamentRenewalEventModel, {kind: 'card-effect'}>;

/** The `card-effect` records that answer the leave at `index` — they follow it at once in the journal (the phase writes them there). */
function answersOfLeave(journal: ReadonlyArray<ParliamentRenewalEventModel>, index: number): Array<{event: CardEffectEvent, index: number}> {
  const out: Array<{event: CardEffectEvent, index: number}> = [];
  for (let i = index + 1; i < journal.length; i++) {
    const event = journal[i];
    if (event.kind !== 'card-effect') {
      break;
    }
    out.push({event, index: i});
  }
  return out;
}

/**
 * A CARD ANSWERED THE LEAVE (TR02 Political Science: data per delegate discarded): a token of the resource
 * — its icon and «+N» — rises over the owner's RESERVE, where the delegates it was paid for have just
 * landed. The tableau is not on screen during a sitting, so this is the collection's only honest stage.
 * The flight rides the run like a cube (`runState.flights`, «дожать» drives it to its end); nothing
 * measurable → confessed (`noteDegraded`), never silently skipped.
 */
function launchCardEffectToken(runState: StageRun, ctx: SittingDirectorContext, event: CardEffectEvent): void {
  const over = placeFigureRect(ctx.root, `[data-parl-seat-reserve="${event.player}"]`);
  // (A token with nowhere to rise — or under reduced motion — ends INSIDE the call, before it has a name: a `const` here threw
  //  and took the rest of the renewal's beat with it, unheard until the page's own errors were — game 300003, 2026-12-25.)
  let id: string | undefined = undefined;
  id = riseToken({
    iconClass: iconClassFor(cardResourceIconKey(event.resource)), amount: event.count, over, delayMs: 0,
    onLanded: () => {
      if (id !== undefined) {
        runState.flights.delete(id);
      }
    },
  });
  if (id === undefined) {
    noteDegraded(`card-effect of ${event.player}: ${event.count} ${event.resource} onto ${event.card}`);
  } else {
    runState.flights.add(id);
  }
}

/**
 * A LOSER LEAVES: a face-up proxy over its held slot, the slot under it an
 * empty outline from the lift on (`departed`), the card turned over and
 * carried onto the discard pile, the pile ticking on the touchdown. The LAST
 * loser's lift releases the held table to the live model (the fresh places
 * wait under their hidden faces from that frame).
 */
function launchLeave(runState: StageRun, ctx: SittingDirectorContext, event: Extract<ParliamentRenewalEventModel, {kind: 'leave'}>, last: boolean): void {
  const root = ctx.root;
  const holds = parliamentHolds;
  const settle = () => {
    holds.departed.add(event.instance);
    if (last) {
      releaseTable();
    }
  };
  void parkFace(event.resolution, slotFaceRect(root, event.instance)).then((id) => {
    if (id === undefined || runState.finished) {
      if (id !== undefined) {
        dropFlight(id);
      }
      settle();
      landOnDiscard();
      if (id === undefined) {
        noteDegraded(`leave of ${event.resolution}`);
      }
      return;
    }
    // The proxy stands over the card: the real face hides in the SAME frame (the exit contract — never a card
    // flying while it still sits in its slot), and the proxy is the very same picture.
    holds.liftedFaces.add(event.instance);
    flyToDiscard(runState, ctx, id, 0, {onLift: settle, onGone: landOnDiscard, degrade: `leave of ${event.resolution}`});
    settleIfHurried();
  });
}

/** THE DECK TURNS OVER: the discard's top cards lift, square and slide onto the deck's place; the counts change on the touchdown. */
function launchReshuffle(runState: StageRun, ctx: SittingDirectorContext, event: Extract<ParliamentRenewalEventModel, {kind: 'reshuffle'}>): void {
  const root = ctx.root;
  const holds = parliamentHolds;
  const land = () => {
    if (holds.pile !== undefined) {
      holds.pile.deck = event.size;
      holds.pile.discard = Math.max(0, holds.pile.discard - event.size);
    }
  };
  const ids = runReshuffle({from: discardRect(root), to: deckRect(root), cards: event.size, delayMs: 0, onLanded: land});
  if (ids.length === 0) {
    noteDegraded('the reshuffle');
  }
  for (const id of ids) {
    runState.flights.add(id);
  }
}

/**
 * A REFUSED CARD IN THE QUICK SEARCH: off the deck's top, turned face-up over the deck, and on an arc into the discard —
 * never to the slot. The deck thins at the launch, the discard grows (its counter ticks) at the landing.
 */
function launchQuickReject(runState: StageRun, ctx: SittingDirectorContext, event: Extract<ParliamentRenewalEventModel, {kind: 'reject'}>, k: number): void {
  const root = ctx.root;
  const holds = parliamentHolds;
  const launched = () => {
    if (holds.pile !== undefined) {
      holds.pile.deck = Math.max(0, holds.pile.deck - 1);
    }
  };
  const id = dealResolutionCard({
    from: deckRect(root), to: discardRect(root), delayMs: 0, durationMs: QUICK_REJECT_MS * k,
    face: resolutionPremiumVmById(event.resolution), onLaunch: launched, prefix: 'sit-reject',
    onLanded: () => {
      landOnDiscard();
      settleIfHurried();
    },
  });
  if (id === undefined) {
    launched();
    landOnDiscard();
    noteDegraded(`reveal of ${event.resolution}`);
  } else {
    runState.flights.add(id);
  }
}

/** A FRESH RESOLUTION IS DEALT: off the deck's top, turned in flight, onto its waiting place; the face shows on the touchdown. */
function launchDeal(runState: StageRun, ctx: SittingDirectorContext, event: Extract<ParliamentRenewalEventModel, {kind: 'deal'}>, k: number): void {
  const root = ctx.root;
  const holds = parliamentHolds;
  if (holds.heldSlots !== undefined) {
    // The tact deals only onto the LIVE table (a hurry can reach here before the last loser's lift released it).
    releaseTable();
  }
  const launched = () => {
    if (holds.pile !== undefined) {
      holds.pile.deck = Math.max(0, holds.pile.deck - 1);
    }
  };
  const landed = () => {
    holds.freshFaces.delete(event.instance);
  };
  const go = () => {
    const id = dealResolutionCard({
      from: deckRect(root), to: rectOf(liveFaceEl(root, event.instance)), delayMs: 0, durationMs: DEAL_FLIGHT_MS * k,
      face: resolutionPremiumVmById(event.resolution), onLaunch: launched, onLanded: landed,
    });
    if (id === undefined) {
      launched();
      landed();
      noteDegraded(`deal of ${event.resolution}`);
    } else {
      runState.flights.add(id);
      settleIfHurried();
    }
  };
  if (liveFaceEl(root, event.instance) === null) {
    // The live table was released this very tick: its places render on the next.
    void nextTick().then(go);
  } else {
    go();
  }
}

/**
 * A PARTY'S SUPPORT BECOMES VOTES: cube by cube, each off ITS OWN PLAQUE's
 * socket (the topmost filled one first — the plaque lets go of the cube the
 * frame it starts), onto the card's own place on the ribbon (the card takes
 * it on the touchdown; the counter under the card ticks then). Never a
 * cube from the neutral supply: nothing of this comes from there.
 */
function launchSupportSeat(runState: StageRun, ctx: SittingDirectorContext, event: Extract<ParliamentRenewalEventModel, {kind: 'support'}>, k: number): void {
  const root = ctx.root;
  const holds = parliamentHolds;
  // The card's LIVE places only (a delegate that left this very card at the leave is a different seq, already home).
  const live = new Set((ctx.view.slots.find((slot) => slot.instance === event.instance)?.votes ?? []).map((v) => `${event.instance}#${v.seq}`));
  const hidden = Array.from(holds.hiddenCubes).filter((key) => key.startsWith(`${event.instance}#`) && live.has(key))
    .sort((a, b) => Number(a.substring(a.lastIndexOf('#') + 1)) - Number(b.substring(b.lastIndexOf('#') + 1)));
  let i = 0;
  for (const key of hidden) {
    const seq = key.substring(key.lastIndexOf('#') + 1);
    const to = rectOf(root.querySelector(`.con-parl__slot[data-instance="${event.instance}"] [data-seq="${seq}"]`));
    // The socket this cube leaves: the topmost one the plaque still shows.
    const shown = holds.support.get(event.party) ?? 0;
    const place = Math.max(1, shown - i);
    const from = placeFigureRect(root, `[data-parl-support="${event.party}"] [data-support-place="${place}"]`);
    const delay = i * SEAT_STAGGER_MS * k;
    i++;
    const id = flyDelegate('neutral', from, to, delay, () => {
      holds.hiddenCubes.delete(key);
    }, {onLifted: () => {
      const left = (holds.support.get(event.party) ?? 0) - 1;
      if (left <= 0) {
        holds.support.delete(event.party);
      } else {
        holds.support.set(event.party, left);
      }
    }});
    if (id === undefined) {
      // (…naming the side that could not be measured — the box's slow game 2502 confessed one with no word of which:
      // the plaque's socket, or the card's seat for this vote.)
      const missing = [from === undefined ? 'no source' : '', to === undefined ? `no seat #${seq} on the card` : ''].filter((s) => s !== '').join(', ');
      noteDegraded(`support cube of ${event.party} onto ${event.instance}${missing !== '' ? ` (${missing})` : ''}`);
    } else {
      runState.flights.add(id);
    }
  }
}

/** A FREE DELEGATE RETURNS to the lobby's socket from its reserve. */
function launchLobby(runState: StageRun, ctx: SittingDirectorContext, event: Extract<ParliamentRenewalEventModel, {kind: 'lobby'}>): void {
  const root = ctx.root;
  const holds = parliamentHolds;
  const from = placeFigureRect(root, `[data-parl-seat-reserve="${event.player}"]`);
  const to = placeFigureRect(root, `[data-parl-seat-lobby="${event.player}"]`);
  const id = flyDelegate(event.player, from, to, 0, () => holds.lobby.delete(event.player));
  if (id === undefined) {
    noteDegraded(`lobby delegate of ${event.player}`);
  } else {
    runState.flights.add(id);
  }
}

/**
 * ОБНОВЛЕНИЕ — the server's journal, played event by event on the TABLE
 * (the row of parties, the voting area, the delegates zone and the two
 * piles all in view). The storyboard's arithmetic is the launch schedule;
 * every landing is an event that releases its own hold, and the run rests
 * only once the last flight has touched down. A journal-less summary (a
 * save from before the journal) releases the holds at once.
 */
function beatRenewal(tl: gsap.core.Timeline, ctx: SittingDirectorContext, k: number, runState: StageRun): number {
  const journal = ctx.summary.renewal ?? [];
  const holds = parliamentHolds;
  if (journal.length === 0) {
    tl.call(() => {
      releaseTable();
      releaseRenewalHolds();
    }, undefined, 0.01);
    return 0;
  }
  let at = 0;
  /** The moment the last object launched will have landed — the tact's own tail. */
  let tail = 0;
  const cue = (index: number, event: ParliamentRenewalEventModel, when: number): void => {
    tl.call(() => {
      sittingMotion.renewal = cueOf(index, event);
    }, undefined, when);
  };
  // ── THE LOSERS LEAVE (the journal opens with them): each one's delegates home first, then the card. ──
  const leaves = journal.map((event, index) => ({event, index}))
    .filter((e): e is {event: Extract<ParliamentRenewalEventModel, {kind: 'leave'}>, index: number} => e.event.kind === 'leave');
  if (leaves.length === 0) {
    tl.call(releaseTable, undefined, at);
  }
  let lastLeaveLaunch = 0;
  leaves.forEach(({event, index}, n) => {
    const last = n === leaves.length - 1;
    cue(index, event, at);
    const returned = event.returned.reduce((sum, entry) => sum + entry.count, 0);
    const answers = answersOfLeave(journal, index);
    /** The moment the card's ANSWER has been read (the token risen over the reserve, the band's line stood) — the next move waits for it. */
    let answerRead = 0;
    if (returned > 0) {
      tl.call(() => launchLeaveReturns(runState, ctx, event, k, answers.map((a) => a.event)), undefined, at);
      // The card lifts once its last cube has visibly LEFT its place — the cubes are still in the air.
      const landing = at + s(CUBE_FLIGHT_MS + (returned - 1) * LEAVE_RETURN_STAGGER_MS) * k;
      tail = Math.max(tail, landing);
      at += s(LEAVE_CUBE_DEPART_MS + (returned - 1) * LEAVE_RETURN_STAGGER_MS) * k;
      if (answers.length > 0) {
        // A CARD ANSWERS THE LEAVE (its `card-effect` records follow it in the journal): the band names the answer at
        // the LANDING of the cubes — the token itself is born by that landing (`launchLeaveReturns`) — while the card
        // itself leaves on its ordinary schedule (its ribbon would otherwise show the landed cubes twice); the NEXT
        // move waits for the answer to be read. The surfaces go in turn, one event per line, never a line back.
        answers.forEach((a) => cue(a.index, a.event, landing));
        answerRead = landing + s(CARD_EFFECT_READ_MS) * k;
        tail = Math.max(tail, landing + s(TOKEN_RISE_MS) * k);
      }
    }
    tl.call(() => launchLeave(runState, ctx, event, last), undefined, at);
    lastLeaveLaunch = at;
    tail = Math.max(tail, at + s(LEAVE_TURN_LEAD_MS + LEAVE_CARRY_MS) * k);
    at += s(LEAVE_CARD_STAGGER_MS) * k;
    at = Math.max(at, answerRead);
  });
  if (leaves.length > 0) {
    // The deal begins once the last loser is on its way off the table (past its edge, not yet landed).
    at = Math.max(at, lastLeaveLaunch + s(LEAVE_TURN_LEAD_MS + LEAVE_CARRY_MS * 0.6) * k);
  }
  // ── THE DEAL, in the journal's order: the deck turning over, the cards revealed and refused, the cards dealt, the support, the lobby. ──
  let lastDealLanding = at;
  /** The moment the current run of refusals has cleared the deck's top — the run's OWN tail, never the tact's. */
  let rejectTail = at;
  journal.forEach((event, index) => {
    switch (event.kind) {
    case 'leave':
      return;
    case 'reshuffle':
      // The pile can turn over only once every card that left the table LIES on it: the reshuffle waits for the
      // last landing (a loser still in the air is not on the discard, and a stack that lifts before it lands
      // would be lifting nothing).
      at = Math.max(at, tail);
      cue(index, event, at);
      tl.call(() => launchReshuffle(runState, ctx, event), undefined, at);
      at += s(RESHUFFLE_MS + RESHUFFLE_SETTLE_MS) * k;
      tail = Math.max(tail, at);
      return;
    case 'reject': {
      // THE QUICK SEARCH: the band names the refusal ONCE for a run of refusals (a line per card in 90 ms would flicker).
      if (journal[index - 1]?.kind !== 'reject') {
        cue(index, event, at);
      }
      tl.call(() => launchQuickReject(runState, ctx, event, k), undefined, at);
      rejectTail = at + s(QUICK_REJECT_MS) * k;
      tail = Math.max(tail, rejectTail);
      at += s(QUICK_REJECT_STEP_MS) * k;
      // The card that FITS leaves the deck once the last refusal has cleared it (the deck's top is free again) — the
      // RUN's tail: the tact's own tail also holds the earlier cards' support cubes still in the air, and waiting for
      // them stretched one refusal to 0.7 s before the next deal (the storyboard's flight log).
      if (journal[index + 1]?.kind !== 'reject') {
        at = Math.max(at, rejectTail - s(QUICK_REJECT_MS * 0.45) * k);
      }
      return;
    }
    case 'deal':
      cue(index, event, at);
      tl.call(() => launchDeal(runState, ctx, event, k), undefined, at);
      lastDealLanding = at + s(DEAL_FLIGHT_MS) * k;
      tail = Math.max(tail, lastDealLanding);
      // The next card comes off the pile a beat later (a cascade); a landing is an event of its own.
      at += s(DEAL_STAGGER_MS) * k;
      return;
    case 'support': {
      // The cubes leave the plaque as the card LANDS — never before the object they seat on is there.
      const when = Math.max(at, lastDealLanding);
      cue(index, event, when);
      tl.call(() => launchSupportSeat(runState, ctx, event, k), undefined, when);
      tail = Math.max(tail, when + s(CUBE_FLIGHT_MS + (event.count - 1) * SEAT_STAGGER_MS) * k);
      return;
    }
    case 'empty':
      // Named once the cards and their cubes have LANDED: a caption never runs ahead of an object still in the air.
      at = Math.max(at, tail);
      cue(index, event, at);
      at += s(EMPTY_READ_MS) * k;
      tail = Math.max(tail, at);
      return;
    case 'lobby':
      at = Math.max(at, tail);
      cue(index, event, at);
      tl.call(() => launchLobby(runState, ctx, event), undefined, at);
      tail = Math.max(tail, at + s(CUBE_FLIGHT_MS) * k);
      at += s(LOBBY_STAGGER_MS) * k;
      return;
    case 'card-effect':
      // Scheduled with the leave it answers (above): its cue and its token belong to that leave's landing.
      return;
    }
  });
  at = Math.max(at, tail) + s(120) * k;
  // The tact is over when its last object has landed: the cue clears, and whatever the journal left the
  // holds still counting (a record with nothing on screen behind it) is released HERE — named by the
  // confessions above, never silently mid-tact.
  tl.call(() => {
    sittingMotion.renewal = undefined;
    if (renewalHeld() && holds.freshFaces.size === 0 && holds.hiddenCubes.size === 0 && holds.lobby.size === 0 && holds.renewalReturns.size === 0) {
      releaseRenewalHolds();
    }
  }, undefined, at);
  return at;
}

// ── ИТОГИ ──────────────────────────────────────────────────────────────────

/** The results card REVEALS in its panel (the body swapped to it on the page turn): its rows cascade in. */
function beatResults(tl: gsap.core.Timeline, ctx: SittingDirectorContext, k: number, runState: StageRun): number {
  const root = ctx.root;
  let at = 0;
  tl.call(() => {
    sittingMotion.resultsRevealed = true;
    void nextTick().then(() => probeTick(() => {
      // The card's zones in reading order, and inside ВЫПЛАТЫ each LEDGER ROW in turn (P71 · CY) — document order,
      // so the cascade reads: the law, the kicker, seat by seat, the world's lines, the next vote, the foot.
      const rows = itemsOf(root, [
        '.con-sit__panel--on .con-sit__results > :not(.con-sit__paycol)',
        '.con-sit__panel--on .con-sit__paycol > :not(.con-sit__payouts)',
        '.con-sit__panel--on .con-sit__payouts > :not(.con-sit__ledger)',
        '.con-sit__panel--on .con-sit__ledger > .con-sit__payout',
      ].join(', '));
      if (rows.length === 0 || runState.finished) {
        return;
      }
      const reveal = gsap.timeline();
      descendCascade(reveal, rows, s(CLOSING_MS) * k, 0, 0);
      runState.kills.push(() => {
        reveal.kill();
        gsap.set(rows, {clearProps: 'transform,opacity,visibility'});
      });
    }));
  }, undefined, at);
  at += s(CLOSING_MS) * k;
  return at;
}

// ── the runs ───────────────────────────────────────────────────────────────

/**
 * THE ENACTMENT AT REST: the table reads the new state — every hold of the enactment released, a cube still owed its
 * banner stands there, the step's bonuses flushed. The ceiling's honest recovery and reduced motion end here; so does a
 * play of the enactment CUT mid-run (`killSittingMotion`) — the walk noted the page played before it played it, so a
 * walk that comes back (a «свёрнутое» sitting reopened) starts past it and nothing would ever tell the rest.
 */
function tellEnactmentAtRest(why: string): void {
  sittingMotion.litSlot = '';
  releaseEnactmentHolds();
  // …and a cube still owed its banner stands there now (its card's stage, if any, goes with it).
  abortBannerCubeStage();
  releaseHeldBannerCubes();
  flushAgendaBonus(why, 'phase');
}

/** Force the poses a STAGE would end in — reduced motion, or the ceiling's honest recovery. */
function settleStagePoses(stage: SittingStage): void {
  killParliamentFlights();
  sittingMotion.agendaSegment = undefined;
  switch (stage) {
  case 'verdict':
    sittingMotion.litSlot = '';
    break;
  case 'enact':
    tellEnactmentAtRest('stage-settled');
    break;
  case 'reward':
    // The rail's held counters tick now — a reward whose beat cannot play is announced by its delta chip, never withheld.
    flushParliamentRewards('stage-settled');
    // …and the steps of the Career still owed: every marker stands on its server step, the viewer's bonus ticks.
    if (careerWalksOwed()) {
      releaseCareerGrantWalks();
      flushAgendaBonus('stage-settled');
    }
    // …and a receipt of the table still owed: every held capsule and the satellite tick now, the receipt never stands.
    if (tableReceiptsOwed()) {
      releaseTableReceipts();
    }
    break;
  case 'renewal':
    // The table reads the live state at once: the live places, the piles' counts, the seats, the lobby.
    releaseRenewalHolds();
    sittingMotion.renewal = undefined;
    break;
  case 'results':
    sittingMotion.resultsRevealed = true;
    break;
  }
}

/**
 * ONE RUN — a master timeline under its named hold; resolves when at rest
 * (naturally, by «дожать», or by the ceiling) — or when a kill CUT it. `build` adds the beat's calls
 * and returns the storyboard's arithmetic (seconds).
 *
 * THE RUN WAITS AS ITS HOLD (FREEZE ZERO, stage 3): its two waits — the storyboard (the master), then the flights and
 * waves it launched touching down — are rows of the hold's scope, so whatever ends the beat ends them at once: the run
 * at rest, the hold's ceiling (`expire`), a kill (the hold's release), the session leaving. The run's own end is
 * `settle`, and nothing of it stands past it. It was a promise a hand-kept resolver settled, and a look at the
 * flights that re-armed itself on the probe clock until the MODULE's run pointer moved — never on the run's own end:
 * the ceiling settles a run without its kills, so a wave that never reported (a walk whose tier left) kept that look
 * re-arming after the beat had come to rest, for as long as no newer beat came (after a page's last beat: for good).
 */
async function runBeat(stage: SittingStage, beat: '' | 'agenda' | 'support' | 'enact' | 'banner' | 'career' | 'receipt' | 'answer', compact: boolean,
  build: (tl: gsap.core.Timeline, runState: StageRun) => number, bounds: {ceilingMs?: number} = {}): Promise<void> {
  const master = gsap.timeline({paused: true});
  const runState: StageRun = {stage, master, hold: undefined, flights: new Set(), pending: 0, kills: [], finished: false};
  const total = build(master, runState);
  // The master spans the storyboard's arithmetic; the run is AT REST only once its last flight has landed (the
  // flights fly on their own timelines), so the hold is the director's own and releases on that touchdown.
  master.to({}, {duration: Math.max(0.01, total + (compact ? 0 : s(80)))}, 0);
  run = runState;
  sittingMotion.beat = beat;
  const settle = (): void => {
    if (run !== runState || runState.finished) {
      return;
    }
    runState.finished = true;
    runState.hold?.release();
    sittingMotion.beat = '';
    sittingMotion.supportWave = '';
    if (runState.releaseAgendaCard) {
      runState.releaseAgendaCard = false;
      markAgendaBonusLanded();
    }
  };
  // The hold's ceiling (or the run's own net under it) brings the run to rest as it stands: the poses at once.
  const toRest = (): void => {
    if (run === runState) {
      finishSittingMotion();
      settleStagePoses(stage);
      settle();
    }
  };
  const hold = beginAnimationHold(sittingHoldLabel(stage, beat), {
    maxHoldMs: bounds.ceilingMs ?? STAGE_HOLD_CEILING_MS,
    diagnose: () => ({stage, beat, flights: Array.from(runState.flights).filter((id) => flightRegistered(id)), waves: runState.pending, holds: {
      returns: parliamentHolds.returns.size, incoming: parliamentHolds.supportIncoming.size, support: parliamentHolds.support.size,
      fresh: parliamentHolds.freshFaces.size, cubes: parliamentHolds.hiddenCubes.size, lobby: parliamentHolds.lobby.size,
      renewalReturns: parliamentHolds.renewalReturns.size, pile: parliamentHolds.pile, renewal: sittingMotion.renewal?.kind,
      gov: parliamentHolds.govBefore !== undefined, ruler: parliamentHolds.rulerBefore,
    }}),
    expire: toRest,
  });
  runState.hold = hold;
  // (A net far over every beat's hold ceiling, ≤ 40 s: the ceiling — or the beat's end — ends both waits first.)
  const net = {ms: SIT_WAIT_WALL_NET_MS, quiet: 'the beat ends it first — its hold\'s ceiling, a kill, the session leaving'};
  const over = (): boolean => runState.finished || run !== runState;
  const airborne = (): boolean => runState.pending > 0 || Array.from(runState.flights).some((id) => flightRegistered(id));
  // THE STORYBOARD — armed before the master plays («дожать» may drive it to its end in this very call).
  const storyboard = hold.scope.wait(motion(`the storyboard of ${sittingHoldLabel(stage, beat)}`, master), {bound: net});
  master.play();
  if (hurry) {
    finishSittingMotion();
  }
  let told = (await storyboard).status;
  // …THEN ITS FLIGHTS AND WAVES TOUCH DOWN. Their records are plain (a count, a registry of elements): re-read every
  // frame of the kernel's clock — and the look ends with the run, whatever ends it.
  if (told === 'met' && !over() && airborne()) {
    told = (await hold.scope.wait(polled('the flights and waves of the beat touching down', () => over() || !airborne(), SIT_WAIT_LOOK_MS),
      {bound: net})).status;
  }
  if (told === 'bound') {
    toRest();
  } else {
    // At rest — or the beat had ended already, and whatever ended it brought the run to rest (`settle` is then a no-op).
    settle();
  }
}

/**
 * A pause between two beats of `mine` on the motion clock — a declared beat of the PLAY's scope (`motionSpan`): instant
 * under «дожать» / reduced motion, and over at once when the play's scope ends (a kill, a newer play, the session
 * leaving) — the kernel releases it, nobody keeps a list of it.
 */
function gap(baseMs: number, mine: StagePlay): Promise<void> {
  if (hurry || consoleReducedMotionActive() || mine.scope.ended !== undefined) {
    return Promise.resolve();
  }
  return motionSpan(consoleMotionMs(baseMs), mine.scope);
}

/** How a stage's play ended: at rest (naturally, «дожать», the ceiling) or CUT by a kill (a newer play, a close). */
export type SittingStageEnd = 'settled' | 'killed';

/**
 * PLAY A STAGE's beats. Resolves when the stage is at rest (naturally, by
 * «дожать», or by the ceiling) — `settled` — or when a kill CUT it (a newer play,
 * a close, the unmount) — `killed`: never left suspended (wait graph R4). `compact` halves every duration and drops the
 * dwell (a restore). Reduced motion: the resting poses at once, the hold
 * registered and released synchronously.
 */
export async function playSittingStage(stage: SittingStage, beats: ReadonlyArray<SittingBeat>, ctx: SittingDirectorContext, opts: {compact: boolean}): Promise<SittingStageEnd> {
  killSittingMotion();
  // THIS play's identity (wait graph R4): every «go on?» below asks it — a kill marks it, a newer play replaces it. Its
  // scope is its run in the session (the gaps between its beats are its own); it ends with the play, or with its cut.
  const mine: StagePlay = {stage, killed: false, scope: consoleSessionScope().open('scene', 'parliament-sitting')};
  mine.scope.detail = stage;
  play = mine;
  const alive = (): boolean => play === mine && !mine.killed;
  const own = beats.filter((b) => b.stage === stage);
  // The REWARD page always has a beat of its own (the reading's reveal, or the wave of what just arrived); the
  // RESULTS page always reveals its card — the summary's records are not their only fact.
  if ((own.length === 0 && stage !== 'reward' && stage !== 'results') || consoleReducedMotionActive()) {
    settleStagePoses(stage);
    // …EXCEPT THAT A READING IS STILL A READING UNDER REDUCED MOTION. The poses land at once — that is what
    // reduced motion asks for — but a page whose WHOLE content is a sentence («ЭФФЕКТ / ДЕЙСТВИЕ, ПОКА
    // ПРИНЯТА …», the only place a payout-less resolution says what it leaves behind) must still stand long
    // enough to be read: reduced motion removes MOTION, not information. The dwell rides the stage's own beat
    // machinery (hold, ceiling, «дожать»), never a wall clock.
    if (stage === 'reward' && ctx.root.querySelector('.con-sit__panel--on [data-sit-quiet]') !== null) {
      stagePlaying = stage;
      sittingMotion.stage = stage;
      try {
        await runBeat(stage, '', opts.compact, () => s(QUIET_REWARD_DWELL_MS));
      } finally {
        if (alive()) {
          stagePlaying = '';
          sittingMotion.stage = '';
        }
      }
    }
    return endOf(mine);
  }
  const k = opts.compact ? COMPACT : 1;
  stagePlaying = stage;
  sittingMotion.stage = stage;
  hurry = false;
  setParliamentFlightsHurried(false);
  if (stage === 'renewal') {
    sittingMotion.renewalDegraded = [];
  }
  try {
    switch (stage) {
    case 'verdict':
      await runBeat(stage, '', opts.compact, (tl) => beatVerdict(tl, ctx, k));
      break;
    case 'enact':
      if (ctx.agendaTold !== true) {
        await runBeat(stage, 'agenda', opts.compact, (tl, r) => beatAgenda(tl, ctx, k, r));
      }
      // «ОТВЕТ СТОЛА» (TR78): the winner's table answered the step with units that LANDED (the asker alone) — the
      // answer stage plays the receipt on this page before the chain goes on.
      if (alive() && tableAnswerOwedTo('sitting', 'phase')) {
        await runBeat(stage, 'answer', opts.compact, (tl, r) => beatTableAnswer(tl, r, 'phase'), {ceilingMs: ANSWER_HOLD_CEILING_MS});
      }
      // THE CHAIN WAITS ON THE TABLE'S ANSWER TO THE STEP (TR78): the page holds here — its field opens for the pick /
      // the layout on the answer stage (the asked seat) or names the asked seat (every other one); the support and the
      // enactment come with the answer.
      if (alive() && ctx.careerPaused?.() === true) {
        ctx.onCareerTold?.();
        break;
      }
      await gap(BEAT_GAP_MS, mine);
      if (alive()) {
        await runBeat(stage, 'support', opts.compact, (tl, r) => beatSupport(tl, ctx, k, r));
        await gap(BEAT_GAP_MS, mine);
      }
      if (alive()) {
        await runBeat(stage, 'enact', opts.compact, (tl, r) => beatEnactMove(tl, ctx, k, r));
      }
      // …THEN «КУБ НА ЗНАМЯ» (Septem Tribus:redux): the winner's cube is carried from their seat onto the banner of the
      // party that has just come to power — the record's own cubes, one flight each; nothing when none is owed.
      if (alive() && bannerCubesOwed(ctx)) {
        await gap(BEAT_GAP_MS, mine);
        if (alive()) {
          await runBeat(stage, 'banner', opts.compact, (tl, r) => beatBanner(tl, ctx, k, r));
        }
      }
      break;
    case 'reward':
      await runBeat(stage, '', opts.compact, (tl, r) => beatReward(tl, ctx, k, r));
      // …THEN THE CAREER, seat by seat (Reds Budget): the seat's own money first, the steps of every seat after it.
      if (alive() && careerWalksOwed()) {
        await gap(BEAT_GAP_MS, mine);
        if (alive()) {
          await runBeat(stage, 'career', opts.compact, (tl, r) => beatCareer(tl, ctx, k, r), {ceilingMs: CAREER_HOLD_CEILING_MS});
        }
      }
      // …THEN «ОТВЕТ СТОЛА» (TR78): a law's step of the Career the viewer's table answered with units that LANDED.
      if (alive() && tableAnswerOwedTo('sitting', 'resolution')) {
        await runBeat(stage, 'answer', opts.compact, (tl, r) => beatTableAnswer(tl, r, 'resolution'), {ceilingMs: ANSWER_HOLD_CEILING_MS});
      }
      // …THEN THE RECEIPT OF THE TABLE (Sponsored Projects): a payout that asked nobody, shown on the seat's own cards.
      if (alive() && tableReceiptsOwed()) {
        await runBeat(stage, 'receipt', opts.compact, (tl, r) => beatReceipt(tl, ctx, k, r), {ceilingMs: RECEIPT_HOLD_CEILING_MS});
      }
      break;
    case 'renewal':
      await runBeat(stage, '', opts.compact, (tl, r) => beatRenewal(tl, ctx, k, r), {ceilingMs: RENEWAL_HOLD_CEILING_MS});
      break;
    case 'results':
      await runBeat(stage, '', opts.compact, (tl, r) => beatResults(tl, ctx, k, r));
      // A CUT play reveals nothing: its continuation resolves after the cut (the reset may already have hidden them).
      if (alive()) {
        sittingMotion.resultsRevealed = true;
      }
      break;
    }
  } finally {
    if (alive()) {
      stagePlaying = '';
      sittingMotion.stage = '';
      hurry = false;
    }
    if (play === mine) {
      play = undefined;
    }
    mine.scope.end();
  }
  return endOf(mine);
}

function endOf(mine: StagePlay): SittingStageEnd {
  if (play === mine) {
    play = undefined;
  }
  // (Idempotent — a cut play's scope ended with its cut.)
  mine.scope.end();
  return mine.killed ? 'killed' : 'settled';
}

/**
 * «ДОЖАТЬ»: A during a beat drives the current run and every flight of the
 * stage to their resting pose — the touchdown callbacks fire, the holds fold,
 * the proxies leave on the next frame — and every beat still to come plays
 * at once. Never a skipped stage.
 */
export function finishSittingMotion(): void {
  hurry = true;
  // …and every flight born from here on (a chained phrase, a launch that waited a tick) goes straight to rest.
  setParliamentFlightsHurried(true);
  const current = run;
  if (current === undefined || current.finished) {
    return;
  }
  finishParliamentFlights();
  current.master.progress(1);
  // A flight launched by the master's last `call` (progress(1) fires it) is driven to rest too.
  finishParliamentFlights();
}

/**
 * Abort (unmount, a stage change mid-beat, the ceiling) — nothing stays posed, and NOTHING STAYS SUSPENDED (wait graph
 * R4): the cut play is marked, every gap it waits in ends now, and the killed run's hold is released — its scope ends,
 * and with it every wait of that run (`runBeat`'s storyboard and flights, its beat's own walks) — so the awaiting
 * `playSittingStage` returns `killed` and its caller's `finally` runs.
 */
export function killSittingMotion(): void {
  const current = run;
  run = undefined;
  const cut = play;
  play = undefined;
  if (cut !== undefined) {
    cut.killed = true;
  }
  // A play still on its way when cut (a play that ended clears `play` in its own `finally`, so `cut` is always one
  // cut mid-run). The ENACTMENT's page will not replay — the walk noted it played before it played it — so what it
  // would have told is told now (CI, `console-parliament-sitting`: «свернуть» on a two-core runner landed inside the
  // enactment, the reopened walk started past it, and the government read «Starting rule» for the rest of the sitting).
  if (cut?.stage === 'enact') {
    tellEnactmentAtRest('stage-cut');
    // …and its TAIL (TR62): the card it would have handed to the draw stage takes the ordinary road now.
    letRulingChangeParkGo();
  }
  // …and every gap it waits in ends NOW: they are its scope's own (`gap`), released with it.
  cut?.scope.end({how: 'cancelled', reason: 'the play was cut'});
  stagePlaying = '';
  hurry = false;
  sittingMotion.stage = '';
  sittingMotion.beat = '';
  sittingMotion.supportWave = '';
  sittingMotion.agendaSegment = undefined;
  sittingMotion.renewal = undefined;
  sittingMotion.colonyRow = '';
  setParliamentFlightsHurried(false);
  if (current === undefined) {
    return;
  }
  current.finished = true;
  current.master.kill();
  // (The hold's release ends the beat's scope: every wait the beat owns ends with it — the run's own, the career's walks,
  // the receipt's. Their continuations run after this call: only once the abort below has torn everything down.)
  current.hold?.release();
  for (const id of current.flights) {
    dropFlight(id);
  }
  for (const kill of current.kills) {
    kill();
  }
  if (current.releaseAgendaCard) {
    // An aborted enactment still owes the step's card — released honestly now.
    current.releaseAgendaCard = false;
    markAgendaBonusLanded();
  }
}

/** The director's whole reset (the section's unmount): the flights and the poses of the motion; the display holds stay (they outlive the section). */
export function resetSittingDirector(): void {
  killSittingMotion();
  sittingMotion.litSlot = '';
  sittingMotion.resultsRevealed = false;
}

/** The number of milliseconds a compact replay of `stages` takes at most (the resume budget read by the section). */
export function sittingCompactBudgetMs(stages: ReadonlyArray<SittingStage>): number {
  return stages.length * consoleMotionMs(900) * COMPACT;
}
