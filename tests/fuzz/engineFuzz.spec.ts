import {expect} from 'chai';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {Phase} from '../../src/common/Phase';
import {TileType} from '../../src/common/TileType';
import {IGame} from '../../src/server/IGame';
import {PlayerInput} from '../../src/server/PlayerInput';
import {SimpleDeferredAction} from '../../src/server/deferredActions/DeferredAction';
import {reportServerError} from '../../src/server/diagnostics/serverDiagnostics';
import {InputError} from '../../src/server/inputs/InputError';
import {SelectPlayer} from '../../src/server/inputs/SelectPlayer';
import {TestPlayer} from '../TestPlayer';
import {addToReport, FuzzReport, fuzzConfig, newReport, replayFuzzGame, runFuzzGame, silenceEvictionNotes} from './engineFuzz';

/**
 * THE ENGINE FUZZ (FREEZE ZERO, stage 5 — `tests/fuzz/engineFuzz.ts`).
 *
 * IN THE SUITE — a SMOKE: two dozen short games across the config space, and CONTROLS: a defect planted into a real
 * game for each invariant, which its judge must name. The smoke proves the instrument (the same config plays the
 * same game; answers are taken; games move through their phases) and holds the classes it names against THE BASELINE (`engineFuzzBaseline.json` — class key → why it may stand, the first seed that named it):
 * a class that is not on it fails the spec with what replays it. The idiom is the freeze gate's
 * (`scripts/freeze-gate.mjs`, `tests/client/bottle/monkeyBaseline.json`): a finding is CLOSED (and never reaches the
 * baseline) or written down with its reason — never silently tolerated.
 *
 * THE LONG RUN — `npm run fuzz:engine` (a laptop, a nightly job), driven by the environment:
 *
 *   TM_FUZZ_GAMES    how many games (default 200; setting it — or TM_FUZZ=1 — is what switches the long run on)
 *   TM_FUZZ_SEED     the first seed (default 1000); game i plays seed + i
 *   TM_FUZZ_STEPS    the step cap of one game (default 4000 answered questions)
 *   TM_FUZZ_MINUTES  stop starting new games after this many minutes (default: none)
 *   TM_FUZZ_VIEW_EVERY  build the seat's WHOLE view before every n-th answer only (default 5; the suite's smoke: 2)
 *   TM_FUZZ_RELOAD   reload equivalence: load the save of one saving answer in n and hold the copy against the live
 *                    table (default: off in the long run — it costs a second game; the smoke judges every one)
 *   TM_FUZZ_OUT      a JSON report: the totals, the coverage, every refusal class, every violation with its replay
 *
 * TO STAND ONE FINDING UP AGAIN: `TM_FUZZ_REPLAY=<seed> [TM_FUZZ_STEPS=…] [TM_FUZZ_TRACE=<steps shown>] npm run
 * fuzz:engine` prints that game's violations with the answers before them; in code —
 * `replayFuzzGame(fuzzConfig(<seed>, {maxSteps: <TM_FUZZ_STEPS>}), <step>)` (a seed's config is a function of the seed).
 */

type Baseline = {
  what: string;
  classes: Record<string, {why: string, firstSeed: number}>;
};

const BASELINE_FILE = path.join(__dirname, 'engineFuzzBaseline.json');
const BASELINE = JSON.parse(fs.readFileSync(BASELINE_FILE, 'utf8')) as Baseline;

// (Kept short — the suite pays for it on every run: ~2 000 answered questions, every second one with the whole view.)
const SMOKE = {games: 24, firstSeed: 1, steps: 80, viewEvery: 2};

function unknownClasses(report: FuzzReport): Array<string> {
  return report.classes
    .filter((entry) => BASELINE.classes[entry.key] === undefined)
    .map((entry) => `${entry.key}\n      seed ${entry.firstSeed}, step ${entry.first.step} (${entry.count}× in ${entry.games} game(s)) — ${entry.first.what}`);
}

function summary(report: FuzzReport): string {
  const lines = [
    `games ${report.games} · answered ${report.steps} · refused ${report.refused} · ended ${report.ended} · capped ${report.capped} · stuck ${report.stuck} · ${report.stepsPerSecond} steps/s`,
    `answered by type: ${Object.entries(report.answered).sort((a, b) => b[1] - a[1]).map(([type, n]) => `${type} ${n}`).join(' · ')}`,
    `never answered: ${report.neverAnswered.join(', ') || '—'}`,
    `modes: ${Object.entries(report.coverage.modes).map(([mode, n]) => `${mode} ${n}`).join(' · ')}`,
    `distinct cards named by a menu answer: ${report.coverage.distinctCards}`,
    `classes: ${report.classes.length}`,
    ...report.classes.map((entry) => `  ${BASELINE.classes[entry.key] === undefined ? 'NEW  ' : 'known'} ${entry.key} — ${entry.count}× in ${entry.games} game(s), first seed ${entry.firstSeed}`),
  ];
  return lines.join('\n');
}

describe('engineFuzz — random legal games on the real engine', () => {
  // The smoke is played once, by the first test that reads it (a test carries its own timeout).
  let played: FuzzReport | undefined;
  const smokeReport = (): FuzzReport => {
    if (played === undefined) {
      played = newReport();
      for (let i = 0; i < SMOKE.games; i++) {
        // (With the reload check on every saving answer — `FuzzHooks.reload`: the classes it names are the smoke's.)
        addToReport(played, runFuzzGame(fuzzConfig(SMOKE.firstSeed + i, {maxSteps: SMOKE.steps, viewEvery: SMOKE.viewEvery}), {reload: {every: 1}}));
      }
    }
    return played;
  };
  let unsilence = () => {};
  before(() => {
    unsilence = silenceEvictionNotes();
  });
  after(async () => {
    await new Promise((resolve) => setImmediate(resolve));
    unsilence();
  });

  it('the same config plays the same game — a violation is replayable by its seed', () => {
    const config = fuzzConfig(7, {maxSteps: 60});
    const first = runFuzzGame(config);
    const second = runFuzzGame(config);
    expect(first.steps).to.be.greaterThan(0);
    expect(second.digest).to.eq(first.digest);
    expect(second.steps).to.eq(first.steps);
    // …and the config of a seed is a function of the seed alone.
    expect(fuzzConfig(7, {maxSteps: 60})).to.deep.eq(config);
    // The seat's view is READ-ONLY: a game whose whole view is never built is the same game.
    expect(runFuzzGame({...config, viewEvery: 1_000_000}).digest).to.eq(first.digest);
    // …and so is THE SAVE, LOADED: the copy the reload check builds never reaches the live game.
    const checked = runFuzzGame(config, {reload: {every: 1}});
    expect(checked.digest).to.eq(first.digest);
    expect(checked.reload?.judged, 'saves were loaded and judged').to.be.greaterThan(0);
    // The replay stops where it is told to, with its whole trace.
    const replay = replayFuzzGame(config, 9);
    expect(replay.steps).to.eq(10);
    expect(replay.trace?.filter((step) => step.outcome === 'accepted')).to.have.length(10);
  }).timeout(30_000);

  it('the instrument works — answers are taken and games move through their phases', () => {
    const smoke = smokeReport();
    expect(smoke.games).to.eq(SMOKE.games);
    // (A game stopped by a finding answers fewer; the smoke as a whole plays most of what it was given.)
    expect(smoke.steps).to.be.greaterThan(SMOKE.games * SMOKE.steps * 0.7);
    expect(smoke.refused).to.be.lessThan(smoke.steps * 0.2);
    expect(smoke.coverage.phases[Phase.ACTION]).to.be.greaterThan(SMOKE.games * 0.7);
    expect(Object.keys(smoke.coverage.phases).length).to.be.greaterThan(3);
    for (const type of ['or', 'option', 'card', 'initialCards', 'projectCard', 'space', 'payment'] as const) {
      expect(smoke.answered[type], `no «${type}» question was answered`).to.be.greaterThan(0);
    }
    expect(Object.keys(smoke.coverage.modes).length).to.be.greaterThan(3);
  }).timeout(60_000);

  // THE JUDGES ARE NOT BLIND: each invariant is shown a defect planted into a real game (`afterAnswer`) and names it.
  describe('controls — a planted defect is named', () => {
    const config = fuzzConfig(3, {maxSteps: 40});
    type Seat = {waitingFor: PlayerInput | undefined, waitingForCb: (() => void) | undefined};
    const invariantsOf = (plant: (game: IGame, step: number) => void) => {
      const result = runFuzzGame(config, {afterAnswer: plant});
      return {result, invariants: result.violations.map((violation) => violation.invariant)};
    };

    it('I1 — a table that asks nobody', () => {
      const {result, invariants} = invariantsOf((game, step) => {
        if (step === 4) {
          game.players.forEach((player) => (player as TestPlayer).popWaitingFor());
        }
      });
      expect(invariants).to.include('I1');
      expect(result.end).to.eq('stuck');
      expect(result.steps).to.eq(5);
      // …and it carries the steps that led there.
      expect(result.violations.find((violation) => violation.invariant === 'I1')?.trace.length).to.be.at.least(5);
    });

    it('I2 — a question nobody can answer (the judge of the engine, then the generator over the wire model)', () => {
      const {invariants} = invariantsOf((game, step) => {
        if (step === 4) {
          game.players.forEach((player) => (player as TestPlayer).popWaitingFor());
          const seat = game.players[0] as unknown as Seat;
          seat.waitingFor = new SelectPlayer([], 'A planted question');
          seat.waitingForCb = () => {};
        }
      });
      expect(invariants).to.include('I2');
      expect(invariants).to.include('I2-none');
    });

    it('I2-end — a question left standing in a finished game', () => {
      const {result, invariants} = invariantsOf((game, step) => {
        if (step === 4) {
          game.phase = Phase.END;
        }
      });
      expect(invariants).to.include('I2-end');
      expect(result.end).to.eq('ended');
    });

    it('C-phase — a question of a phase standing under another seat’s chain', () => {
      // Planted: the first research buy / draft pick a seat holds is given the chain of an action of ANOTHER seat.
      let planted = 0;
      const result = runFuzzGame(fuzzConfig(3, {maxSteps: 200}), {afterAnswer: (game) => {
        for (const seat of game.players) {
          const input = seat.getWaitingFor() as unknown as {deckPickPrompt?: {mode?: string}, draftPrompt?: unknown} | undefined;
          const asked = input !== undefined && (input.draftPrompt !== undefined || (game.phase === Phase.RESEARCH && input.deckPickPrompt?.mode === 'buy'));
          const foreign = game.events.events.find((event) => event.type === 'action' && event.player !== undefined && event.player !== seat.color);
          if (asked && foreign !== undefined && planted === 0 && !seat.isMarsBot) {
            planted++;
            (seat as unknown as {waitingForContext: {rootId: number}}).waitingForContext = {rootId: foreign.id};
          }
        }
      }});
      expect(planted, 'the control reached a question of a phase').to.eq(1);
      expect(result.violations.map((violation) => violation.invariant)).to.include('C-phase');
    }).timeout(30_000);

    it('I3 — work left queued under a question that does not continue it', () => {
      // (Planted in the ACTION phase: in the research phase a seat's own queue is OWED on its way out, not left.)
      let planted = 0;
      const {invariants} = invariantsOf((game) => {
        if (game.phase === Phase.ACTION && planted < 3) {
          planted++;
          game.defer(new SimpleDeferredAction(game.players[0], () => undefined));
        }
      });
      expect(planted, 'the control reached the action phase').to.be.greaterThan(0);
      expect(invariants).to.include('I3');
    });

    it('R — a save that comes back asking something else (reload equivalence)', () => {
      // A question nothing serializes and no phase re-derives, standing when the table saves: the loaded copy asks
      // the seat what its phase knows — and the two part.
      let planted = 0;
      const result = runFuzzGame(config, {
        reload: {every: 1},
        afterAnswer: (game) => {
          const seat = game.players.find((player) => !player.isMarsBot && player.getWaitingFor() !== undefined) as (TestPlayer & Seat) | undefined;
          if (seat !== undefined && game.phase === Phase.ACTION && planted === 0) {
            planted++;
            seat.waitingFor = new SelectPlayer([seat], 'a question no save holds', 'Select').andThen(() => undefined);
            game.save();
          }
        },
      });
      expect(planted, 'the control reached the action phase').to.eq(1);
      expect(result.violations.map((violation) => violation.invariant)).to.include('R');
    });

    it('I4 — an answer that makes the engine throw, kept with its stack', () => {
      const {result, invariants} = invariantsOf((game, step) => {
        if (step === 4) {
          for (const player of game.players) {
            player.process = () => {
              throw new TypeError('a planted failure');
            };
          }
        }
      });
      expect(invariants).to.include('I4');
      const crash = result.violations.find((violation) => violation.invariant === 'I4');
      expect(crash?.key).to.include('TypeError: a planted failure');
      expect(crash?.stack).to.be.a('string');
      expect(crash?.answer).not.to.eq(undefined);
      expect(crash?.step).to.eq(5);
      expect(result.end).to.eq('stuck');
    });

    // Every seat's next answer is refused once: by an answer that has touched the table first, or by one that has not.
    function refuseOnce(touch: (game: IGame) => void) {
      return invariantsOf((game, step) => {
        if (step === 4) {
          for (const player of game.players) {
            player.process = () => {
              for (const seat of game.players) {
                delete (seat as unknown as {process?: unknown}).process; // (the class's own method answers from here on)
              }
              touch(game);
              throw new InputError('a planted refusal');
            };
          }
        }
      });
    }

    it('I5-atomic — a refused answer that had changed the table', () => {
      const touches: ReadonlyArray<[string, (game: IGame) => void]> = [
        ['a seat\'s money', (game) => {
          game.players[0].megaCredits += 1;
        }],
        ['a card out of a hand', (game) => {
          game.players.find((player) => player.cardsInHand.length > 0)?.cardsInHand.pop();
        }],
        ['a tile on the board', (game) => {
          const free = game.board.spaces.filter((space) => space.tile === undefined)[0];
          game.simpleAddTile(game.players[0], free, {tileType: TileType.GREENERY});
        }],
      ];
      for (const [what, touch] of touches) {
        const {result, invariants} = refuseOnce(touch);
        expect(Object.keys(result.refusals).join(' · '), `${what}: it was taken as a refusal`).to.include('a planted refusal');
        expect(invariants, what).to.include('I5-atomic');
        expect(result.violations.find((violation) => violation.invariant === 'I5-atomic')?.key, what).to.include('a planted refusal');
      }
    });

    it('…and one that had touched nothing is no finding', () => {
      const {result, invariants} = refuseOnce(() => undefined);
      expect(Object.keys(result.refusals).join(' · '), 'it was taken as a refusal').to.include('a planted refusal');
      expect(invariants).not.to.include('I5-atomic');
    });

    it('S — what the server says while it answers', () => {
      const {invariants} = invariantsOf((_game, step) => {
        if (step === 4) {
          reportServerError('a planted report', new Error('said, not thrown'));
        }
      });
      expect(invariants).to.include('S');
    });
  });

  it('names no violation class the baseline does not hold', () => {
    const unknown = unknownClasses(smokeReport());
    expect(unknown, `the fuzz named ${unknown.length} class(es) that are not in engineFuzzBaseline.json — fix the engine / the card, ` +
      `or write the class down with its why:\n    ${unknown.join('\n    ')}\n`).to.deep.eq([]);
  }).timeout(60_000);

  /*
   * THE FUZZ'S FIRST FIND, HELD (2026-11-21, 2 652 whole games): THE EFFECTS OF MARSBOT'S FINAL GREENERIES WERE NEVER
   * PLAYED OUT. `Game.takeNextFinalGreeneryAction` placed them in the bot's slot and went on — to the end of the game —
   * with whatever the placements deferred still queued: seed 10659, a tile beside the Philares player's (the «gain N
   * standard resources» question never asked — M€ decide a tie at the end); seed 1007, a placement bonus counted in
   * the bot's corporation and never paid. A human's final greenery drained the queue; the bot's did not. Both seeds
   * are replayed whole: the game ends with nothing left queued. (A seed is a function of the config space — if the
   * space is widened these two stop telling this story and say only «a whole game ends clean»; the long run is what
   * keeps looking.)
   */
  it('the bot\'s final greeneries are PLAYED OUT — what its tiles set off is asked and paid before the game ends (seeds 10659 · 1007)', () => {
    for (const seed of [10659, 1007]) {
      const result = runFuzzGame(fuzzConfig(seed, {maxSteps: 4000}));
      expect(result.end, `seed ${seed}`).to.eq('ended');
      expect(result.violations.map((violation) => violation.key), `seed ${seed}`).to.deep.eq([]);
    }
  }).timeout(60_000);

  /*
   * THE SECOND RUN's FINDS, HELD (2026-11-22, 5 648 whole games) — each by the seed that named it, replayed whole:
   *  · 55496 — Neptunian Power Consultants: two oceans of one chain, one purse of five; the second bill came due on an
   *    emptied purse — a payment nobody could make (`NeptunianPowerConsultants.spec` holds the card itself);
   *  · 50337 — the World Government's ocean woke a card's question for a seat that still held the sitting's
   *    confirmation: the engine threw «Overwriting waitingFor option with or», and the same answer threw for ever. A
   *    question the deferred queue raises takes the slot; the confirmation is asked again when the slot is free;
   *  · 51456 — Head Start: «both actions must be taken», on a menu with no «Pass» — and a seat with no action left
   *    was asked a menu in which every row was refused. A bonus action nobody can take is lost, and said
   *    (`HeadStart.spec` holds the card itself);
   *  · 50926 — MarsBot's three polders and a seat's Mohole Area took the ninth ocean's cell: a paid Lake Marineris was
   *    refused half-played, and the table could not end. The sea keeps room for its oceans, and the two floors under
   *    that law hold a board that got there another way (`SeaKeepsItsCells.spec`);
   *  · 50072 — Pharmacy Union had played and paid; another seat's Recyclon owed it a disease, queued for a seat that
   *    had already left the research phase — nobody ran it until the action phase, a reload lost it. Each way out of
   *    the phase runs what the seats that are done are owed (`ResearchBarrier.spec`);
   *  · 51755 — MarsBot's research step woke a seat's Arctic Algae while the seat still held its research question:
   *    OWED on that seat's way out, not left — the judge's own law (the research phase drains per seat), no defect.
   * …and THE FIRST NIGHTS ON CI:
   *  · 2078000753 (finding #99) — Project Inspection, the last card of a hand, offered Ceres Tech Market's action
   *    again: «discard 1 card of 0» — a question nobody could answer, refused by the engine. The inspection was
   *    still in the hand while the action was judged; a copier on its way out of the hand is not a card the action
   *    will find (`ProjectInspection.spec` holds the card itself).
   * …and THE AUTOPILOT's (stage 6, 2026-11-24 — its whole game 30 found it on the console, `I2-end` names it here):
   *  · 70034 — MarsBot won by the clock behind a sitting whose confirmation nobody had answered yet: «Закрыть
   *    заседание» stood in a finished game — 6 of 400 games with the law off. The game's last sitting is a barrier
   *    (`SittingAcks` — `endsGame`; `ParliamentPhase.spec` holds the sitting itself).
   * …and THE NIGHT OF 2026-11-24 (findings #106 / #107):
   *  · 2078100784 — Solar Farm in the tableau with its cell still being chosen, Robotic Workforce in the same hand:
   *    its playability read the farm's production box, the box threw «space not found» — the seat's whole view could
   *    not be built. A tile not on Mars yet produces nothing to copy (`SolarFarm.spec` holds the card itself);
   *  · 2078100179 — Psychrophiles' last microbe offered as payment for Soil Enrichment, whose own effect spends a
   *    microbe: the engine threw a plain Error (a 500 and a report) for what is the rules saying no. A refusal
   *    (`InputError`), with Stratospheric Birds' floater beside it (`SoilEnrichment.spec`).
   * …and THE LONG PASS OVER THE NEXT NIGHT's RANGE (2026-11-24, finding #133):
   *  · 2078201324 — Ocean Farm (Ares) bought with the last M€, and the one ocean beside a tile that charges 2 M€ for
   *    building next to it offered all the same: the pick made the engine throw «Placing here costs 2 M€». A cover
   *    of an ocean is offered only where the player can pay to place it, like every land placement
   *    (`MarsBoard.affordableTops`; `OceanFarm.spec` holds the card itself).
   * …and THE NIGHT OF 2026-11-30 (finding #248):
   *  · 2078700509 — Industrial Center (Ares) paid for with M€ where its steel would have done, and no money left for
   *    any cell beside the city (a hazard's price): the card was played, then its placement threw «No available
   *    spaces», and the next answer met «already exists». A payment that leaves too little money for the rest of the
   *    play is refused before anything is taken (`Player.playStandsAfter`; `paymentLeavesThePlay.spec`).
   */
  it('the second run\'s finds stay closed — seeds 55496 (a bill nobody can pay) · 50337 (a question over the sitting\'s confirmation) · 51456 (a bonus action nobody can take) · 50926 (an ocean with no cell) · 50072 · 51755 (the research phase drains per seat) · 2078000753 (an action judged on a hand it will not have)', () => {
    for (const seed of [55496, 50337, 51456, 50926, 50072, 51755, 2078000753, 70034, 2078100784, 2078100179, 2078201324, 2078700509]) {
      const result = runFuzzGame(fuzzConfig(seed, {maxSteps: 4000}));
      expect(result.end, `seed ${seed}`).to.eq('ended');
      expect(result.violations.map((violation) => violation.key), `seed ${seed}`).to.deep.eq([]);
    }
  }).timeout(60_000);

  /*
   * RELOAD EQUIVALENCE's FINDS, HELD (2026-11-22 — 120 whole games, 15 568 saves loaded and held against the live
   * table): in the Parliament a law's free colony was built on Europa, the build's ocean was still ASKED — by the
   * deferred queue, which no save holds — and the sitting saved (another seat was offered its early close). Loaded,
   * the sitting adjourned with the ocean never placed (118); the same with a production to lose (113) and a resource
   * to choose (177). `Game.save` takes no save while a question only the queue can ask stands.
   * …and the long run with the check on (381 games): a sitting saved in the SOLAR phase — a seat closing its sitting
   * while the first player still chose the World Government's step — and the load fell through to «the action phase»:
   * the step was never asked again (90013). A load re-asks it, as it does a draft's pick (`ReloadSolarPhase.spec`).
   */
  // (A test each: one bound for all five was under twice what they take, and a slow machine ran into it.)
  const LIVE_QUESTION_SEEDS: ReadonlyArray<readonly [number, string]> = [
    [113, 'a queue\'s question under the sitting\'s save'],
    [118, 'a queue\'s question under the sitting\'s save'],
    [177, 'a queue\'s question under the sitting\'s save'],
    [90013, 'the Solar phase'],
    // (The first night on CI: the law holds a save while the chain has work left, asked or not.)
    [2077900043, 'the chairmanship\'s save over a trade\'s colony bonus still queued'],
  ];
  for (const [seed, what] of LIVE_QUESTION_SEEDS) {
    it(`a save, loaded, asks every seat the live question — seed ${seed} (${what})`, () => {
      const result = runFuzzGame(fuzzConfig(seed, {maxSteps: 4000}), {reload: {every: 1}});
      expect(result.end, `seed ${seed}`).to.eq('ended');
      expect(result.reload?.judged, `seed ${seed}: saves were judged`).to.be.greaterThan(50);
      expect(result.violations.map((violation) => violation.key), `seed ${seed}`).to.deep.eq([]);
    }).timeout(120_000);
  }

  it('every baseline row says why it may stand', () => {
    for (const [key, row] of Object.entries(BASELINE.classes)) {
      expect(row.why, key).to.be.a('string').and.not.eq('');
      expect(row.firstSeed, key).to.be.a('number');
    }
  });

  // ONE SEED AGAIN, for a triage: `TM_FUZZ_REPLAY=<seed> [TM_FUZZ_STEPS=…] npm run fuzz:engine` prints what that game
  // named — each violation with the answer that produced it and the steps before it.
  const replaySeed = process.env.TM_FUZZ_REPLAY;
  // (Both are DEFINED only when asked for: the suite's own run must not carry two tests that are pending for ever.)
  const replayOneSeed = () => {
    // (With `TM_FUZZ_RELOAD` the replay judges the saves too — a class of the reload check is named only with it on.)
    const reloadEvery = Number(process.env.TM_FUZZ_RELOAD ?? 0);
    const result = runFuzzGame(fuzzConfig(Number(replaySeed), {maxSteps: Number(process.env.TM_FUZZ_STEPS ?? 4000)}),
      reloadEvery > 0 ? {reload: {every: reloadEvery}} : {});
    const {violations, config, ...rest} = result;
    console.log(JSON.stringify({config, ...rest, refusals: undefined}, null, 1));
    for (const violation of violations) {
      const {config: _config, trace, ...what} = violation;
      console.log(`\n── ${violation.key} (${violation.count}×)`);
      console.log(JSON.stringify(what, null, 1));
      console.log(trace.slice(-Number(process.env.TM_FUZZ_TRACE ?? 8)).map((step) => `   ${step.step} ${step.seat} ${step.phase}/${step.generation} ${step.type} «${step.title}» [${step.source}] ${step.outcome}${step.error !== undefined ? ` (${step.error})` : ''}\n       ${step.answer}`).join('\n'));
    }
  };
  if (replaySeed !== undefined) {
    it('REPLAY ONE SEED (TM_FUZZ_REPLAY)', replayOneSeed).timeout(0);
  }

  const theLongRun = async () => {
    const games = Number(process.env.TM_FUZZ_GAMES ?? 200);
    const firstSeed = Number(process.env.TM_FUZZ_SEED ?? 1000);
    const maxSteps = Number(process.env.TM_FUZZ_STEPS ?? 4000);
    const minutes = Number(process.env.TM_FUZZ_MINUTES ?? 0);
    const viewEvery = Number(process.env.TM_FUZZ_VIEW_EVERY ?? 5);
    const reloadEvery = Number(process.env.TM_FUZZ_RELOAD ?? 0);
    const out = process.env.TM_FUZZ_OUT;
    const started = Date.now();
    const report = newReport();
    const write = () => {
      if (out !== undefined && out !== '') {
        fs.mkdirSync(path.dirname(path.resolve(out)), {recursive: true});
        fs.writeFileSync(out, JSON.stringify({at: new Date().toISOString(), firstSeed, maxSteps, viewEvery, wallSeconds: Math.round((Date.now() - started) / 1000), ...report}, null, 2));
      }
    };
    for (let i = 0; i < games; i++) {
      if (minutes > 0 && Date.now() - started > minutes * 60_000) {
        break;
      }
      addToReport(report, runFuzzGame(fuzzConfig(firstSeed + i, {maxSteps, viewEvery}), reloadEvery > 0 ? {reload: {every: reloadEvery}} : {}));
      // (The engine's saves and broadcasts settle as promises: let them go between games, or they pile up.)
      await new Promise((resolve) => setImmediate(resolve));
      if ((i + 1) % 25 === 0) {
        write();
        console.log(`    … ${report.games} games, ${report.steps} steps, ${report.classes.length} class(es), ${Math.round((Date.now() - started) / 1000)} s`);
      }
    }
    write();
    console.log(summary(report).split('\n').map((line) => `    ${line}`).join('\n'));
    const unknown = unknownClasses(report);
    expect(unknown, `the long run named ${unknown.length} class(es) that are not in engineFuzzBaseline.json:\n    ${unknown.join('\n    ')}\n`).to.deep.eq([]);
  };
  if (replaySeed === undefined && (process.env.TM_FUZZ_GAMES !== undefined || process.env.TM_FUZZ === '1')) {
    it('THE LONG RUN (TM_FUZZ_GAMES / TM_FUZZ_SEED / TM_FUZZ_STEPS / TM_FUZZ_MINUTES / TM_FUZZ_VIEW_EVERY / TM_FUZZ_RELOAD / TM_FUZZ_OUT)', theLongRun).timeout(0);
  }
});
