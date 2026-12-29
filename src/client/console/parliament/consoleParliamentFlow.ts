import {reactive, watch} from 'vue';
import {beginCeilingWait} from '@/client/console/waitGraph/ceilingWait';
import {consoleSessionScope, sessionState} from '@/client/console/session/consoleSession';
import {motionCeilingMs} from '@/client/components/motion/motionTokens';
import type {StagedReceipt} from '@/client/console/stagedPlay';
import type {ParliamentPromptBridge} from '@/client/console/parliament/consoleParliamentModel';
import {freezeParliamentFit} from '@/client/console/parliament/parliamentCardFit';
import type {GrantSeriesKey} from '@/client/console/parliament/grantSeries';
import {Color} from '@/common/Color';
import {DelegatePromptMeta, DelegateTargetProjection, SupportPromptMeta, BannerPromptMeta, VoteSupportProjection} from '@/common/models/PlayerInputModel';
import {ConsoleCommand} from '@/client/console/consoleCommandModel';
import {SITTING_SUBJECT_KEY} from '@/client/console/parliament/consoleSittingFlow';
import {ReduxParty} from '@/common/parliament/ParliamentTypes';
import {frameOwnedRecord} from '@/client/console/frameOwnedRecords';
import {disarmAccessToldOnStage} from './accessToldOnStage';

/*
 * THE PARLIAMENT WORKSPACE'S FLOW STATE (Turmoil Redux) — two records.
 *
 *  · `consoleParliamentUi` is the SHELL-FACING half: the live command contract
 *    the section publishes for the ONE command bar, and the standing of the
 *    zones the shell teleports into. Module state so it survives the section's
 *    own remounts; the section writes, the shell reads — the bar never guesses.
 *
 *  · `parliamentFlow` is the SECTION-INTERNAL half: the stage machine (zone ·
 *    stage · the stage a submit left) and the vote's transient presentation
 *    (its snapshot, the delegate in flight, the source the bench still paints)
 *    — shared by the root and its tier components, which read and write ONE
 *    record instead of threading the same six facts through props and emits.
 *    It is reset by the section on mount and on unmount, so its lifetime is
 *    the section's own: a re-opened Parliament always starts on its browse
 *    layer, exactly as a fresh component's `data()` did — and the SITTING
 *    re-derives its stage from the SERVER's step on every mount (there is no
 *    client memory of «already seen»: the political phase is game state, the
 *    section only reads it — docs/TURMOIL_REDUX_PARLIAMENT_ASSEMBLY.md §3).
 */
/**
 * The longest the wait below keeps a deal behind a leaving sitting. The leave is the section's own and bounded by the
 * shell's leave net (`PARLIAMENT_LEAVE_NET_MS` — it lowers the mirror), so in a healthy game this never runs out; it
 * is the bound of «the mirror was never lowered» — a ceiling over a motion (`motionCeilingMs`: never shortened by a
 * faster setting).
 */
const SURFACE_GONE_WAIT_MAX_MS = 6000;

/**
 * RESOLVES ONCE THE PARLIAMENT'S SURFACE HAS LEFT THE SCREEN — at once when it is not leaving. The leave's END signal,
 * never a duration of its own.
 *
 * A WAIT ON A REACTIVE CONDITION IS A NODE OF THE WAIT GRAPH (FREEZE ZERO, stage 3 — `waitGraphLaw.spec`): it was a bare
 * one-shot watcher, bounded only by another module's net. A mirror left raised (a leave that threw before its net was
 * armed, a shell that re-mounted the section mid-leave) parked the draft's first deal behind it for good, and no judge
 * could see the wait at all. Now it stands in the graph with a ceiling of its own: at the ceiling the deal goes — over
 * a surface that should have left — and the line names it.
 */
export function whenParliamentSurfaceGone(): Promise<void> {
  if (!consoleParliamentUi.surfaceLeaving) {
    return Promise.resolve();
  }
  const maxMs = motionCeilingMs(SURFACE_GONE_WAIT_MAX_MS);
  // What the leave stands on: where the sitting's close leads, and whether the section still stands as the hall.
  const standing = (): string => `the leave mirror still raised · closing into ${consoleParliamentUi.closeInto ?? 'the ordinary end'} · ` +
    `hall ${consoleParliamentUi.hall ? 'standing' : 'gone'} · stage ${consoleParliamentUi.stageStanding ? 'standing' : 'gone'}`;
  const wait = beginCeilingWait({
    id: 'parliament:surface-gone', owner: 'consoleParliamentFlow', what: 'the leave of the Parliament\'s surface', maxMs,
    detail: standing(),
  });
  return new Promise((resolve) => {
    const h: {stop?: () => void, disarm?: () => void, over?: boolean} = {};
    const end = (met: boolean): void => {
      if (h.over === true) {
        return;
      }
      h.over = true;
      h.stop?.();
      h.disarm?.();
      if (met) {
        wait.met();
      } else {
        wait.update(standing());
        wait.ceiling();
      }
      resolve();
    };
    h.stop = watch(() => consoleParliamentUi.surfaceLeaving, (leaving) => {
      if (!leaving) {
        end(true);
      }
    });
    // (A RELEASE: the session's end lets the waiter go as its ceiling would.)
    h.disarm = consoleSessionScope().guarantee(maxMs, 'the Parliament\'s surface leave: the wait\'s ceiling', () => end(false));
  });
}

export const consoleParliamentUi = reactive({
  commands: [] as Array<ConsoleCommand>,
  /** The VOTE STEP stands (its payment zone `[data-embed-slot="parliament-vote"]` is in the DOM — published post-flush by the section). */
  voteStanding: false,
  /**
   * The SITTING'S STAGE stands (its zone `[data-embed-slot="parliament-stage"]`
   * is in the DOM — published post-flush by the section): the enacted
   * resolution's payout pick and the take of the cards it drew teleport there.
   */
  stageStanding: false,
  /**
   * THE STAGE'S ZONE NODE IS IN THE DOM (v4). `stageStanding` is about the SITTING — true through the table
   * stages too, which is what the placement hold and the reward ledger mean by it. The teleport targets mean
   * something narrower and physical: `[data-embed-slot="parliament-stage"]` EXISTS. Since v4 the reading panel
   * that carries it mounts and unmounts with the stage, and a `<Teleport>` re-resolves its target only when the
   * string CHANGES — pointed at a node that has been destroyed, Vue patches into a detached parent and throws
   * «Cannot read properties of null (reading 'insertBefore')», after which the whole section stops re-rendering
   * (measured: the walk froze at the enactment with the take standing in a zombie panel). So the zone's own
   * host publishes this in `mounted` and RETRACTS it in `beforeUnmount`, unconditionally.
   */
  stageZone: false,
  /**
   * The SITTING'S REWARD STAGE HOLDS THE FIELD — its recipient zone is OPEN
   * (published post-flush by the section, one beat after the stage itself):
   * the hosted step's door. It waits for what the field waits for — the
   * reward beat that arrived in the same response as the ask (a payout's wave
   * plays FIRST, then the take deals; «surfaces go in turn»).
   */
  fieldStanding: false,
  /**
   * THE ANSWER STAGE'S ZONE STANDS (TR78 Arwind Inc. — «ОТВЕТ СТОЛА»): a card of the table asks where a walk's units go,
   * the stage with the asker on its hero has ENTERED, and `[data-embed-slot="parliament-answer"]` is in the DOM —
   * published by the stage itself (`ConsoleParliamentTableAnswer`), retracted with it. The shell teleports the pick /
   * the layout into it; before that the picker renders NOWHERE (the surfaces go in turn).
   */
  answerZone: false,
  /** The Agenda marker is gliding along the track — an Agenda card reward's cover waits for it to settle. */
  agendaSettling: false,
  /**
   * THE SECTION IS PLAYING ITS LEAVE (the shell's `parliamentLeaving`, mirrored): it is still on screen, dissolving.
   * A surface that ENTERED over it (the draft at «К драфту» — P89 · EA) starts its own physical story only once it
   * has gone (`whenParliamentSurfaceGone`) — the first packet comes off the HUD deck over a clear screen.
   */
  surfaceLeaving: false,
  /**
   * WHEN a hosted step that is a workspace FRAME last LEFT the Parliament (the colonies of the winner's free
   * colony — Colony Contest): a witness for diagnostics and probes. The work itself is the section's — it
   * reads the stack (`workspaceFrameHasNested`) and continues its walk; nothing waits on this stamp.
   */
  stepFrameLeftAt: 0,
  /**
   * THE DOOR TO THE BOARD IS OPEN (v2): the winner's tile is placed ONLY by the
   * player's own press on the sitting's reward stage («К полю»). Until then the
   * board placement the server raised is HELD (the shell's `placementHeld`
   * reads this): the hexes stay dark, the stack stays, the stage reads the
   * tile. The press opens the door; the placement's end (or the stage's
   * absence) closes it again.
   */
  boardDoorOpen: false,
  /**
   * THE DOOR STAYS SHUT WHILE THE SITTING IS AWAY FOR THE WORLD (PL-764): the sitting stepped aside for a board story
   * of the law's — ANOTHER SEAT'S tile landing in its place in the order — while this seat's own tile still waits
   * behind «К полю». `stageStanding` falls with the section's unmount, so without this the placement would be
   * admitted under the other seat's landing; set by the world beat at the yield, cleared by the section the moment its
   * stage stands again (or by the beat when the frame does not come back).
   */
  worldTripHoldsDoor: false,
  /**
   * THE PARLIAMENT STANDS AS THE HALL (Парламент v8, § 5 — the mock `b1`): a mounted, visible section — its own screen
   * or a step hosted in another workspace's zone (TR03's hand, TR15's composer, the Redux Venus's colonies), ONE vote
   * on every door. In the hall the vote mode NEVER carries the bills: they stay on the table where the player chose
   * them and the panel unfolds on the chamber's rect. Published by the section (false while it warms or is gone).
   */
  hall: false,
  /**
   * «К ДРАФТУ» WAS PRESSED (the owner, 2026-10-30): the sitting's close leads straight into the between-generations
   * workspace (`sittingCloseLeadsTo`). Armed by the section at the press, consumed by the shell on the sitting frame's
   * falling edge — the Parliament hands the screen to the draft LATERALLY (no board home, no plate, no second A);
   * disarmed by a refusal. Undefined = the ordinary end (the root closes, the draft's plate announces).
   */
  closeInto: undefined as 'draft' | 'research' | undefined,
});

export function resetConsoleParliamentUi(): void {
  consoleParliamentUi.commands = [];
  consoleParliamentUi.voteStanding = false;
  consoleParliamentUi.stageStanding = false;
  consoleParliamentUi.stageZone = false;
  consoleParliamentUi.fieldStanding = false;
  consoleParliamentUi.answerZone = false;
  consoleParliamentUi.agendaSettling = false;
  consoleParliamentUi.boardDoorOpen = false;
  consoleParliamentUi.worldTripHoldsDoor = false;
  consoleParliamentUi.closeInto = undefined;
}

// ── the session's memory of PLAYED stages ──────────────────────────────────

/**
 * WHICH STAGES OF WHICH SITTING have already played their beats IN THIS
 * SESSION. Presentation memory, never game truth (the position is always the
 * server's step; `docs/TURMOIL_REDUX_PARLIAMENT_ASSEMBLY.md` §3.1 names the
 * sitting's `seq` as exactly this key): the sitting's frame steps aside for
 * the winner's tile and comes back (`yieldsToBoard`), and a page turned back
 * and forth must not replay a card that already moved. A reload starts a
 * fresh session, so the compact replay (`resume`) still plays there.
 */
const playedStages = new Map<string, Set<string>>();

export function notePlayedSittingStage(sitting: string, stage: string): void {
  let set = playedStages.get(sitting);
  if (set === undefined) {
    set = new Set<string>();
    playedStages.clear();
    playedStages.set(sitting, set);
  }
  set.add(stage);
}

export function sittingStagePlayed(sitting: string, stage: string): boolean {
  return playedStages.get(sitting)?.has(stage) === true;
}

/** Has THIS session seen the sitting at all (any page played)? A reload has not — it lands in the final poses. */
export function sittingSessionKnown(sitting: string): boolean {
  return sitting !== '' && playedStages.has(sitting);
}

export function resetPlayedSittingStages(): void {
  playedStages.clear();
}

// ── the section-internal flow ──────────────────────────────────────────────

/**
 * The browse layer's focus zones («Зал» v7): the TABLE's bills (`voting`, one stop per bill — `slotIndex`) · the
 * RULING PARTY's medallion in the government (`ruler`) · the five OPPOSITION rows (`parties`, `partyIndex`) · the
 * ENGINE of the career (the chair with its quest, at the head of the track) · the TRACK itself (`agenda`, one stop).
 * `government` is retired (a restored save may still name it — it reads as the ruler).
 */
export type ParliamentZone = 'voting' | 'government' | 'ruler' | 'parties' | 'effects' | 'engine' | 'agenda';
/**
 * `vote` — the decision mode (a phase descent); `submitting` — sent;
 * `paying` — a paid vote's payment stands inside the mode; `landed` — the
 * answer arrived: the delegate settles on the card before the flow leaves.
 * `seat` — the chairman's mandatory pick; `quest` — the SHORT flow of a
 * completed chairman quest («ПРЕДСЕДАТЕЛЬСТВО»: the reading, the office, the
 * Agenda step — `consoleChairmanQuest`); `sitting` — the political phase's
 * ONE flow («ЗАСЕДАНИЕ»: verdict → enactment → reward → renewal → closing),
 * whose stage is the server's step (`consoleSittingFlow`); `walk` — a CARD's
 * walk of the Agenda track shown as the OUTCOME of its play («КАРЬЕРА», TR04:
 * the Parliament hosted in the hand's own zone, the marker step by step, then
 * the surface leaves — `agendaWalk`), past the commit and absorbing input;
 * `support` — the SUPPORT-AREA mode (TR12 Party Sanctions, «САНКЦИИ»): the
 * cursor walks the six party plaques, A commits the pick, and the SAME stage
 * plays the answer in place (`supportCommitted` — the cubes leave the area,
 * then the card's Agenda step), the pose never changing between the two;
 * `rally` — a CARD's rally of NEUTRAL delegates shown as the OUTCOME of its
 * play («ДЕЛЕГАТЫ», TR31 Nationalist Movement: the Parliament hosted in the
 * hand's zone, the cubes onto the ribbons and the plaques, the recount, the
 * coin, then the surface leaves — `neutralRally`), past the commit and
 * absorbing input exactly as `walk`;
 * `delegate` — the DELEGATE mode (TR72 Banned Delegate:redux, «ИЗГНАНИЕ»): the
 * cursor walks the FIGURES on the bills' ribbons and the plaques' support
 * places, A commits the pick, and the SAME stage plays the answer in place
 * (`delegateCommitted` — the figure is taken off its place and carried home:
 * a seat's reserve, the common supply).
 * `banner` — the BANNER mode (Septem Tribus:redux, «ЗНАМЯ»): the cursor walks the six party plaques (the support
 * mode's ring), the plaque under it wears the GHOST of the viewer's cube in its banner socket, A places the cube, and
 * the SAME stage plays the answer in place (`bannerCommitted` — the cube carried from the viewer's seat into the
 * socket, then the party's seal into «ВАШИ ЭФФЕКТЫ» when the cube opened an effect).
 */
export type ParliamentStage = 'browse' | 'vote' | 'seat' | 'quest' | 'submitting' | 'paying' | 'landed' | 'sitting' | 'walk' | 'support' | 'rally' | 'effects' | 'delegate' | 'banner' |
  /** THE ACCESS SCENE (2026-10-25): the vote landed the delegate that won a party's effect — the hall plays it. */
  'access';

/**
 * THE STAGE CHOOSES — a vote, a support area, a delegate, a banner, the seat's own delegate — and nothing is sent. A pick already committed plays its answer
 * on the same stage, and is no choice any more.
 */
export function parliamentChoosing(): boolean {
  const f = parliamentFlow;
  switch (f.stage) {
  case 'vote':
  case 'seat': return true;
  case 'support': return !f.supportCommitted;
  case 'delegate': return !f.delegateCommitted;
  case 'banner': return !f.bannerCommitted;
  default: return false;
  }
}

/** The choice is over and the chamber stays: back to its overview, nothing of the choice kept. */
export function foldParliamentChoice(): void {
  const f = parliamentFlow;
  f.stage = 'browse';
  f.voteEntering = false;
  f.voteSnapshot = undefined;
  f.supportSnapshot = undefined;
  f.delegateSnapshot = undefined;
  f.bannerSnapshot = undefined;
  freezeParliamentFit(false);
}

/** …WITH NOTHING ASKING FOR IT: what the server asks (`bridge`, the one reading: a live question, the turn's own vote, a staged door) holds no such choice. */
export function parliamentChoiceOutlived(bridge: ParliamentPromptBridge): boolean {
  if (!parliamentChoosing()) {
    return false;
  }
  switch (parliamentFlow.stage) {
  case 'vote': return bridge.vote === undefined && bridge.grant === undefined;
  case 'support': return bridge.supportPick === undefined;
  case 'delegate': return bridge.delegatePick === undefined;
  case 'banner': return bridge.bannerPick === undefined;
  default: return bridge.seat === undefined;
  }
}

/**
 * THE ACCESS SCENE's beat ('' — none): the bill's figures COUNT the threshold · the vote layer lets go of the hall ·
 * the party's seal TRAVELS from the delegate into «ВАШИ ЭФФЕКТЫ» · it LANDED (the tile, the head, the bench answer) and
 * is read · done (the flow leaves).
 */
export type AccessBeat = '' | 'count' | 'return' | 'flight' | 'landed' | 'done';

/** The DELEGATE mode's outcome beat ('' before A): the figure carried home · the read · over. */
export type DelegateBeat = '' | 'sent' | 'flight' | 'read' | 'done';

/** The BANNER mode's outcome beat ('' before A): the cube carried onto the banner · the seal into «ВАШИ ЭФФЕКТЫ» · the read · over. */
export type BannerBeat = '' | 'sent' | 'flight' | 'seal' | 'read' | 'done';

/** The SUPPORT-AREA mode's outcome beat ('' before A): the cubes leaving the area · the card's Agenda step · the read · over. */
export type SupportBeat = '' | 'sent' | 'discard' | 'walk' | 'read' | 'done';

/**
 * The vote's numbers at the SUBMIT — the mode reads these until the delegate
 * has landed (and the source the delegate leaves from). `count` is how many
 * cubes the press sends: one for the vote, a delegate GRANT's count (the Redux
 * Venus's two) — read at the landing, when the prompt that said so is gone.
 */
export type VoteSnapshot = {
  votes: number, mine: number, leader: Color | 'neutral' | undefined, winning: boolean, winner: string | undefined, source: 'lobby' | 'reserve', count: number,
  /**
   * WHICH DOOR sent it — remembered past the submit, when the prompt that said so is gone: `card` = a card's
   * own play placed the delegate (TR03's staged vote: the source line stays «из резерва · по карте» and the
   * confirm stays «Разыграть карту» through the landing). Absent = the vote / an effect's grant.
   */
  door?: 'card',
  /**
   * THE DECISION OF A SERIES this press answered (P70 Colonial Envoys — `votePrompt.series` + the giver), remembered
   * past the prompt: after the landing the mode returns to its selection IN PLACE when the next decision of the same
   * series stands (`grantContinuesSeries`), and the crumb keeps counting THIS one while its cube is on the way.
   */
  series?: GrantSeriesKey,
  /** A STAGED card door's receipt (what the commit charged for the card — M€ or the action's own cost chip) — read through the landing. */
  receipt?: StagedReceipt,
  /**
   * A STAGED ACTION's price paid OFF THE RAIL (T07 Martian Media Center — 3 M€): the action commit's rail half flies its
   * token into the printed cost icon and the cube lifts off the reserve only after the absorb (`flyStagedVotePrice`).
   * Absent for a card-resource price (the Parliament flies that token itself) and for a play's M€ (the payment's).
   */
  railPrice?: true,
  /**
   * THE PARTY'S SUPPORT this press also pays («then up to N neutral delegates to the chosen resolution's
   * party»): the server's row for the SELECTED card's party as it stood at the press. The block reads it
   * until every neutral cube has landed — the places fill on the touchdowns, never on the packet.
   */
  support?: VoteSupportProjection,
};

function freshFlow() {
  return {
    zone: 'voting' as ParliamentZone,
    stage: 'browse' as ParliamentStage,
    /** The stage the submit left — restored if the server refuses. */
    stageBeforeSubmit: 'browse' as ParliamentStage,
    /** The cursor inside the voting area: the vote mode's SELECTED card, the seat pick's candidate, the viewer's start. */
    slotIndex: 0,
    partyIndex: 0,
    /** The STOP under the cursor on the career edge (`agenda` zone, 1…12 — «Зал» v7: ◀ ▶ walk the stops). */
    agendaIndex: 1,
    /** The vote mode's entrance is playing — A is not a confirm yet. */
    voteEntering: false,
    /** The vote mode is folding back — its layer stays visible for the phrase. */
    voteLeaving: false,
    /**
     * WHOSE outcome the vote panel's big reading is about — the SUBJECT, moved
     * by the bumpers along the row of seats (undefined = the viewer's own).
     * It is a READING, never a decision: A always sends the VIEWER's delegate
     * to the SELECTED card, whatever the subject is. It survives ◀ ▶ (the
     * player compares what one seat gets on each of the three proposals) and
     * is reset by the mode's own boundaries — open, commit, close.
     */
    voteSubject: undefined as Color | undefined,
    /** The vote's numbers at the submit (undefined = not sent yet). */
    voteSnapshot: undefined as VoteSnapshot | undefined,
    /**
     * THE PARTY WHOSE EFFECT THIS VOTE IS EXPECTED TO WIN (armed at the submit off the viewer's own access: not held,
     * the press reaches the threshold). Every surface that would TELL the gain on its own (the bench's one-shot) waits
     * for the scene instead; cleared with the flow.
     */
    accessExpected: undefined as ReduxParty | undefined,
    /** THE ACCESS SCENE playing: the party it is about and its beat. */
    accessParty: undefined as ReduxParty | undefined,
    accessBeat: '' as AccessBeat,
    /** The bench keeps painting the source cube until its proxy stands over it. */
    sourceHold: undefined as 'lobby' | 'reserve' | undefined,
    /** …and the bench's WORDS (the lobby's note, the reserve's count) follow the cube only once it has visibly left its place. */
    sourceLeaving: undefined as 'lobby' | 'reserve' | undefined,
    /**
     * HOW MANY cubes the bench still paints / still counts for the viewer
     * (`sourceHold` / `sourceLeaving` are the PLACE; these are the number). A
     * vote sends one; a delegate GRANT (the Redux Venus) sends up to two, one
     * flight after another, and the reserve stack must keep every cube that
     * has not yet been lifted.
     */
    sourceHoldCount: 0,
    sourceLeavingCount: 0,
    /** The vote that just landed (its `seq`) — the cube the landing beat animates (the LAST of a grant's). */
    landedSeq: undefined as number | undefined,
    /** …and every cube landed by the current flow (a grant lands several; the ribbon marks each). */
    landedSeqs: [] as Array<number>,
    /**
     * THE LEAD TURNED TO THE VIEWER with this flow's LAST touchdown (P72 · CZ): the bill whose leader mark plays its
     * ONE-SHOT kant (never a halo, ends on its own); undefined when the lead stayed or went to somebody else.
     */
    leadTurned: undefined as string | undefined,
    /** The vote whose cube is IN FLIGHT (hidden on the ribbon until the handoff). */
    flightSeq: undefined as number | undefined,
    /** The cubes of the current flow that have NOT flown yet (hidden on the ribbon — they still stand on the bench). */
    pendingSeqs: [] as Array<number>,
    /**
     * THE NEUTRAL DELEGATES OF A GRANT'S SUPPORT, in the air (TR03): `held` cubes still stand in the common
     * supply (the bench paints and counts them until each LIFTS), `landed` have touched down on the party's
     * places in the vote panel (a place fills on contact). Both are zero outside that landing.
     */
    supportHeld: 0,
    supportLanded: 0,
    /** The flight could not be flown for want of a measurable place — CONFESSED on the section root (`data-parl-grant-degraded`), never silent. */
    grantDegraded: '',
    /**
     * THE PRICE OF A STAGED ACTION DOOR (PL-100 — TR15 / TR24 / TR34 / TR35: the card's own resource buys the
     * delegate): `flying` once its token has left the hero's capsule for the reserve stack, `departed` the frame it has
     * visibly left the capsule (the capsule's count drops NOW — the composer reads it), `landed` at its touchdown (the
     * cube lifts next). `none` outside such a landing — and for every door with no card-resource price (a play's M€
     * receipt, a live door): the capsule then drops on the cube's lift, as before.
     */
    priceStage: 'none' as 'none' | 'flying' | 'departed' | 'landed',
    /** How many price tokens have landed on the viewer's reserve stack this flow — the stack answers each (its landed flash). */
    reserveAnswers: 0,
    /** The chair just received its delegate (the seat pick's landing) — the government's chair mark flashes (cleared by the flash's own `animationend`). */
    chairPulse: false,
    /** The chairman QUEST block answers once (its reading beat) — the same one-shot grammar as the chair's. */
    questPulse: false,
    /**
     * THE SITTING'S LOCAL PAGE inside the server's step (v2: the verdict; then
     * the enactment → the reward → the results, turned by the director's
     * walk). Clamped by the step's page list, re-seated on every server step
     * change — presentation state, never a memory of the phase.
     */
    sittingPage: 0,
    /**
     * THE SITTING'S STAGE HAS TAKEN THE FIELD: a hosted step (the payout pick,
     * the take) stands in its zone, so the stage grows over the overview and
     * the enacted card is carried onto its hero slot — the tiers read it to
     * hand the card over (one DOM instance, teleported).
     */
    sittingField: false,
    /**
     * …AND THE STEP STANDING IN IT IS A WHOLE WORKSPACE (the colonies of the winner's free colony — Colony Contest):
     * a screen that size is never squeezed beside the carrier card (the owner, 2026-10-29: «колоний слишком
     * массивный workspace и его нельзя показывать сжатым с source картой слева»). The step takes the stage WHOLE, the
     * enacted card stays home in the government under the field, and L3 «Источник» opens the law over the step —
     * law 22's «a full-size step takes the whole stage», on the sitting's own zone.
     */
    sittingFullStep: false,
    /**
     * THE SUPPORT-AREA MODE (TR12): its stage name (the crumb's tail and the band's kicker — `SUPPORT_STEP_STAGES`
     * by what the pick does), the press is in and its answer plays on this very stage (`supportCommitted`), the
     * door is the server's LIVE prompt rather than a staged one (re-asked, a reload — B «Свернуть», the crumb
     * amber), the beat of the outcome, and the area the press chose with what stood in it at the press.
     */
    supportStage: '',
    supportCommitted: false,
    supportLive: false,
    supportBeat: '' as SupportBeat,
    supportSnapshot: undefined as {party: ReduxParty, current: number} | undefined,
    /** The pick's projection as the mode opened on it — LATCHED: a live door's prompt is gone with its answer. */
    supportMeta: undefined as SupportPromptMeta | undefined,
    /**
     * THE DELEGATE MODE (TR72): its stage name (`DELEGATE_STEP_STAGES`), the cursor (an index into the mode's ring —
     * `delegatePickModel.delegateRing`), the press is in and its answer plays on this very stage, the door is LIVE, the
     * outcome's beat, the figure the press chose (as the server projected it at the press) and the LATCHED projection.
     */
    delegateStage: '',
    delegateCursor: 0,
    delegateCommitted: false,
    delegateLive: false,
    delegateBeat: '' as DelegateBeat,
    delegateSnapshot: undefined as DelegateTargetProjection | undefined,
    delegateMeta: undefined as DelegatePromptMeta | undefined,
    /**
     * THE BANNER MODE (Septem Tribus:redux): its stage name (`BANNER_STEP_STAGES`), the press is in and its answer
     * plays on this very stage, the outcome's beat, the party the press chose, and the LATCHED projection (the live
     * prompt is gone with its answer).
     */
    bannerStage: '',
    bannerCommitted: false,
    bannerBeat: '' as BannerBeat,
    bannerSnapshot: undefined as {party: ReduxParty} | undefined,
    bannerMeta: undefined as BannerPromptMeta | undefined,
  };
}

export const parliamentFlow = reactive(freshFlow());

/** The seat / sitting stage's unfold / fold (the middle tier's stage zone). */
/**
 * СМЕНА ТЕЛА (v5 §3) — ONE duration for the whole grammar, both ways: the row is pushed shut downward
 * while the new body unfolds from under the band, and back. «Порядка четырёх десятых секунды в обе
 * стороны» — a swap that is faster in one direction reads as two different moves.
 */
export const BODY_SWAP_MS = 400;

export function resetParliamentFlow(): void {
  disarmAccessToldOnStage();
  Object.assign(parliamentFlow, freshFlow());
}

/*
 * WHICH SECTION HOLDS THE FLOW — the instance set up LAST (FREEZE ZERO, stage 4: the Parliament's frame moved
 * `verdict → configure` off its protocol in the nightly Monkey 46140902727 and in the Autopilot's game 628, 2026-11-28).
 * The record above is ONE module object every section instance reads, and the section's teardown brought it — with the
 * kind's frame records, the bar, the sitting's director — to rest. That was right while an instance was gone before its
 * successor was set up. It is not, under Vapor: a component's `onUnmounted` is a POST-RENDER effect, and a section that
 * leaves in the flush its successor is set up in (a leave overlapping a fresh mount) runs its teardown AFTER that
 * successor has opened its stage — the sitting standing at its results became a fresh overview («A Открыть
 * голосование» over the close the server asked), and A walked the frame from `verdict` to `configure`. So a section
 * TAKES the flow at its set-up, and its teardown touches what is shared only while it still holds it.
 */
let flowHolder = 0;
let flowHolderSeq = 0;

/** The section's set-up takes the flow; the number is its token. */
export function takeParliamentFlow(): number {
  flowHolderSeq++;
  flowHolder = flowHolderSeq;
  return flowHolder;
}

/** Does the instance of `token` still hold the flow — no section set up after it? */
export function parliamentFlowHeldBy(token: number): boolean {
  return flowHolder === token;
}

/**
 * The game screen leaves: no section holds anything. (The count starts again with it: every section of the game that
 * left was a child of its screen and is gone — no token of the last session is still held when the next one is taken.)
 */
function resetParliamentFlowHolder(): void {
  flowHolder = 0;
  flowHolderSeq = 0;
}
// After the stack (190) and the frame records' stamps (195): no frame, no stamp, then no holder.
sessionState('parliament-flow-holder', resetParliamentFlowHolder, 196);

/*
 * THE STAGE MACHINE IS ITS FRAME'S (FRAME IDENTITY — `frameOwnedRecords.ts`; FREEZE ZERO, issue #212). «Its lifetime is
 * the section's own» (the header) was true and not enough: the section outlives its frame for the length of its leave,
 * and a frame pushed inside that leave took the instance with the stage the old frame had left on it — a finished
 * rally's `rally`, a finished vote's `landed`, each of which reads «Ⓐ Выполняется» on the bar and swallows A and B. The
 * record is declared frame-owned: the section stamps the kind with the frame it took and lets go at its unmount, the
 * shell gives a frame of another epoch a FRESH section — and whatever stands here that no frame presents is at rest.
 */
frameOwnedRecord('parliament', 'parliament-stage', {
  standing: () => parliamentFlow.stage !== 'browse',
  rest: () => resetParliamentFlow(),
});

/**
 * THE GRANT'S CURSOR OUTLIVES A «СВЕРНУТЬ» (PL-023 · FG). A live delegate grant is mandatory, so B «Свернуть» parks the
 * whole hosting stack and the way back RE-MOUNTS the section — whose grant door used to place the cursor afresh (the
 * viewer's own card, else the first), so the resolution the player had walked to was lost. The cursor is remembered
 * HERE, per prompt (the server's `promptId`), by the resolution's INSTANCE (a slot index means nothing across a
 * refresh); the door reads it back while the same prompt stands and the card is still on offer. Module state: it
 * survives the unmount by construction; a different prompt simply never matches it.
 */
const grantCursorMemo: {promptId: number | undefined, instance: string | undefined} = {promptId: undefined, instance: undefined};

export function rememberGrantCursor(promptId: number | undefined, instance: string | undefined): void {
  if (promptId === undefined || instance === undefined) {
    return;
  }
  grantCursorMemo.promptId = promptId;
  grantCursorMemo.instance = instance;
}

/** The resolution the player last stood on for THIS prompt — undefined for any other prompt (or none remembered). */
export function rememberedGrantCursor(promptId: number | undefined): string | undefined {
  return promptId !== undefined && grantCursorMemo.promptId === promptId ? grantCursorMemo.instance : undefined;
}

/**
 * ARM THE VOTE MODE BEFORE THE FIRST RENDER — a DELEGATE GRANT (the Redux
 * Venus's «add 2 delegates to a resolution») hosted INSIDE another workspace:
 * the section mounts straight into its vote pose on the first paint (the
 * overview never shows), and the mode plays
 * its FRESH entrance from `mounted` (`voteEntering` stands until it has).
 * Pure state: the frame's crumb is the host's business (the door pushed the
 * frame with its stage already named), so nothing here touches the stack.
 */
export function armGrantVoteFlow(slotIndex: number): void {
  const f = parliamentFlow;
  f.zone = 'voting';
  f.slotIndex = Math.max(0, slotIndex);
  f.stage = 'vote';
  f.voteEntering = true;
  f.voteSnapshot = undefined;
  f.voteSubject = undefined;
  f.sourceHold = undefined;
  f.sourceLeaving = undefined;
  f.sourceHoldCount = 0;
  f.sourceLeavingCount = 0;
  f.supportHeld = 0;
  f.supportLanded = 0;
  f.grantDegraded = '';
  f.priceStage = 'none';
}

/**
 * ARM THE SUPPORT-AREA MODE BEFORE THE FIRST RENDER (TR12) — the section mounts
 * straight into its pose (the staged door hosted in the hand, a live door met
 * on a reload): the cursor stands on `cursor` (the ring's first area on offer —
 * a cursor, never a selection), the crumb names `stage` from the first render.
 * The ruler's tile is the `ruler` zone, the five of the row the `parties` zone
 * (the overview's own cursor, so the plaques' focus reads one record).
 */
export function armSupportPickFlow(cursor: {zone: 'parties' | 'ruler', partyIndex: number}, stage: string, live: boolean, meta: SupportPromptMeta): void {
  const f = parliamentFlow;
  f.supportMeta = meta;
  f.zone = cursor.zone;
  f.partyIndex = Math.max(0, cursor.partyIndex);
  f.stage = 'support';
  f.supportStage = stage;
  f.supportCommitted = false;
  f.supportLive = live;
  f.supportBeat = '';
  f.supportSnapshot = undefined;
}

/**
 * ARM THE DELEGATE MODE BEFORE THE FIRST RENDER (TR72) — the support mode's twin: the cursor on the ring's first
 * figure (a cursor, never a selection), the crumb naming `stage` from the first render.
 */
export function armDelegatePickFlow(cursor: number, stage: string, live: boolean, meta: DelegatePromptMeta): void {
  const f = parliamentFlow;
  f.delegateMeta = meta;
  f.delegateCursor = Math.max(0, cursor);
  f.stage = 'delegate';
  f.delegateStage = stage;
  f.delegateCommitted = false;
  f.delegateLive = live;
  f.delegateBeat = '';
  f.delegateSnapshot = undefined;
}

/**
 * ARM THE BANNER MODE BEFORE THE FIRST RENDER (Septem Tribus:redux) — the support mode's twin over the same ring: the
 * cursor on the first banner on offer (a cursor, never a selection), the crumb naming `stage` from the first render.
 */
export function armBannerPickFlow(cursor: {zone: 'parties' | 'ruler', partyIndex: number}, stage: string, meta: BannerPromptMeta): void {
  const f = parliamentFlow;
  f.bannerMeta = meta;
  f.zone = cursor.zone;
  f.partyIndex = Math.max(0, cursor.partyIndex);
  f.stage = 'banner';
  f.bannerStage = stage;
  f.bannerCommitted = false;
  f.bannerBeat = '';
  f.bannerSnapshot = undefined;
}

/** The BANNER mode stands (its pick, its press in flight, or its answer playing). */
export function parliamentBannerUp(): boolean {
  const f = parliamentFlow;
  return f.stage === 'banner' || (f.stage === 'submitting' && f.stageBeforeSubmit === 'banner');
}

/** The DELEGATE mode stands (its pick, its press in flight, or its answer playing). */
export function parliamentDelegateUp(): boolean {
  const f = parliamentFlow;
  return f.stage === 'delegate' || (f.stage === 'submitting' && f.stageBeforeSubmit === 'delegate');
}

/** The SUPPORT-AREA mode stands (its pick, its press in flight, or its answer playing). */
export function parliamentSupportUp(): boolean {
  const f = parliamentFlow;
  return f.stage === 'support' || (f.stage === 'submitting' && f.stageBeforeSubmit === 'support');
}

/** The chairman's delegate has landed on the seat mark: it flashes once (a CSS one-shot; the government clears the flag on `animationend`). */
export function pulseParliamentChair(): void {
  parliamentFlow.chairPulse = true;
}

/** The chair's flash has played out. */
export function settleParliamentChairPulse(): void {
  parliamentFlow.chairPulse = false;
}

/** The chairman quest's block answers once — «ЗАДАНИЕ», the first beat of the chairmanship flow. */
export function pulseParliamentQuest(): void {
  parliamentFlow.questPulse = true;
}

export function settleParliamentQuestPulse(): void {
  parliamentFlow.questPulse = false;
}

// ── the crumb ──────────────────────────────────────────────────────────────

/**
 * THE CHAIRMANSHIP FLOW'S crumb SUBJECT — one fixed word, the glossary's own
 * («председательство» is the OFFICE; «кресло» is the physical seat and is
 * never the name of a reward). Lives here with the rest of the crumb;
 * `consoleChairmanQuest.ts` re-exports it for its own surfaces.
 */
export const CHAIRMAN_QUEST_SUBJECT_KEY = 'Chairmanship';

/**
 * ONE fixed line, two names: «Парламент › Осмотр» on the overview,
 * «Парламент › Голосование» in the vote mode, «Парламент › Заседание» for the
 * political phase — the MODE is the subject, never a card (a crumb that re-set
 * itself on every ◀ ▶ read as arriving somewhere else; a card name of any
 * length would move the zone beside it). The seat pick is a stage of the
 * overview; the sitting's stages are the phase's own (its tail advances,
 * `SITTING` never leaves the line).
 */
export function parliamentCrumbSubject(questLive = false): string {
  switch (parliamentFlow.stage) {
  // The chairman's delegate pick is a STAGE of the chairmanship flow when that
  // flow raised it — the subject stays «ПРЕДСЕДАТЕЛЬСТВО» and only the tail
  // advances. Stand-alone (a reload into the pending pick) it is the overview's.
  case 'seat':
    return questLive ? CHAIRMAN_QUEST_SUBJECT_KEY : 'Parliament overview';
  // THE ACCESS SCENE ('access') is the vote's own outcome: the subject stays «ГОЛОСОВАНИЕ», the tail advances to
  // «ЭФФЕКТ ПАРТИИ».
  case 'vote':
  case 'paying':
  case 'landed':
  case 'access':
    return 'Voting';
  case 'submitting':
    return parliamentFlow.stageBeforeSubmit === 'vote' ? 'Voting' :
      parliamentFlow.stageBeforeSubmit === 'sitting' ? SITTING_SUBJECT_KEY :
        parliamentFlow.stageBeforeSubmit === 'quest' ? CHAIRMAN_QUEST_SUBJECT_KEY :
          parliamentFlow.stageBeforeSubmit === 'support' ? parliamentFlow.supportStage :
            parliamentFlow.stageBeforeSubmit === 'delegate' ? parliamentFlow.delegateStage :
              parliamentFlow.stageBeforeSubmit === 'banner' ? parliamentFlow.bannerStage : 'Parliament overview';
  case 'sitting': return SITTING_SUBJECT_KEY;
  case 'quest': return CHAIRMAN_QUEST_SUBJECT_KEY;
  // The SUPPORT-AREA mode is a mode like the vote: its own name is the subject («ПАРЛАМЕНТ › САНКЦИИ»), and hosted
  // it is handed UP as the host's tail («КАРТЫ В РУКЕ › ПАРТИЙНЫЕ САНКЦИИ › САНКЦИИ»).
  case 'support': return parliamentFlow.supportStage;
  // …and the DELEGATE mode the same way («КАРТЫ В РУКЕ › ИЗГНАНИЕ ДЕЛЕГАТА › ИЗГНАНИЕ»).
  case 'delegate': return parliamentFlow.delegateStage;
  // …and the BANNER mode («СТАРТ ПАРТИИ › SEPTEM TRIBUS › ЗНАМЯ» — the first action's step).
  case 'banner': return parliamentFlow.bannerStage;
  // THE INNER STEP «ВАШИ ЭФФЕКТЫ» (Парламент v8 § 6): a place of its own inside the Parliament («ПАРЛАМЕНТ › ВАШИ ЭФФЕКТЫ»).
  case 'effects': return 'Your effects';
  default: return 'Parliament overview';
  }
}

/**
 * The crumb's tail — the name of the place the player is in, never of a
 * beat: a submit is a transient beat, so the tail keeps the name of the
 * stage it left (the phase turns it amber) — relabelling it «Sending» for
 * the round-trip blinked the crumb three times. The sitting's tail is the
 * STAGE the sitting publishes (`sittingTail` — verdict, enactment, reward, a
 * hosted choice / take / placement, renewal, closing).
 */
export function parliamentCrumbStage(sittingTail: string, questTail = '', walkTail = ''): string {
  const stage = parliamentFlow.stage === 'submitting' ? parliamentFlow.stageBeforeSubmit : parliamentFlow.stage;
  switch (stage) {
  case 'paying': return 'Payment';
  case 'seat': return 'Seat';
  case 'sitting': return sittingTail;
  case 'quest': return questTail;
  // A card's walk: the track's own name is the stage («КАРЬЕРА»), the same key the tier's kicker prints.
  // …unless the same play took the CHAIR first (TR76): that beat is «КРЕСЛО» (`walkTail`), the walk's after it.
  case 'walk': return walkTail !== '' ? walkTail : AGENDA_WALK_STAGE_KEY;
  // A card's rally of neutral delegates (TR31): one word, «ДЕЛЕГАТЫ» — the same key the hosted frame is pushed with.
  case 'rally': return NEUTRAL_RALLY_STAGE_KEY;
  case 'access': return 'Party effect';
  default: return '';
  }
}

/** The crumb tail of a card's walk of the Agenda track — the track's own name (the tier's kicker, the band's). */
export const AGENDA_WALK_STAGE_KEY = 'Agenda track';
/**
 * The crumb tail of the CHAIR a card took before its walk (TR76 Vote Of No Confidence:redux) — «КРЕСЛО», the glossary's
 * word for the office's step (§4), the same key the seat pick prints.
 */
export const WALK_SEAT_STAGE_KEY = 'Seat';
/** The crumb tail of a card's rally of neutral delegates (TR31) — one word; the band's kicker is «Neutral delegates». */
export const NEUTRAL_RALLY_STAGE_KEY = 'Delegates';

export function parliamentCrumbCommitted(questLive = false): boolean {
  const stage = parliamentFlow.stage;
  return stage === 'submitting' || stage === 'landed' || stage === 'access' || stage === 'paying' || stage === 'sitting' || stage === 'quest' || stage === 'walk' || stage === 'rally' ||
    (stage === 'seat' && questLive) ||
    // The support-area mode: cyan while its pick is open, amber once A is pressed — or while it serves a LIVE door,
    // which the player must answer (the commit of the flow that raised it is behind them).
    (stage === 'support' && (parliamentFlow.supportCommitted || parliamentFlow.supportLive)) ||
    (stage === 'delegate' && (parliamentFlow.delegateCommitted || parliamentFlow.delegateLive)) ||
    // The banner mode serves a LIVE, mandatory prompt (the first action's confirm is behind the player): amber from the start.
    stage === 'banner';
}

/** The stage's CONTENT identity — a submit keeps the stage it left on screen (busy). */
export function parliamentStageKind(): ParliamentStage {
  return parliamentFlow.stage === 'submitting' ? parliamentFlow.stageBeforeSubmit : parliamentFlow.stage;
}

/**
 * THE SUBJECT every vote surface reads for — the ONE answer, so the panel, the
 * command bar and the fullscreen inspector can never disagree about whose
 * number is on screen. Outside the vote mode there is no subject but the
 * viewer: a subject left standing would follow the player into the overview.
 */
export function parliamentVoteSubject(viewer: Color | undefined): Color | undefined {
  return parliamentVoteUp() ? (parliamentFlow.voteSubject ?? viewer) : viewer;
}

/** The subject is another seat — what makes the reading speak in the third person and drop the «mine» register. */
export function parliamentSubjectIsRival(viewer: Color | undefined): boolean {
  const subject = parliamentVoteSubject(viewer);
  return subject !== undefined && subject !== viewer;
}

/** The vote mode stands over the overview. */
export function parliamentVoteUp(): boolean {
  const f = parliamentFlow;
  return f.stage === 'vote' || f.stage === 'paying' || f.stage === 'landed' || (f.stage === 'submitting' && f.stageBeforeSubmit === 'vote');
}

/** The vote mode SELECTS a bill — on the table itself (the hall, v8). */
export function parliamentVoteSelecting(): boolean {
  return parliamentVoteUp();
}

/** The seat / sitting stage stands in the middle tier. */
export function parliamentStageUp(): boolean {
  const kind = parliamentStageKind();
  return kind === 'seat' || kind === 'sitting';
}

/**
 * A READING THE PLAYER OPENED stands on the stage — their own effects («ВАШИ ЭФФЕКТЫ», a dossier among them). The phase's
 * start does not fold it: the sitting takes the stage the moment the section comes back to its browse layer
 * (`ConsoleParliamentSection` — «WHENEVER THE SECTION COMES BACK TO ITS BROWSE LAYER UNDER A SITTING THAT STANDS»), and
 * the time until then is the PLAYER's (#275 — the autopilot's browser game 192014 read its effects through the rise).
 */
export function parliamentReadingHoldsStage(): boolean {
  return parliamentStageKind() === 'effects';
}

/** The SITTING stands (its stage, or its gate answer in flight). */
export function parliamentSittingUp(): boolean {
  return parliamentStageKind() === 'sitting';
}

/**
 * THE VOTE IS IN THE AIR: from the submit to the cube's touchdown every
 * consequence the server already answered (the tally, the leader, the
 * winner badge on every card) keeps reading the pre-vote state — the
 * counters tick when the cube lands, not when the packet does.
 */
export function parliamentVoteInFlight(): boolean {
  const f = parliamentFlow;
  return f.voteSnapshot !== undefined &&
    (f.stage === 'submitting' || f.stage === 'paying' || (f.stage === 'landed' && f.landedSeq === undefined));
}

/** A grant's NEUTRAL delegates are still on their way to the party's support places (the landing is not read yet). */
export function parliamentSupportInFlight(): boolean {
  const f = parliamentFlow;
  const support = f.voteSnapshot?.support;
  return f.stage === 'landed' && support !== undefined && f.supportLanded < support.gained;
}

// ── the section's root element ─────────────────────────────────────────────

/** The section's own element — every measurement and every motion phrase is scoped to it; registered on mount, cleared on unmount. */
let rootEl: HTMLElement | undefined;

export function setParliamentRootEl(el: HTMLElement | undefined): void {
  rootEl = el;
}

export function parliamentRootEl(): HTMLElement | undefined {
  return rootEl;
}
