/*
 * THE ONE-OWNER LAW — «THE PLATE HOLDS A QUESTION THE FUNCTION SAYS IS SERVED», and its other face, «THE FRAME STANDS,
 * THE FUNCTION SAYS IT SERVES, AND NOTHING ANSWERS» — a replay (FREEZE ZERO; the audit of 2026-11-28, cluster A17;
 * issues #110 `MISS` · #111 `pad-MISS`, each reopened five–six times, each by another road; R4-one-owner-law,
 * O1-owner-law-plan).
 *
 * THE FIELD: CI Autopilot run 46154080374 on `74910b95e2`, a real browser, game 678 (`vs MarsBot · vastitas borealis ·
 * colonies+deltaProject`) — a game that PASSED, with two doors of the pilot and two rows of the owner law. Both doors
 * are Pluto's colony bonus («draw 1, then discard 1») set aside by «B Свернуть» on its discard step. The box's game 3032
 * (`fp-count2`, Pluto Redux, the viewer passed) stands on generation 19's road, press for press.
 *
 * ① GENERATION 17 — the law's own rows:
 *
 *     handSelect      MISS:held:announce-gate ×17   says «hand» (no hold) · painted nothing · the shadow: held:announce-gate
 *     pad:handSelect  pad-MISS:section:board  ×6    says «hand» (no hold) · the press went to the board
 *     the facts the function was given:  frames [] · blocks [placement:announce-gate]
 *
 *     236095:Enter [PASS]                                                       ← the viewer passes the generation
 *     239201:Period 240259:ArrowRight                                           ← RT wheel → «Торговля»: the colonies, a look
 *     242189:Escape{colonies:browse|card#223|Торговля …}                        ← the bot traded with Pluto: the viewer's
 *     242448:Enter{colonies:committed|card#223|…}                                 settlement is paid
 *     247040:KeyX{colonies:committed@[data-embed-slot="colonies-hand"]>hand:browse|card#223|Колонии A Сбросить … B Свернуть}
 *     [COLLAPSE] 248166:Escape                                                  ← B «Свернуть»
 *     248490:Comma{-|card#223|Карта A Открыть X Разыграно RT Действия LT Базовые}   ← no frame, the plate, «A Открыть»
 *     … twenty-one seconds of wheels … [BY-DOOR card]                           ← the pilot reads the function: no «held», no A
 *
 * ② GENERATION 19 — no row at all (the measure read `agree`), the pilot's second door:
 *
 *     365505:ArrowRight{colonies:committed@[data-embed-slot="colonies-hand"]>hand:browse|card#230|Колонии A Сбросить … B Свернуть}
 *     [COLLAPSE] 367286:Escape  [WAY-BACK] 367579:Enter{-|card#230|Карта A Открыть …}  368900:Escape
 *     [WAY-BACK] 369579:Enter{-|card#230|Карта A Вернуться к сбросу …}
 *     369855:ArrowRight{colonies:committed|card#230|Торговля A Выбрать X Осмотреть B На поле}
 *     370503:Escape{colonies:committed|card#230|Торговля B Назад} 371034:Enter{…A Выбрать … B На поле} … thirteen seconds of it …
 *     [BY-DOOR card]   door: frames colonies:committed · owner «colonies — frames [colonies] · host colonies · serving colonies»
 *
 * FOUR DEFECTS, each a law of its own (O1-owner-law-plan §4), composed into the field's roads:
 *  · L1 — A FRAME EARNS THE SERVER's QUESTION ONLY THROUGH THE QUESTION's DOOR. The look the player opened from the
 *    wheel was PROMOTED by a lifecycle edge (the resolution's rising edge): it kept the anchor of the player's TURN, and
 *    what came with the question (the bonus draw) was shown AFTER the question was answered — or never.
 *  · L2 — A STEP IS ITS HOST's. B parks the chain; the turn's rule (a frame of the TURN dies once the viewer passed)
 *    read every frame of the park — and cut it at the hosted hand step, the frame that answers.
 *  · L3 — A QUESTION ALWAYS HAS A DOOR, AND THE WAY BACK LEADS TO THE ANSWER. The plate of a set-aside question was the
 *    OPEN road (a second colonies instance beside the park); the restore brought the host back without its step and
 *    nothing re-opened it.
 *  · L4 — THE GATE REACHES THE FUNCTION BY ENTRY FOR AN OWNER STILL TO ENTER. With no frame standing the facts saw the
 *    gate only through the presence latch: «hand serves, no hold» under the very plate that held it.
 *
 * THE PROPERTY (what a cure must establish — never a mechanism): for every applied view that asks the viewer, the
 * function names a surface that RENDERS AND ANSWERS, or a hold the screen really keeps — every settled look «held as
 * said», every press under it the player's own — and the way back the screen offers leads to the answer. Asserted on
 * the measure's own verdicts (`servingOwnerMeasure` — `__conServingOwner()`, what CI's gate reads), on the frames'
 * homes and on the SERVER moving on.
 *
 * THE TABLE. `pluto-settlements-foreign` — the viewer holds two settlements on Pluto, the other seat trades there.
 * `passed` is game 678's road, move for move (the other seat spends its turn first, so that the viewer can pass and the
 * trade still come); `at-turn` is the same table with the viewer's generation still open — THE CONTROL of the law's
 * rows. `look` — the trade lands while the viewer stands in «Колонии» opened from the wheel (generation 17's arrival);
 * `plate` — the trade lands with the viewer on the board (generation 19's, and the box's 3032).
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, loanReturnsFiled} from './consoleBottle';
import {bottleServer} from './bottleNode';
import type {CardName} from '@/common/cards/CardName';
import {ColonyName} from '@/common/colonies/ColonyName';

type El = {textContent: string | null};
type PageWindow = {
  document: {querySelector(q: string): El | null},
  __conOwnerNow?: () => string,
  __conScreenControl?: {dropStack(): void},
};
const pageWindow = (): PageWindow => (globalThis as unknown as {window: PageWindow}).window;
const sees = (selector: string): boolean => pageWindow().document.querySelector(selector) !== null;

type Option = {title?: string | {message?: string}};
type SeatModel = {waitingFor?: {options?: Array<Option>}, cardsInHand: Array<{name: string}>};
const titleOf = (option: Option): string | undefined => (typeof option.title === 'string' ? option.title : option.title?.message);

/** The rows of the ONE-OWNER law CI's gate refuses (`scripts/monkey-report.mjs` — `OWNER_LAW`). */
const LAW_BROKEN = /^(MISS|EXTRA|pad-MISS|band-APART|bar-APART|flag-MISS|flag-EXTRA|edge-LATCH)/;

type Road = 'passed' | 'at-turn';
type Arrival = 'look' | 'plate';

describe('THE ONE-OWNER LAW — the plate holds a question the function says is served (CI 46154080374, browser game 678), replayed in the bottle', function() {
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
  const modelOf = async (seat: string): Promise<SeatModel> => JSON.parse((await server.request('GET', `/api/player?id=${seat}`)).body) as SeatModel;
  const optionOf = async (seat: string, title: RegExp): Promise<number> => {
    const index = ((await modelOf(seat)).waitingFor?.options ?? []).findIndex((option) => title.test(titleOf(option) ?? ''));
    expect(index, `the seat's menu offers «${title.source}»`).to.be.at.least(0);
    return index;
  };

  /** The workspace stack's two homes, by the page's own word. */
  const stack = (live: ConsoleBottle): {frames: string, parked: string} => ({
    frames: live.frames().join(';'),
    parked: live.pageModules.consoleWorkspaceStack.workspaceStackState.parked.map((frame) => `${frame.kind}:${frame.phase}`).join(';'),
  });
  /** The colonies' frame identity — bumped only when a frame is genuinely CREATED (`workspaceFrameEpoch`). */
  const coloniesEpoch = (live: ConsoleBottle): number => live.pageModules.consoleWorkspaceStack.workspaceFrameEpoch('colonies');
  /** The function's answer right now, with the facts it was given (`__conOwnerNow` — its last reactive edge). */
  const ownerNow = (): string => (pageWindow().__conOwnerNow?.() ?? '').replace('\n', ' — ');
  /** The law's rows of one shape that are broken (`MISS:held:announce-gate ×9`). */
  const broken = (live: ConsoleBottle, shape: string): Array<string> =>
    Object.entries(live.servingOwner()?.rows[shape] ?? {}).filter(([verdict]) => LAW_BROKEN.test(verdict)).map(([verdict, n]) => `${verdict} ×${n}`);
  /** What the measure kept of each disagreement, as the report prints it. */
  const told = (live: ConsoleBottle): string =>
    JSON.stringify((live.servingOwner()?.disagreements ?? []).map((d) => `${String(d.shape)} — ${String(d.verdict)}: says «${String(d.owner)}», painted «${(d.present as Array<string>).join('|') || 'nothing'}», the shadow «${String(d.shadow)}» · facts: ${String(d.facts)}`));
  const onTheStep = (live: ConsoleBottle): boolean => /Discard/.test(live.bar()) && /Minimize/.test(live.bar());

  /** The table booted; `passed` — the other seat spends its turn first and the viewer passes, as game 678's did. */
  async function bootTable(road: Road, query?: string, fixture = 'pluto-settlements-foreign'): Promise<{live: ConsoleBottle, viewer: string, other: string}> {
    const table = await server.bootFixture(fixture);
    const [viewer, other] = table.seats.map((seat) => seat.id);
    const live = await bootBottle(table, query === undefined ? undefined : {query});
    bottle = live;
    const press = async (key: BottleKey, ms: number): Promise<void> => {
      await live.press(key);
      await live.advance(ms);
    };
    await live.advance(4_000);
    if (road === 'passed') {
      // THE OTHER SEAT's TURN FIRST: one action (a patent sold) and «End Turn» — its trade is still to come.
      const hand = (await modelOf(other)).cardsInHand;
      expect((await server.answerAs(other, {type: 'or', index: await optionOf(other, /^Sell patents$/), response: {type: 'card', cards: [hand[0].name as CardName]}})).status,
        'the other seat sold a patent').to.equal(200);
      expect((await server.answerAs(other, {type: 'or', index: await optionOf(other, /^End Turn$/), response: {type: 'option'}})).status,
        'the other seat ended its turn').to.equal(200);
      expect(await live.until(() => live.view()?.waitingFor?.type === 'or', 15_000, 250), 'the turn came to the viewer').to.equal(true);
      await live.advance(3_000);
      // THE VIEWER PASSES, as a player does (236095): the basic wheel (LT), its ↓ slot, the confirm.
      await press('Comma', 500);
      expect(await live.until(() => sees('.con-quick [data-quick-id="pass"]'), 2_000, 100), 'the basic wheel shows the pass').to.equal(true);
      await press('ArrowDown', 500);
      expect(await live.until(() => sees('.con-confirm'), 2_000, 100), 'the pass asks its confirmation').to.equal(true);
      await press('Enter', 900);
      expect(await live.until(() => server.seatTruth(viewer).waitingFor === undefined, 8_000, 250), 'the pass landed: the server asks the viewer nothing').to.equal(true);
      await live.advance(3_000);
    }
    return {live, viewer, other};
  }

  /** THE OTHER SEAT TRADES WITH PLUTO: each of the viewer's settlements is paid «draw 1, then discard 1». (Titan: a floater to place.) */
  async function trade(live: ConsoleBottle, viewer: string, other: string, colonyName = ColonyName.PLUTO): Promise<void> {
    expect((await server.answerAs(other, {type: 'or', index: await optionOf(other, /^Trade with a colony tile$/),
      response: {type: 'and', responses: [{type: 'or', index: 0, response: {type: 'option'}}, {type: 'colony', colonyName}]}})).status,
    `the other seat traded with ${colonyName}`).to.equal(200);
    expect(await live.until(() => server.seatTruth(viewer).waitingFor === 'card' && live.view()?.waitingFor?.type === 'card', 15_000, 100),
      `the server asks the viewer ${colonyName}'s bonus, and the page holds the question`).to.equal(true);
  }

  /**
   * THE DISCARD STEP OF PLUTO's BONUS, standing in the colonies — `look`: the viewer opened «Колонии» from the wheel before
   * the trade (game 678 at 247040); `plate`: the viewer stood on the board, the plate announced it (generation 19, 3032).
   * A takes what the payout's table offers (the plate's «Open», the draw's «Take card») until the discard's hand stands.
   */
  async function standOnTheDiscardStep(road: Road, arrival: Arrival = 'look', query?: string): Promise<ConsoleBottle> {
    const {live, viewer, other} = await bootTable(road, query);
    if (arrival === 'look') {
      // THE VIEWER LOOKS AT THE COLONIES (239201 · 240259): the quick wheel (RT), its → slot — a workspace of the turn.
      await live.press('Period');
      await live.advance(500);
      await live.press('ArrowRight');
      await live.advance(1_500);
      expect(stack(live), 'the colonies stand as the player\'s own look').to.deep.equal({frames: 'colonies:browse', parked: ''});
    }
    await trade(live, viewer, other);
    for (let i = 0; i < 28 && !onTheStep(live); i++) {
      await live.advance(500);
      if (!onTheStep(live) && live.offered().some((o) => o.key === 'Enter')) {
        await live.press('Enter');
        await live.advance(500);
      }
    }
    // (Both verbs stand; their ORDER is the bar law's — `consoleCommandModel` § spine — never this replay's.)
    expect(live.bar(), 'the discard step stands in the colonies: A «Discard», B «Minimize»').to.match(/^Colonies(?=.*Discard)(?=.*Minimize)/);
    expect(stack(live), 'the colonies past their commit host the hand that answers').to.deep.equal({frames: 'colonies:committed;hand:browse', parked: ''});
    expect(ownerNow(), 'the function names the frame that earned the question, serving').to.match(/^colonies — /).and.not.match(/ held /);
    return live;
  }

  /** A PLAYER GOES ON: whatever A the bar offers, a look every `stepMs`, until `done` (or `seconds` pass). The bars walked. */
  async function answerWhatIsOffered(live: ConsoleBottle, done: () => boolean, seconds: number, stepMs = 1_000): Promise<Array<string>> {
    const walked: Array<string> = [];
    for (let i = 0; i < (seconds * 1000) / stepMs && !done(); i++) {
      const bar = live.bar();
      if (walked[walked.length - 1] !== bar) {
        walked.push(bar);
      }
      if (live.offered().some((o) => o.key === 'Enter')) {
        await live.press('Enter');
      }
      await live.advance(stepMs);
    }
    return walked;
  }
  const bars = (walked: ReadonlyArray<string>): string => walked.map((bar) => `«${bar.slice(0, 60)}»`).join(' → ');

  /*
   * THE CONTROL OF THE LAW's ROWS — the viewer's generation is still open: B parks the chain, the park is kept, and the
   * function says so («set aside»). The same question, the same plate over the board, the same presses — the law at zero.
   */
  it('CONTROL — B on the discard step with the generation still open: the chain is parked, the function says «set aside», the law reads zero', async () => {
    const live = await standOnTheDiscardStep('at-turn');
    await live.press('Escape');
    await live.advance(6_000);
    expect(stack(live), 'the chain is parked, whole').to.deep.equal({frames: '', parked: 'colonies:committed;hand:browse'});
    expect(sees('.con-mandatory'), 'the plate stands on the board').to.equal(true);
    await live.press('KeyQ');
    await live.advance(600);
    await live.press('KeyE');
    await live.advance(2_000);
    expect(ownerNow(), 'the function names the hold').to.match(/ held aside:/);
    expect({looks: broken(live, 'handSelect'), presses: broken(live, 'pad:handSelect')}, `the one-owner law is at zero — ${told(live)}`)
      .to.deep.equal({looks: [], presses: []});
  });

  /*
   * THE CONTROL's WAY BACK — L3 (a): «THE PLATE OF A SET-ASIDE QUESTION IS ITS RESTORE CARD». B parked the chain whole
   * and the record says «set aside»; the way back is the SAME frames coming back (collapse ≠ close) — never an open road
   * that stands a second colonies instance up beside its own park. The frame's epoch is the witness: one colonies frame
   * from the discard step, through the park, to the answer.
   */
  it('CONTROL · THE WAY BACK — B on the discard step with the generation open: the plate is the RESTORE card, A brings the same frames back, A discards', async () => {
    const live = await standOnTheDiscardStep('at-turn');
    const before = coloniesEpoch(live);
    const asked = server.seatTruth(live.seatId).promptId;
    await live.press('Escape');
    await live.advance(3_000);
    expect(stack(live), 'the chain is parked, whole').to.deep.equal({frames: '', parked: 'colonies:committed;hand:browse'});
    expect(live.bar(), 'the plate of a question the player set aside is its restore card').to.match(/Return to the discard/);
    await live.press('Enter');
    await live.advance(2_000);
    expect({frames: stack(live), epoch: coloniesEpoch(live)}, 'the restore brings the SAME frames back — one colonies frame, never a second instance')
      .to.deep.equal({frames: {frames: 'colonies:committed;hand:browse', parked: ''}, epoch: before});
    const walked = await answerWhatIsOffered(live, () => server.seatTruth(live.seatId).promptId !== asked, 12);
    expect(server.seatTruth(live.seatId).promptId, `the discard was answered on the restored step — ${bars(walked)} · frames ${JSON.stringify(stack(live))}`).to.not.equal(asked);
    expect(coloniesEpoch(live), 'one colonies frame throughout').to.equal(before);
  });

  /*
   * ① THE LAW's ROWS — game 678, generation 17: the viewer has PASSED and B parks the chain. Whatever the park then is,
   * the screen must say the truth about the question: every look «held as said», every press under the hold the
   * player's own — and the way back the screen offers must lead to the answer.
   */
  it('① the viewer has PASSED, B on the discard step: the function names the hold the screen keeps (no MISS, no pad-MISS), and its way back answers the discard', async () => {
    const live = await standOnTheDiscardStep('passed');
    const asked = server.seatTruth(live.seatId).promptId;
    await live.press('Escape');
    // (Six looks of the leak detector's pass — the measure's first look of a disagreement is «unsettled», never judged.)
    await live.advance(6_000);
    // WHAT STANDS (the field's 248490 on the pin: no frame, the plate «A Open», nothing of the hand) — told, never asserted.
    const stood = `stood: frames ${JSON.stringify(stack(live))} · plate ${String(sees('.con-mandatory'))} · bar «${live.bar()}» · the function «${ownerNow()}»`;
    expect(server.seatTruth(live.seatId), 'the server still asks the very same discard').to.include({waitingFor: 'card', promptId: asked});
    // THE BOARD's OWN PRESSES under the plate (LB / RB — the field's 250356:KeyQ, 258278:KeyQ).
    await live.press('KeyQ');
    await live.advance(600);
    await live.press('KeyE');
    await live.advance(2_000);
    expect(ownerNow(), `the function names the hold the screen keeps — ${stood}`).to.match(/ held /);
    expect({looks: broken(live, 'handSelect'), presses: broken(live, 'pad:handSelect')},
      `every look is «held as said» and every press under the hold is the player's own — ${told(live)} — ${stood}`).to.deep.equal({looks: [], presses: []});
    // THE WAY BACK: B closes whatever LB / RB opened, then the A the screen offers.
    for (let i = 0; i < 4 && !sees('.con-mandatory'); i++) {
      await live.press('Escape');
      await live.advance(800);
    }
    const walked = await answerWhatIsOffered(live, () => server.seatTruth(live.seatId).promptId !== asked, 30);
    expect(server.seatTruth(live.seatId).promptId, `the way back answered the discard — ${bars(walked)} · frames ${JSON.stringify(stack(live))} · the function «${ownerNow()}»`).to.not.equal(asked);
  });

  /*
   * ② THE WAY BACK — the plate's A, and then whatever A the bar offers — a player going back to the discard they set
   * aside, on both roads (the park dropped by the turn, the park kept).
   */
  for (const road of ['passed', 'at-turn'] as const) {
    it(`② THE WAY BACK (${road}) — B on the discard step, then the plate's A and the A the bar offers: the discard is answered by the page`, async () => {
      const live = await standOnTheDiscardStep(road);
      const asked = server.seatTruth(live.seatId).promptId;
      await live.press('Escape');
      await live.advance(3_000);
      expect(sees('.con-mandatory'), 'the plate stands — the way back').to.equal(true);
      const walked = await answerWhatIsOffered(live, () => server.seatTruth(live.seatId).promptId !== asked, 40);
      expect(server.seatTruth(live.seatId).promptId, 'the discard was answered by the page: the server moved on — ' +
        `the bars walked: ${bars(walked)} · frames ${JSON.stringify(stack(live))} · the function «${ownerNow()}» · ` +
        `the measure's rows of the question ${JSON.stringify(live.servingOwner()?.rows.handSelect ?? {})}`).to.not.equal(asked);
    });
  }

  /*
   * GENERATION 19 — THE BROWSER's OWN PRESSES (CI 46154080374, game 678 · the box's 3032): the trade lands with the
   * viewer on the board and passed; the plate, its A, the reveal taken, the discard step. Then 367286 B · 367579 A
   * (+300 ms) · 368900 B (+1.3 s) · 369579 A on what the board offers — and A wherever it is offered.
   */
  async function generation19(live: ConsoleBottle): Promise<void> {
    await live.press('Escape');
    await live.advance(300);
    await live.press('Enter');
    await live.advance(1_300);
    await live.press('Escape');
    await live.advance(700);
    await live.press('Enter');
    await live.advance(300);
  }

  it('GENERATION 19 — B on the discard step, the browser\'s presses, then A where offered: the way back leads to the answer (no door)', async () => {
    const live = await standOnTheDiscardStep('passed', 'plate');
    const asked = server.seatTruth(live.seatId).promptId;
    await generation19(live);
    const walked = await answerWhatIsOffered(live, () => server.seatTruth(live.seatId).promptId !== asked, 20, 500);
    expect(server.seatTruth(live.seatId).promptId, `the discard was answered by the page — ${bars(walked)} · frames ${JSON.stringify(stack(live))} · ` +
      `the function «${ownerNow()}»`).to.not.equal(asked);
  });

  it('GENERATION 19 — B on the discard step: the park is WHOLE, the step parked inside its host comes back with it', async () => {
    const live = await standOnTheDiscardStep('passed', 'plate');
    await live.press('Escape');
    await live.advance(1_500);
    expect(stack(live), 'a step is its host\'s: the turn\'s rule never cuts a park above its root').to.deep.equal({frames: '', parked: 'colonies:committed;hand:browse'});
  });

  /*
   * THE CALM WAY BACK (the plan's B′ — the viewer passed, the plate road): B on the discard step, then the A the board
   * offers, to the end of the payout. Both settlements' discards are answered by the page.
   */
  it('CALM-ON (passed) — B on the discard step, then A where offered to the end of the payout: the server moves past BOTH discards', async () => {
    const live = await standOnTheDiscardStep('passed', 'plate');
    await live.press('Escape');
    await live.advance(2_000);
    const walked = await answerWhatIsOffered(live, () => server.seatTruth(live.seatId).waitingFor !== 'card', 60, 500);
    expect(server.seatTruth(live.seatId).waitingFor, `the page answered both settlements' discards — ${bars(walked)} · frames ${JSON.stringify(stack(live))} · ` +
      `the function «${ownerNow()}»`).to.not.equal('card');
  });

  /*
   * L1 — WHAT ARRIVED WITH THE QUESTION IS SHOWN BEFORE THE QUESTION IS ASKED (generation 17's arrival — the attack's
   * link 1): the trade lands while the viewer stands in the colonies they opened from the wheel. The bonus draw that
   * came with the discard is the colonies' own reveal — it stands BEFORE the discard is offered, and never after the
   * answer.
   */
  /*
   * …AND ADOPTION IS A LOAN (L1): the look the player opened is the player's look again once the question is answered —
   * their colonies, their browse layer, the SAME frame (its epoch) and the anchor of their own visit. On the build the
   * loan was handed back and the colony stage's completion sent the player home 300 ms later (`onColonyFlowComplete` →
   * `goBoardHome` — the attack's probe C, both roads), against the stack's own law. Both roads: generation 17's arrival
   * was PASSED; the at-turn table is its control.
   */
  for (const road of ['passed', 'at-turn'] as const) {
    it(`LOOK-ON (${road}) — the trade lands in the look: the bonus draw's reveal stands BEFORE the discard is offered, none plays after the answers, and the look is the player's again`, async () => {
      await lookOn(road);
    });
  }

  /*
   * …AND FOR EVERY SHAPE OF THE OWNER BONUS, NOT ONLY THE TWO THAT CARRY A MARKER (L1 — the build's attack: the rising
   * edge adopted the look only when `remoteColonyBonusPending` named the bonus — a discard or a collect). The THIRD
   * shape is a card TARGET to place (Titan's floater, two holders — `colonyBonusCardPickOf`): the else branch still
   * PROMOTED the player's look — `committed`, the resolution's serves, the anchor of the player's TURN — so with the
   * viewer passed B parked a chain the turn's rule then cut at its root, and the look the player opened was gone. The
   * question's own door takes the look in place (its anchor the question's), B parks it whole, the way back answers the
   * pick, and the look is the player's again.
   */
  /*
   * FOLDED BETWEEN TWO CARDS OF PLUTO (the pilot's game 314033, 2026-12-28). Two settlements pay a card each: the first is taken and its discard answered, the
   * second is on its way, and the player folds the colonies in that second. The card's one stage is the zone of the folded frame — and read as «a reveal still to
   * come» it took down the plate that leads back to that frame. The board offered nothing, for good.
   */
  for (const folded of ['while the discard still flies', 'while the second card is on its way'] as const) {
    it(`FOLDED BETWEEN TWO CARDS, ${folded}: the plate stands, leads back, and the second card waits there`, async () => {
      const live = await standOnTheDiscardStep('passed', 'plate');
      const viewer = live.seatId;
      const asked = server.seatTruth(viewer).promptId;
      for (let i = 0; i < 40 && server.seatTruth(viewer).promptId === asked; i++) {
        if (i % 10 === 0) {
          await live.press('Enter');
        }
        await live.advance(20);
      }
      expect(server.seatTruth(viewer).promptId, 'the premise: the first discard is answered, and the second settlement pays').to.not.equal(asked);
      await live.advance(folded === 'while the discard still flies' ? 20 : 120);
      live.pageModules.setAside.parkQuestionChain();
      await live.advance(6_000);
      const plate = (): boolean => sees('.con-mandatory');
      expect({plate: plate(), parked: stack(live).parked.split(';')[0]}, `the way back is offered — bar «${live.bar()}»`).to.deep.equal({plate: true, parked: 'colonies:committed'});
      expect(live.lines().filter((line) => line.includes('foreground-watchdog')), 'and no net had to find it').to.deep.equal([]);
      const walked = await answerWhatIsOffered(live, () => /Discard/.test(live.bar()) && onTheStep(live), 30, 500);
      expect(onTheStep(live), `the second card is taken and its discard stands — ${bars(walked)} · bar «${live.bar()}»`).to.equal(true);
    });
  }

  it('PICK (passed) — Titan\'s floater lands in the look: the look is the question\'s through its door, B parks it whole, the way back answers, the look is the player\'s again', async () => {
    const {live, viewer, other} = await bootTable('passed', undefined, 'titan-floaters-foreign');
    await live.press('Period');
    await live.advance(500);
    await live.press('ArrowRight');
    await live.advance(1_500);
    expect(stack(live), 'the colonies stand as the player\'s own look').to.deep.equal({frames: 'colonies:browse', parked: ''});
    const epoch = coloniesEpoch(live);
    await trade(live, viewer, other, ColonyName.TITAN);
    const asked = server.seatTruth(viewer).promptId;
    await live.advance(2_000);
    const stackModule = live.pageModules.consoleWorkspaceStack;
    const landed = `landed: frames ${JSON.stringify(stack(live))} · anchor ${stackModule.workspaceFrameAnchor('colonies')?.type ?? '-'} · bar «${live.bar()}» · the function «${ownerNow()}»`;
    expect(live.bar(), `the pick stands in the look — ${landed}`).to.match(/Card target/);
    // B — the player sets the pick aside, as at 248166; then the way back the screen offers: B to the board's plate, A.
    await live.press('Escape');
    await live.advance(2_000);
    const afterB = `after B: frames ${JSON.stringify(stack(live))} · bar «${live.bar()}» · the function «${ownerNow()}»`;
    for (let i = 0; i < 4 && !sees('.con-mandatory'); i++) {
      await live.press('Escape');
      await live.advance(1_000);
    }
    const walked = await answerWhatIsOffered(live, () => server.seatTruth(viewer).promptId !== asked, 30, 500);
    expect(server.seatTruth(viewer).promptId, `the way back answered the pick — ${landed} · ${afterB} · ${bars(walked)} · frames ${JSON.stringify(stack(live))} · ` +
      `the function «${ownerNow()}»`).to.not.equal(asked);
    await live.advance(6_000);
    expect({frames: stack(live), epoch: coloniesEpoch(live), anchor: stackModule.workspaceFrameAnchor('colonies')?.type},
      `the look the player opened is theirs again — bar «${live.bar()}» · trail ${stackModule.workspaceVerbTrail()}`)
      .to.deep.equal({frames: {frames: 'colonies:browse', parked: ''}, epoch, anchor: 'always'});
  });

  /*
   * …AND THE COLLECT (Miranda — the second shape): a foreign trade owes the viewer a card while they stand in their own
   * colonies look. The look is taken in place and the delivery is COLLECTED by the door the player already stands
   * behind — the same door the board's plate opens with its A (`openColonyBonusCollect`: the stage and the collect in
   * one press), with no choice in it: the server draws the card on that answer. The card then stands as the colonies'
   * own reveal, and it is the PLAYER's to take — nothing is taken for them. Once taken, the look is theirs again.
   * (Pinned: the build's attack read the in-place collect as an unreplayed change of behaviour.)
   */
  it('COLLECT (at-turn) — Miranda\'s card lands in the look: collected in place, the card is the player\'s to take, then the look is theirs again', async () => {
    const table = await server.bootFixture('miranda-remote-bonus');
    const [viewer, other] = table.seats.map((seat) => seat.id);
    const live = await bootBottle(table);
    bottle = live;
    await live.advance(4_000);
    await live.press('Period');
    await live.advance(500);
    await live.press('ArrowRight');
    await live.advance(1_500);
    expect(stack(live), 'the colonies stand as the player\'s own look').to.deep.equal({frames: 'colonies:browse', parked: ''});
    const epoch = coloniesEpoch(live);
    expect((await server.answerAs(other, {type: 'or', index: await optionOf(other, /^Trade with a colony tile$/),
      response: {type: 'and', responses: [{type: 'or', index: 0, response: {type: 'option'}}, {type: 'colony', colonyName: ColonyName.MIRANDA}]}})).status,
    'the other seat traded with Miranda').to.equal(200);
    expect(await live.until(() => /Take card/.test(live.bar()), 15_000, 100), `the collected card stands as the colonies' reveal — bar «${live.bar()}»`).to.equal(true);
    await live.advance(3_000);
    expect(/Take card/.test(live.bar()), `…and it waits for the player's press — bar «${live.bar()}»`).to.equal(true);
    const walked = await answerWhatIsOffered(live, () => !/Take card/.test(live.bar()) && server.seatTruth(viewer).waitingFor === undefined, 20, 500);
    await live.advance(6_000);
    const stackModule = live.pageModules.consoleWorkspaceStack;
    expect({frames: stack(live), epoch: coloniesEpoch(live), anchor: stackModule.workspaceFrameAnchor('colonies')?.type},
      `the look the player opened is theirs again — ${bars(walked)} · bar «${live.bar()}» · trail ${stackModule.workspaceVerbTrail()}`)
      .to.deep.equal({frames: {frames: 'colonies:browse', parked: ''}, epoch, anchor: 'always'});
  });

  async function lookOn(road: Road): Promise<void> {
    const {live, viewer, other} = await bootTable(road);
    await live.press('Period');
    await live.advance(500);
    await live.press('ArrowRight');
    await live.advance(1_500);
    expect(stack(live), 'the colonies stand as the player\'s own look').to.deep.equal({frames: 'colonies:browse', parked: ''});
    const epoch = coloniesEpoch(live);
    await trade(live, viewer, other);
    const revealShown = (): boolean => sees('.con-reveal') || /Take card/.test(live.bar());
    const order: Array<string> = [];
    const note = (what: string): void => {
      if (order[order.length - 1] !== what) {
        order.push(what);
      }
    };
    for (let i = 0; i < 120 && server.seatTruth(viewer).waitingFor === 'card'; i++) {
      if (revealShown()) {
        note('reveal');
      } else if (onTheStep(live)) {
        note('discard');
      }
      if (live.offered().some((o) => o.key === 'Enter')) {
        await live.press('Enter');
      }
      await live.advance(250);
    }
    expect(server.seatTruth(viewer).waitingFor, `the page answered both settlements — ${order.join(' → ')}`).to.not.equal('card');
    expect(order[0], `what came with the question is shown before it is asked — ${order.join(' → ')}`).to.equal('reveal');
    await live.advance(6_000);
    expect(revealShown(), `no reveal plays after the answers — ${order.join(' → ')} · bar «${live.bar()}»`).to.equal(false);
    const stackModule = live.pageModules.consoleWorkspaceStack;
    expect({frames: stack(live), epoch: coloniesEpoch(live), anchor: stackModule.workspaceFrameAnchor('colonies')?.type, onLoan: stackModule.workspaceFrameOnLoan('colonies')},
      `the look the player opened is theirs again — ${order.join(' → ')} · bar «${live.bar()}» · trail ${stackModule.workspaceVerbTrail()}`)
      .to.deep.equal({frames: {frames: 'colonies:browse', parked: ''}, epoch, anchor: 'always', onLoan: false});
  }

  /*
   * L4 — THE SEAM: the frame that serves the question is taken away behind the product's back (`?screenControl=1`,
   * `__conScreenControl.dropStack()` — what every remover of a frame does: `goBoardHome`'s 29 call sites, the arbiter's
   * `stack-home` rung). The question has no frame; the plate holds it; the function must name that hold.
   */
  it('SEAM (at-turn) — the stack dropped behind the product\'s back on the discard step: the function names the plate\'s hold (no MISS, no pad-MISS)', async () => {
    const live = await standOnTheDiscardStep('at-turn', 'plate', 'screenControl=1');
    expect(pageWindow().__conScreenControl, 'the seam stands (`?screenControl=1`)').to.not.equal(undefined);
    pageWindow().__conScreenControl?.dropStack();
    await live.advance(6_000);
    expect(sees('.con-mandatory'), 'the plate holds the question').to.equal(true);
    expect(ownerNow(), 'the function names the plate\'s hold').to.match(/ held admission:announce-gate/);
    await live.press('KeyQ');
    await live.advance(600);
    await live.press('KeyE');
    await live.advance(2_000);
    expect({looks: broken(live, 'handSelect'), presses: broken(live, 'pad:handSelect')},
      `every look is «held as said» and every press under the hold is the player's own — ${told(live)}`).to.deep.equal({looks: [], presses: []});
  });

  // NO ROAD HERE RETURNS A FLOW BEAT's LOAN (#200 — `consoleMandatoryGate` § THE LOAN): judged on the pages' own journals.
  it('no road of the one-owner law returned a flow beat\'s loan — the pages\' own journals, by cause class', () => {
    expect(loansReturned, 'a road the product serves files no `mandatory-gate/loan-returned`').to.deep.equal([]);
  });
});
