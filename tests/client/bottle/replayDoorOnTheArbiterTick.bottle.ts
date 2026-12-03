/*
 * THE ARBITER JUDGES THE SCREEN AS THE WAIT GRAPH'S DOORS LEFT IT (#261 · #262 · #263 — `liveness/stall/unserved/
 * projectcard/hand:browse/stranded`, the e2e `console-wait-graph-dead-end` red once in 16 on CI).
 *
 * One supervisor pass reads the screen (its signature, whether anything accepts), then runs the wait graph, whose doors
 * act at once, then asks the arbiter. A play-from-hand question stripped of its hand is a dead end; its door
 * («question-open») stands the hand again and its opening begins. When the arbiter's grace for a stranded question ran
 * out in that same pass, it judged the screen it had read BEFORE the door: the same signature, nothing accepting. It
 * called a stall, and its ladder's foreground rung ended the hand's opening a few milliseconds old.
 *
 * Two timers decide whether the two fall in one pass: the leak detector's tick (which latches «stranded») and the
 * supervisor's. Each re-arms after its own tick, so the gap between them wanders in a browser. When the supervisor's
 * look sees the strand before the detector's tick does, the door and the grace meet in one pass, every time. Here the
 * detector's tick is set half a second ahead of the supervisor's, and the strand is put on either side of it: before
 * both ticks (the control — the door acts a pass before the grace) and between them (the case). The road is the e2e's:
 * WG Project played from the hand, Ecology Experts picked, its play from the hand served by the hand in the same flow.
 * The strand is what the e2e's seam does: the hand's frame taken off the stack, nothing set aside. (A question asked
 * off-turn is no such case: the hand serves it on a loan, and when the hand leaves the loan goes back to the plate.)
 * The law: the door's opening plays, and nothing is filed beside the strand's own word.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

type FieldBeat = {at: number};

describe('THE ARBITER JUDGES THE SCREEN AS THE DOORS LEFT IT — a door acting in the pass the grace runs out', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let bottle: ConsoleBottle | undefined;
  afterEach(async () => {
    await bottle?.dispose();
    bottle = undefined;
  });

  const server = bottleServer();
  const win = (): {__conFieldRecorder?: () => {heartbeats: Array<FieldBeat>}} =>
    (globalThis as unknown as {window: {__conFieldRecorder?: () => {heartbeats: Array<FieldBeat>}}}).window;
  /** When the supervisor's last pass ran (its field heartbeat's own stamp). */
  const lastPassAt = (): number | undefined => win().__conFieldRecorder?.().heartbeats.at(-1)?.at;
  const told = (live: ConsoleBottle): string => `frames [${live.frames().join(' > ')}] bar «${live.bar().slice(0, 80)}» asked ${live.view()?.waitingFor?.type ?? 'nothing'} · ` +
    live.lines().filter((l) => /\[wait-graph\]|\[liveness\]|STRANDED|question|set aside|mandatory/i.test(l)).slice(-12).map((l) => l.slice(0, 220)).join(' ‖ ');

  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  async function press(live: ConsoleBottle, key: BottleKey, ms: number): Promise<void> {
    await live.press(key);
    await live.advance(ms);
  }
  /** The cursor walked until `where()` reads `target`, turning round at a wall (a hop that moves nothing). */
  async function walkTo(live: ConsoleBottle, where: () => string, target: string): Promise<boolean> {
    let key: BottleKey = 'ArrowRight';
    for (let i = 0; i < 16 && where() !== target; i++) {
      const before = where();
      await press(live, key, 350);
      if (where() === before) {
        key = key === 'ArrowRight' ? 'ArrowLeft' : 'ArrowRight';
      }
    }
    return where() === target;
  }

  /**
   * The e2e's road (`console-wait-graph-dead-end`): WG Project played from the hand, Ecology Experts picked from its
   * draw, and its play from the hand asked of the server, served by the hand inside the same flow; nothing plays.
   */
  async function handServesTheQuestion(): Promise<ConsoleBottle> {
    const live = await bootBottle(await server.bootFixture('ecology-experts-wg'));
    bottle = live;
    await live.advance(4_000);
    await press(live, 'Period', 600);
    await press(live, 'Enter', 1_600);
    expect(live.frames().map((f) => f.split(':')[0]), `the player looks at their hand · ${told(live)}`).to.deep.equal(['hand']);
    const handCard = (): string => doc().querySelector('.con-cards__slot--focused[data-zoom-slot], .con-hand__slot--selected[data-zoom-slot]')?.getAttribute('data-zoom-slot') ?? '';
    expect(await walkTo(live, handCard, 'WG Project'), `WG Project is focused (on «${handCard()}») · ${told(live)}`).to.equal(true);
    await press(live, 'Enter', 900);
    const pick = (): boolean => doc().querySelector('.con-hand__outcome .con-deckpick--play[data-flow="choosing"]') !== null;
    for (let i = 0; i < 12 && !pick(); i++) {
      await press(live, 'Enter', 900);
      await live.until(pick, 3_000, 50);
    }
    expect(pick(), `the prelude pick stands in the hand · ${told(live)}`).to.equal(true);
    const picked = (): string => doc().querySelector('.con-deckpick .con-cards__slot--focused')?.getAttribute('data-deckpick-slot') ?? '';
    expect(await walkTo(live, picked, 'Ecology Experts'), `Ecology Experts is focused (on «${picked()}») · ${told(live)}`).to.equal(true);
    await press(live, 'Enter', 400);
    await press(live, 'Period', 300);
    expect(await live.until(() => server.seatTruth(live.seatId).waitingFor === 'projectCard', 20_000, 50), `the server asks the play from the hand · ${told(live)}`).to.equal(true);
    expect(await live.until(() => live.view()?.waitingFor?.type === 'projectCard' && doc().querySelector('.con-hand') !== null, 40_000, 50),
      `the hand serves the question · ${told(live)}`).to.equal(true);
    expect(await live.until(() => live.pageModules.animationHold.activeAnimationHoldLabels().length === 0, 60_000, 50),
      `nothing plays before the strand (holds: ${live.pageModules.animationHold.activeAnimationHoldLabels().join(', ')})`).to.equal(true);
    await live.advance(2_000);
    expect(live.liveness().defects.map((d) => d.cls), 'the served question is nobody\'s defect').to.deep.equal([]);
    return live;
  }

  type DoorPass = {quietMs: number, stranded: string | undefined, unjudged: boolean};
  const cures = (): Array<{at: number}> => (win() as unknown as {__conWaitGraph?: () => {cures: Array<{at: number}>}}).__conWaitGraph?.().cures ?? [];

  /**
   * The leak detector's tick is set `ahead` ms before the supervisor's, and the hand is taken `strandAfter` ms after a
   * supervisor's pass; then twelve seconds pass. Returns what the arbiter stood on in the pass the door acted in, read
   * at once (before the next pass): how long the screen had stood still, the detector's latch, and whether the pass
   * was left unjudged.
   */
  async function strand(live: ConsoleBottle, ahead: number, strandAfter: number): Promise<DoorPass | undefined> {
    const before = lastPassAt();
    expect(before, 'the supervisor\'s passes are stamped').to.not.equal(undefined);
    expect(await live.until(() => lastPassAt() !== before, 2_000, 1), 'a supervisor\'s pass is seen').to.equal(true);
    const pass = lastPassAt()!;
    const detector = live.pageModules.consoleLeakDetector;
    // The detector's tick restarted (it runs once at its start, then every second): `ahead` ms before the next pass.
    await live.advance(pass + 1_000 - ahead - Date.now());
    detector.stopConsoleLeakDetector();
    detector.startConsoleLeakDetector(() => live.view());
    // The strand, `strandAfter` ms after the next pass: the hand's frame leaves, the question stays asked, nothing set aside.
    await live.advance(pass + 1_000 + strandAfter - Date.now());
    const stack = live.pageModules.consoleWorkspaceStack;
    expect(stack.workspaceStackTop()?.kind, told(live)).to.equal('hand');
    // (The cures are a list of at most forty, read as a copy: a new one is a new LAST entry, compared by its contents.)
    const lastCure = (): string => JSON.stringify(cures().at(-1) ?? null);
    const curedBefore = lastCure();
    stack.popWorkspaceFrame();
    let door: DoorPass | undefined;
    for (let ms = 0; ms < 12_000; ms += 50) {
      await live.advance(50);
      if (door === undefined && lastCure() !== curedBefore) {
        const arbiter = live.pageModules.consoleLiveness.livenessStateSnapshot();
        door = {quietMs: (cures().at(-1)?.at ?? 0) - arbiter.progressAt, stranded: live.pageModules.consoleLeakDetector.leakDetectorState.stranded?.inputType, unjudged: arbiter.unjudged};
      }
    }
    return door;
  }

  const cured = (live: ConsoleBottle): Array<string> => live.lines().filter((l) => /\[wait-graph\] cure dead-end at question:projectCard#\d+ through «question-open» — reopened/.test(l));
  const stalls = (live: ConsoleBottle): Array<string> => live.lines().filter((l) => l.includes('[liveness] stall') || l.includes('expired animation:hand-open'));
  const GRACE_MS = 4_000;

  for (const [name, strandAfter, meets] of [
    ['the control: the strand before both ticks', 300, false],
    ['the case: the strand between the detector\'s tick and the supervisor\'s', 700, true],
  ] as const) {
    it(`${name} — the door stands the hand again, its opening plays, nothing is filed`, async () => {
      const live = await handServesTheQuestion();
      expect(live.pageModules.consoleLiveness.LIVENESS_STRANDED_GRACE_MS, 'the grace this replay is timed on').to.equal(GRACE_MS);
      const door = await strand(live, 500, strandAfter);
      expect(cured(live), `the dead end is cured once, through its door · ${told(live)}`).to.have.length(1);
      // THE WITNESS THAT THE DANGEROUS PASS HAPPENED (or, in the control, did not): in the case the door acts in the very
      // pass the stranded question's grace runs out, the detector's latch set; in the control it acts a pass before.
      // (On this clock the case meets the grace exactly — a replay that drifted off it would pass on main's order too.)
      expect(door !== undefined && door.quietMs >= GRACE_MS && door.stranded === 'projectCard', `the door's pass meets the grace with the latch set: ${JSON.stringify(door)}`)
        .to.equal(meets);
      expect(stalls(live), 'the arbiter calls no stall, and no rung ends the opening').to.deep.equal([]);
      expect(door?.unjudged, 'the door\'s pass is left unjudged exactly when a stall was due in it').to.equal(meets);
      expect(live.frames().map((f) => f.split(':')[0]), `the hand stands for the question · ${told(live)}`).to.deep.equal(['hand']);
      // (The strand is planted, and the leak detector says so: that word is the plant's, not a defect of the cure.)
      expect(live.liveness().defects.map((d) => d.cls), 'beside the strand\'s own word nothing is filed').to.deep.equal(['console-leak-detector/stranded-prompt/projectcard']);
    });
  }
});
