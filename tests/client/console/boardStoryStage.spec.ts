/*
 * A STORY OWED ON THE BOARD WAITS FOR ITS STAGE (FREEZE ZERO — issues #402 · #403, the owner's game of 2026-12-11).
 *
 * A trade on Venus raised the scale one step and drew cards; the player read them in the colonies' workspace for
 * thirty-one seconds. The board came back, the park let the marker go — and the rating's due, counted on the wall, fell
 * 0.9 s into the marker's own glide: «degraded after 32s — the release edge never came — watchable, marker moving», the
 * rating ticked on the rail with no token. #377 had taught the same law to ONE of the five tellers of the board.
 *
 * `boardStoryStage.ts` is the one wait of all five. The rows stand every teller on the same table:
 *  · the player's own screen is not the story's time — the stage given back after it is played;
 *  · a due that falls while the marker is on its way does not cut the telling;
 *  · a player who is ASKED something does not wait for it: the rail is what they choose by;
 *  · a player who LEFT for a screen of their own has skipped it (the owner, 2026-12-26): the rail reads the truth in a moment;
 *  · the cards they were shown and have not taken are their time as well: the scales go after the take, and so does what waits for the scales;
 *  · the player's time is bounded too: past two minutes the debt ages again, the rows tick, said as the player's time;
 *  · a board in view where the story never comes is still a defect, at the due.
 */
import {expect} from 'chai';
import {ref} from 'vue';
import {Phase} from '@/common/Phase';
import {GlobalParameter} from '@/common/GlobalParameter';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {ASKED_DUE_MS, PLAYERS_SCREEN_MAX_MS} from '@/client/console/boardStoryStage';
import {boardBeatParkState, registerBoardCoverReasons, registerBoardWatchableProbe, registerPlayerAskedProbe, resetBoardBeatPark} from '@/client/console/boardBeatPark';
import {enterWorkspace, resetWorkspaceStack} from '@/client/console/consoleWorkspaceStack';
import {resetScaleStepRating, scaleStepRatingState, seedScaleStepRatingHold} from '@/client/console/scaleStepReward/scaleStepRatingBeat';
import {resetScaleStepRewards, scaleStepRewardState, seedScaleStepRewardHolds} from '@/client/console/scaleStepReward/scaleStepRewardBeat';
import {armVenusBonusCell, resetVenusBonusCell, seedVenusBonusCellHold, venusBonusCellState} from '@/client/console/scaleStepReward/venusBonusCellBeat';
import {cellResourceState, resetCellResourceBeat, seedCellResourceHolds} from '@/client/console/cellResource/cellResourceBeat';
import {SCALE_STEP_STAGE_DUE_MS} from '@/client/console/scaleStepReward/scaleStepRewardModel';
import {noteScaleMarkerMoving, noteScaleMarkerSettled, resetScaleMarkerPoses} from '@/client/components/board/scaleMarkerArrival';
import {clearPanelRewardHold, heldStock, noteTransferTrail, registerPlayersScreenProbe, transferTrailTail} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {RATING_RAIL_KEY} from '@/client/console/resourceTransfer/resourceTransferModel';
import {resetPresentationLedger} from '@/client/console/presentationLedger';
import {drawnCardsState, markAllTaken, markRevealPresented, reconcileDrawnCards} from '@/client/components/drawnCards/drawnCardsState';
import {CardName} from '@/common/cards/CardName';
import {collectWaitNodes} from '@/client/console/waitGraph/waitGraph';
import {installMotionClock, MOTION_FRAME_MS, MotionClock} from '../testing/motionClock';

function view(opts: {rating?: number, venus?: number, steel?: number, mc?: number, asking?: boolean, rewards?: Array<unknown>, payouts?: Array<unknown>} = {}): PlayerViewModel {
  return {
    id: 'p-blue',
    thisPlayer: {color: 'blue', terraformRating: opts.rating ?? 20, megacredits: opts.mc ?? 20, steel: opts.steel ?? 0, titanium: 0, plants: 0, energy: 0, heat: 0, tableau: []},
    game: {
      phase: Phase.ACTION, temperature: -30, oxygenLevel: 0, oceans: 0, venusScaleLevel: opts.venus ?? 16,
      scaleStepRewards: opts.rewards ?? [], cellResourcePayouts: opts.payouts ?? [], cardReactions: [],
    },
    players: [],
    waitingFor: opts.asking === true ? {type: 'and', venusBonusPrompt: {kind: 'standard', baseCount: 1, step: {from: 16, to: 18}}} : undefined,
  } as unknown as PlayerViewModel;
}

/** The trail's mark of a row's beginning (the trail is the page's, shared by every spec of a run). */
const ROW = 'spec:board-story-stage';

/** One teller of the board: the response that owes its story, the row it holds, its phase. */
type Teller = {name: string, seed: () => void, held: () => number, phase: () => string, usesMarker: boolean};

const TELLERS: ReadonlyArray<Teller> = [
  {
    name: 'the scale step\'s rating', usesMarker: true,
    seed: () => seedScaleStepRatingHold(view(), view({rating: 21, venus: 18})),
    held: () => heldStock(RATING_RAIL_KEY), phase: () => scaleStepRatingState.phase,
  },
  {
    name: 'the scale step\'s reward', usesMarker: true,
    seed: () => seedScaleStepRewardHolds(view(), view({rewards: [{
      seq: 9100, by: 'blue', parameter: GlobalParameter.VENUS, before: 16, after: 18, steps: 1, source: 'Aphrodite', owner: 'blue',
      gain: {kind: 'stock', resource: 'megacredits', amount: 2},
    }]})),
    held: () => heldStock('megacredits'), phase: () => scaleStepRewardState.phase,
  },
  {
    name: 'the Venus bonus cell', usesMarker: true,
    seed: () => {
      armVenusBonusCell({units: {steel: 1}, step: {from: 16, to: 18}});
      seedVenusBonusCellHold(view({venus: 18, asking: true}), view({venus: 18, steel: 1}));
    },
    held: () => heldStock('steel'), phase: () => venusBonusCellState.phase,
  },
  {
    name: 'a cell\'s resource', usesMarker: false,
    seed: () => {
      seedCellResourceHolds(undefined, view());
      seedCellResourceHolds(view(), view({steel: 1, payouts: [{seq: 1, color: 'blue', resource: 'steel', amount: 1, spaceId: '05'}]}));
    },
    held: () => heldStock('steel'), phase: () => cellResourceState.phase,
  },
];

describe('boardStoryStage — a story owed on the board waits for its stage on its own time', function() {
  // Minutes of the motion clock, frame by frame: seconds of a laden machine's, and nothing here is timed by the wall.
  // eslint-disable-next-line no-invalid-this
  this.timeout(20_000);
  const watchable = ref(false);
  const covers = ref<Array<string>>([]);
  const asked = ref(false);
  const realNow = Date.now;
  const realWarn = console.warn;
  let clock: MotionClock;
  let warned: Array<string> = [];

  const rest = (): void => {
    resetScaleStepRating();
    resetScaleStepRewards();
    resetVenusBonusCell();
    resetCellResourceBeat();
    resetWorkspaceStack();
    resetBoardBeatPark();
    resetScaleMarkerPoses();
    resetPresentationLedger();
    clearPanelRewardHold();
    drawnCardsState.events.splice(0);
  };

  /** The story was let go by a clock: the ledger's line, or the wait's own. */
  const cutByAClock = (): Array<string> => warned.filter((line) => line.includes('degraded after') || line.includes('[wait-graph] ceiling'));

  /** The story let its row go because the player had gone elsewhere (`scaleStepStageAway`) — the trail says it. */
  const wentAway = (): Array<string> => {
    const trail = transferTrailTail(400).map((note) => note.ev);
    return trail.slice(trail.lastIndexOf(ROW) + 1).filter((ev) => ev === 'scale-step:away');
  };

  const boardBack = (): void => {
    resetWorkspaceStack();
    covers.value = [];
    watchable.value = true;
  };

  beforeEach(() => {
    clock = installMotionClock();
    const t0 = realNow();
    Date.now = () => t0 + clock.now();
    rest();
    watchable.value = false;
    covers.value = ['section', 'workspace'];
    registerBoardWatchableProbe(() => watchable.value);
    registerBoardCoverReasons(() => covers.value);
    asked.value = false;
    registerPlayerAskedProbe(() => asked.value);
    // (A shell of another spec may have left its own word on the player's screens.)
    registerPlayersScreenProbe(undefined);
    document.body.innerHTML = '<div id="main_board"><div data_space_id="05"></div></div>' +
      '<div class="scale-marker" data-scale-marker="venus"></div><div class="bonus-zone" data-arc-marker="venus-18"></div>';
    for (const el of document.querySelectorAll<HTMLElement>('[data_space_id], .scale-marker, .bonus-zone')) {
      el.getBoundingClientRect = () => ({left: 400, top: 200, width: 40, height: 40, right: 440, bottom: 240, x: 400, y: 200, toJSON: () => ({})}) as DOMRect;
    }
    noteScaleMarkerSettled('venus', 16);
    warned = [];
    noteTransferTrail(ROW);
    console.warn = (...args: Array<unknown>) => {
      warned.push(args.map(String).join(' '));
    };
    // THE MAKER: the trade's own workspace — it made the step, and it stands while the player reads what it drew.
    enterWorkspace('colonies');
  });

  afterEach(() => {
    rest();
    registerBoardWatchableProbe(undefined);
    registerBoardCoverReasons(undefined);
    registerPlayerAskedProbe(undefined);
    registerPlayersScreenProbe(undefined);
    document.body.innerHTML = '';
    console.warn = realWarn;
    clock.uninstall();
    Date.now = realNow;
  });

  /** A batch stands on the scene over the board in view, untaken, and the park keeps the scales for after the take. */
  const cardsOverTheBoard = (): number => {
    const id = 7701;
    reconcileDrawnCards([{id, cards: [{name: CardName.BIRDS}], segments: [{count: 1}]} as unknown as Parameters<typeof reconcileDrawnCards>[0][number]]);
    markRevealPresented(id);
    watchable.value = true;
    covers.value = [];
    boardBeatParkState.heldParams = {venusScaleLevel: 16};
    return id;
  };

  // (A cell's resource waits for no scale: the park's hold is not its stage.)
  for (const teller of TELLERS.filter((one) => one.usesMarker)) {
    it(`${teller.name}: cards they were shown lie over the board for forty-five seconds — the scales wait for the take, and the story for the scales`, async () => {
      resetWorkspaceStack();
      const batch = cardsOverTheBoard();
      teller.seed();
      await clock.advance(45_000);
      expect({phase: teller.phase(), held: teller.held() > 0, cut: cutByAClock()}, 'their reading is not the story\'s time').deep.eq({phase: 'waiting', held: true, cut: []});
      expect(collectWaitNodes(Date.now()).filter((n) => n.id.includes(':stage#')).flatMap((n) => n.targets.map((t) => t.kind)), 'the graph says whose time it is').deep.eq(['player']);

      markAllTaken(batch);
      boardBeatParkState.heldParams = undefined;
      noteScaleMarkerMoving('venus', 18);
      await clock.advance(1_200);
      noteScaleMarkerSettled('venus', 18);
      await clock.until(() => teller.phase() !== 'waiting', 'the story takes its stage', 3_000);
      await clock.until(() => teller.phase() === 'idle', 'the story ends', 8_000);
      expect({held: teller.held(), cut: cutByAClock()}, 'told after the take').deep.eq({held: 0, cut: []});
    });
  }

  for (const teller of TELLERS) {
    it(`${teller.name}: the player reads for forty-five seconds, the board comes back, the marker glides — told, never cut by a clock`, async () => {
      teller.seed();
      await clock.advance(MOTION_FRAME_MS);
      expect({phase: teller.phase(), held: teller.held() > 0}, 'premise: the story waits, its row held').deep.eq({phase: 'waiting', held: true});

      await clock.advance(45_000);
      expect({phase: teller.phase(), held: teller.held() > 0, cut: cutByAClock()}, 'the player\'s time is not the story\'s').deep.eq({phase: 'waiting', held: true, cut: []});
      expect(collectWaitNodes(Date.now()).filter((n) => n.id.includes(':stage#')).flatMap((n) => n.targets.map((t) => t.kind)), 'the graph says whose time it is').deep.eq(['player']);

      boardBack();
      if (teller.usesMarker) {
        noteScaleMarkerMoving('venus', 18);
        await clock.advance(1_200);
        noteScaleMarkerSettled('venus', 18);
      }
      // (A page with no rail has no row to land on: the flight is over in the frame it begins.)
      await clock.until(() => teller.phase() !== 'waiting', 'the story takes its stage', 3_000);
      await clock.until(() => teller.phase() === 'idle', 'the story ends', 8_000);
      expect({held: teller.held(), cut: cutByAClock(), away: wentAway()}, 'the row let go by its telling — no clock cut it, nobody walked off').deep.eq({held: 0, cut: [], away: []});
    });

    it(`${teller.name}: the player's time is bounded — past two minutes the debt ages, and its due lets the row go, said as theirs`, async () => {
      teller.seed();
      await clock.advance(PLAYERS_SCREEN_MAX_MS - 5_000);
      expect({phase: teller.phase(), cut: cutByAClock()}, 'still the player\'s time').deep.eq({phase: 'waiting', cut: []});
      await clock.advance(5_000 + SCALE_STEP_STAGE_DUE_MS + 2_000);
      expect({phase: teller.phase(), held: teller.held()}, 'the rail does not hold a number for an evening').deep.eq({phase: 'idle', held: 0});
      expect(warned.filter((line) => line.includes('[wait-graph] ceiling')), 'said once').to.have.length(1);
      expect(warned.find((line) => line.includes('[wait-graph] ceiling')), 'the player\'s time, and which limit ended it').to.match(/its due of \d+ ms.*planned: the player keeps the board covered/);
    });
  }

  for (const teller of TELLERS) {
    it(`${teller.name}: the player CHOOSES on that screen — the rail is what they choose by, and it reads the truth in a moment, an end by design`, async () => {
      teller.seed();
      await clock.advance(20_000);
      asked.value = true; // the settlement's discard, after the cards were read; a trade's vote
      await clock.advance(ASKED_DUE_MS - 500);
      expect({phase: teller.phase(), held: teller.held() > 0, cut: cutByAClock()}, 'a question answered at once costs the story nothing').deep.eq({phase: 'waiting', held: true, cut: []});
      await clock.advance(1_000);
      expect({phase: teller.phase(), held: teller.held()}, 'the rail reads the truth while they go on choosing').deep.eq({phase: 'idle', held: 0});
      expect(cutByAClock(), 'no bound was reached: nothing is said').deep.eq([]);
      const trail = transferTrailTail(400).map((note) => note.ev);
      expect(trail.slice(trail.lastIndexOf(ROW) + 1).filter((ev) => ev === 'board-story:let-go'), 'the trail keeps it').to.have.length(1);
    });
  }

  for (const teller of TELLERS) {
    it(`${teller.name}: the player OPENS A SCREEN OF THEIR OWN and stays there — skipped by their choice: the rail beside it reads the truth in a moment, in silence`, async () => {
      const own = ref<string | undefined>('hand browse');
      registerPlayersScreenProbe(() => own.value);
      teller.seed();
      await clock.advance(ASKED_DUE_MS - 500);
      expect({phase: teller.phase(), held: teller.held() > 0}, 'a glance costs the story nothing').deep.eq({phase: 'waiting', held: true});
      await clock.advance(1_000);
      expect({phase: teller.phase(), held: teller.held()}).deep.eq({phase: 'idle', held: 0});
      expect(warned.filter((line) => /ceiling|\[story\]/.test(line)), 'nothing is said').deep.eq([]);
    });
  }

  it('…and a glance is over in time: the screen closed, the story waits on as before', async () => {
    const own = ref<string | undefined>('hand browse');
    registerPlayersScreenProbe(() => own.value);
    TELLERS[0].seed();
    await clock.advance(ASKED_DUE_MS - 500);
    own.value = undefined;
    await clock.advance(5_000);
    expect({phase: TELLERS[0].phase(), held: TELLERS[0].held() > 0}).deep.eq({phase: 'waiting', held: true});
  });

  /* The Venus bonus asked by the very step whose rating waits: the board in view, the plate on the marker (#490 · #491). */
  it('the question stands over the MARKER itself, the board in view: the rail reads the truth in a moment — never thirty-two seconds and a defect\'s line', async () => {
    const plate = document.createElement('div');
    plate.className = 'con-ws';
    document.body.appendChild(plate);
    const doc = document as unknown as {elementsFromPoint?: (x: number, y: number) => Array<Element>};
    const before = doc.elementsFromPoint;
    doc.elementsFromPoint = () => [plate];
    try {
      boardBack();
      noteScaleMarkerSettled('venus', 18);
      TELLERS[0].seed();
      noteScaleMarkerSettled('venus', 18);
      await clock.advance(20_000);
      expect({phase: scaleStepRatingState.phase, held: heldStock(RATING_RAIL_KEY)}, 'nobody is asked: the token waits for a marker the player can see').deep.eq({phase: 'waiting', held: 1});
      asked.value = true;
      await clock.advance(ASKED_DUE_MS + 1_000);
      expect({phase: scaleStepRatingState.phase, held: heldStock(RATING_RAIL_KEY), cut: cutByAClock()}, 'the player chooses by a rail that is true').deep.eq({phase: 'idle', held: 0, cut: []});
    } finally {
      doc.elementsFromPoint = before;
    }
  });

  it('…and a question answered at once gives the story its time back: the board returns, the marker glides, the token flies', async () => {
    TELLERS[0].seed();
    asked.value = true;
    await clock.advance(ASKED_DUE_MS - 500);
    asked.value = false;
    await clock.advance(10_000);
    expect({phase: scaleStepRatingState.phase, held: heldStock(RATING_RAIL_KEY), cut: cutByAClock()}).deep.eq({phase: 'waiting', held: 1, cut: []});
    boardBack();
    noteScaleMarkerMoving('venus', 18);
    await clock.advance(1_200);
    noteScaleMarkerSettled('venus', 18);
    await clock.until(() => scaleStepRatingState.phase !== 'waiting', 'the token leaves the marker', 3_000);
    await clock.until(() => scaleStepRatingState.phase === 'idle', 'the flight ends', 8_000);
    expect({held: heldStock(RATING_RAIL_KEY), cut: cutByAClock()}).deep.eq({held: 0, cut: []});
  });

  it('a due that falls while the marker is on its way does not cut the telling — it lands, and the token flies', async () => {
    // (The board in view the whole time: the park holds the value under a scene of the game's, so the debt ages.)
    boardBack();
    TELLERS[0].seed();
    await clock.advance(SCALE_STEP_STAGE_DUE_MS - 600);
    expect(scaleStepRatingState.phase).eq('waiting');
    noteScaleMarkerMoving('venus', 18);
    await clock.advance(1_200);
    expect({phase: scaleStepRatingState.phase, cut: cutByAClock()}, 'the due fell inside the glide: the story is being told').deep.eq({phase: 'waiting', cut: []});
    noteScaleMarkerSettled('venus', 18);
    await clock.until(() => scaleStepRatingState.phase !== 'waiting', 'the token leaves the marker', 2_000);
    expect(cutByAClock()).deep.eq([]);
    await clock.until(() => scaleStepRatingState.phase === 'idle', 'the flight ends', 8_000);
  });

  /* The gate's brink (2027-01-02): a step to 0 °C asked its ocean, the camera was on its way home from the placement — and the due fell in that second. */
  it('a due that falls while the CAMERA gives the board back does not cut the story — the board comes, and the token flies', async () => {
    boardBack();
    watchable.value = false;
    covers.value = ['placement'];
    TELLERS[0].seed();
    await clock.advance(SCALE_STEP_STAGE_DUE_MS - 600);
    covers.value = ['planet-focus'];
    await clock.advance(1_200);
    expect({phase: scaleStepRatingState.phase, cut: cutByAClock()}).deep.eq({phase: 'waiting', cut: []});
    boardBack();
    noteScaleMarkerMoving('venus', 18);
    await clock.advance(600);
    noteScaleMarkerSettled('venus', 18);
    await clock.until(() => scaleStepRatingState.phase !== 'waiting', 'the token leaves the marker', 3_000);
    await clock.until(() => scaleStepRatingState.phase === 'idle', 'the flight ends', 8_000);
    expect({held: heldStock(RATING_RAIL_KEY), cut: cutByAClock()}).deep.eq({held: 0, cut: []});
  });

  it('…and a board in plain view where nothing comes is a defect at the due, as before', async () => {
    boardBack();
    TELLERS[0].seed();
    await clock.advance(SCALE_STEP_STAGE_DUE_MS + 1_500);
    expect({phase: scaleStepRatingState.phase, held: heldStock(RATING_RAIL_KEY)}).deep.eq({phase: 'idle', held: 0});
    const line = warned.find((l) => l.includes('[wait-graph] ceiling scale-step-rating:stage'));
    expect(line, 'said').to.include('its due of 32000 ms');
    expect(line, 'a defect — nobody\'s time to excuse').to.not.include('planned');
  });
});
