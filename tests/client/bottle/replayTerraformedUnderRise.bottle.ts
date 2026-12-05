/*
 * THE PLANET FINISHED IN THE ANSWER THAT ENDS THE GENERATION — two scenes from ONE apply block that waited for each other
 * (FREEZE ZERO — issues #264 + #265, one cause: a MUTUAL WAIT).
 *
 * THE FIELD: CI Autopilot run 47042010672 on `2259f0b59a`, the bottle, game 185018 (seed `ap0:185018`, `1h+bot amazonis
 * planitia`, colonies + Delta Project, MarsBot brutal with the second shift). The planet was finished in the answer that
 * also ended the last generation, and that one answer started both scenes:
 *  · the GENERATION SCENE (`generationScene.ts`), in its `rise`, waits for the screen's handoff (`waitScreenHandoff
 *    ('generation-rise', …)`), which counts every blocking hold but its own — the armed planet's scene's among them;
 *  · «МАРС ТЕРРАФОРМИРОВАН» (`terraformedScene.ts`), armed by `seedTerraformedScene` and blocking from its arm, waits for
 *    «a quiet world», whose probe (`wiringController`) required an IDLE generation scene.
 * The final greenery's first presentation waits for both (blocking holds): at 15 s the gate filed
 * `mandatory-gate/overdue/task:or-place-any-final-greenery-from-plants` (#264), at 20 s the scene's armed wait ended on its
 * ceiling, `wait-graph/ceiling/terraformed:armed-quiet` (#265) — and only then did the planet show, and the plate come.
 *
 * WHY A MARSBOT TABLE (and not `terraformed-brink-rival`). The generation scene plays ONLY off the answer to the viewer's
 * OWN submit (`gameTransport.presentAnswer` — `detectGenerationScene`); a rival's moves reach the page through the poll
 * (`App.vue`'s apply), which never plays it. So «the rival's last step and its pass in one view» is, on the viewer's page,
 * the viewer's own PASS answered with MarsBot's whole round — the field's `1h+bot`: the bot's last step and its pass ride
 * that one answer, with the production and the viewer's final greenery. The table: `price-fold-bot` (the viewer vs
 * MarsBot, Tharsis, the viewer on the move with 8 plants), brought to the brink — the temperature and the oxygen at
 * their top, eight oceans; MarsBot's action deck is ONE card, «Лоббисты» (B06): with only the oceans left it places the
 * ninth; its next turn finds the deck empty and passes (the viewer has passed: no second shift for it).
 *
 * THE ROADS (each the player's own keys — the pilot's own pass gesture: the board home, then the basic wheel; only the
 * table is the test's):
 *  · THE CLASS — the viewer passes. The answer carries MarsBot's two turns, so the page stages them (`marsBotStagedCommits`
 *    — one turn on the board every 900 ms): the ocean lands from the first turn's footprint, and the commit of the last
 *    turn is the ONE apply block that seeds the planet's scene (the flip of `isTerraformed`), the production's scene and
 *    the final greenery's `or`. The ocean still lands when the commit comes (in the synthetic layout its flight outlasts
 *    the run's step): the planet's scene stands ARMED, the generation scene leaves idle at the next tick and rises — THE
 *    GROUND, asserted as the premise. Then 25 s: nothing filed, the planet shown and the final greenery presented within
 *    the gate's bound. Red before the cure (both lines filed, the planet only after the ceiling), green after it.
 *  · THE CLASS, BY CONSTRUCTION — the same, with the feed «Only involving me» (`tm_notification_feed`): MarsBot's two
 *    quiet turns have no card, so the run walks to its end at once — the ocean is staged and the view committed in the
 *    SAME synchronous block, and the planet's scene arms over a landing that has not begun. No timing in the ground.
 *  · THE CONTROL — the viewer ends a TURN (one action behind: `price-fold-bot-second`): MarsBot's one turn places the last
 *    ocean, the generation goes on, no production rides the answer. The planet's scene waits for the landing and plays;
 *    nothing is filed — before the cure and after it.
 *
 * WHAT IT DOES NOT REACH: the field's own table and turns (Amazonis, the brutal bot's second shift, the colonies, the
 * Delta Project); the default road's ground stands on the ocean's flight outlasting the run's 900 ms step — both class
 * roads run in the synthetic layout, where flights land at their time (on jsdom's 0×0 an unmeasurable board may show the
 * tile without its flight, and the scene would then play at once); a browser's painted beats (the bottle has no CSS
 * clock — the scene's tacts run on its own timers); and a
 * rise INTO THE SITTING (Turmoil Redux), where the cure leaves the planet's scene waiting for the sitting, as before.
 */
import {expect} from 'chai';
import type {SerializedGame} from '@/server/SerializedGame';
import {TileType} from '@/common/TileType';
import {BonusCardId} from '@/common/automa/AutomaTypes';
import {MAX_OCEAN_TILES, MAX_OXYGEN_LEVEL, MAX_TEMPERATURE} from '@/common/constants';
import {bootBottle, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {createPassGesture} from './autopilot';

/** The two lines of the field (#264 · #265). */
const OVERDUE = 'mandatory-gate/overdue/';
const ARMED_QUIET = 'wait-graph/ceiling/terraformed:armed-quiet';
/** The bound of a first presentation (`consoleMandatoryAnnounce.ANNOUNCE_PENDING_MAX_MS`) — the measure of the class. */
const GATE_BOUND_MS = 15_000;
/** How long the replay watches after the one view applied: past the scene's armed cap (`TERRAFORMED_ARMED_WAIT_MAX_MS`, 20 s). */
const WATCH_MS = 25_000;
/** The synthetic layout's own geometry: what a bottle cannot measure is never this replay's (`replayFinaleLongWalk`). */
const GEOMETRY = /^wait-graph\/ceiling\/board-glide|^scene-transition\/hold-bound\/board-fit/;
/** The eight oceans of the brink (`terraformed-brink`'s own): the ninth is MarsBot's. */
const EIGHT_OCEANS: ReadonlyArray<string> = ['04', '06', '28', '32', '33', '34', '43', '44'];

/** The table at the brink: two scales at their top, eight oceans, MarsBot's deck one «Лоббисты» (B06 — the last ocean). */
function toTheBrink(game: SerializedGame): void {
  game.temperature = MAX_TEMPERATURE;
  game.oxygenLevel = MAX_OXYGEN_LEVEL;
  for (const space of game.board.spaces) {
    if (EIGHT_OCEANS.includes(space.id)) {
      space.tile = {tileType: TileType.OCEAN};
    }
  }
  if (game.automa === undefined) {
    throw new Error('the replay needs a MarsBot table');
  }
  game.automa.actionDeck = [{kind: 'bonus', id: BonusCardId.B06_LOBBYISTS}];
}

type TerraformedDiag = {phase: string, nonce: number, showNonce: number, lastEnd: string, up: boolean};
type PageWindow = {document: {querySelector(q: string): unknown}, __conTerraformedDiag?: () => TerraformedDiag};
const pageWindow = (): PageWindow => (globalThis as unknown as {window: PageWindow}).window;
/** «МАРС ТЕРРАФОРМИРОВАН»'s own state (the shell's read-only probe — the armed wait paints nothing). */
const terraformed = (): TerraformedDiag | undefined => pageWindow().__conTerraformedDiag?.();

type SeatModel = {game: {isTerraformed?: boolean, phase: string, oceans: number}, waitingFor?: {type: string, finalGreeneryPrompt?: unknown}};

describe('THE PLANET FINISHED IN THE ANSWER THAT ENDS THE GENERATION — the two scenes never wait for each other (#264 · #265)', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let restoreRandom: (() => void) | undefined;

  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(0.42);
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
  });

  const server = bottleServer();
  const modelOf = async (seat: string): Promise<SeatModel> => JSON.parse((await server.request('GET', `/api/player?id=${seat}`)).body) as SeatModel;
  /** The generation scene's phase, by its own hold's word ('' — idle: no hold stands). */
  const generationPhase = (live: ConsoleBottle): string => {
    const detail = live.pageModules.animationHold.activeAnimationHoldDetails().find((line) => line.startsWith('generation-scene:'));
    return detail === undefined ? '' : /"phase":"(\w+)"/.exec(detail)?.[1] ?? '?';
  };
  const presentedKey = (live: ConsoleBottle): string => live.pageModules.consoleMandatoryGate.mandatoryGateState.presentedKey;
  const finalGreeneryPresented = (live: ConsoleBottle): boolean => /final greenery/i.test(presentedKey(live));
  const filed = (live: ConsoleBottle): Array<string> => live.liveness().defects.map((defect) => defect.cls).filter((cls) => !GEOMETRY.test(cls));
  const theField = (live: ConsoleBottle) => {
    const classes = filed(live);
    return {overdue: classes.filter((cls) => cls.startsWith(OVERDUE)), armedQuiet: classes.includes(ARMED_QUIET)};
  };
  const told = (live: ConsoleBottle): string => {
    const tf = terraformed();
    return `the planet's scene ${tf?.phase ?? '-'}#${tf?.nonce ?? '-'} shown ${tf?.showNonce ?? '-'} ended «${tf?.lastEnd ?? ''}» · ` +
      `the generation scene «${generationPhase(live)}» · holds [${live.ready().holds.join(', ')}] · presented «${presentedKey(live)}» · ` +
      `frames [${live.frames().join(' > ')}] · bar «${live.bar().slice(0, 80)}» · filed [${live.liveness().defects.map((d) => `${d.cls}×${d.count}`).join(', ')}]`;
  };

  /** The table at the brink, the page on the viewer's action menu: the planet one ocean short. */
  async function atTheBrink(fixture: string, storage?: Map<string, string>): Promise<{live: ConsoleBottle, viewer: string}> {
    const table = await server.bootFixture(fixture, toTheBrink);
    const viewer = table.seats[0].id;
    const live = await bootBottle(table, {layout: 'synthetic', ...(storage === undefined ? {} : {storage})});
    await live.advance(5_000);
    expect(await live.until(() => live.view()?.waitingFor?.type === 'or', 15_000, 250), `the viewer holds its action menu · ${told(live)}`).to.equal(true);
    const game = live.view()?.game;
    expect({terraformed: game?.isTerraformed, temperature: game?.temperature, oxygen: game?.oxygenLevel, oceans: game?.oceans},
      'the premise: the planet one ocean short').to.deep.equal({terraformed: false, temperature: MAX_TEMPERATURE, oxygen: MAX_OXYGEN_LEVEL, oceans: MAX_OCEAN_TILES - 1});
    return {live, viewer};
  }

  /**
   * THE TURN ENDS BY THE WHEEL — the player's own gesture, the one the pilot makes (`createPassGesture`): the board home
   * first (whatever the boot left standing — a look, an announce — is left the way a player leaves it), then the basic
   * wheel, its pass and the confirm (or, on a turn's second action, «Пропустить ход»). The walk is told on a miss.
   */
  async function theTurnEndsByTheWheel(live: ConsoleBottle, viewer: string): Promise<void> {
    const walk: Array<string> = [];
    const gesture = createPassGesture(live, viewer, async (key, pauseMs) => {
      walk.push(`${key}:${await live.press(key)}`);
      await live.advance(pauseMs);
    }, walk);
    expect(await gesture.passByWheel(server.seatTruth(viewer).promptId), `the turn ends by the wheel (walk: ${walk.join(' ')}) · ${told(live)}`).to.equal(true);
  }

  /** What the replay reads after the one view applied, every 100 ms of the clock — each time in ms after that view. */
  type Timeline = {
    /** The planet's scene left its armed wait — when, and where the generation scene stood then. */
    leftArmed?: {at: number, generation: string},
    showAt?: number,
    concludedAt?: number,
    /** The final greenery's FIRST PRESENTATION (the gate's latch — the plate on the board home, or the chip's beacon). */
    presentedAt?: number,
    /** When each of the field's two lines was filed. */
    filedAt: Record<string, number>,
    /** The generation scene's phases, in order ('' — idle). */
    generation: Array<string>,
  };
  async function watch(live: ConsoleBottle, from: number): Promise<Timeline> {
    const line: Timeline = {filedAt: {}, generation: [generationPhase(live)]};
    while (live.clock.now() - from < WATCH_MS) {
      await live.advance(100);
      const at = live.clock.now() - from;
      const tf = terraformed();
      const generation = generationPhase(live);
      if (line.generation[line.generation.length - 1] !== generation) {
        line.generation.push(generation);
      }
      if (line.leftArmed === undefined && tf !== undefined && tf.phase !== 'armed') {
        line.leftArmed = {at, generation};
      }
      if (line.showAt === undefined && (tf?.showNonce ?? 0) > 0) {
        line.showAt = at;
      }
      if (line.concludedAt === undefined && tf?.phase === 'idle' && tf.lastEnd !== '') {
        line.concludedAt = at;
      }
      if (line.presentedAt === undefined && finalGreeneryPresented(live)) {
        line.presentedAt = at;
      }
      for (const entry of live.journal()) {
        const cls = entry.cause?.cls ?? '';
        if ((cls.startsWith(OVERDUE) || cls === ARMED_QUIET) && line.filedAt[cls] === undefined) {
          line.filedAt[cls] = at;
        }
      }
    }
    return line;
  }

  /** THE CLASS: the viewer's pass on screen — the basic wheel's ↓ and its confirm — answered with MarsBot's whole round. */
  async function theClass(storage?: Map<string, string>): Promise<void> {
    const {live, viewer} = await atTheBrink('price-fold-bot', storage);
    await theTurnEndsByTheWheel(live, viewer);
    // THE SERVER's WORD, in that one answer: MarsBot placed the last ocean and passed, the generation ended, the production
    // paid, and the viewer is asked the final greenery.
    expect(await live.until(() => server.seatTruth(viewer).phase === 'production', 5_000, 20), `the server took the pass · ${told(live)}`).to.equal(true);
    const asked = await modelOf(viewer);
    expect({terraformed: asked.game.isTerraformed, oceans: asked.game.oceans, phase: asked.game.phase, asked: asked.waitingFor?.type, final: asked.waitingFor?.finalGreeneryPrompt !== undefined},
      'the premise: the pass is answered with the bot\'s last ocean, its pass, the production and the final greenery').to.deep.equal(
      {terraformed: true, oceans: MAX_OCEAN_TILES, phase: 'production', asked: 'or', final: true});
    // ONE APPLIED VIEW carries all of it — the staged run's commit.
    expect(await live.until(() => live.view()?.waitingFor?.finalGreeneryPrompt !== undefined, 15_000, 20),
      `the page applies the view with the final greenery · ${told(live)}`).to.equal(true);
    const appliedAt = live.clock.now();
    const view = live.view();
    expect({terraformed: view?.game.isTerraformed, phase: view?.game.phase, production: view?.productionIncome !== undefined},
      `ONE applied view: the planet's end, the generation's production record, the final greenery · ${told(live)}`).to.deep.equal(
      {terraformed: true, phase: 'production', production: true});
    // THE GROUND: the planet's scene stands ARMED (the last ocean still lands) while the generation scene has left idle.
    expect({planet: terraformed()?.phase, generation: generationPhase(live)},
      `the premise: the two scenes stand together — the planet's armed, the generation's in its rise · ${told(live)}`).to.deep.equal(
      {planet: 'armed', generation: 'rise'});

    const line = await watch(live, appliedAt);
    const said = `timeline ${JSON.stringify(line)} · ${told(live)}`;
    // (a) THE FIELD's TWO LINES — neither is filed: nothing waited for a scene that waited for it.
    expect(theField(live), `the gate's bound and the scene's ceiling are never reached · ${said}`).to.deep.equal({overdue: [], armedQuiet: false});
    // (b) THE PLANET SHOWED — over the rise that hands the screen over, inside the gate's bound — and its scene ended whole.
    expect(line.showAt !== undefined && line.showAt < GATE_BOUND_MS, `the planet shows within the gate's bound (${line.showAt} ms) · ${said}`).to.equal(true);
    expect({ended: terraformed()?.lastEnd, scenes: terraformed()?.nonce}, `one scene, ended by its own phrase · ${said}`).to.deep.equal({ended: 'concluded', scenes: 1});
    // (c) THE FINAL GREENERY's FIRST PRESENTATION comes within its bound, and the server still asks it.
    expect(line.presentedAt !== undefined && line.presentedAt < GATE_BOUND_MS,
      `the final greenery is presented within the gate's bound (${line.presentedAt} ms) · ${said}`).to.equal(true);
    expect(server.seatTruth(viewer).waitingFor, 'the final greenery is still the viewer\'s to answer').to.equal('or');
    expect(generationPhase(live), `the generation scene rose and ended · ${said}`).to.equal('');
    expect(filed(live), `nothing is filed · ${said}`).to.deep.equal([]);
  }

  it('THE CLASS — the viewer passes; MarsBot places the last ocean and passes in the same answer: the planet shows over the rise, the final greenery is presented in its bound, nothing is filed', async () => {
    await theClass();
  });

  it('THE CLASS, BY CONSTRUCTION — the same with the feed «Only involving me»: the bot\'s quiet turns commit at once, the ocean lands under the armed scene — the same verdict', async () => {
    await theClass(new Map([['tm_notification_feed', 'personal']]));
  });

  it('THE CONTROL — the viewer ends a turn; MarsBot places the last ocean, the generation goes on: the planet shows after the landing, nothing is filed', async () => {
    const {live, viewer} = await atTheBrink('price-fold-bot-second');
    // (one action behind: the wheel's pass is grey, «Пропустить ход» ends the turn — the gesture's own reading)
    await theTurnEndsByTheWheel(live, viewer);
    const asked = await modelOf(viewer);
    expect({terraformed: asked.game.isTerraformed, oceans: asked.game.oceans, phase: asked.game.phase, asked: asked.waitingFor?.type, final: asked.waitingFor?.finalGreeneryPrompt !== undefined},
      'the premise: the bot\'s one turn placed the last ocean, the viewer holds its action menu again').to.deep.equal(
      {terraformed: true, oceans: MAX_OCEAN_TILES, phase: 'action', asked: 'or', final: false});
    expect(await live.until(() => live.view()?.game.isTerraformed === true, 15_000, 20), `the page applies the finished planet · ${told(live)}`).to.equal(true);
    const appliedAt = live.clock.now();
    expect(live.view()?.productionIncome, 'the premise: no production rides this answer').to.equal(undefined);

    const line = await watch(live, appliedAt);
    const said = `timeline ${JSON.stringify(line)} · ${told(live)}`;
    expect(line.generation, `the premise: the generation scene never stands · ${said}`).to.deep.equal(['']);
    expect(theField(live), `no bound, no ceiling · ${said}`).to.deep.equal({overdue: [], armedQuiet: false});
    expect(line.showAt !== undefined && line.showAt < GATE_BOUND_MS, `the planet shows (${line.showAt} ms) · ${said}`).to.equal(true);
    expect({ended: terraformed()?.lastEnd, scenes: terraformed()?.nonce}, `one scene, ended by its own phrase · ${said}`).to.deep.equal({ended: 'concluded', scenes: 1});
    expect(server.seatTruth(viewer).phase, 'the generation goes on').to.equal('action');
    expect(filed(live), `nothing is filed · ${said}`).to.deep.equal([]);
  });
});
