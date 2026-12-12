import {expect} from 'chai';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {CardName} from '@/common/cards/CardName';
import {
  armVenusBonusCell, resetVenusBonusCell, seedVenusBonusCellHold, VENUS_BONUS_CELL_KEY, venusBonusAnswerApplied, venusBonusCellPlan, venusBonusCellRunForTest,
  venusBonusCells, venusBonusCellState,
} from '@/client/console/scaleStepReward/venusBonusCellBeat';
import {clearPanelRewardHold, heldStock} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {presentationLedgerSnapshot, resetPresentationLedger} from '@/client/console/presentationLedger';
import {registerBoardWatchableProbe, resetBoardBeatPark} from '@/client/console/boardBeatPark';
import {resetScaleStepRating, scaleStepRatingBusy, seedScaleStepRatingHold} from '@/client/console/scaleStepReward/scaleStepRatingBeat';
import {collectWaitNodes} from '@/client/console/waitGraph/waitGraph';

/*
 * «БОНУС ВЕНЕРЫ ПРИХОДИТ С ЯЧЕЙКИ» (P89 · ledger EE, PL-1436): the chosen resource is born on the bonus cell the step
 * reached and lands on its row — the pure plan, and the seed: the rows are held only on the response that ANSWERED the
 * bonus, only for what the surface sent and the views prove.
 */
function view(stock: {steel?: number, plants?: number, megacredits?: number}, asking: boolean): PlayerViewModel {
  return {
    id: 'p-blue',
    game: {phase: 'action', venusScaleLevel: 18},
    thisPlayer: {color: 'blue', megacredits: stock.megacredits ?? 10, steel: stock.steel ?? 0, titanium: 0, plants: stock.plants ?? 0,
      energy: 0, heat: 0, tableau: []},
    players: [],
    waitingFor: asking ? {type: 'and', venusBonusPrompt: {kind: 'standard', baseCount: 1, step: {from: 16, to: 18}}} : undefined,
  } as unknown as PlayerViewModel;
}

/** The STEP's response: Venus 16 → 18 (one step, the 16 % TR bonus already behind it) and the viewer's rating +1. */
function stepViews(): [PlayerViewModel, PlayerViewModel] {
  const at = (venus: number, rating: number) => ({
    id: 'p-blue',
    game: {phase: 'action', temperature: -30, oxygenLevel: 0, venusScaleLevel: venus, cardReactions: []},
    thisPlayer: {color: 'blue', terraformRating: rating, megacredits: 10, tableau: []},
    players: [],
  } as unknown as PlayerViewModel);
  return [at(16, 20), at(18, 21)];
}

/** The STEP'S RATING still owed: its tokens wait for a board the player keeps covered (the bonus's host stands on it). */
function ratingBusyUnderCoveredBoard(): void {
  resetScaleStepRating();
  resetBoardBeatPark();
  registerBoardWatchableProbe(() => false);
  seedScaleStepRatingHold(...stepViews(), 0);
  expect(scaleStepRatingBusy(), 'premise: the step\'s rating is owed — its quiet does not resolve').is.true;
}

async function microtasks(): Promise<void> {
  for (let i = 0; i < 30; i++) {
    await Promise.resolve();
  }
}

/** The stage waits of the beat standing now — each named by the cell it holds (`Venus cell <to> · …`). */
function stageWaits(): Array<string> {
  return collectWaitNodes(Date.now()).filter((node) => node.id.startsWith('ceiling:venus-bonus-cell:stage')).map((node) => node.detail ?? node.id);
}

/** The story the ledger owes for the beat (its diagnose names the cell), or undefined. */
function owedStory(): string | undefined {
  return presentationLedgerSnapshot().stories.find((story) => story.id === VENUS_BONUS_CELL_KEY)?.why;
}

describe('venusBonusCellBeat — the bonus is born on its cell', () => {
  afterEach(async () => {
    resetVenusBonusCell();
    // (The board back in view BEFORE the rating's quiet resolves: a run an abort ended, let go by that quiet, never
    // walks into a stage wait of a covered board on its way out — the module is left at rest for the next spec.)
    resetBoardBeatPark();
    resetScaleStepRating();
    await microtasks();
    clearPanelRewardHold();
    resetPresentationLedger();
  });

  it('the cells a raise reached, in the scale’s order; the 30 % finish is the gold cube', () => {
    expect(venusBonusCells({from: 16, to: 18})).deep.eq(['venus-18']);
    expect(venusBonusCells({from: 14, to: 18})).deep.eq(['venus-18']);
    expect(venusBonusCells({from: 16, to: 22})).deep.eq(['venus-18', 'venus-20', 'venus-22']);
    expect(venusBonusCells({from: 28, to: 30})).deep.eq(['venus-30']);
    expect(venusBonusCells(undefined)).deep.eq([]);
    // Amazonis Planitia's 33 % track: the same seven cells, starting later (24 … 33).
    expect(venusBonusCells({from: 20, to: 26}, 33)).deep.eq(['venus-24', 'venus-26']);
    expect(venusBonusCells({from: 30, to: 33}, 33)).deep.eq(['venus-31', 'venus-32', 'venus-33']);
  });

  it('one token per unit, in the rail’s order, each on its cell (more tokens than cells ride the last); the card last', () => {
    const plan = venusBonusCellPlan({
      units: {plants: 1, steel: 1}, card: {name: CardName.DIRIGIBLES, resource: 'floater'}, step: {from: 26, to: 30},
    });
    expect(plan.map((p) => [p.spec.resource, p.cell])).deep.eq([['steel', 'venus-28'], ['plants', 'venus-30'], ['floater', 'venus-30']]);
    expect(plan[2].spec).deep.include({channel: 'card-resource', targetCard: CardName.DIRIGIBLES});
  });

  /*
   * AN ABORT THAT LANDS WHILE THE RUN WAITS FOR THE STEP'S RATING (FREEZE ZERO, stage 3 — every wait bounded and owned).
   * The rating is OWED (its tokens wait for a board the player keeps covered), so the bonus's run stands in its wait for
   * the rating's quiet when the abort lands (the hold's ceiling, the game screen leaving). Two defects stood there:
   *  · THE STALE RUN — the run walked from that await into its stage wait without a look at its epoch: the watcher it
   *    armed there read «abort» first — a value that never changes again, so its callback never came — and the run
   *    stood for ever beside a node of the wait graph and a story the ledger owed for a beat that was over;
   *  · THE STUCK FLAG — the reset never lowered `running`, so while the run it ended still stood in a wait, the NEXT
   *    bonus's `run()` returned at its door: nobody told it, its row held until the hold's ceiling.
   *
   * (These rows stand before the seed rows, and the stuck flag's first, on purpose: a seed row's run is let go by its
   * reset mid-breath and stands on until GSAP's tick, and the stale run stands for ever — on a beat whose reset keeps
   * the flag raised, either turns the next row's own run away. Each row's premise says so by name if it ever happens.)
   */
  it('a bonus aborted inside the rating\'s wait never turns the NEXT bonus\'s run away — the next one runs and goes on to its own stage', async () => {
    ratingBusyUnderCoveredBoard();
    armVenusBonusCell({units: {steel: 1}, step: {from: 16, to: 18}});
    seedVenusBonusCellHold(view({}, true), view({steel: 1}, false));
    expect(venusBonusCellRunForTest().live, 'premise: bonus A\'s run STARTED (never turned away by a flag an earlier run kept)').is.true;
    await microtasks();
    expect(stageWaits(), 'premise: A stands in its wait for the step\'s rating — not yet at its stage').deep.eq([]);

    resetVenusBonusCell(); // A is aborted inside the rating's wait
    expect(heldStock('steel'), 'A\'s row ticks at its abort').eq(0);
    // B is another bonus than A (another cell, another row): what B does is B's own — A's run, let go, fakes none of it.
    armVenusBonusCell({units: {plants: 1}, step: {from: 18, to: 20}});
    seedVenusBonusCellHold(view({}, true), view({plants: 1}, false));
    expect(heldStock('plants'), 'premise: bonus B is seeded — its row held').eq(1);
    expect(venusBonusCellRunForTest().live, 'B\'s run STARTED — not turned back by the flag of the run A\'s abort ended').is.true;

    resetScaleStepRating(); // the step's rating ends — its quiet resolves
    await microtasks();

    expect(stageWaits().map((detail) => detail.split(' · ')[0]), 'B went on to ITS stage (cell 20) — and A, let go, to none').deep.eq(['Venus cell 20']);
    expect(owedStory(), 'the story owed is B\'s').to.include('"to":20');
    expect(heldStock('plants'), 'B\'s row waits for its token').eq(1);
  });

  it('a run the abort ended while it waited for the step\'s rating ends there — no stage wait, no owed story, no flag', async () => {
    ratingBusyUnderCoveredBoard();
    armVenusBonusCell({units: {steel: 1}, step: {from: 16, to: 18}});
    seedVenusBonusCellHold(view({}, true), view({steel: 1}, false));
    expect(heldStock('steel'), 'premise: the bonus is seeded — its row held').eq(1);
    expect(venusBonusCellRunForTest().live, 'premise: the bonus\'s run STARTED (never turned away by a flag an earlier run kept)').is.true;
    await microtasks();
    expect({stage: stageWaits(), story: owedStory(), live: venusBonusCellRunForTest().live},
      'premise: the run stands in its wait for the step\'s rating — not yet at its stage').deep.eq({stage: [], story: undefined, live: true});

    resetVenusBonusCell();
    resetScaleStepRating(); // the step's rating ends — its quiet resolves
    await microtasks();

    expect(owedStory(), 'no story owed for a beat that is over').is.undefined;
    expect(stageWaits(), 'no stage wait standing for it').deep.eq([]);
    expect(venusBonusCellRunForTest().running, 'the run is over — its flag down').is.false;
    expect(heldStock('steel'), 'the row it held ticks').eq(0);
  });

  it('seeds on the ANSWER only: the arm’s rows are held when the views prove them; nothing without an arm', () => {
    seedVenusBonusCellHold(view({}, true), view({steel: 1}, false));
    expect(heldStock('steel'), 'no arm — nothing held').eq(0);
    armVenusBonusCell({units: {steel: 1}, step: {from: 16, to: 18}});
    seedVenusBonusCellHold(view({}, true), view({steel: 1}, true));
    expect(heldStock('steel'), 'the bonus is still asked — not the answer').eq(0);
    seedVenusBonusCellHold(view({}, true), view({steel: 1}, false));
    expect(heldStock('steel'), 'the answer: the row waits for its token').eq(1);
    expect(venusBonusCellState.phase).not.eq('idle');
  });

  it('a promise the views did not keep is not held (the row ticks, the beat names its degrade) — SAID in every build, through the story book\'s door', () => {
    armVenusBonusCell({units: {plants: 1}, step: {from: 16, to: 18}});
    const said: Array<string> = [];
    const warn = console.warn;
    console.warn = (...args: Array<unknown>) => {
      said.push(args.map(String).join(' '));
    };
    try {
      seedVenusBonusCellHold(view({}, true), view({steel: 1}, false));
    } finally {
      console.warn = warn;
    }
    expect(heldStock('plants')).eq(0);
    expect(venusBonusCellState.degraded).is.true;
    // (FREEZE ZERO, stage 8, slice 1b — it was a line behind a build flag, compiled out of every measured build.)
    expect(said.filter((line) => line.startsWith('[story] untold token:venus-bonus-cell — mismatch, shown ticked')), 'the door said it once').to.have.length(1);
  });

  it('a PRE-SELECTED answer (P89 · EL) is applied by the response in which Venus REACHED the cell — no bonus prompt ever stood', () => {
    const arm = {units: {steel: 1}, step: {from: 16, to: 18}, preselected: true as const};
    const at = (level: number, asking = false) => ({...view({}, asking), game: {phase: 'action', venusScaleLevel: level}} as unknown as PlayerViewModel);
    expect(venusBonusAnswerApplied(arm, at(16), at(18)), 'the commit\'s response: the step and the answer together').is.true;
    expect(venusBonusAnswerApplied(arm, at(16), at(16)), 'a view ahead of the answer (the price only)').is.false;
    expect(venusBonusAnswerApplied(arm, at(16), at(18, true)), 'refused — the bonus asked live (the surface re-arms)').is.false;
    expect(venusBonusAnswerApplied(arm, at(18), at(18)), 'already past the cell — not this response').is.false;
    const live = {units: {steel: 1}, step: {from: 16, to: 18}};
    expect(venusBonusAnswerApplied(live, at(18, true), at(18)), 'the live surface\'s answer: asked before, not after').is.true;
    expect(venusBonusAnswerApplied(live, at(16), at(18)), 'a live arm never guesses from the scale').is.false;
  });

  /*
   * A PRE-SELECTED ANSWER RIDES THE COMMIT, AND SO DOES THE COMMIT's PRICE (#389 — the scheduled Autopilot 48382632700,
   * game 235004: «[story] untold token:venus-bonus-cell — mismatch, shown ticked — stock:megacredits: expected +1,
   * applied -12»). The play composer pre-selected «+1 M€» for the raise its card made, and the same response paid the
   * card's 13 M€: the check knew nothing of the batch, read −12 against +1, ticked the row and said the story untold.
   * The composer arms the bonus with the batch's other moves on the rail (`VenusBonusCellArm.known`).
   */
  it('a pre-selected bonus is checked beside the batch\'s OTHER moves on the rail — the play\'s price is no mismatch of the bonus', () => {
    const at = (level: number, megacredits: number) =>
      ({...view({megacredits}, false), game: {phase: 'action', venusScaleLevel: level}} as unknown as PlayerViewModel);
    const said: Array<string> = [];
    const warn = console.warn;
    console.warn = (...args: Array<unknown>) => {
      said.push(args.map(String).join(' '));
    };
    try {
      armVenusBonusCell({units: {megacredits: 1}, step: {from: 16, to: 18}, preselected: true, known: {'stock:megacredits': -13}});
      seedVenusBonusCellHold(at(16, 30), at(18, 18));
    } finally {
      console.warn = warn;
    }
    expect(heldStock('megacredits'), 'the bonus\'s M€ is held for its token off the cell').eq(1);
    expect(venusBonusCellState.degraded, 'nothing degraded').is.false;
    expect(said.filter((line) => line.startsWith('[story]')), 'no story untold').to.deep.eq([]);
  });

  /*
   * A PRE-SELECTED ANSWER THE SERVER HOLDS BEHIND ANOTHER QUESTION IS NOT APPLIED YET (#401 — the owner's game of
   * 2026-12-11, both its trades on Venus; `VenusRedux.spec` stands the same table on the server). The trader's own
   * settlement asks «draw 1, then discard 1» first: the commit's response moved the scale and paid nothing, and the beat
   * read it as the one that paid — «[story] untold … stock:titanium: expected +1, applied +0». The titanium came with
   * the discard's answer, and no token flew.
   */
  describe('a pre-selected answer the server holds PARKED (`preselectParkedRoles`)', () => {
    const said: Array<string> = [];
    const warn = console.warn;
    const realNow = Date.now;
    let t = 0;

    beforeEach(() => {
      said.length = 0;
      console.warn = (...args: Array<unknown>) => {
        said.push(args.map(String).join(' '));
      };
      t = realNow();
      Date.now = () => t;
    });

    afterEach(() => {
      console.warn = warn;
      Date.now = realNow;
    });

    const at = (level: number, stock: {steel?: number, megacredits?: number}, parked: boolean, asking = false): PlayerViewModel => ({
      ...view(stock, asking), game: {phase: 'action', venusScaleLevel: level}, ...(parked ? {preselectParked: 1, preselectParkedRoles: ['venusBonus']} : {}),
    } as unknown as PlayerViewModel);
    const untold = (): Array<string> => said.filter((line) => line.startsWith('[story] untold'));

    it('the commit moves the scale and the answer waits: nothing is promised yet — the response that applies it holds the row', () => {
      armVenusBonusCell({units: {steel: 1}, step: {from: 16, to: 18}, preselected: true});
      seedVenusBonusCellHold(at(16, {}, false), at(18, {}, true));
      expect({held: heldStock('steel'), untold: untold()}, 'the commit\'s response paid nothing — and says nothing').deep.eq({held: 0, untold: []});

      // The player reads the cards for five minutes; the poll brings the same view again and again.
      for (let i = 0; i < 5; i++) {
        t += 60_000;
        seedVenusBonusCellHold(at(18, {}, true), at(18, {}, true));
      }
      expect(heldStock('steel'), 'still the player\'s time').eq(0);

      t += 1_000;
      seedVenusBonusCellHold(at(18, {}, true), at(18, {steel: 1}, false));
      expect({held: heldStock('steel'), untold: untold()}, 'the discard answered, the steel came: its row waits for its token').deep.eq({held: 1, untold: []});
      expect(venusBonusCellState.phase).not.eq('idle');
    });

    it('the commit\'s own price rode the commit\'s response — a later one is not checked against it', () => {
      armVenusBonusCell({units: {megacredits: 1}, step: {from: 16, to: 18}, preselected: true, known: {'stock:megacredits': -9}});
      seedVenusBonusCellHold(at(16, {megacredits: 30}, false), at(18, {megacredits: 21}, true));
      seedVenusBonusCellHold(at(18, {megacredits: 21}, true), at(18, {megacredits: 22}, false));
      expect({held: heldStock('megacredits'), untold: untold()}).deep.eq({held: 1, untold: []});
    });

    it('the server dropped the plan and asks the bonus live: the parked promise is nobody\'s — the surface arms its own', () => {
      armVenusBonusCell({units: {steel: 1}, step: {from: 16, to: 18}, preselected: true});
      seedVenusBonusCellHold(at(16, {}, false), at(18, {}, true));
      seedVenusBonusCellHold(at(18, {}, true), at(18, {}, false, true));
      expect({held: heldStock('steel'), untold: untold()}).deep.eq({held: 0, untold: []});
    });
  });
});
