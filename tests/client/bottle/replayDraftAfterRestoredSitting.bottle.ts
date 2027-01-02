/*
 * A DRAFT QUESTION STRANDED AFTER THE SITTING WAS MINIMIZED — issue #200, replayed in the bottle (FREEZE ZERO).
 *
 * THE FIELD (the box's game 120 on `983c3b60d0`: vs MarsBot, colonies + preludes + Ares + Turmoil Redux, the draft):
 * after the viewer's pass a weather `reload` rebooted the page (341.4 s); at 355.3 s the screen read «Парламент ·
 * X Осмотреть · B Свернуть» while the server already asked the DRAFT; B (`[COLLAPSE]`) — and `frames [], parked []`
 * at once, NOTHING served the draft: no plate, no «A Открыть», no restore card, `screen-shadow unserved — expected
 * «task|draft», on screen «nothing»`, the wait graph's dead-end, the stall at 8 s, the page rebuilt.
 *
 * WHAT THE BOTTLE REACHES. The road that put the sitting's root under the draft in the field is NOT reached here: the
 * roads below are every one this replay and its search walked — the reload before the chain arrives and after the
 * walk, the close answered by another door at the verdict / the enactment / the reward / the renewal, B before and
 * after the page heard it, the generation scene rising into the sitting on a MarsBot table, «К драфту» under an owed
 * screen with B inside the hand-over, and a seeded random walk of 120 games over both tables (presses, a reload and the
 * close at random moments) — each served (the draft's plate, or the draft itself). They stay here as a PIN, and each
 * returns no loan (below): a healthy road never says the defect's line.
 *
 * WHAT IT REACHES BY STATE is the field's last picture, and both of its halves.
 *  · THE CAUSE: the draft entered OVER a sitting root whose phase was over — a lateral move kept a PHASE root whatever
 *    its anchor said, and stood the draft over it as an overlay; the 1 Hz reaper's close of the dead root took the draft
 *    above it, and B «Свернуть» parked the two for the prune to cut at the dead root (`frames [], parked []` AT ONCE —
 *    and the bar read «Парламент» while the draft stood over the sitting, the section projection's). THE CURE
 *    (`consoleWorkspaceStack.goBoardHome`): a phase root survives a move only while its phase lasts — the draft enters
 *    over a clean stack, and there is nothing for the reaper or the prune to take.
 *  · THE NET for whatever else takes the flow's frame: the draft's beat is ACKNOWLEDGED by the door that opens it (the
 *    generation scene's rise, the plate's A, the sitting's «К драфту»), and that acknowledgement was a latch for the
 *    beat's whole life. THE LAW (`consoleMandatoryGate` § THE LOAN): a flow beat's acknowledgement is a LOAN to what
 *    took it — it stands while the flow's workspace stands in any home or its entry is owed; else the beat is HELD again,
 *    its plate is the way back, and the gate says it once, naming the ending that took the frame (the stack's trail). An
 *    acknowledgement no workspace ever held — the plate's A that sends the player to the board, a question another
 *    workspace serves in place (#216) — is no loan, until the flow's own frame stands for it.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

type El = {textContent: string | null, getAttribute(name: string): string | null};
type PageWindow = {document: {querySelector(q: string): El | null}, __conOwnerNow?: () => string, __conScreenControl?: {holdScreen(ms: number): void}};
const pageWindow = (): PageWindow => (globalThis as unknown as {window: PageWindow}).window;
const sees = (selector: string): boolean => pageWindow().document.querySelector(selector) !== null;
const stageNow = (): string => pageWindow().document.querySelector('.con-parl')?.getAttribute('data-sitting-stage') ?? '';

describe('issue #200 — the draft\'s question after the sitting left: the roads walked (a pin), the cause, and the loan of its beat (the law)', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let bottle: ConsoleBottle | undefined;

  afterEach(async () => {
    await bottle?.dispose();
    bottle = undefined;
  });

  const server = bottleServer();
  const ownerNow = (): string => (pageWindow().__conOwnerNow?.() ?? '').replace('\n', ' — ');
  const gate = (live: ConsoleBottle) => live.pageModules.consoleMandatoryGate.mandatoryGateState;
  const owed = (live: ConsoleBottle): ReadonlySet<string> => live.pageModules.shellFlowState.handoffPendingEntries;
  const told = (live: ConsoleBottle, viewer: string): string => {
    const stack = live.pageModules.consoleWorkspaceStack.workspaceStackState;
    const truth = server.seatTruth(viewer);
    return `frames [${live.frames().join(';')}] parked [${stack.parked.map((f) => `${f.kind}:${f.phase}`).join(';')}] ` +
      `ack «${gate(live).acknowledgedKey}» loan «${gate(live).loanKey}» owed [${[...owed(live)].join(',')}] plate ${sees('.con-mandatory')} draft ${sees('.con-draftws')} ` +
      `bar «${live.bar().slice(0, 70)}» server ${truth.phase}/${truth.waitingFor}#${truth.promptId} · the function «${ownerNow().slice(0, 140)}»`;
  };

  /**
   * The draft's (or the research's) question is served: its FRAME stands on the live stack, or its plate offers A. (The
   * stack, never the DOM alone: a draft section whose frame is gone still paints its own dissolve for a beat.)
   */
  const draftFrameStands = (live: ConsoleBottle): boolean => live.frames().some((f) => f.startsWith('draft:')) && sees('.con-draftws');
  const plateOffersA = (live: ConsoleBottle): boolean => sees('.con-mandatory') && live.offered().some((o) => o.key === 'Enter');
  const draftServed = (live: ConsoleBottle): boolean => draftFrameStands(live) || plateOffersA(live);

  /**
   * THE LOAN's RETURNS THE PAGE SAID — judged on the page's own journal, by the FILED cause class
   * (`mandatory-gate/loan-returned/<flow>`, tier defect — what a box run, CI and the field file), and on the raw warn
   * lines beside it (the two must agree). The bottle's stdout carries no warn of the page: «no line in the output» is no
   * evidence; this is.
   */
  const loanReturns = (live: ConsoleBottle): {filed: number, lines: Array<string>} => ({
    filed: live.journal().filter((entry) => entry.cause?.cls.startsWith('mandatory-gate/loan-returned/') === true).reduce((sum, entry) => sum + entry.count, 0),
    lines: live.lines().filter((line) => /\[mandatory-gate\] the loan of «[^»]+» is returned/.test(line)),
  });
  const noLoanReturned = (live: ConsoleBottle, what: string): void => {
    expect(loanReturns(live), `${what} — a healthy road returns no loan`).to.deep.equal({filed: 0, lines: []});
  };
  const loanReturnedTimes = (live: ConsoleBottle, times: number, what: string): Array<string> => {
    const said = loanReturns(live);
    expect({filed: said.filed, lines: said.lines.length}, `${what} — the loan's return is filed and said, once per return`).to.deep.equal({filed: times, lines: times});
    return said.lines;
  };

  /** The viewer's pass on screen — the basic wheel's ↓ and its confirm. */
  async function passOnScreen(live: ConsoleBottle): Promise<void> {
    const press = async (key: BottleKey, ms: number): Promise<void> => {
      await live.press(key);
      await live.advance(ms);
    };
    for (let i = 0; i < 4 && sees('.con-parl'); i++) {
      await press('Escape', 900);
    }
    expect(await live.until(() => live.view()?.waitingFor?.type === 'or', 15_000, 250), 'the viewer holds its action menu').to.equal(true);
    await press('Comma', 600);
    expect(await live.until(() => sees('.con-quick [data-quick-id="pass"]'), 3_000, 100), 'the basic wheel offers the pass').to.equal(true);
    await press('ArrowDown', 600);
    expect(await live.until(() => sees('.con-confirm'), 3_000, 100), 'the pass confirms').to.equal(true);
    await live.press('Enter');
  }

  /** The sitting up on screen — risen by the generation scene, or behind its plate (A opens it). */
  async function sittingUp(live: ConsoleBottle): Promise<void> {
    for (let i = 0; i < 30 && !sees('.con-parl'); i++) {
      if (sees('.con-mandatory')) {
        await live.press('Enter');
      }
      await live.advance(400);
    }
    expect(sees('.con-parl'), 'the sitting stands').to.equal(true);
  }

  /** The seat's close answered by ANOTHER door (the API — as another device, or the autopilot's door, answers it). */
  async function closeElsewhere(viewer: string): Promise<void> {
    expect(server.seatTruth(viewer).waitingFor, 'the seat holds the confirmation of its sitting').to.equal('option');
    const answer = await server.answerAs(viewer, {type: 'option'});
    expect(answer.status, `the server took the close: ${answer.body.slice(0, 120)}`).to.equal(200);
  }

  /** B, then the page settles; the draft's question must be served — and A on its plate must open the draft. */
  async function bThenServed(live: ConsoleBottle, viewer: string, what: string): Promise<void> {
    await live.press('Escape');
    expect(await live.until(() => draftServed(live) && live.frames().every((f) => !f.startsWith('parliament')), 15_000, 100),
      `${what} — the draft's question is served after B · ${told(live, viewer)}`).to.equal(true);
    expect(live.liveness().standing, `${what} — the screen stands on a door`).to.deep.equal([]);
    noLoanReturned(live, what);
  }

  async function aOpensTheDraft(live: ConsoleBottle, viewer: string, what: string): Promise<void> {
    for (let i = 0; i < 6 && !draftFrameStands(live); i++) {
      if (plateOffersA(live)) {
        await live.press('Enter');
      }
      await live.advance(800);
    }
    expect(draftFrameStands(live), `${what} — A on the plate opens the draft · ${told(live, viewer)}`).to.equal(true);
  }

  // ── THE ROADS WALKED (a pin — every one served on the code as it stood) ──────────────────────────────────────────

  it('ROAD 1 — the walk to the results, a reload, the plate restores the sitting, the close answered elsewhere, B: the draft\'s plate', async () => {
    const table = await server.bootFixture('parliament-architecture-assembly-draft');
    const viewer = table.seats[0].id;
    let live = await bootBottle(table);
    bottle = live;
    await live.advance(4_000);
    await passOnScreen(live);
    await sittingUp(live);
    expect(await live.until(() => stageNow() === 'results', 120_000, 250), `the walk reaches the results · ${told(live, viewer)}`).to.equal(true);
    noLoanReturned(live, 'road 1 before the reload');
    live = await live.reload();
    bottle = live;
    await live.advance(2_000);
    await sittingUp(live);
    await closeElsewhere(viewer);
    await live.advance(2_000);
    await bThenServed(live, viewer, 'road 1');
    await aOpensTheDraft(live, viewer, 'road 1');
    noLoanReturned(live, 'road 1');
  });

  for (const heard of [true, false]) {
    it(`ROAD 2${heard ? '' : 'b'} — a reload before the chain arrives, the walk restored from the verdict, the close answered elsewhere at the reward, B ${heard ? 'after' : 'before'} the page hears it`, async () => {
      const table = await server.bootFixture('parliament-architecture-assembly-draft');
      // RED's page: blue (the other seat) passes later, so the chain arrives in THIS session after the reload.
      const viewer = table.seats[1].id;
      let live = await bootBottle(table, {seat: 1});
      bottle = live;
      await live.advance(4_000);
      live = await live.reload();
      bottle = live;
      await live.advance(3_000);
      expect(await live.otherSeatMoves(0), 'blue passes — the last pass of the generation').to.equal('pass');
      await sittingUp(live);
      expect(await live.until(() => stageNow() === 'reward', 60_000, 50), `the restored walk reaches the reward · ${told(live, viewer)}`).to.equal(true);
      await closeElsewhere(viewer);
      if (heard) {
        await live.advance(2_000);
      }
      await bThenServed(live, viewer, `road 2${heard ? '' : 'b'}`);
      await aOpensTheDraft(live, viewer, `road 2${heard ? '' : 'b'}`);
      noLoanReturned(live, `road 2${heard ? '' : 'b'}`);
    });
  }

  it('ROAD 3 — MarsBot: the generation scene rises into the sitting, the close answered elsewhere at the reward, B: the research\'s plate', async () => {
    const table = await server.bootFixture('parliament-bot-win');
    const viewer = table.seats[0].id;
    const live = await bootBottle(table);
    bottle = live;
    await live.advance(4_000);
    await passOnScreen(live);
    await sittingUp(live);
    expect(await live.until(() => stageNow() === 'reward', 60_000, 50), `the walk reaches the reward · ${told(live, viewer)}`).to.equal(true);
    await closeElsewhere(viewer);
    await live.advance(2_000);
    await bThenServed(live, viewer, 'road 3');
    await aOpensTheDraft(live, viewer, 'road 3');
    noLoanReturned(live, 'road 3');
  });

  /*
   * …AND THE BEAT «К ДРАФТУ» OPENED IS LENT TO THE OWED ENTRY. «К драфту» acknowledges the draft's beat in the very flush
   * that ends the sitting, and the screen owes the draft its entry (`holdScreen`): no draft frame stands, so the only
   * holder is that owed entry (the holder's second term — `handoffPendingEntries`). Read while the entry is still owed,
   * before the draft's own frame could lend it. (Which row lends it — the gate's opening, or the beat's identity row
   * when the beat is born opened — is the order Vue wakes them in, no contract: here the gate wakes first;
   * `flowBeatBornOpened.spec.ts` pins the identity row.)
   */
  it('ROAD 4 — «To the draft» under an owed screen, B inside the hand-over: the draft enters by itself — its acknowledgement is LENT to the owed entry', async () => {
    const table = await server.bootFixture('parliament-architecture-assembly-draft');
    const viewer = table.seats[0].id;
    const live = await bootBottle(table, {query: 'screenControl=1'});
    bottle = live;
    await live.advance(4_000);
    await passOnScreen(live);
    await sittingUp(live);
    expect(await live.until(() => stageNow() === 'results', 120_000, 250), 'the walk reaches the results').to.equal(true);
    await live.advance(1_000);
    expect(live.bar(), 'A names the next workspace').to.match(/To the draft/);
    pageWindow().__conScreenControl?.holdScreen(5_000);
    await live.press('Enter');
    expect(await live.until(() => owed(live).has('draft'), 3_000, 50), `the draft's entry is owed to the hand-over · ${told(live, viewer)}`).to.equal(true);    expect({loan: gate(live).loanKey, draftFrame: live.frames().some((f) => f.startsWith('draft:'))},
      `the acknowledgement is lent to the owed entry — no draft frame stands yet · ${told(live, viewer)}`).to.deep.equal({loan: gate(live).acknowledgedKey, draftFrame: false});
    expect(gate(live).loanKey, 'the draft\'s own beat').to.match(/^draft:gen\d+$/);
    await live.advance(1_000);
    await live.press('Escape');
    expect(await live.until(() => draftFrameStands(live), 15_000, 100), `the draft enters once the screen is handed over · ${told(live, viewer)}`).to.equal(true);
    noLoanReturned(live, 'road 4');
    // …and the loan is the frame's now: its frame taken off behind the product's back brings the plate back.
    live.pageModules.consoleWorkspaceStack.closeWorkspaceRoot('draft');
    expect(await live.until(() => draftServed(live), 8_000, 100), `the draft's question is served after its frame went · ${told(live, viewer)}`).to.equal(true);
    await aOpensTheDraft(live, viewer, 'road 4');
    loanReturnedTimes(live, 1, 'road 4');
  });

  /*
   * ROAD 5 — AN OLDER TABLE COMES AFTER THE NEWER ONE (the storm's game 7000066, #591). The network broke the first «To the draft», the page asked for the table
   * again, the player pressed again at once — and that table arrived after the close had been answered: the sitting stood «live» again, the hand-over took
   * itself for dead and closed the chamber, and the player was on the board before a plate they had opened already.
   */
  it('ROAD 5 — «To the draft» broken by the network and pressed again, the re-fetched table overtaken by its answer: the draft enters, and the table never goes back', async () => {
    const table = await server.bootFixture('parliament-architecture-assembly-draft');
    const viewer = table.seats[0].id;
    const live = await bootBottle(table, {query: 'screenControl=1'});
    bottle = live;
    await live.advance(4_000);
    await passOnScreen(live);
    await sittingUp(live);
    expect(await live.until(() => stageNow() === 'results', 120_000, 250), 'the walk reaches the results').to.equal(true);
    await live.advance(1_000);
    expect(live.bar(), 'A names the next workspace').to.match(/To the draft/);
    const broken = new Set<string>();
    live.wire.storm = (answer) => {
      const fault = answer === 'option' ? 'network' as const : answer === 'GET player' ? 'overtaken' as const : undefined;
      if (fault === undefined || broken.has(answer)) {
        return undefined;
      }
      broken.add(answer);
      return fault;
    };
    await live.press('Enter');
    await live.advance(600);
    expect([...broken], 'the close was broken, and the table asked for again').to.deep.equal(['option', 'GET player']);
    await live.press('Enter'); // (the message)
    await live.advance(400);
    pageWindow().__conScreenControl?.holdScreen(9_000);
    await live.press('Enter');
    expect(await live.until(() => owed(live).has('draft'), 3_000, 50), `the draft's entry is owed to the hand-over · ${told(live, viewer)}`).to.equal(true);
    // (Its age and the seat's own count of answers, in one number: the close is an answer that moves no age.)
    const stands = (): number => live.view()!.game.gameAge * 1_000 + (live.view()!.answersTaken ?? 0);
    let shown = stands();
    for (let i = 0; i < 80; i++) {
      await live.advance(200);
      expect(stands(), `the table on screen never goes back · ${told(live, viewer)}`).to.be.at.least(shown);
      shown = stands();
    }
    expect(draftFrameStands(live), `the draft enters by itself · ${told(live, viewer)}`).to.equal(true);
    noLoanReturned(live, 'road 5');
  });

  // ── THE CAUSE — the draft entered over a sitting root whose phase was over (red on the code as it stood) ──────────

  /** The 2-seat table on RED's page up to the draft's plate: blue passes, the sitting, the close answered elsewhere. */
  async function toTheDraftPlate(query?: string): Promise<{live: ConsoleBottle, viewer: string}> {
    const table = await server.bootFixture('parliament-architecture-assembly-draft');
    const viewer = table.seats[1].id;
    const live = await bootBottle(table, {seat: 1, ...(query !== undefined ? {query} : {})});
    bottle = live;
    await live.advance(4_000);
    expect(await live.otherSeatMoves(0), 'blue passes').to.equal('pass');
    await sittingUp(live);
    await closeElsewhere(viewer);
    expect(await live.until(() => live.view()?.waitingFor?.type === 'card' && sees('.con-mandatory') && live.frames().length === 0, 15_000, 100),
      `the draft's plate stands on the board · ${told(live, viewer)}`).to.equal(true);
    await live.advance(1_000);
    return {live, viewer};
  }

  /**
   * THE SITTING's ROOT UNDER THE DRAFT — a sitting frame on its PHASE's anchor stands with the phase over (a lifecycle
   * edge missed: the reaper's own premise — stood through the page's stack verb), and the draft enters the way the
   * generation scene's rise does it: the beat acknowledged, `enterWorkspace('draft')` (a lateral move).
   */
  function draftOverAStaleSittingRoot(live: ConsoleBottle): void {
    const stack = live.pageModules.consoleWorkspaceStack;
    stack.enterWorkspace('parliament', {anchor: {type: 'phase', phase: 'parliament'}});
    const beat = live.pageModules.consoleDraftFlow.draftMandatoryFlowBeat(live.view()!);
    expect(beat, 'the draft\'s flow beat stands').to.not.equal(undefined);
    live.pageModules.consoleMandatoryGate.acknowledgeMandatoryBeat(beat!.key);
    stack.enterWorkspace('draft', {anchor: {type: 'phase', phase: 'draft'}});
  }

  it('CAUSE · A — the draft enters over a sitting root whose phase is over: the dead root goes with the move, the draft stands alone — nothing for the reaper to take, no loan returned', async () => {
    const {live, viewer} = await toTheDraftPlate();
    draftOverAStaleSittingRoot(live);
    await live.advance(300);
    expect(live.frames().map((f) => f.split(':')[0]), `the draft enters over a clean stack · ${told(live, viewer)}`).to.deep.equal(['draft']);
    // Past the reaper's three passes: nothing of a phase that is over stands, nothing is closed under the draft.
    await live.advance(4_000);
    expect(draftFrameStands(live), `the draft still stands · ${told(live, viewer)}`).to.equal(true);
    expect(gate(live).loanKey, 'the draft holds its beat\'s loan').to.match(/^draft:gen\d+$/);
    expect(live.liveness().standing, 'the screen stands on a door').to.deep.equal([]);
    noLoanReturned(live, 'cause · A');
  });

  it('CAUSE · B — the same, and B «Свернуть» on the draft: the draft is parked whole, its restore card brings it back — never `frames [], parked []`', async () => {
    const {live, viewer} = await toTheDraftPlate();
    draftOverAStaleSittingRoot(live);
    // B once the deal's swallow is over (the bar offers B), well inside the reaper's three passes.
    expect(await live.until(() => live.offered().some((o) => o.key === 'Escape'), 2_000, 50), `the draft offers B · bar «${live.bar()}»`).to.equal(true);
    expect(live.bar(), 'the bar is the draft\'s — no Parliament under it to project').to.not.match(/^Parliament/);
    await live.press('Escape');
    await live.advance(200);
    const stack = live.pageModules.consoleWorkspaceStack.workspaceStackState;
    expect({frames: live.frames().length, parked: stack.parked.map((f) => f.kind)}, `B parks the draft whole — no dead root for the prune to cut · ${told(live, viewer)}`)
      .to.deep.equal({frames: 0, parked: ['draft']});
    expect(await live.until(() => plateOffersA(live), 8_000, 100), `the restore card offers A · ${told(live, viewer)}`).to.equal(true);
    await aOpensTheDraft(live, viewer, 'cause · B');
    expect(live.liveness().standing, 'the screen stands on a door').to.deep.equal([]);
    noLoanReturned(live, 'cause · B');
  });

  // ── THE LAW — the loan of a flow beat, the net for any other ending (red on the code as it stood: STRANDED) ──────

  it('LAW · C — the draft opened by its plate, its frame taken off behind the product\'s back: the draft\'s plate comes back, A opens it, the line names what took it', async () => {
    const {live, viewer} = await toTheDraftPlate();
    await aOpensTheDraft(live, viewer, 'law · C (the first open)');
    live.pageModules.consoleWorkspaceStack.closeWorkspaceRoot('draft');
    expect(await live.until(() => draftServed(live), 8_000, 100), `the draft's question is served after its frame went · ${told(live, viewer)}`).to.equal(true);
    await aOpensTheDraft(live, viewer, 'law · C');
    const first = loanReturnedTimes(live, 1, 'law · C');
    expect(first[0], 'the line names the ending that took the frame (the stack\'s trail)').to.contain('closeWorkspaceRoot:draft');
    // …and the second open lends again: the frame taken off a second time brings the plate back a second time.
    live.pageModules.consoleWorkspaceStack.truncateWorkspaceStack(0, 'a second remover');
    expect(await live.until(() => draftServed(live), 8_000, 100), `the plate comes back again · ${told(live, viewer)}`).to.equal(true);
    const both = loanReturnedTimes(live, 2, 'law · C');
    expect(both[1], 'the second line names the second ending').to.contain('a second remover › truncate:0 drops draft');
  });

  /*
   * AN ENTRY STILL OWED IS A HOLDER — the plate's A under an owed screen: the press is honoured (acknowledged), the
   * draft's entry waits for the hand-over, and no draft frame stands. The loan is taken against that owed entry (the
   * holder's second term — `handoffPendingEntries`), read while it is still owed.
   */
  it('LAW · CONTROL — an entry still OWED holds the loan: the plate\'s A under an owed screen lends to the owed entry; a stale sitting root, B — the draft enters by itself', async () => {
    const {live, viewer} = await toTheDraftPlate('screenControl=1');
    pageWindow().__conScreenControl?.holdScreen(5_000);
    await live.press('Enter');
    await live.advance(200);
    expect(gate(live).acknowledgedKey, 'the press is honoured').to.match(/^draft:gen/);
    expect({owed: owed(live).has('draft'), draftFrame: live.frames().some((f) => f.startsWith('draft:')), loan: gate(live).loanKey},
      `the loan is taken against the owed entry — no draft frame stands · ${told(live, viewer)}`).to.deep.equal({owed: true, draftFrame: false, loan: gate(live).acknowledgedKey});
    live.pageModules.consoleWorkspaceStack.enterWorkspace('parliament', {anchor: {type: 'phase', phase: 'parliament'}});
    await live.advance(300);
    await live.press('Escape');
    expect(await live.until(() => draftFrameStands(live), 15_000, 100), `the owed entry lands once the screen is handed over · ${told(live, viewer)}`).to.equal(true);
    expect(sees('.con-mandatory'), 'no plate — the press already opened it').to.equal(false);
    noLoanReturned(live, 'an owed entry is a holder');
  });

  /*
   * …AND THE DRAFT's OWN FRAME LENDS, WHATEVER DOOR STOOD IT UP: a door that acknowledges the beat and enters LATER,
   * with no entry owed to the hand-over (the gate opened over nothing — no loan), still leaves the acknowledgement held
   * by the frame that stands, never a latch over nothing once that frame goes.
   */
  it('LAW · DRAFT FRAME — the draft acknowledged with nothing stood up, entered later by a door that owed nothing: the frame lends; taken off, the plate comes back', async () => {
    const {live, viewer} = await toTheDraftPlate();
    const beat = live.pageModules.consoleDraftFlow.draftMandatoryFlowBeat(live.view()!);
    expect(beat, 'the draft\'s flow beat stands').to.not.equal(undefined);
    live.pageModules.consoleMandatoryGate.acknowledgeMandatoryBeat(beat!.key);
    await live.advance(300);
    expect({loan: gate(live).loanKey, draftFrame: live.frames().some((f) => f.startsWith('draft:'))}, `the gate opened over nothing — no loan · ${told(live, viewer)}`)
      .to.deep.equal({loan: '', draftFrame: false});
    live.pageModules.consoleWorkspaceStack.enterWorkspace('draft', {anchor: {type: 'phase', phase: 'draft'}});
    expect(await live.until(() => draftFrameStands(live), 3_000, 100), `the draft stands · ${told(live, viewer)}`).to.equal(true);
    expect(gate(live).loanKey, `the draft's own frame lends the beat · ${told(live, viewer)}`).to.equal(beat!.key);
    live.pageModules.consoleWorkspaceStack.closeWorkspaceRoot('draft');
    expect(await live.until(() => draftServed(live), 8_000, 100), `the draft's question is served after its frame went · ${told(live, viewer)}`).to.equal(true);
    await aOpensTheDraft(live, viewer, 'law · draft frame');
    loanReturnedTimes(live, 1, 'law · draft frame');
  });

  /*
   * THE FLOW's OWN FRAME LENDS, WHATEVER DOOR STOOD IT UP. The sitting's plate A on the sitting's TILE sends the player to
   * the board: the beat is acknowledged and no Parliament stands — no loan (the tile is the board's). The router then
   * re-enters the sitting at the server's step (`routerController` — the gate that finds the Parliament gone) through no
   * plate at all: the sitting's frame standing on its phase is what lends it, so a frame taken off later is the plate
   * again, never a question with no door.
   */
  it('LAW · SITTING — the sitting acknowledged where no Parliament stands, then re-entered on its phase: the frame lends; taken off, the sitting\'s plate comes back and A opens it', async () => {
    const table = await server.bootFixture('parliament-architecture-assembly-draft');
    const viewer = table.seats[1].id;
    const live = await bootBottle(table, {seat: 1});
    bottle = live;
    await live.advance(4_000);
    expect(await live.otherSeatMoves(0), 'blue passes').to.equal('pass');
    await sittingUp(live);
    const sitting = gate(live).acknowledgedKey;
    expect(sitting, 'the sitting\'s beat is opened').to.match(/^parliament:gen\d+$/);
    expect(gate(live).loanKey, 'the door that stood the sitting up lent it').to.equal(sitting);
    const stack = live.pageModules.consoleWorkspaceStack;
    // The sitting's frame goes behind the product's back: the law brings its plate back (a plain held beat now)…
    stack.closeWorkspaceRoot('parliament');
    expect(await live.until(() => plateOffersA(live) && gate(live).acknowledgedKey === '', 8_000, 100), `the sitting's plate is back · ${told(live, viewer)}`).to.equal(true);
    loanReturnedTimes(live, 1, 'law · sitting (the first frame)');
    // …the plate's A that sends the player to the board for the sitting's tile: acknowledged, nothing stood up (the gate
    // opens over no Parliament — no loan)…
    live.pageModules.consoleMandatoryGate.acknowledgeMandatoryBeat(sitting);
    // …and the router re-enters the sitting at the server's step by itself (the gate that finds the Parliament gone —
    // `routerController`): a frame on the sitting's phase, through no plate and no press.
    expect(await live.until(() => live.frames().some((f) => f.startsWith('parliament:')), 5_000, 100), `the router re-enters the sitting · ${told(live, viewer)}`).to.equal(true);
    expect(live.pageModules.consoleWorkspaceStack.workspaceFrameAnchor('parliament'), 'on the sitting\'s phase').to.deep.equal({type: 'phase', phase: 'parliament'});
    expect(gate(live).loanKey, `the sitting's own frame lends the beat · ${told(live, viewer)}`).to.equal(sitting);
    stack.closeWorkspaceRoot('parliament');
    expect(await live.until(() => plateOffersA(live), 8_000, 100), `the sitting's plate comes back · ${told(live, viewer)}`).to.equal(true);
    await live.press('Enter');
    expect(await live.until(() => sees('.con-parl') && live.frames().some((f) => f.startsWith('parliament:')), 8_000, 100),
      `A on the plate opens the sitting · ${told(live, viewer)}`).to.equal(true);
    loanReturnedTimes(live, 2, 'law · sitting');
    expect(live.liveness().standing, 'the screen stands on a door').to.deep.equal([]);
  });
});
