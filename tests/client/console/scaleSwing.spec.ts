/*
 * «ОБРАТНЫЙ ХОД» (Turmoil Redux TR47 Ecological Experiment) — the director of
 * a PARAMETER SWING's scene, and the two shared pieces it stands on:
 *
 *  1. SEED — a fresh server record presents the scene's START on the board
 *     and the status strip (`boardBeatParkState.swingParams`) in the apply
 *     block; the raise's rating the scene flies itself is held on the panel
 *     (the mover's own view only, checked against the views); an echo frame
 *     claims nothing twice; a reset lets everything go.
 *  2. STAGE — the scene waits for a board the player can see and plays only
 *     once the park is done with its scales; the first raise moves the
 *     presented value on the scene's own clock.
 *  3. THE DISPLAY MERGE — the park's held values stand OVER the swing's (a
 *     raise the park still holds is the drain's story).
 *  4. PL-330 — the scale-step rating beat subtracts what THIS response's other
 *     owners hold (an ocean's TR) instead of falling silent; an older hold
 *     still stands as «never held twice».
 */
import {expect} from 'chai';
import {gsap} from 'gsap';
import {Phase} from '@/common/Phase';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {ParameterSwingModel} from '@/common/models/ParameterSwingModel';
import {
  resetScaleSwing, SCALE_SWING_KEY, scaleSwingBusy, scaleSwingState, seedParameterSwings,
} from '@/client/console/scaleSwing/scaleSwingDirector';
import {SWING_ARRIVAL_MAX_MS, SWING_HUD_FLIP_MS, SWING_LEG_GAP_MS, SWING_LIMIT_READ_MS} from '@/client/console/scaleSwing/scaleSwingModel';
import {
  boardBeatDisplayHeld, boardBeatDisplayParams, boardBeatParkState, registerBoardWatchableProbe, resetBoardBeatPark, setBoardSwingDisplay,
} from '@/client/console/boardBeatPark';
import {resetScaleStepRating, scaleStepRatingPlan, scaleStepRatingState, seedScaleStepRatingHold} from '@/client/console/scaleStepReward/scaleStepRatingBeat';
import {resetScaleMarkerPoses} from '@/client/components/board/scaleMarkerArrival';
import {beginPanelRewardHold, clearPanelRewardHold, heldStock} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {RATING_RAIL_KEY} from '@/client/console/resourceTransfer/resourceTransferModel';
import {presentationLedgerSnapshot, resetPresentationLedger} from '@/client/console/presentationLedger';
import {collectWaitNodes} from '@/client/console/waitGraph/waitGraph';
import {ceilingStats} from '@/client/console/waitGraph/ceilingWait';
import {motionCeilingMs, motionMs} from '@/client/components/motion/motionTokens';

type Seat = {terraformRating?: number, megacredits?: number, color?: string};
type Planet = {temperature?: number, oxygenLevel?: number, oceans?: number, parameterSwings?: Array<ParameterSwingModel>};

function view(seat: Seat, planet: Planet): PlayerViewModel {
  return {
    id: 'p-' + (seat.color ?? 'blue'),
    thisPlayer: {color: 'blue', terraformRating: 20, megacredits: 20, ...seat},
    game: {phase: Phase.ACTION, temperature: -12, oxygenLevel: 4, oceans: 3, venusScaleLevel: 0, scaleBonusClaims: {}, ...planet},
  } as unknown as PlayerViewModel;
}

/** The raise and the fall in ONE response (the oceans at their maximum — no removal is asked). */
const ONE_RESPONSE = {
  seq: 501, source: {card: 'Ecological Experiment'}, player: 'blue', rating: 22,
  up: [
    {parameter: 'temperature', before: -12, after: -10, tr: 1, claimed: []},
    {parameter: 'oxygen', before: 4, after: 5, tr: 1, claimed: []},
  ],
  down: [
    {parameter: 'oceans', atMax: true, at: 9},
    {parameter: 'temperature', before: -10, after: -12},
    {parameter: 'oxygen', before: 5, after: 4},
  ],
} as unknown as ParameterSwingModel;

/** The fall of a swing whose raise the PLAY already showed (the removal answered). */
const AFTER_REMOVAL = {
  seq: 502, source: {card: 'Ecological Experiment'}, player: 'blue', rating: 23,
  up: [
    {parameter: 'temperature', before: -12, after: -10, tr: 1, claimed: []},
    {parameter: 'oxygen', before: 4, after: 5, tr: 1, claimed: []},
    {parameter: 'oceans', before: 3, after: 4, tr: 1, claimed: []},
  ],
  down: [
    {parameter: 'oceans', before: 4, after: 3},
    {parameter: 'temperature', before: -10, after: -12},
    {parameter: 'oxygen', before: 5, after: 4},
  ],
  removed: {space: '07', tile: 1},
} as unknown as ParameterSwingModel;

async function flush(n = 4): Promise<void> {
  for (let i = 0; i < n; i++) {
    await Promise.resolve();
  }
}

/** The waits of the scene standing now under one name (`scale-swing:stage` …) — each by what it stands on. */
function standing(id: string): Array<string> {
  return collectWaitNodes(Date.now()).filter((node) => node.id.startsWith(`ceiling:${id}#`)).map((node) => node.detail ?? node.id);
}

/** The story the ledger owes for the scene (its diagnose names the record), or undefined. */
function owedSwing(): string | undefined {
  return presentationLedgerSnapshot().stories.find((story) => story.id === SCALE_SWING_KEY)?.why;
}

/** GSAP's clock moves on by `ms` (the clock the scene's beats and nets ride) — the global timeline stands paused. */
async function motionAhead(ms: number): Promise<void> {
  gsap.globalTimeline.time(gsap.globalTimeline.time() + (ms + 1) / 1000);
  await flush(30);
}

/** The swing of ONE_RESPONSE seeded for the viewer (the mover). */
function seedOneResponse(): void {
  seedParameterSwings(
    view({}, {temperature: -12, oxygenLevel: 4, oceans: 9, parameterSwings: []}),
    view({terraformRating: 22}, {temperature: -12, oxygenLevel: 4, oceans: 9, parameterSwings: [ONE_RESPONSE]}));
}

describe('scaleSwingDirector — «ОБРАТНЫЙ ХОД»', () => {
  let watchable = false;

  beforeEach(() => {
    resetScaleSwing();
    resetScaleStepRating();
    resetBoardBeatPark();
    resetScaleMarkerPoses();
    resetPresentationLedger();
    clearPanelRewardHold();
    watchable = false;
    registerBoardWatchableProbe(() => watchable);
    document.body.innerHTML = '';
  });

  afterEach(() => {
    resetScaleSwing();
    resetScaleStepRating();
    resetBoardBeatPark();
    resetScaleMarkerPoses();
    resetPresentationLedger();
    clearPanelRewardHold();
    registerBoardWatchableProbe(undefined);
    document.body.innerHTML = '';
  });

  it('ONE RESPONSE: the start is presented from the seed, the raise\'s two ratings are held, an echo claims nothing, a reset lets go', () => {
    const before = view({}, {temperature: -12, oxygenLevel: 4, oceans: 9, parameterSwings: []});
    const after = view({terraformRating: 22}, {temperature: -12, oxygenLevel: 4, oceans: 9, parameterSwings: [ONE_RESPONSE]});
    seedParameterSwings(before, after);
    expect(boardBeatParkState.swingParams, 'what was seen, until each leg\'s turn').deep.eq({temperature: -12, oxygenLevel: 4});
    expect(heldStock(RATING_RAIL_KEY), 'the two raises\' rating — the scene flies it').eq(2);
    expect(scaleSwingBusy()).is.true;
    expect(scaleSwingState.phase, 'the board is covered — it waits').eq('waiting');
    seedParameterSwings(before, after);
    expect(heldStock(RATING_RAIL_KEY), 'an echo frame claims nothing twice').eq(2);
    resetScaleSwing();
    expect(boardBeatParkState.swingParams).is.undefined;
    expect(heldStock(RATING_RAIL_KEY), 'a reset releases the rating — the cell ticks').eq(0);
    expect(scaleSwingBusy()).is.false;
  });

  it('a raise\'s rating the views did not keep is not held — the cell ticks, and the story book\'s door SAYS it in every build', () => {
    const said: Array<string> = [];
    const warn = console.warn;
    console.warn = (...args: Array<unknown>) => {
      said.push(args.map(String).join(' '));
    };
    try {
      // The record's two raises — and the viewer's rating did not move in the views.
      seedParameterSwings(
        view({}, {temperature: -12, oxygenLevel: 4, oceans: 9, parameterSwings: []}),
        view({}, {temperature: -12, oxygenLevel: 4, oceans: 9, parameterSwings: [ONE_RESPONSE]}));
    } finally {
      console.warn = warn;
    }
    expect(heldStock(RATING_RAIL_KEY), 'nothing is held for it').eq(0);
    expect(scaleSwingState.degraded).is.true;
    // (FREEZE ZERO, stage 8, slice 1b — it was a line behind a build flag, compiled out of every measured build.)
    expect(said.filter((line) => line.startsWith('[story] untold token:swing-rating — mismatch, shown ticked')), 'the door said it once').to.have.length(1);
  });

  it('a RIVAL watches the same scene and holds no rating of the mover\'s; a first view (a reload) seeds nothing', () => {
    const rival = (planet: Planet) => ({...view({color: 'red'}, planet), thisPlayer: {color: 'red', terraformRating: 20, megacredits: 20}} as unknown as PlayerViewModel);
    seedParameterSwings(rival({oceans: 9, parameterSwings: []}), rival({oceans: 9, parameterSwings: [ONE_RESPONSE]}));
    expect(boardBeatParkState.swingParams).deep.eq({temperature: -12, oxygenLevel: 4});
    expect(heldStock(RATING_RAIL_KEY)).eq(0);
    resetScaleSwing();
    seedParameterSwings(undefined, view({}, {oceans: 9, parameterSwings: [ONE_RESPONSE]}));
    expect(scaleSwingBusy(), 'nothing replays').is.false;
  });

  it('AFTER THE REMOVAL: the fall alone — the display stands on the peak, no rating is held (the play showed the raise)', () => {
    seedParameterSwings(
      view({terraformRating: 23}, {temperature: -10, oxygenLevel: 5, oceans: 4, parameterSwings: []}),
      view({terraformRating: 23}, {temperature: -12, oxygenLevel: 4, oceans: 3, parameterSwings: [AFTER_REMOVAL]}));
    expect(boardBeatParkState.swingParams).deep.eq({oceans: 4, temperature: -10, oxygenLevel: 5});
    expect(heldStock(RATING_RAIL_KEY)).eq(0);
  });

  it('THE STAGE: waits for the board and for the park to let its scales go; then the first raise moves the presented value', async () => {
    boardBeatParkState.heldParams = {temperature: -12, oxygenLevel: 4, oceans: 9, venusScaleLevel: 0};
    seedParameterSwings(
      view({}, {oceans: 9, parameterSwings: []}),
      view({terraformRating: 22}, {oceans: 9, parameterSwings: [ONE_RESPONSE]}));
    watchable = true;
    scaleSwingState.nudge++;
    await flush();
    expect(scaleSwingState.phase, 'the park still holds these scales').eq('waiting');
    boardBeatParkState.heldParams = undefined;
    scaleSwingState.nudge++;
    await flush();
    expect(scaleSwingState.phase).eq('playing');
    expect(scaleSwingState.leg).eq('up:temperature');
    expect(boardBeatParkState.swingParams?.temperature, 'the raise is presented — the marker glides').eq(-10);
    expect(boardBeatParkState.swingParams?.oxygenLevel, 'the next raise waits its turn').eq(4);
  });

  /*
   * THE ABORT ENDS EVERY WAIT OF THE RUN IT ENDED (FREEZE ZERO, stage 3 — every wait bounded and owned). The abort is the
   * reset (the layer's unmount, the game screen leaving) or the ceiling's end (both holds' `expire`). It bumped a PLAIN
   * epoch and settled the stage's debt — so a run standing in a wait whose watcher reads that epoch heard nothing: with
   * the board covered (the very reason it waits for its stage) nothing it reads moves, and the node stood beside a
   * scene that was over. And the play loops looked at the epoch after a leg's arrival, never after the GAP beat between
   * two legs: a run aborted in that gap walked into the next leg and PRESENTED its value on the board after the reset
   * had let the display go — a story value standing as the truth (invariant 16), module state the next game reads.
   */
  it('a scene aborted while it waits for a covered board ends its stage wait — no node stands, no story is owed', async () => {
    seedOneResponse();
    await flush(30);
    expect(scaleSwingState.phase, 'premise: the board is covered — the scene waits for its stage').eq('waiting');
    expect(standing('scale-swing:stage').map((detail) => detail.split(' · ')[0]), 'premise: the stage wait of swing 501 stands').deep.eq(['swing 501']);
    expect(owedSwing(), 'premise: the ledger owes its story').to.include('"seq":501');

    resetScaleSwing();
    await flush(30);

    expect(standing('scale-swing:stage'), 'the stage wait of a scene that is over stands no more').deep.eq([]);
    expect(owedSwing(), 'no story owed for it').is.undefined;
  });

  it('a scene aborted while it waits re-seeded in the same task: the NEW scene keeps its stage wait and its owed story', async () => {
    seedOneResponse();
    await flush(30);
    expect(standing('scale-swing:stage').map((detail) => detail.split(' · ')[0]), 'premise: swing 501 waits for its stage').deep.eq(['swing 501']);

    resetScaleSwing();
    seedParameterSwings(
      view({}, {temperature: -12, oxygenLevel: 4, oceans: 9, parameterSwings: []}),
      view({terraformRating: 22}, {temperature: -12, oxygenLevel: 4, oceans: 9, parameterSwings: [{...ONE_RESPONSE, seq: 503} as ParameterSwingModel]}));
    expect(scaleSwingState.seq, 'premise: the new record\'s run started at once').eq(503);
    await flush(30);

    expect(standing('scale-swing:stage').map((detail) => detail.split(' · ')[0]), 'the new scene\'s stage wait alone — the aborted one\'s is gone').deep.eq(['swing 503']);
    expect(owedSwing(), 'the story owed is the new scene\'s — the aborted wait settled only its own').to.include('"seq":503');
  });

  it('a scene aborted in the gap between two raises presents nothing after the abort — the board reads the truth', async () => {
    gsap.globalTimeline.pause();
    try {
      watchable = true;
      seedOneResponse();
      await flush(30);
      expect({phase: scaleSwingState.phase, leg: scaleSwingState.leg}, 'premise: the scene plays its first raise').deep.eq({phase: 'playing', leg: 'up:temperature'});
      await motionAhead(motionMs(SWING_HUD_FLIP_MS)); // the temperature's flip (no marker on this page)
      expect({played: scaleSwingState.played, leg: scaleSwingState.leg}, 'premise: the run stands in the gap after the first raise')
        .deep.eq({played: ['up:temperature'], leg: ''});

      resetScaleSwing();
      expect(boardBeatParkState.swingParams, 'premise: the abort let the display go').is.undefined;
      await motionAhead(motionMs(SWING_LEG_GAP_MS));

      expect(boardBeatParkState.swingParams, 'nothing presented after the abort — the next raise is not played').is.undefined;
      expect(scaleSwingState.leg, 'no leg on stage').eq('');
    } finally {
      gsap.globalTimeline.resume();
    }
  });

  it('a scene aborted in the gap between two falls names no tag and presents nothing after the abort', async () => {
    gsap.globalTimeline.pause();
    try {
      watchable = true;
      seedOneResponse();
      await flush(30);
      expect(scaleSwingState.leg, 'premise: the scene plays its first raise').eq('up:temperature');
      await motionAhead(motionMs(SWING_HUD_FLIP_MS)); // the temperature's flip
      await motionAhead(motionMs(SWING_LEG_GAP_MS));
      await motionAhead(motionMs(SWING_HUD_FLIP_MS)); // the oxygen's flip
      await motionAhead(motionMs(SWING_LEG_GAP_MS));
      await motionAhead(motionMs(SWING_LIMIT_READ_MS)); // the oceans named at their maximum
      expect({played: scaleSwingState.played, leg: scaleSwingState.leg}, 'premise: the run stands in the gap after the first fall')
        .deep.eq({played: ['up:temperature', 'up:oxygen', 'max:oceans'], leg: ''});

      resetScaleSwing();
      expect({display: boardBeatParkState.swingParams, degraded: scaleSwingState.degraded}, 'premise: the abort let everything go')
        .deep.eq({display: undefined, degraded: false});
      await motionAhead(motionMs(SWING_LEG_GAP_MS));

      expect(boardBeatParkState.swingParams, 'nothing presented after the abort — the next fall is not played').is.undefined;
      expect({leg: scaleSwingState.leg, degraded: scaleSwingState.degraded}, 'no leg on stage, no tag looked for').deep.eq({leg: '', degraded: false});
    } finally {
      gsap.globalTimeline.resume();
    }
  });

  it('a scene aborted while a raise\'s marker glides ends that arrival wait at once — no node, no ceiling line later', async () => {
    gsap.globalTimeline.pause();
    try {
      document.body.innerHTML = '<div class="scale-marker" data-scale-marker="temperature"></div>';
      watchable = true;
      seedOneResponse();
      await flush(30);
      expect(scaleSwingState.leg, 'premise: the scene plays its first raise').eq('up:temperature');
      expect(standing('scale-swing:arrival').map((detail) => detail.split(' · ')[0]), 'premise: it waits for the marker to rest on -10').deep.eq(['temperature marker to -10']);
      const hits = ceilingStats.hits;

      resetScaleSwing();
      await flush(30);
      expect(standing('scale-swing:arrival'), 'the arrival wait of a scene that is over stands no more').deep.eq([]);
      await motionAhead(motionCeilingMs(SWING_ARRIVAL_MAX_MS));
      expect(ceilingStats.hits - hits, 'no ceiling is said over the run the abort ended').eq(0);
    } finally {
      gsap.globalTimeline.resume();
    }
  });
});

describe('the board-beat display merge — the park over the swing', () => {
  afterEach(() => resetBoardBeatPark());

  it('a held value stands over the swing\'s; the swing\'s over the live one; the ONE gate reads both', () => {
    const live = {temperature: -12, oxygenLevel: 4, oceans: 3, venusScaleLevel: 0};
    expect(boardBeatDisplayHeld()).is.false;
    setBoardSwingDisplay({temperature: -10});
    expect(boardBeatDisplayHeld()).is.true;
    expect(boardBeatDisplayParams(live).temperature).eq(-10);
    boardBeatParkState.heldParams = {temperature: -14};
    expect(boardBeatDisplayParams(live).temperature, 'the drain\'s story first').eq(-14);
    boardBeatParkState.heldParams = undefined;
    setBoardSwingDisplay(undefined);
    expect(boardBeatDisplayParams(live)).deep.eq(live);
    expect(boardBeatDisplayHeld()).is.false;
  });
});

describe('PL-330 — the scales\' steps fly beside an ocean\'s TR', () => {
  beforeEach(() => {
    resetScaleStepRating();
    resetBoardBeatPark();
    clearPanelRewardHold();
    registerBoardWatchableProbe(() => false);
  });
  afterEach(() => {
    resetScaleStepRating();
    resetBoardBeatPark();
    clearPanelRewardHold();
    registerBoardWatchableProbe(undefined);
  });

  const before = view({}, {temperature: -12, oxygenLevel: 4, oceans: 3});
  const after = view({terraformRating: 23, megacredits: 2}, {temperature: -10, oxygenLevel: 5, oceans: 4});

  it('the plan subtracts what another owner of the response holds: +3 with the ocean\'s 1 held is the scales\' 2 (and no guessed answer)', () => {
    expect(scaleStepRatingPlan(before, after), 'alone, +3 for two steps reads as nobody\'s').is.undefined;
    const plan = scaleStepRatingPlan(before, after, 1);
    expect(plan?.rating).eq(2);
    expect(plan?.moves.map((m) => m.accent)).deep.eq(['temperature', 'oxygen']);
    expect(plan?.reaction).is.undefined;
  });

  it('the seed holds the scales\' 2 beside the ocean\'s 1 held in the same block; an OLDER hold still means «never twice»', () => {
    beginPanelRewardHold([{channel: 'stock', resource: RATING_RAIL_KEY, amount: 1}]);
    seedScaleStepRatingHold(before, after, 1);
    expect(heldStock(RATING_RAIL_KEY), 'the ocean\'s 1 + the scales\' 2').eq(3);
    expect(scaleStepRatingState.phase).eq('waiting');
    resetScaleStepRating();
    clearPanelRewardHold();
    beginPanelRewardHold([{channel: 'stock', resource: RATING_RAIL_KEY, amount: 1}]);
    seedScaleStepRatingHold(before, after, 0);
    expect(heldStock(RATING_RAIL_KEY), 'an older hold stands — nothing more').eq(1);
  });
});
