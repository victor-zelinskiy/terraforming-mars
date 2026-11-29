/*
 * THE ONE-OWNER LAW — «A PARK COMES BACK WHOLE, AND THE WAY BACK LEADS TO THE ANSWER» on the Parliament's sitting — a
 * replay (FREEZE ZERO; B1-parliament-deaf-handselect, O1-owner-law-plan § S2 · S3).
 *
 * THE FIELD: the box's count `fp-count2` on `74910b95e2`, a real browser, game 3011 (seed `ap0:3011`, `scenario-venus`):
 * Colonial Affairs (RX07) enacted, Pluto's pair «draw 1, then discard 1» three times. On the third discard (`card#81`):
 *
 *     744806:Enter{…parliament-stage"]>hand:browse|card#81|Парламент A Сбросить X Осмотреть ▲ Фильтры B Свернуть}
 *     749160:Escape                             ← B «Свернуть» on the hosted hand: the stack parks [parliament, hand]
 *     750238:Enter{-|card#81|Карта A Вернуться к заседанию …}    ← the restore: [parliament] ALONE
 *     754692 … 758034  B ×5, ←, C — nothing    ← the Parliament gives its pad to a step that is not there
 *     756531 · 758538  [liveness] stall … rung 8: phase-root-park — parked WITHOUT the record: board, no plate
 *     … nineteen seconds of nobody … [BY-DOOR card]
 *
 * THE CHAIN: the hand pushed as a STEP of the sitting carries `always` (the browse layer's own anchor); the turn's rule
 * — the viewer had passed, the phase is the Parliament's — read EVERY frame of the park and cut it AT THE STEP (L2); the
 * way back restored the host alone, and the only branch that re-opens a question no restored frame answers was written
 * for the start (L3 b).
 *
 * THE PROPERTY (never a mechanism): B on the sitting's hosted discard, then the way back the board offers — the hand
 * stands in the sitting's stage again, A discards, the SERVER moves on; no `[liveness]` line, no door.
 *
 * THE TABLE: `parliament-colonial-assembly` — the one `tests/e2e/console-parliament-colonial.spec.ts` stands on (blue:
 * Luna, Titan with two floater holders, Miranda, Pluto, k = 3). The viewer's own pass carries the sitting; its layout,
 * its takes and Pluto's first draw are answered as the e2e answers them (④ – ⑥), then the discard stands (⑦).
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, loanReturnsFiled} from './consoleBottle';
import {bottleServer} from './bottleNode';

type El = {textContent: string | null};
type PageWindow = {document: {querySelector(q: string): El | null}, __conOwnerNow?: () => string};
const pageWindow = (): PageWindow => (globalThis as unknown as {window: PageWindow}).window;
const sees = (selector: string): boolean => pageWindow().document.querySelector(selector) !== null;

const STAGE = '.con-parl [data-embed-slot="parliament-stage"]';
type Wire = {waitingFor?: {type?: string, discardPrompt?: unknown, externalDrawPrompt?: {count?: number}, cardResourceDistributionPrompt?: unknown, options?: Array<{title?: string | {message?: string}}>}};

describe('THE ONE-OWNER LAW — a step is its host\'s, and the way back leads to the answer (the box\'s game 3011, Colonial Affairs), replayed in the bottle', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let bottle: ConsoleBottle | undefined;
  /** Every loan a road's page returned (#200) — read before the page goes; the last test of the file judges. */
  const loansReturned: Array<string> = [];

  afterEach(async function() {
    // eslint-disable-next-line no-invalid-this
    const title = this.currentTest?.title ?? '';
    loansReturned.push(...(bottle === undefined ? [] : loanReturnsFiled(bottle)).map((filed) => `${title} — ${filed}`));
    await bottle?.dispose();
    bottle = undefined;
  });

  const server = bottleServer();
  const wireOf = async (seat: string): Promise<Wire> => JSON.parse((await server.request('GET', `/api/player?id=${seat}`)).body) as Wire;
  const ownerNow = (): string => (pageWindow().__conOwnerNow?.() ?? '').replace('\n', ' — ');
  const stack = (live: ConsoleBottle): {frames: string, parked: string} => ({
    frames: live.frames().join(';'),
    parked: live.pageModules.consoleWorkspaceStack.workspaceStackState.parked.map((frame) => `${frame.kind}:${frame.phase}`).join(';'),
  });
  const liveness = (live: ConsoleBottle): Array<string> => live.lines().filter((line) => /\[liveness\]/.test(line));

  /** The sitting's FIRST discard of Pluto's pair, standing as the hand in the sitting's stage (`console-parliament-colonial` ⑦). */
  async function standOnTheSittingDiscard(): Promise<{live: ConsoleBottle, viewer: string}> {
    const table = await server.bootFixture('parliament-colonial-assembly');
    const viewer = table.seats[0].id;
    const live = await bootBottle(table);
    bottle = live;
    const press = async (key: BottleKey, ms: number): Promise<void> => {
      await live.press(key);
      await live.advance(ms);
    };
    await live.advance(4_000);
    // THE VIEWER PASSES (the soft gates: the pass carries the sitting) — a fixture may open on the Parliament's overview.
    for (let i = 0; i < 4 && sees('.con-parl'); i++) {
      await press('Escape', 900);
    }
    expect(await live.until(() => JSON.stringify(server.seatTruth(viewer)).includes('"or"') || live.view()?.waitingFor?.type === 'or', 15_000, 250),
      'the viewer holds its action menu').to.equal(true);
    await press('Comma', 600);
    expect(await live.until(() => sees('.con-quick [data-quick-id="pass"]'), 3_000, 100), 'the basic wheel offers the pass').to.equal(true);
    await press('ArrowDown', 600);
    expect(await live.until(() => sees('.con-confirm'), 3_000, 100), 'the pass confirms').to.equal(true);
    await press('Enter', 900);
    // THE SITTING COMES UP — risen by the generation scene, or behind its plate (A opens it).
    expect(await live.until(() => sees('.con-parl') || sees('.con-mandatory'), 60_000, 250), 'the sitting comes up after the pass').to.equal(true);
    for (let i = 0; i < 6 && !sees('.con-parl'); i++) {
      await press('Enter', 900);
    }
    expect(await live.until(() => sees('.con-parl'), 30_000, 250), 'the sitting stands').to.equal(true);
    // ④ THE LAYOUT (Titan's floaters over two holders) — answered as the e2e answers it.
    expect(await live.until(() => sees(`${STAGE} .con-task`), 60_000, 250), `the layout stands inside the sitting — bar «${live.bar()}»`).to.equal(true);
    expect(await live.until(() => sees(`${STAGE} [data-spread-blocked]`), 20_000, 250), 'the layout opens with everything to place').to.equal(true);
    await press('KeyE', 500);
    await press('KeyE', 500);
    await press('ArrowRight', 500);
    await press('Period', 700);
    expect(await live.until(() => sees(`${STAGE} [data-spread-ready]`), 5_000, 100), 'the layout is ready').to.equal(true);
    await press('Enter', 1_200);
    // ⑤ ⑥ THE TAKES — A until the server asks the discard.
    let asksDiscard = false;
    for (let i = 0; i < 40 && !asksDiscard; i++) {
      asksDiscard = (await wireOf(viewer)).waitingFor?.discardPrompt !== undefined;
      if (!asksDiscard) {
        if (live.offered().some((o) => o.key === 'Enter')) {
          await press('Enter', 600);
        }
        await live.advance(1_200);
      }
    }
    expect(asksDiscard, `the takes are answered — the server asks the discard · bar «${live.bar()}»`).to.equal(true);
    // ⑦ THE DISCARD — the HAND stands as a step INSIDE the sitting's stage.
    expect(await live.until(() => sees(`${STAGE} .con-hand`) && /Discard/.test(live.bar()) && /Minimize/.test(live.bar()), 60_000, 250),
      `the hand stands as the sitting's step — frames ${JSON.stringify(stack(live))} · bar «${live.bar()}»`).to.equal(true);
    expect(stack(live), 'the sitting past its commit hosts the hand that answers').to.deep.equal({frames: 'parliament:committed;hand:browse', parked: ''});
    return {live, viewer};
  }

  it('B «Свернуть» on the sitting\'s hosted discard, then the way back the board offers: the hand stands in the stage again, A discards, the server moves on', async () => {
    const {live, viewer} = await standOnTheSittingDiscard();
    const asked = server.seatTruth(viewer).promptId;
    const before = liveness(live).length;
    await live.press('Escape');
    await live.advance(1_500);
    // (What the park keeps — told, never asserted here: the stack's own spec states the rule.)
    const parked = JSON.stringify(stack(live));
    expect(sees('.con-mandatory'), `the plate stands — the way back · parked ${parked}`).to.equal(true);
    expect(live.bar(), 'the plate of the sitting set aside is its restore card').to.match(/Return to the sitting/);
    await live.press('Enter');
    await live.advance(2_500);
    expect(stack(live), `the way back leads to the answer: the hand stands in the sitting again · parked was ${parked} · bar «${live.bar()}» · the function «${ownerNow()}»`)
      .to.deep.equal({frames: 'parliament:committed;hand:browse', parked: ''});
    const walked: Array<string> = [];
    for (let i = 0; i < 12 && server.seatTruth(viewer).promptId === asked; i++) {
      if (walked[walked.length - 1] !== live.bar()) {
        walked.push(live.bar());
      }
      if (live.offered().some((o) => o.key === 'Enter')) {
        await live.press('Enter');
      }
      await live.advance(1_000);
    }
    expect(server.seatTruth(viewer).promptId, `A discarded on the restored step — ${walked.map((bar) => `«${bar.slice(0, 60)}»`).join(' → ')}`).to.not.equal(asked);
    expect(liveness(live).slice(before), 'no net had to act').to.deep.equal([]);
  });

  /*
   * THE HOST's PAD IS ITS BAR's WORD (L3 b′ — the box's 3011, 754692 – 758034): with the step's door open and NO step
   * standing in it, the Parliament gave every press to a step that was not there — its bar offered «B Свернуть» and its
   * B did nothing, five times, until the arbiter's ladder parked it without a record. The step is taken off behind the
   * product's back (the page's own stack verb — what any remover of a frame does): B is the bar's «Свернуть» — the
   * sitting collapses — and the way back stands the step again.
   */
  it('SEAM — the sitting\'s step taken off behind the product\'s back: B is the bar\'s «Minimize» (the sitting collapses), the way back stands the step, A discards', async () => {
    const {live, viewer} = await standOnTheSittingDiscard();
    const asked = server.seatTruth(viewer).promptId;
    live.pageModules.consoleWorkspaceStack.popWorkspaceFrame();
    await live.advance(1_500);
    const stood = `stood: frames ${JSON.stringify(stack(live))} · bar «${live.bar()}»`;
    expect({frames: live.frames().join(';'), minimize: /Minimize/.test(live.bar())}, `the host stands without its step and its bar offers «Minimize» — ${stood}`)
      .to.deep.equal({frames: 'parliament:committed', minimize: true});
    await live.press('Escape');
    await live.advance(1_500);
    expect(stack(live), `B on the sitting whose bar offers «Minimize» collapses it — ${stood}`).to.deep.equal({frames: '', parked: 'parliament:committed'});
    await live.press('Enter');
    await live.advance(2_500);
    expect(stack(live), `the step stands in the sitting again — ${stood} · now bar «${live.bar()}» · the function «${ownerNow()}»`)
      .to.deep.equal({frames: 'parliament:committed;hand:browse', parked: ''});
    for (let i = 0; i < 12 && server.seatTruth(viewer).promptId === asked; i++) {
      if (live.offered().some((o) => o.key === 'Enter')) {
        await live.press('Enter');
      }
      await live.advance(1_000);
    }
    expect(server.seatTruth(viewer).promptId, 'A discarded').to.not.equal(asked);
  });

  /*
   * THE SITTING ADOPTS THE FRAME IT STANDS IN (L1 — the box's games 3038 · 3014, B3): the player opened the Parliament
   * from the wheel (a look of the turn), the last pass of the generation began the political phase, and the sitting stood
   * in that frame keeping the TURN's anchor — so every remover that reads the anchor took the sitting for a look: the
   * turn's rule under the player's B, a discard of the park at the next question, the board-home unwind (29 call sites,
   * the arbiter's `stack-home` rung). Driven through the page's own stack verbs: the sitting is the phase's frame.
   */
  it('the sitting begins in a Parliament the player walked into: the frame is the PHASE\'s — the board-home unwind and a discard of its park leave the sitting', async () => {
    const table = await server.bootFixture('eden-alliance-enact-remote');
    const live = await bootBottle(table);
    bottle = live;
    await live.advance(3_000);
    await live.press('Period');
    await live.advance(600);
    await live.press('ArrowDown');
    expect(await live.until(() => live.frames().some((f) => f.startsWith('parliament:')), 20_000), `the Parliament opened as a view (${live.frames().join(' ')})`).to.equal(true);
    await live.advance(1_500);
    expect(await live.otherSeatMoves(1), 'the other seat passes — the last pass of the generation').to.equal('pass');
    expect(await live.until(() => sees('.con-parl[data-sitting-stage]'), 60_000), `the Parliament that stands becomes the sitting (${live.frames().join(' ')})`).to.equal(true);
    await live.advance(2_000);
    const stack = live.pageModules.consoleWorkspaceStack;
    // (The frame's identity is the witness — a door that stands a FRESH Parliament up after the unwind is not the sitting kept.)
    const epoch = stack.workspaceFrameEpoch('parliament');
    stack.goBoardHome();
    await live.advance(500);
    expect({frames: live.frames().map((f) => f.split(':')[0]), epoch: stack.workspaceFrameEpoch('parliament')},
      'the sitting is the phase\'s frame: the board-home unwind keeps THAT frame').to.deep.equal({frames: ['parliament'], epoch});
    // (Read in the same stretch: a park with no record is the router's to bring back at once — the half-park of S5.)
    stack.collapseWorkspaceStack();
    stack.discardWorkspacePark();
    expect({parked: stack.workspaceStackState.parked.map((f) => f.kind), epoch: stack.workspaceFrameEpoch('parliament')},
      'a discard of the park keeps the phase\'s frame').to.deep.equal({parked: ['parliament'], epoch});
    await live.advance(1_000);
    expect(stack.workspaceFrameEpoch('parliament'), 'one sitting frame throughout').to.equal(epoch);
  });

  /*
   * THE HOST WITHOUT ITS STEP, BY ANOTHER REMOVER (L3 b — the build's attack, its probe A): the board-home unwind
   * (`goBoardHome` — 28 call sites, among them the arbiter's own `stack-home` rung) keeps the sitting's PHASE root and
   * cuts what stands above it — the hosted hand. No B, no restore press: the player stands on the sitting and presses A,
   * as a player does. On the build the function named «hand@parliament» with no hold, the measure booked `agree` for
   * fifteen seconds, no net spoke, and A did nothing — box 3011's picture reached without a park. The question's door
   * must stand the step again, and A alone must discard. (Today the door is the wait graph's `question-open`, reached
   * once the leak detector no longer excuses a sitting whose step's frame is gone — named `[wait-graph] cure dead-end`
   * within five seconds. The host's own LEVEL door is a row of its own: with it, this replay stays green and the lines go.)
   */
  it('the board-home unwind takes the sitting\'s hosted discard: A alone — no B, no restore — discards, the server moves on', async () => {
    const {live, viewer} = await standOnTheSittingDiscard();
    const asked = server.seatTruth(viewer).promptId;
    live.pageModules.consoleWorkspaceStack.goBoardHome();
    await live.advance(500);
    expect(stack(live), 'the unwind kept the phase root and cut the step above it').to.deep.equal({frames: 'parliament:committed', parked: ''});
    const walked: Array<string> = [];
    for (let i = 0; i < 40 && server.seatTruth(viewer).promptId === asked; i++) {
      if (walked[walked.length - 1] !== live.bar()) {
        walked.push(live.bar());
      }
      if (live.offered().some((o) => o.key === 'Enter')) {
        await live.press('Enter');
      }
      await live.advance(500);
    }
    const told = live.lines().filter((line) => /wait-graph|liveness|STRANDED/.test(line)).map((line) => line.slice(0, 160));
    expect(server.seatTruth(viewer).promptId, `A alone discarded — ${walked.map((bar) => `«${bar.slice(0, 60)}»`).join(' → ')} · frames ${JSON.stringify(stack(live))} · ` +
      `the function «${ownerNow()}» · told ${JSON.stringify(told)}`).to.not.equal(asked);
  });

  /*
   * THE END OF 3011's LADDER — L3 c, «PARKING IS ONE VERB, AND IT CARRIES ITS RECORD» (the box's 756531 · 758538): the
   * arbiter's last stack rung, `phase-root-park`, parks a phase root whose surface went deaf. It parked with the stack's
   * bare verb — the chain in the park, NOTHING set aside: the board home with no plate and no restore card, nineteen
   * seconds of a question nobody could reach. Run here by its own name on the sitting's hosted discard: the question is
   * set aside with the chain, the board offers the restore card, and its A leads back to the answer.
   */
  it('the arbiter\'s `phase-root-park` rung on the sitting\'s discard parks WITH the record: the restore card stands, A brings the step back, A discards', async () => {
    const {live, viewer} = await standOnTheSittingDiscard();
    const asked = server.seatTruth(viewer).promptId;
    const rung = live.pageModules.consoleLiveness.livenessLadder().find((r) => r.name === 'phase-root-park');
    expect(rung, 'the rung is registered').to.not.equal(undefined);
    const did = rung?.release() ?? '';
    expect(did, 'the rung parked the phase root').to.match(/parked the phase root/);
    expect(live.pageModules.setAside.setAsideRecord()?.what, `the question is set aside WITH the chain — ${did}`).to.equal('chain');
    await live.advance(1_500);
    expect({stack: stack(live), bar: /Return to the sitting/.test(live.bar())}, `the board home offers the way back — bar «${live.bar()}»`)
      .to.deep.equal({stack: {frames: '', parked: 'parliament:committed;hand:browse'}, bar: true});
    await live.press('Enter');
    await live.advance(2_500);
    expect(stack(live), `the restore brings the sitting and its step back — bar «${live.bar()}» · the function «${ownerNow()}»`)
      .to.deep.equal({frames: 'parliament:committed;hand:browse', parked: ''});
    for (let i = 0; i < 12 && server.seatTruth(viewer).promptId === asked; i++) {
      if (live.offered().some((o) => o.key === 'Enter')) {
        await live.press('Enter');
      }
      await live.advance(1_000);
    }
    expect(server.seatTruth(viewer).promptId, 'A discarded on the restored step').to.not.equal(asked);
  });

  it('B «Свернуть» on the sitting\'s hosted discard: the park is WHOLE — the step parked inside its host is the host\'s, not the turn\'s', async () => {
    const {live} = await standOnTheSittingDiscard();
    await live.press('Escape');
    await live.advance(1_500);
    expect(stack(live), 'a step is its host\'s: the turn\'s rule never cuts a park above its root').to.deep.equal({frames: '', parked: 'parliament:committed;hand:browse'});
  });

  // NO ROAD HERE RETURNS A FLOW BEAT's LOAN (#200 — `consoleMandatoryGate` § THE LOAN): judged on the pages' own journals.
  it('no road of the sitting\'s step returned a flow beat\'s loan — the pages\' own journals, by cause class', () => {
    expect(loansReturned, 'a road the product serves files no `mandatory-gate/loan-returned`').to.deep.equal([]);
  });
});
