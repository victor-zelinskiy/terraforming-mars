/*
 * TABLES THE BROWSER'S PILOT NEVER DEALS, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`).
 *
 * The browser's autopilot always plays the Corporate Era (`corporate-era`), never on Amazonis Planitia
 * (`amazonis-planitia` — its board list stops at «amazonis p.»), always from the table's first human seat
 * (`first-seat`), never beside a brutal MarsBot (`brutal-bot`) and with three humans at most (`human-cap`). Those tables are what the rules avoid. These replays deal each, at a fresh table in the bottle, and
 * walk it by the player's keys through the whole opening — every step's first card taken, RT on, the summary's
 * launch — until the server has founded the game and asks the first move; then the pass lands. The bottle's own
 * layout; a second human seat answers by the server's door.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {BoardName} from '@/common/boards/BoardName';

describe('replay · the tables the browser\'s pilot never deals (pilot rules corporate-era, amazonis-planitia, first-seat)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(900_000);
  let restoreRandom: (() => void) | undefined;
  let tables = 0;
  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(0.42);
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
  });
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const has = (selector: string): boolean => doc().querySelector(selector) !== null;

  /** The opening by the pilots' hands (a card taken, RT on, the launch), then every question answered as they answer it until the first move's menu stands. */
  async function throughTheOpening(live: ConsoleBottle, viewer: string, between: () => Promise<void> = async () => {}): Promise<boolean> {
    const start = live.pageModules.consoleStartState.consoleStartState;
    for (let i = 0; i < 160 && !(bottleServer().seatPlayed(viewer).length > 0 && bottleServer().seatTruth(viewer).waitingFor === 'or'); i++) {
      await between();
      const offered = live.offered();
      const a = offered.find((o) => o.key === 'Enter')?.label ?? '';
      const opening = start.stepIds.length > 0 && start.stepIdx < start.stepIds.length;
      const key: BottleKey = opening ?
        (/^(Select|Choose|Pick)$/.test(a) && !(start.stepIds[start.stepIdx] === 'corp' && start.corp !== undefined) ? 'Enter' : offered.some((o) => o.key === 'Period') ? 'Period' : 'ArrowRight') :
        (offered.some((o) => o.key === 'Enter') ? 'Enter' : offered.some((o) => o.key === 'Period') ? 'Period' : 'ArrowRight');
      await live.press(key);
      await live.advance(900);
    }
    return bottleServer().seatPlayed(viewer).length > 0 && bottleServer().seatTruth(viewer).waitingFor === 'or';
  }
  /** LT, ↓ onto «Пас», A — the pass lands. */
  async function passLands(live: ConsoleBottle, viewer: string): Promise<boolean> {
    for (let i = 0; i < 4 && live.frames().length > 0; i++) {
      await live.press('Escape');
      await live.advance(700);
    }
    const age = bottleServer().seatTruth(viewer).gameAge;
    for (let i = 0; i < 3 && !has('.con-quick'); i++) {
      await live.press('Comma');
      await live.advance(900);
    }
    for (let i = 0; i < 3 && !has('.con-confirm'); i++) {
      await live.press('ArrowDown');
      await live.advance(900);
    }
    await live.press('Enter');
    return await live.until(() => bottleServer().seatTruth(viewer).gameAge !== age, 10_000, 50);
  }

  it('no Corporate Era: the opening walked to the founding, and the first pass lands', async () => {
    const table = bottleServer().bootNewGame(1, {corporateEra: false}, `-never${tables++}`);
    const viewer = table.seats[0].id;
    const live = await bootBottle(table);
    await live.advance(4_000);
    // WALKS PILOT-RULE corporate-era
    expect(await throughTheOpening(live, viewer), `the game is founded and the first move asked (bar «${live.bar()}»)`).to.equal(true);
    expect(await passLands(live, viewer), `the pass lands (bar «${live.bar()}»)`).to.equal(true);
  });

  it('Amazonis Planitia: the opening walked to the founding on that board, and the first pass lands', async () => {
    const table = bottleServer().bootNewGame(1, {boardName: BoardName.AMAZONIS_PLANITIA}, `-never${tables++}`);
    const viewer = table.seats[0].id;
    const live = await bootBottle(table);
    await live.advance(4_000);
    expect(live.view()?.game.gameOptions.boardName, 'the premise: the board is Amazonis Planitia').to.equal(BoardName.AMAZONIS_PLANITIA);
    // WALKS PILOT-RULE amazonis-planitia
    expect(await throughTheOpening(live, viewer), `the game is founded and the first move asked (bar «${live.bar()}»)`).to.equal(true);
    expect(await passLands(live, viewer), `the pass lands (bar «${live.bar()}»)`).to.equal(true);
  });

  it('the second human seat: its opening walked while the first seat answers by the door, then its first pass lands', async () => {
    const table = bottleServer().bootNewGame(2, {}, `-never${tables++}`);
    const first = table.seats[0].id;
    const viewer = table.seats[1].id;
    const live = await bootBottle(table, {seat: 1});
    await live.advance(4_000);
    expect(live.seatId, 'the premise: the page is the SECOND seat\'s').to.equal(viewer);
    // The first seat answers by the server's door, whenever it is asked.
    let seed = 1;
    const otherAnswers = async (): Promise<void> => {
      if (bottleServer().seatTruth(first).waitingFor !== undefined) {
        await bottleServer().seatAnswersRandomly(first, seed++);
        await live.clock.drain();
      }
    };
    // WALKS PILOT-RULE first-seat
    const founded = await throughTheOpening(live, viewer, otherAnswers);
    expect(founded, `the second seat's game is founded and its first move asked (bar «${live.bar()}»)`).to.equal(true);
    expect(await passLands(live, viewer), `its pass lands (bar «${live.bar()}»)`).to.equal(true);
  });
  it('a brutal MarsBot: the opening walked to the founding beside it, the first pass lands, and the bot plays its turn', async () => {
    const table = bottleServer().bootNewGame(1, {automa: {difficulty: 'brutal'}} as Parameters<ReturnType<typeof bottleServer>['bootNewGame']>[1], `-never${tables++}`);
    const viewer = table.seats[0].id;
    const live = await bootBottle(table);
    await live.advance(4_000);
    const seats = (live.view()?.players ?? []).map((player) => player.name);
    const difficulty = (live.view()?.game as unknown as {automa?: {difficulty?: string}} | undefined)?.automa?.difficulty ??
      (live.view()?.game.gameOptions as unknown as {automa?: {difficulty?: string}} | undefined)?.automa?.difficulty;
    expect({bot: seats.some((name) => /marsbot/i.test(name)), difficulty}, `the premise: a brutal MarsBot sits at the table (seats ${seats.join(', ')})`)
      .to.deep.equal({bot: true, difficulty: 'brutal'});
    // WALKS PILOT-RULE brutal-bot
    expect(await throughTheOpening(live, viewer), `the game is founded and the first move asked (bar «${live.bar()}»)`).to.equal(true);
    const age = bottleServer().seatTruth(viewer).gameAge;
    expect(await passLands(live, viewer), `the pass lands (bar «${live.bar()}»)`).to.equal(true);
    await live.advance(20_000);
    expect(bottleServer().seatTruth(viewer).gameAge, 'the bot plays on after the pass').to.be.greaterThan(age + 1);
  });

  it('four humans (the pilot seats three at most): the viewer\'s opening walked while the three others answer by the door, then its pass lands', async () => {
    const table = bottleServer().bootNewGame(4, {}, `-never${tables++}`);
    const viewer = table.seats[0].id;
    const others = table.seats.slice(1).map((seat) => seat.id);
    const live = await bootBottle(table);
    await live.advance(4_000);
    let seed = 100;
    const othersAnswer = async (): Promise<void> => {
      for (const other of others) {
        if (bottleServer().seatTruth(other).waitingFor !== undefined) {
          await bottleServer().seatAnswersRandomly(other, seed++);
          await live.clock.drain();
        }
      }
    };
    // WALKS PILOT-RULE human-cap
    expect(await throughTheOpening(live, viewer, othersAnswer), `the viewer's game is founded and its first move asked (bar «${live.bar()}»)`).to.equal(true);
    expect(await passLands(live, viewer), `its pass lands (bar «${live.bar()}»)`).to.equal(true);
  });
});
