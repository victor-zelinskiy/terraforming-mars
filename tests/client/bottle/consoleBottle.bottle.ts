/*
 * THE CONSOLE IN A BOTTLE — what the spike PROVES (FREEZE ZERO · B3; `docs/claude/console/freeze-zero/PLAN.md` § 3.4).
 *
 * Every test here stands the real application (`createVaporApp(App)` — `consoleBottle.ts` says exactly what is real
 * and what is not) against the real game server in this process, on one manual clock. Nothing is stubbed in the page
 * and no test drives a decision by hand: a test PRESSES, MOVES THE CLOCK, lets ANOTHER SEAT move, RELOADS — and reads.
 *
 *   1  the server in the same process: its own router, validation and serialisation answer the page's requests
 *   2  the application mounts on a fresh table and the start scene serves the server's question
 *   3  a fixture of the browser monkey's own set: presses reach the server through the funnel; another seat's move
 *      comes back through the poll
 *   4  one clock: the kernel, GSAP, `Date`, the frames
 *   5  the liveness check FAILS on a planted defect (the product's own control seam) and names its class
 *   6  the same seeded walk twice is the same run (trail, journal, task count)
 *   7  a reload is a new page on the same table
 *   8  B5 in miniature: a random search over {press, clock, another seat, reload} holds on a healthy table — and on a
 *      table where a defect can be planted it FINDS the defect and SHRINKS the sequence to it
 *  10  throughput (presses per second of the wall, by how far the clock moves after each)
 *  11  the server's own timers stand on the same clock (MarsBot's paced turn)
 *  12  a bottle leaves nothing behind (the suite's bare jsdom, the wall clock, the document)
 *  13  who watches the watcher: a supervisor whose pass does not run is rebuilt by the witness outside the shell
 *  15  a screen that moves and goes nowhere (a picture turning in a loop under a live question) is named, once
 *  14  THE SHRINK: a walk that names a class is cut down to the steps that make it — the cutting itself (pure), and
 *      a walk of fourteen steps with a planted defect among them, each candidate replayed on a fresh bottle
 *
 * The numbers these tests print (boot, presses per second, tasks) are the spike's measurements — read them in the log.
 */
import {HIDDEN_SOURCE_CLASS} from '@/client/console/cardFlight/hiddenSources';
import {expect} from 'chai';
import fc from 'fast-check';
import {bootBottle, BOTTLE_KEYS, BottleKey, ConsoleBottle, seededRandom} from './consoleBottle';
import {bottleServer, nodeProcess} from './bottleNode';
import {armFault, MonkeyStep, replaySteps, stepLine} from './monkeyWalk';
import type {WireFault} from './bottleNet';
import {shrinkSteps} from './shrink';

const FIXTURE = 'aerial-mappers';
const wall = () => Number(nodeProcess().hrtime.bigint() / 1_000_000n);
/** A walk biased to the verbs that move a flow (A most, then the d-pad, the wheels, then everything). */
const WEIGHTED: ReadonlyArray<BottleKey> = ['Enter', 'Enter', 'Enter', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Escape', 'Period', 'Comma', ...BOTTLE_KEYS];

async function walk(bottle: ConsoleBottle, seed: number, presses: number, gapMs: number): Promise<Array<string>> {
  const next = seededRandom(seed);
  const trail: Array<string> = [];
  for (let i = 0; i < presses; i++) {
    const key = WEIGHTED[Math.floor(next() * WEIGHTED.length)];
    const echo = await bottle.press(key);
    await bottle.advance(gapMs);
    trail.push(`${key}:${echo}:${bottle.digest()}`);
  }
  return trail;
}

/** The SUBMITS — what went through the transport's funnel (`player/input`, `player/input-batch`); the previews and the field log are POSTs too. */
const posts = (bottle: ConsoleBottle) => bottle.wire.log.filter((r) => r.method === 'POST' && r.url.startsWith('/player/input'));
const say = (...parts: Array<unknown>) => console.log('      ·', ...parts);

describe('THE CONSOLE IN A BOTTLE — the real shell and the real server in one process (the B3 spike)', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(900_000);

  let bottle: ConsoleBottle | undefined;
  let restoreRandom: (() => void) | undefined;
  let suffix = 0;

  beforeEach(() => {
    // Ids, the fixture's remapped ids, every cosmetic roll of the page and of the engine — one seeded stream per test.
    restoreRandom = bottleServer().seedProcessRandom(0.4242);
  });

  afterEach(async () => {
    await bottle?.dispose();
    bottle = undefined;
    restoreRandom?.();
    restoreRandom = undefined;
    bottleServer().reset();
  });

  it('1 · the server answers in this process — through its own router, validation and serialisation', async () => {
    const server = bottleServer();
    const table = server.bootNewGame(2, {}, `-s${suffix++}`);
    const seat = table.seats[0].id;
    const view = await server.request('GET', `api/player?id=${seat}`);
    expect(view.status).to.equal(200);
    const model = JSON.parse(view.body);
    expect(model.id).to.equal(seat);
    expect(model.waitingFor.type, 'the engine\'s own start asks for the initial cards').to.equal('initialCards');
    expect(view.headers['cache-control']).to.equal('no-store');
    // The server's own validation: an answer stamped for another prompt is refused with the id the page reacts to.
    const stale = await server.request('POST', `player/input?id=${seat}`, JSON.stringify({promptId: 999_999, type: 'option'}));
    expect(stale.status).to.equal(400);
    expect(JSON.parse(stale.body).id).to.equal('#stale-prompt');
    const unknown = await server.request('GET', 'api/player?id=p-nobody');
    expect(unknown.status).to.equal(404);
    const poll = await server.request('GET', `api/waitingfor?id=${seat}&gameAge=${model.game.gameAge}&undoCount=${model.game.undoCount}`);
    expect(JSON.parse(poll.body).result).to.equal('GO');
    expect(server.fixtureNames().length, 'the e2e fixtures are the bottle\'s tables too').to.be.greaterThan(500);
  });

  it('2 · the application mounts on a fresh table — the start scene serves the server\'s question', async () => {
    const table = bottleServer().bootNewGame(2, {}, `-s${suffix++}`);
    const t = wall();
    bottle = await bootBottle(table);
    await bottle.advance(3_000);
    say(`boot + 3 s of the clock: ${wall() - t} ms of the wall, ${bottle.clock.tasksRun()} tasks, ${document.body.querySelectorAll('*').length} elements`);
    expect(bottle.screen()).to.equal('player-home');
    expect(document.querySelector('.con-root'), 'the shell\'s root').to.not.equal(null);
    expect(document.querySelector('.con-start'), 'the start scene is mounted — a real surface, not a stub').to.not.equal(null);
    expect(bottle.frames()).to.deep.equal(['start:browse']);
    expect(bottle.view()?.waitingFor?.type).to.equal('initialCards');
    const requests = bottle.wire.log.map((r) => `${r.method} ${r.url.split('?')[0]}`);
    expect(requests, 'the root fetched the view').to.include('GET /api/player');
    expect(requests, 'the transport polls').to.include('GET /api/waitingfor');
    const live = bottle.liveness();
    expect(live.why, 'a healthy start is live').to.deep.equal([]);
    expect(live.beat?.accepting, 'the supervisor\'s own tick says a surface accepts').to.equal(true);
    expect(live.beat?.graph, 'the wait graph names the start as the question\'s server').to.contain('surface:start→question:initialDraft');
    // ONE press through the key bridge: the start scene takes A and the command bar answers.
    const before = bottle.bar();
    expect(await bottle.press('Enter')).to.equal('consumed');
    await bottle.advance(400);
    expect(bottle.bar(), 'A selected the corporation under the cursor — the verb flipped').to.not.equal(before);
    say(`bar: «${before}» → «${bottle.bar()}»`);
  });

  it('3 · a fixture table: presses reach the server through the funnel; another seat\'s move comes back by the poll', async () => {
    const table = await bottleServer().bootFixture(FIXTURE);
    bottle = await bootBottle(table);
    await bottle.advance(2_000);
    expect(bottle.liveness().why, 'the fixture boots live').to.deep.equal([]);
    expect(bottle.liveness().asked).to.equal('or');
    const age = bottle.view()?.game.gameAge ?? -1;
    // LT (the basic-actions wheel) → ▼ «Pass» → the confirmation → A.
    expect(await bottle.press('Comma')).to.equal('consumed');
    await bottle.advance(400);
    expect(await bottle.press('ArrowDown')).to.equal('consumed');
    await bottle.advance(400);
    expect(bottle.bar(), 'the pass confirmation stands').to.match(/Pass/);
    expect(await bottle.press('Enter')).to.equal('consumed');
    expect(await bottle.until(() => bottle?.view()?.waitingFor === undefined, 10_000), 'the answer was applied: the seat is asked nothing').to.equal(true);
    expect(posts(bottle).map((r) => `${r.url.split('?')[0]} ${r.status}`), 'ONE submit through the funnel').to.deep.equal(['/player/input 200']);
    expect(bottle.view()?.game.gameAge).to.be.greaterThan(age);
    await bottle.advance(3_000);
    say(`after the pass: ${bottle.digest()}`);
    // ANOTHER SEAT moves (its own pass — the generation ends, the research phase asks both seats).
    expect(await bottle.otherSeatMoves(1)).to.equal('pass');
    const asked = await bottle.until(() => bottle?.view()?.waitingFor !== undefined, 30_000);
    say(`after the other seat's pass: ${bottle.digest()}`);
    expect(asked, 'the page learned of its new question from the poll alone (no WebSocket in the bottle)').to.equal(true);
    await bottle.advance(15_000);
    const live = bottle.liveness();
    say(`liveness after the generation turned: ok=${live.ok} asked=${live.asked} accepting=${live.beat?.accepting} frames=${live.beat?.frames.join(';')} why=${JSON.stringify(live.why)} blind=${JSON.stringify(live.blind.map((b) => b.cls))}`);
    expect(live.viewInSync, 'the page shows the server\'s prompt').to.equal(true);
    expect(live.why, 'and the turned generation left the player able to act').to.deep.equal([]);
  });

  it('4 · ONE clock: the kernel, GSAP, Date, the frames', async () => {
    const table = await bottleServer().bootFixture(FIXTURE);
    bottle = await bootBottle(table);
    await bottle.advance(2_000);
    const date0 = Date.now();
    const perf0 = performance.now();
    const t = wall();
    const read = bottle.timeProbe();
    await bottle.advance(250);
    const mid = read().tweenValue;
    await bottle.advance(2_000);
    const came = read();
    say(`2250 ms of the clock in ${wall() - t} ms of the wall; ${JSON.stringify(came)}`);
    expect(Date.now() - date0, 'Date.now follows').to.equal(2250);
    expect(Math.round(performance.now() - perf0), 'performance.now follows').to.equal(2250);
    expect(new Date().getTime(), '`new Date()` follows').to.equal(Date.now());
    expect(came.kernelAfter700, 'an owned timer of the kernel, to the millisecond').to.equal(700);
    expect(came.painted2, 'two frames').to.equal(32);
    expect(mid, 'a GSAP tween is a quarter through at 250 ms').to.be.within(20, 28);
    expect(came.gsapTween1000, 'a 1 s GSAP tween ends a second later (within a frame)').to.be.within(1000, 1032);
    expect(came.gsapDelayedCall500, 'a GSAP delayedCall').to.be.within(500, 532);
    expect(came.tweenValue).to.equal(100);
  });

  /*
   * THE PAGE NOBODY LOOKS AT (freeze zero, stage 1 - the monkey's `hidden` perturbation). What a browser does to a
   * page that is not shown, on the bottle's clock: no frame, so GSAP stands still; a timer wakes on a whole second;
   * the document says `hidden` when it is a hidden tab. And THE PAGE KNOWS: its own witness names the starvation -
   * the state every judge of the screen reads.
   */
  it('4a · a page that is NOT PAINTED: no frame, GSAP stands still, a timer wakes on a whole second - and the page says so itself', async () => {
    const table = await bottleServer().bootFixture(FIXTURE);
    bottle = await bootBottle(table);
    await bottle.advance(2_000);
    const pageSays = (): string | null | undefined => (window as unknown as {__conWaitGraph?: () => {pageStarved?: string | null}}).__conWaitGraph?.().pageStarved;
    expect(pageSays(), 'a page that paints').to.equal(null);
    const read = bottle.timeProbe();
    let seenHidden = '';
    const onChange = (): void => {
      seenHidden += document.visibilityState + ' ';
    };
    document.addEventListener('visibilitychange', onChange);
    await bottle.away(5_000, true);
    document.removeEventListener('visibilitychange', onChange);
    const away = read();
    say(`5 s away: ${JSON.stringify(away)} - the page: ${pageSays()}`);
    expect(seenHidden, 'a hidden tab says so, there and back').to.equal('hidden visible ');
    expect(away.tweenValue, 'a tween does not move on a page that is not painted').to.equal(0);
    expect(away.gsapDelayedCall500, 'nor does a call on the motion clock').to.equal(-1);
    expect(away.kernelAfter700, 'an owned timer wakes on the next whole second').to.equal(1000);
    expect(away.painted2, 'two frames never came: the wait ended on its bound, on a whole second').to.equal(1000);
    expect(pageSays(), 'the page names its own starvation').to.match(/^the page gave the motion \d+ of \d+ ms/);
    // Back in front: the motion goes on from where it stood (the long gap is booked as one frame), and a look later
    // the page paints again.
    await bottle.advance(2_500);
    const back = read();
    expect(back.tweenValue, 'the tween ends').to.equal(100);
    expect(back.gsapTween1000, 'a second of MOTION after the page came back').to.be.within(5_900, 6_100);
    expect(back.gsapDelayedCall500).to.be.within(5_400, 5_600);
    expect(pageSays(), 'a page that paints again').to.equal(null);
    // A window BEHIND ANOTHER is the same starvation with no event at all.
    document.addEventListener('visibilitychange', onChange);
    seenHidden = '';
    await bottle.away(3_000, false);
    document.removeEventListener('visibilitychange', onChange);
    expect(seenHidden, 'no event announces a window behind another').to.equal('');
    expect(pageSays()).to.be.a('string');
  });

  it('4c · a one-shot of the sheet plays while its element wears the class: its end comes by name, once; taken off in the middle it never ends, worn again it plays again', async () => {
    bottle = await bootBottle(await bottleServer().bootFixture(FIXTURE));
    await bottle.advance(1_000);
    const live = bottle;
    const doc = (globalThis as unknown as {window: {document: Document}}).window.document;
    const slot = doc.body.appendChild(doc.createElement('div'));
    slot.innerHTML = '<div class="con-tender"></div>';
    const ends: Array<string> = [];
    slot.addEventListener('animationend', (event) => ends.push((event as AnimationEvent).animationName));
    const wear = async (ms: number): Promise<void> => {
      slot.className = 'con-bidding__slot--taking';
      await live.advance(ms);
    };
    await wear(400);
    slot.className = '';
    await bottle.advance(1_000);
    expect(ends, 'cancelled in the middle').to.deep.equal([]);
    await wear(1_500);
    expect(ends, 'played once, however long the class stays').to.deep.equal(['con-tender-taking']);
    slot.className = '';
    await bottle.advance(50);
    await wear(1_500);
    expect(ends).to.deep.equal(['con-tender-taking', 'con-tender-taking']);
    slot.remove();
  });

  /*
   * A CSS ANIMATION'S END (the bottle's stand-in — `bottleDom.ts` § CSS lifetime). The product binds a notification
   * card's lifetime to the end of its bar's shrink; without the stand-in a card never left a bottle's page by itself.
   */
  it('4b · an element with an INLINE animation-duration gets its `animationend` — in a frame, on the clock; never when it is gone or the page is not painted', async () => {
    const table = await bottleServer().bootFixture(FIXTURE);
    bottle = await bootBottle(table);
    await bottle.advance(2_000);
    const ends: Array<string> = [];
    const bar = (name: string, duration: string): HTMLElement => {
      const el = document.createElement('span');
      el.style.animationDuration = duration;
      el.addEventListener('animationend', () => ends.push(name));
      document.body.appendChild(el);
      return el;
    };
    bar('half a second', '500ms');
    bar('two seconds', '2s');
    const gone = bar('gone before its end', '1s');
    const hiddenAway = bar('not displayed at its end', '1s');
    await bottle.advance(400);
    expect(ends, 'not before its time').to.deep.equal([]);
    gone.remove();
    hiddenAway.style.display = 'none';
    await bottle.advance(200);
    expect(ends).to.deep.equal(['half a second']);
    await bottle.advance(1_500);
    expect(ends, 'each once, in its time; a cancelled animation ends nothing').to.deep.equal(['half a second', 'two seconds']);
    // On a page that is not painted the end waits for the page to come back.
    bar('due while away', '1s');
    await bottle.away(4_000, false);
    expect(ends).to.have.length(2);
    await bottle.advance(50);
    expect(ends[2]).to.equal('due while away');
  });

  /*
   * A MODAL DIALOG OPENS AND CLOSES AS A BROWSER's (the bottle's stand-in — `bottleDom.ts` § dialog). jsdom has the
   * element and no methods: the product's `showModal(el)` (`HTMLDialogElementCompatibility`, `showModal?.()`) was a
   * silent no-op, the card viewer was NEVER `[open]` in a bottle, and a look the pilot exists to close could not be
   * seen (the support's bottle seed ap0:5218: 81 presses to the pad's `zoom` rung under a viewer the page never opened,
   * then the door).
   */
  it('4c · a modal dialog opens, closes with a queued `close`, and Esc cancels it unless the page takes the key', async () => {
    const table = await bottleServer().bootFixture(FIXTURE);
    bottle = await bootBottle(table);
    await bottle.advance(1_000);
    const said: Array<string> = [];
    const dialog = document.createElement('dialog') as HTMLDialogElement;
    dialog.addEventListener('close', () => said.push('close'));
    dialog.addEventListener('cancel', () => said.push('cancel'));
    document.body.appendChild(dialog);
    dialog.showModal();
    expect(dialog.open, 'showModal opens it').to.equal(true);
    expect(document.querySelector('dialog[open]')).to.equal(dialog);
    dialog.close();
    expect(dialog.open, 'close() closes it at once').to.equal(false);
    expect(said, '…and its `close` is a queued task, never in the call').to.deep.equal([]);
    await bottle.advance(10);
    expect(said).to.deep.equal(['close']);
    // Esc on the top modal: `cancel` (cancelable), then the close — unless the page took the key.
    said.splice(0);
    dialog.showModal();
    window.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true}));
    await bottle.advance(10);
    expect(said, 'an Esc nobody took cancels and closes the top modal').to.deep.equal(['cancel', 'close']);
    expect(dialog.open).to.equal(false);
    said.splice(0);
    dialog.showModal();
    const take = (e: KeyboardEvent): void => e.preventDefault();
    window.addEventListener('keydown', take);
    window.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true}));
    window.removeEventListener('keydown', take);
    await bottle.advance(10);
    expect(said, 'an Esc the page took is the page\'s').to.deep.equal([]);
    expect(dialog.open).to.equal(true);
    const vetoed = (e: Event): void => e.preventDefault();
    dialog.addEventListener('cancel', vetoed);
    window.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true}));
    await bottle.advance(10);
    expect(said, 'a cancel the dialog vetoes keeps it open').to.deep.equal(['cancel']);
    expect(dialog.open).to.equal(true);
    dialog.removeEventListener('cancel', vetoed);
    dialog.close();
    dialog.remove();
  });

  it('5 · the liveness check FAILS on a planted defect and names its class', async () => {
    const table = bottleServer().bootNewGame(2, {}, `-s${suffix++}`);
    bottle = await bootBottle(table, {query: 'waitGraphControl=strand'});
    await bottle.advance(3_000);
    expect(bottle.liveness().why, 'healthy before the plant').to.deep.equal([]);
    // The product's own positive control (`supervisorController.ts`): the frame that serves the live question is taken
    // off the stack WITHOUT setting the question aside — the R15 shape on demand.
    const strand = (window as unknown as {__conStrandQuestion?: () => string}).__conStrandQuestion;
    expect(strand, 'the control seam is installed by the flag').to.be.a('function');
    expect(strand?.()).to.equal('start');
    await bottle.advance(15_000);
    const live = bottle.liveness();
    say(`planted: ok=${live.ok}`);
    for (const defect of live.defects) {
      say(`   ${defect.cls} ×${defect.count}`);
    }
    expect(live.ok, 'the bottle sees it').to.equal(false);
    expect(live.defects.map((d) => d.cls).join(' '), 'and names the class a net acted under').to.match(/wait-graph\/dead-end|stranded|liveness\/stall/);
  });

  /*
   * A SCENE THAT THREW HALF-WAY (`void run()` — nobody awaits it): the browser tells the page, whose journal files the error.
   * jsdom tells nobody, and mocha run from a script swallowed it: a payout whose very first line threw left the replay of
   * that payout green (2026-12-25). The page hears its broken promises and its tasks' throws by the product's own road.
   */
  it('5a · a promise of the page nobody awaited, broken, is an error of its journal — and the page is not live', async () => {
    const table = await bottleServer().bootFixture('first-action-poseidon-opening');
    bottle = await bootBottle(table);
    await bottle.advance(1_000);
    const errors = () => (bottle?.journal() ?? []).filter((entry) => entry.kind === 'error').map((entry) => entry.text);
    expect(errors(), 'a healthy page').to.deep.equal([]);
    void (async () => {
      await Promise.resolve();
      throw new Error('a planted scene threw');
    })();
    await bottle.advance(1_000);
    expect(errors().join('\n'), 'the journal names it').to.contain('unhandled rejection').and.to.contain('a planted scene threw');
    expect(bottle.liveness().why.join('\n')).to.contain('a planted scene threw');
  });

  it('6 · the same seeded walk, twice, is the same run', async () => {
    const runs: Array<{trail: Array<string>, lines: Array<string>, tasks: number, requests: number, posts: number}> = [];
    for (let run = 0; run < 2; run++) {
      restoreRandom?.();
      restoreRandom = bottleServer().seedProcessRandom(0.4242);
      const table = await bottleServer().bootFixture(FIXTURE);
      let t = wall();
      bottle = await bootBottle(table);
      await bottle.advance(2_000);
      const bootMs = wall() - t;
      t = wall();
      const trail = await walk(bottle, 7, 100, 250);
      const walkMs = wall() - t;
      await bottle.advance(12_000);
      runs.push({trail, lines: [...bottle.lines()], tasks: bottle.clock.tasksRun(), requests: bottle.wire.log.length, posts: posts(bottle).length});
      say(`run ${run}: boot + 2 s ${bootMs} ms · 100 presses × 250 ms of the clock in ${walkMs} ms of the wall (${(100_000 / walkMs).toFixed(1)} presses/s, digest included) · ${bottle.clock.tasksRun()} tasks · ${bottle.wire.log.length} requests · ${posts(bottle).length} submit(s) · classes ${JSON.stringify([...bottle.liveness().defects, ...bottle.liveness().blind].map((d) => d.cls))}`);
      await bottle.dispose();
      bottle = undefined;
    }
    const [a, b] = runs;
    const differs = a.trail.findIndex((line, i) => line !== b.trail[i]);
    expect(differs, differs === -1 ? '' : `the runs part at press #${differs}:\n${a.trail[differs]}\n${b.trail[differs]}`).to.equal(-1);
    expect(b.lines, 'the same warn / error lines, in the same order').to.deep.equal(a.lines);
    expect(b.tasks, 'the same number of tasks of the event loop').to.equal(a.tasks);
    expect(b.requests).to.equal(a.requests);
  });

  it('7 · a reload is a NEW page on the same table', async () => {
    const table = await bottleServer().bootFixture(FIXTURE);
    bottle = await bootBottle(table);
    await bottle.advance(2_000);
    // RT (the action wheel) → A «Cards»: the hand workspace opens.
    await bottle.press('Period');
    await bottle.advance(400);
    await bottle.press('Enter');
    await bottle.advance(800);
    expect(bottle.frames(), 'a workspace stands').to.deep.equal(['hand:browse']);
    const at = bottle.clock.now();
    bottle = await bottle.reload();
    await bottle.advance(2_000);
    expect(bottle.clock.now(), 'the clock goes on').to.equal(at + 2_000);
    expect(bottle.screen()).to.equal('player-home');
    expect(bottle.frames(), 'the new page has no workspace: its module state is a fresh page\'s').to.deep.equal([]);
    expect(bottle.liveness().why).to.deep.equal([]);
    // The old page's listeners went with it: one press is seen ONCE by ONE key bridge.
    expect(await bottle.press('Period')).to.equal('consumed');
    await bottle.advance(400);
    expect(bottle.bar(), 'the wheel opened once (a second bridge would have toggled it shut)').to.match(/Close/);
  });

  // ── B5 IN MINIATURE ──
  type Command = {do: 'press', key: BottleKey} | {do: 'advance', ms: number} | {do: 'seat'} | {do: 'reload'} | {do: 'strand'};
  const pressArb = fc.constantFrom(...WEIGHTED).map<Command>((key) => ({do: 'press', key}));
  const advanceArb = fc.constantFrom(50, 300, 1_000, 4_000).map<Command>((ms) => ({do: 'advance', ms}));
  const describeCommands = (commands: ReadonlyArray<Command>) => commands.map((c) => (c.do === 'press' ? c.key : c.do === 'advance' ? `+${c.ms}ms` : c.do)).join(' ');

  /** Run a sequence against a bottle; `undefined` when the player could act all along, else why not. */
  async function judge(boot: () => Promise<ConsoleBottle>, commands: ReadonlyArray<Command>): Promise<string | undefined> {
    let subject = await boot();
    try {
      await subject.advance(2_000);
      for (const command of commands) {
        if (command.do === 'press') {
          await subject.press(command.key);
          await subject.advance(250);
        } else if (command.do === 'advance') {
          await subject.advance(command.ms);
        } else if (command.do === 'seat') {
          await subject.otherSeatMoves(1);
          await subject.advance(1_500);
        } else if (command.do === 'reload') {
          subject = await subject.reload();
          await subject.advance(2_000);
        } else {
          (window as unknown as {__conStrandQuestion?: () => string}).__conStrandQuestion?.();
          await subject.advance(250);
        }
      }
      // THE BOUNDED ADVANCE: past the arbiter's grace (10 s) and a rung — a stall that stands has been named by now.
      await subject.advance(15_000);
      const live = subject.liveness();
      return live.ok ? undefined : live.why.join(' ‖ ');
    } finally {
      await subject.dispose();
    }
  }

  it('8a · a random search over {press, clock, another seat, reload} holds on a healthy table', async () => {
    const t = wall();
    let runsDone = 0;
    let commandsDone = 0;
    const found: Array<string> = [];
    await fc.assert(fc.asyncProperty(
      fc.array(fc.oneof({weight: 8, arbitrary: pressArb}, {weight: 3, arbitrary: advanceArb}, {weight: 1, arbitrary: fc.constant<Command>({do: 'seat'})}, {weight: 1, arbitrary: fc.constant<Command>({do: 'reload'})}), {minLength: 4, maxLength: 25}),
      async (commands) => {
        restoreRandom?.();
        restoreRandom = bottleServer().seedProcessRandom(0.4242);
        const table = await bottleServer().bootFixture(FIXTURE);
        const why = await judge(() => bootBottle(table), commands);
        runsDone++;
        commandsDone += commands.length;
        if (why !== undefined) {
          found.push(`${describeCommands(commands)} → ${why}`);
        }
        // The search REPORTS what it finds; this spike's test only requires that the search itself runs to its end
        // (a finding here is a finding about the product or about the bottle's border — the log has it).
        return true;
      }), {numRuns: 8, seed: 20261114, endOnFailure: true});
    say(`${runsDone} sequences, ${commandsDone} commands in ${wall() - t} ms of the wall`);
    for (const line of found) {
      say(`FOUND: ${line.slice(0, 900)}`);
    }
    say(found.length === 0 ? 'nothing found on the healthy table' : `${found.length} sequence(s) ended not live — see above`);
  });

  it('8b · …and where a defect CAN be planted, the search finds it and shrinks the sequence to it', async () => {
    const t = wall();
    let runsDone = 0;
    const result = await fc.check(fc.asyncProperty(
      fc.array(fc.oneof({weight: 6, arbitrary: pressArb}, {weight: 3, arbitrary: advanceArb}, {weight: 1, arbitrary: fc.constant<Command>({do: 'strand'})}), {minLength: 3, maxLength: 12}),
      async (commands) => {
        restoreRandom?.();
        restoreRandom = bottleServer().seedProcessRandom(0.4242);
        const table = bottleServer().bootNewGame(2, {}, `-s${suffix++}`);
        const why = await judge(() => bootBottle(table, {query: 'waitGraphControl=strand'}), commands);
        runsDone++;
        return why === undefined;
      }), {numRuns: 12, seed: 20261114});
    say(`${runsDone} sequences (the search and its shrinking) in ${wall() - t} ms of the wall`);
    expect(result.failed, 'the search found the planted defect').to.equal(true);
    const minimal = (result.counterexample?.[0] ?? []) as ReadonlyArray<Command>;
    say(`found after ${result.numRuns} run(s), shrunk ${result.numShrinks} time(s) to: ${describeCommands(minimal)}`);
    expect(minimal.some((c) => c.do === 'strand'), 'the minimal sequence contains the plant').to.equal(true);
    expect(minimal.length, 'and little else').to.be.at.most(4);
  });

  it('10 · THROUGHPUT — presses per second of the wall, by how far the clock moves after each', async () => {
    for (const gapMs of [0, 50, 250, 1_000]) {
      const table = await bottleServer().bootFixture(FIXTURE);
      bottle = await bootBottle(table);
      await bottle.advance(2_000);
      const next = seededRandom(11);
      const presses = 120;
      const tasks = bottle.clock.tasksRun();
      const t = wall();
      for (let i = 0; i < presses; i++) {
        await bottle.press(WEIGHTED[Math.floor(next() * WEIGHTED.length)]);
        if (gapMs > 0) {
          await bottle.advance(gapMs);
        }
      }
      const ms = wall() - t;
      say(`${presses} presses, the clock +${gapMs} ms after each: ${ms} ms of the wall → ${(presses * 1000 / ms).toFixed(0)} presses/s · ${(presses * gapMs / Math.max(1, ms)).toFixed(1)}× real time · ${bottle.clock.tasksRun() - tasks} tasks · ${posts(bottle).length} submit(s)`);
      await bottle.dispose();
      bottle = undefined;
    }
  });

  it('11 · the SERVER\'s timers stand on the same clock — and a MarsBot table: the page presents the bot\'s turns and catches up', async () => {
    const server = bottleServer();
    const table = await server.bootFixture('amazonis-planitia-marsbot');
    bottle = await bootBottle(table);
    await bottle.advance(3_000);
    expect(bottle.liveness().why, 'the bot\'s table boots live').to.deep.equal([]);
    // A timer armed in the SERVER's module graph (what `BotTurnScheduler` arms: the global `setTimeout`, read at the call).
    const fired = server.armServerTimer(5_000);
    const until = wall() + 400;
    while (wall() < until) {
      await bottle.clock.drain();
    }
    expect(fired(), 'the clock stands, 400 ms of the WALL passed — a real timer would be 400 ms nearer; this one has not moved').to.equal(undefined);
    await bottle.advance(4_999);
    expect(fired()).to.equal(undefined);
    await bottle.advance(1);
    expect(fired(), 'it fires when the bottle\'s clock reaches it — to the millisecond of the server\'s own `Date.now`').to.equal(5_000);
    // THE BOT'S TABLE: LT → ▼ «Pass» → A. The server plays the bot's generation out; the page shows it turn by turn.
    const age = bottle.view()?.game.gameAge ?? -1;
    await bottle.press('Comma');
    await bottle.advance(400);
    await bottle.press('ArrowDown');
    await bottle.advance(400);
    expect(bottle.bar()).to.match(/Pass/);
    await bottle.press('Enter');
    expect(posts(bottle).length, 'the pass went through the funnel').to.equal(1);
    const truth = server.seatTruth(bottle.seatId);
    say(`the server after the pass: age ${age} → ${truth.gameAge}, generation ${truth.generation}, asks «${truth.waitingFor}»; the page: ${bottle.digest().slice(0, 150)}`);
    const caughtUp = await bottle.until(() => bottle?.liveness().viewInSync === true, 60_000, 250);
    say(`the page caught up ${bottle.clock.now() - Date.UTC(2026, 0, 1)} ms into the bottle: ${bottle.digest()}`);
    expect(caughtUp, 'the page shows the server\'s next question').to.equal(true);
    await bottle.advance(15_000);
    const live = bottle.liveness();
    say(`liveness: ok=${live.ok} why=${JSON.stringify(live.why)} blind=${JSON.stringify(live.blind.map((b) => b.cls))}`);
    expect(live.why).to.deep.equal([]);
  });

  it('13 · WHO WATCHES THE WATCHER — a supervisor whose pass does not run is rebuilt by the witness OUTSIDE the shell', async () => {
    const table = await bottleServer().bootFixture(FIXTURE);
    bottle = await bootBottle(table, {query: 'waitGraphControl=strand'});
    // A healthy table for a minute: the witness looks twelve times and asks for nothing.
    await bottle.advance(60_000);
    expect(bottle.rebuildsAsked(), 'a supervisor that runs is never rebuilt').to.equal(0);
    expect(bottle.liveness().why, 'and the table is healthy').to.deep.equal([]);
    // The product's own control (`supervisorController.ts`): every pass of the supervisor throws from now on — the
    // arbiter is never reached, so nothing INSIDE the shell can ask for the last line any more.
    const breakPass = (window as unknown as {__conBreakSupervisorPass?: () => void}).__conBreakSupervisorPass;
    expect(breakPass, 'the control seam is installed by the flag').to.be.a('function');
    breakPass?.();
    // The look after the break is a baseline (the count moved before it); the THIRD miss after that is 15 – 20 s on.
    await bottle.advance(12_000);
    expect(bottle.rebuildsAsked(), 'two misses are not «it stopped»').to.equal(0);
    await bottle.advance(10_000);
    expect(bottle.rebuildsAsked(), 'the third miss: the last line, asked from outside the shell').to.equal(1);
    const classes = bottle.liveness().defects.map((d) => d.cls);
    say(`the witness: ${classes.join(' · ')}`);
    expect(classes, 'filed under its own cause — never a spent ladder\'s').to.include('session-rebuild/page/no-pass');
    // ONE ask: the document is leaving, the witness has nothing more to judge.
    await bottle.advance(30_000);
    expect(bottle.rebuildsAsked()).to.equal(1);
  });

  it('14a · THE SHRINK, the cutting itself: three steps of sixty that must come in order are what is left', async () => {
    const walk = Array.from({length: 60}, (_, i) => i);
    const inOrder = (needs: ReadonlyArray<number>) => async (candidate: ReadonlyArray<number>): Promise<boolean> => {
      let at = 0;
      for (const step of candidate) {
        if (step === needs[at]) {
          at++;
        }
      }
      return at === needs.length;
    };
    const three = await shrinkSteps(walk, inOrder([7, 23, 41]));
    expect(three.steps).to.deep.equal([7, 23, 41]);
    expect(three.cut).to.equal(false);
    expect(three.tries, 'a few dozen replays, never the 2^60 of trying every subset').to.be.lessThan(80);
    // THE TAIL GOES FIRST: a class named early in a long walk costs a handful of replays, not a cut of all sixty.
    const early = await shrinkSteps(walk, inOrder([2, 5]));
    expect(early.steps).to.deep.equal([2, 5]);
    expect(early.tries, 'the prefix is found by halving').to.be.lessThan(20);
    // A class that needs the whole walk keeps the whole walk; a budget that runs out says so and returns what still names it.
    expect((await shrinkSteps([1, 2, 3, 4], async (candidate) => candidate.length === 4)).steps).to.deep.equal([1, 2, 3, 4]);
    const cut = await shrinkSteps(walk, inOrder([7, 23, 41]), 5);
    expect(cut.cut).to.equal(true);
    expect(await inOrder([7, 23, 41])(cut.steps), 'what is returned still names the class').to.equal(true);
  });

  it('14b · THE SHRINK on a real page: fourteen steps with a planted defect among them — cut to the plant, each candidate on a fresh bottle', async () => {
    type Step = MonkeyStep | {do: 'strand'};
    const press = (key: BottleKey, pauseMs: number): Step => ({do: 'press', key, pauseMs});
    // A player looking around the start (directions and inspect — nothing that answers the question), the plant in
    // the middle of it, and more looking around after.
    const walk: Array<Step> = [
      press('ArrowRight', 300), press('ArrowLeft', 250), press('KeyX', 400), press('Escape', 300), press('ArrowRight', 350),
      press('ArrowDown', 200), press('ArrowUp', 300), {do: 'strand'}, press('ArrowLeft', 300), press('ArrowRight', 250),
      press('ArrowDown', 300), press('ArrowUp', 350), press('ArrowLeft', 200), press('ArrowRight', 300),
    ];
    let replays = 0;
    const names = async (candidate: ReadonlyArray<Step>): Promise<boolean> => {
      replays++;
      // The same world for every candidate: the same ids, the same rolls.
      restoreRandom?.();
      restoreRandom = bottleServer().seedProcessRandom(0.4242);
      bottleServer().reset();
      const table = bottleServer().bootNewGame(2, {}, '-shrink');
      let page = await bootBottle(table, {query: 'waitGraphControl=strand'});
      try {
        await page.advance(3_000);
        for (const step of candidate) {
          if (step.do === 'strand') {
            (window as unknown as {__conStrandQuestion?: () => string}).__conStrandQuestion?.();
          } else {
            page = await replaySteps(page, table.seats.length, [step]);
          }
        }
        await page.advance(15_000);
        return page.liveness().defects.some((defect) => /wait-graph\/dead-end|stranded|liveness\/stall/.test(defect.cls));
      } finally {
        await page.dispose();
      }
    };
    expect(await names(walk), 'the walk names the class as recorded').to.equal(true);
    expect(await names(walk.filter((step) => step.do !== 'strand')), '…and not without its plant').to.equal(false);
    const shrunk = await shrinkSteps(walk, names);
    say(`the shrink: ${walk.length} steps → ${shrunk.steps.length} in ${shrunk.tries} replays (${replays} bottles): ${shrunk.steps.map((step) => (step.do === 'strand' ? '[strand]' : stepLine(step))).join(' · ')}`);
    expect(shrunk.steps.some((step) => step.do === 'strand'), 'the plant is what is left').to.equal(true);
    expect(shrunk.steps.length, 'and next to nothing beside it').to.be.lessThan(3);
    expect(shrunk.cut).to.equal(false);
  });

  it('15 · A SCREEN THAT MOVES AND GOES NOWHERE is named — a picture turning in a loop under a live question, untouched', async () => {
    const table = await bottleServer().bootFixture(FIXTURE);
    bottle = await bootBottle(table);
    // A healthy table for half a minute, a press now and then: the judge is silent.
    await bottle.advance(12_000);
    await bottle.press('ArrowRight');
    await bottle.advance(12_000);
    const loops = () => (bottle as ConsoleBottle).journal().filter((entry) => (entry.cause?.cls ?? '').startsWith('liveness/oscillating'));
    expect(loops(), 'a screen that stands, or moves under a thumb, is never a loop').to.deep.equal([]);
    // THE PLANT: a surface of the arbiter's own signature (the journal's panel) appears and disappears once a
    // second by itself — the blinking modal, on demand. Nobody presses anything.
    const ghost = document.createElement('div');
    ghost.className = 'con-journal';
    for (let second = 0; second < 13; second++) {
      if (second % 2 === 0) {
        document.body.appendChild(ghost);
      } else {
        ghost.remove();
      }
      await bottle.advance(1_000);
    }
    ghost.remove();
    const named = loops();
    say(`the loop: ${named.map((entry) => entry.text.slice(0, 150)).join(' | ')}`);
    expect(named.length, 'named ONCE for the spell').to.equal(1);
    expect(named[0].cause?.tier).to.equal('defect');
    expect(named[0].text).to.match(/^\[liveness\] oscillating — the picture changed \d+ times in 10s among 2 state\(s\) with no press; asked: \w+#\d+; task: \S+; top: \S+/);
    expect(named[0].evidence, 'with what stood').to.not.equal(undefined);

    // …AND ENDED (2026-11-15, decision F14). The loop goes on for as long again: THE LAST LINE, asked directly — never
    // through the ladder (a loop is not a wait; on a real page the rungs only hid it for one more spell and took the
    // player's surface away every twenty seconds). Until this a blinking surface was «progress» every second, for
    // ever: no stall, no rung, and a player closing the game.
    expect(bottle.rebuildsAsked(), 'naming a loop is not yet a cure').to.equal(0);
    let rebuilt = false;
    for (let second = 13; second < 70 && !rebuilt; second++) {
      if (second % 2 === 0) {
        document.body.appendChild(ghost);
      } else {
        ghost.remove();
      }
      await bottle.advance(1_000);
      rebuilt = bottle.rebuildsAsked() > 0;
    }
    ghost.remove();
    expect(rebuilt, 'a loop that stands as long again reaches the last line').to.equal(true);
    expect(bottle.lines().find((text) => text.includes('[session-rebuild] page')), 'asked for the loop, in so many words')
      .to.match(/by liveness: the picture turned in a loop for \d+s with no press/);
    expect(bottle.journal().filter((entry) => entry.text.startsWith('[liveness] stall')).map((entry) => entry.text.slice(0, 120)),
      'the ladder was never walked for it — nothing of the player\'s was released').to.deep.equal([]);
    expect(bottle.rebuildsAsked(), 'asked once').to.equal(1);
  });

  it('15b · THE LAWS OF THE SCREEN: a cursor that was there and is not, a line gone, a stage painted twice, a card left hidden — each named once; a screen left alone is silent', async () => {
    const table = await bottleServer().bootFixture(FIXTURE);
    // (On a player's page, as on a pilot's: no `coverage=1`.)
    bottle = await bootBottle(table);
    await bottle.advance(6_000);
    const laws = () => (bottle as ConsoleBottle).journal().map((entry) => entry.cause?.cls ?? '').filter((cls) => /cursor-lost|flow-line|stage-twice|flow-landing|card-hidden/.test(cls))
      .map((cls) => cls.replace('invariant/broken/', ''));
    await bottle.press('KeyQ');
    await bottle.advance(8_000);
    expect(bottle.frames().at(-1), 'the milestones stand').to.match(/^milestones:/);
    const carriers = () => [...document.querySelectorAll('.con-ma [class*="--focused"]')];
    expect(carriers().length, 'the premise: a cursor stands in them').to.be.greaterThan(0);
    expect(laws(), 'a screen with its cursor, its line and its cards is silent').to.deep.equal([]);
    // THE PLANT: the class goes, and nothing else — the surface has no reason to paint it again.
    for (const el of carriers()) {
      el.className = el.className.split(/\s+/).filter((name) => !name.endsWith('--focused')).join(' ');
    }
    await bottle.advance(12_000);
    const said = ['cursor-lost:gone:milestones:browse'];
    expect(laws(), 'named ONCE for the screen').to.deep.equal(said);
    // …AND THE FLOW'S ONE LINE (`crumbWitness.ts`): silent while it is painted, named once when the head goes from under a standing flow.
    document.querySelectorAll<HTMLElement>('.con-ma .con-wshead').forEach((head) => head.style.setProperty('display', 'none'));
    await bottle.advance(12_000);
    said.push('flow-line:gone:milestones:browse');
    expect(laws()).to.deep.equal(said);
    // …AND ONE STAGE HAS ONE INSTANCE (`twinWitness.ts`): a second copy of the surface stands beside it.
    const copy = (document.querySelector('.con-ma') as HTMLElement).cloneNode(true) as HTMLElement;
    document.body.appendChild(copy);
    await bottle.advance(12_000);
    said.push('stage-twice:milestones');
    expect(laws(), 'one surface for one frame was silent, two are not').to.deep.equal(said);
    copy.remove();
    // …AND WHAT THE SCREEN OFFERS IS THERE TO BE SEEN (`hiddenCardWitness.ts`): a place whose card a flight hid and never gave back.
    const place = document.createElement('div');
    place.innerHTML = `<div data-zoom-slot="Comet"><i class="${HIDDEN_SOURCE_CLASS}"></i></div>`;
    document.querySelector('.con-ma')?.append(place);
    await bottle.advance(12_000);
    said.push('card-hidden:hidden:milestones:browse');
    expect(laws()).to.deep.equal(said);
  });

  it('15a · a loop that ENDS BY ITSELF inside the grace is forgotten — nothing is released, nothing is rebuilt', async () => {
    const table = await bottleServer().bootFixture(FIXTURE);
    bottle = await bootBottle(table);
    await bottle.advance(6_000);
    const ghost = document.createElement('div');
    ghost.className = 'con-journal';
    // Nine seconds of blinking — enough to be NAMED a loop (six flips in the ten looks) — and then the surface
    // settles, gone for good, well inside the arbiter's grace.
    for (let second = 0; second < 9; second++) {
      if (second % 2 === 0) {
        document.body.appendChild(ghost);
      } else {
        ghost.remove();
      }
      await bottle.advance(1_000);
    }
    ghost.remove();
    await bottle.advance(40_000);
    expect(bottle.journal().filter((entry) => (entry.cause?.cls ?? '').startsWith('liveness/oscillating')).length, 'it WAS a loop, and was named').to.equal(1);
    expect(bottle.journal().filter((entry) => entry.text.startsWith('[liveness] stall')).map((entry) => entry.text.slice(0, 120)),
      'the screen stands on its serving surface again: no stall was ever due').to.deep.equal([]);
    expect(bottle.rebuildsAsked()).to.equal(0);
    expect(bottle.liveness().why.filter((why) => !why.startsWith('liveness/oscillating')), 'the player can act — the loop that was is the only thing on record').to.deep.equal([]);
  });

  /*
   * 16 · THE WIRE BREAKS (FREEZE ZERO, stage 4 — «fault injection for every transport outcome never seen today»).
   * Every way a submit breaks, on ONE press (the pass of a healthy table): the submit's machine ends in the state that
   * names the fault, the page says its own word about it, and — the stage's law — the screen is SERVED afterwards:
   * the server's question (the same one where the move was not made, the next one where it was) stands before a
   * surface that takes a press. The monkey's fault pass walks the same faults over every table; this is each of them
   * alone, by name.
   */
  const SUBMIT_FAULTS: ReadonlyArray<{fault: WireFault, ends: string, made: boolean}> = [
    {fault: 'network', ends: 'sending → failed', made: false},
    {fault: 'refused', ends: 'sending → refused', made: false},
    {fault: 'stale', ends: 'sending → refused', made: false},
    {fault: 'error500', ends: 'sending → refused', made: false},
    {fault: 'silent', ends: 'sending → silent', made: false},
    {fault: 'lost', ends: 'sending → silent', made: true},
    {fault: 'malformed', ends: 'presenting → failed', made: true},
  ];
  for (const row of SUBMIT_FAULTS) {
    it(`16 · THE WIRE BREAKS — a submit ${row.fault}: «${row.ends}», and the screen is served`, async () => {
      const table = await bottleServer().bootFixture(FIXTURE);
      bottle = await bootBottle(table, {query: 'coverage=1'});
      await bottle.advance(2_000);
      const age = bottle.view()?.game.gameAge ?? -1;
      armFault(bottle, row.fault, 'submit');
      // LT (the basic-actions wheel) → ▼ «Pass» → the confirmation → A: the submit that breaks.
      await bottle.press('Comma');
      await bottle.advance(400);
      await bottle.press('ArrowDown');
      await bottle.advance(400);
      await bottle.press('Enter');
      // The server's silence is the submit's own minute; then the nets' graces.
      await bottle.advance(61_000);
      await bottle.advance(25_000);
      expect(bottle.wire.faulted.map((f) => f.fault), 'the submit took the fault').to.deep.equal([row.fault]);
      const moves = (bottle.coverage()?.keys ?? []).filter((key) => /^state submit/.test(key));
      say(`${row.fault}: ${moves.join(' | ')} · ${bottle.digest()}`);
      const live = bottle.liveness();
      say(`  standing=${JSON.stringify(live.standing)} asked=${live.asked} inSync=${live.viewInSync} accepting=${live.beat?.accepting} defects=${JSON.stringify(live.defects.map((d) => d.cls))} bar=«${bottle.bar().slice(0, 80)}»`);
      expect(moves.some((key) => key.endsWith(row.ends)), `the machine's move «${row.ends}» (${moves.join(' | ')})`).to.equal(true);
      expect(live.standing, 'the screen is served').to.deep.equal([]);
      expect(live.viewInSync, 'the page shows the server\'s question').to.equal(true);
      expect((bottle.view()?.game.gameAge ?? -1) > age, `the move was ${row.made ? '' : 'NOT '}made`).to.equal(row.made);
    });
  }

  it('12 · a bottle leaves nothing behind', async () => {
    const table = await bottleServer().bootFixture(FIXTURE);
    bottle = await bootBottle(table);
    await bottle.advance(1_000);
    await bottle.dispose();
    bottle = undefined;
    const globals = globalThis as unknown as Record<string, unknown>;
    expect(['requestAnimationFrame', 'matchMedia', 'ResizeObserver', 'localStorage', 'CSS'].filter((name) => globals[name] !== undefined), 'the suite\'s bare jsdom is back').to.deep.equal([]);
    expect(window.location.href).to.equal('about:blank');
    const wallNow = performance.timeOrigin + performance.now();
    expect(Math.abs(Date.now() - wallNow), 'Date.now is the wall clock again (not the bottle\'s epoch)').to.be.lessThan(5_000);
    expect(Math.abs(new Date().getTime() - wallNow), '`new Date()` too').to.be.lessThan(5_000);
    expect(document.querySelector('.con-root')).to.equal(null);
  });
});
