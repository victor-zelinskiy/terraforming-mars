/*
 * THE CORPORATION'S FIRST ACTION RISES IN ONE PHRASE (FREEZE ZERO — the autopilot's `opening-disagree` of game 170002,
 * four browser runs; the bottle's own games 160018 and 169000 had the same two spans).
 *
 * The stage's entry is a hand-over: the question, the corporation's card rising off «РАЗЫГРАНО» into its seat, the
 * briefing around it. It was told in separate writes with asynchronous turns between them, and a flush in such a turn
 * read the start as serving NOTHING under a live question — the very state its watchdog and its director cure:
 *  · the stage begun, the card not flying yet — `firstAction>none → firstAction>beat`;
 *  · the card landed, the stage not standing yet — `firstAction>none → firstAction>firstAction`;
 *  · the same two on the way back, when the stage is «Фора»'s sub-stage and B leaves it — `→ firstAction>bonusAction`;
 *  · a scene mounted with the entry already due, its mount not having asked it yet — the strand `first-action-entered`.
 * The law (`startSeat.ts`): what takes over is written in the turn its predecessor ends. Read off the opening's own
 * measure: no state of the opening apart from its screen, and no strand under the first action's question. Each gap by
 * itself is `tests/console/startSeat.spec.ts`; the control here is the other side of the law.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {CardName} from '@/common/cards/CardName';

describe('THE FIRST ACTION RISES IN ONE PHRASE', function() {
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

  const start = (live: ConsoleBottle) => live.pageModules.consoleStartState.consoleStartState;
  const offers = (live: ConsoleBottle, key: BottleKey): string | undefined => live.offered().find((offer) => offer.key === key)?.label;

  /** Every span of the opening under the first action's question that says «nothing served», with how often. */
  function apart(live: ConsoleBottle): Array<string> {
    const measured = live.servingOwner() as unknown as {spans?: Record<string, {n: number}>} | undefined;
    return Object.entries(measured?.spans ?? {})
      .filter(([key]) => key.includes('corporationInitialAction') && (key.startsWith('opening|STRAND or:') || key.includes('firstAction>none')))
      .map(([key, span]) => `${key} ×${span.n}`);
  }

  /** The page opened on Poseidon's first action, its stage standing, nothing of it apart. */
  async function standOnTheFirstAction(): Promise<ConsoleBottle> {
    const live = await bootBottle(await bottleServer().bootFixture('first-action-poseidon-opening'));
    expect(await live.until(() => start(live).firstAct.stage === 'standing', 10_000, 100), `the first action stands — stage «${start(live).firstAct.stage}»`).to.equal(true);
    await live.advance(1_000);
    return live;
  }

  it('through the deployment: the opening chosen and launched, the corporation played, its project paid for and taken, its first action entered', async () => {
    const table = bottleServer().bootNewGame(1, {customCorporationsList: [CardName.PHILARES, CardName.INVENTRIX]}, '-first-action-entry');
    const live = await bootBottle(table);
    await live.advance(4_000);

    // THE WIZARD, by what its bar offers: one card marked on every step, to the summary — and the launch. (From the
    // SCREEN: an opening answered at the server leaves the deployment at rest, and its entry passes no such gap.)
    const launch = /^(Begin the game|Submit your choice)$/;
    for (let i = 0; i < 80 && !(start(live).stepIdx >= start(live).stepIds.length && start(live).flow === 'idle' && launch.test(offers(live, 'Enter') ?? '')); i++) {
      const a = offers(live, 'Enter') ?? '';
      await live.press(/^(Select|Choose|Pick)$/.test(a) ? 'Enter' : offers(live, 'Period') !== undefined ? 'Period' : 'ArrowRight');
      await live.advance(900);
    }
    expect(offers(live, 'Enter'), `the summary offers its launch — bar «${live.bar()}»`).to.match(launch);
    await live.advance(3_000);
    expect(await live.press('Enter'), 'A launches').to.equal('consumed');

    // THE DEPLOYMENT, by what its A offers, until the first action's plate stands.
    const pressed: Array<string> = [];
    for (let i = 0; i < 40 && start(live).firstAct.stage !== 'standing'; i++) {
      await live.advance(900);
      const verb = offers(live, 'Enter');
      if (start(live).firstAct.stage === 'idle' && verb !== undefined) {
        pressed.push(`${verb} (${start(live).flow})`);
        await live.press('Enter');
      }
    }
    expect(pressed, 'the set-up: the corporation and its project, pressed while the start deploys').to.deep.equal(['Play now (deploying)', 'Pay (deploying)']);
    expect(start(live).firstAct.stage, `the first action stands — bar «${live.bar()}», frames ${live.frames().join(' > ')}`).to.equal('standing');
    await live.advance(1_000);

    expect(live.servingOwner()?.rows.opening?.['opening-agree'] ?? 0, 'the opening was judged').to.be.greaterThan(0);
    expect(apart(live), 'the start serves its question at every step of the entry').to.deep.equal([]);
    expect(live.servingOwner()?.rows.opening?.['opening-disagree'] ?? 0, 'the opening agrees with its screen').to.equal(0);
  });

  it('a page opened on it: the same entry, from the mount', async () => {
    const live = await standOnTheFirstAction();
    expect(apart(live), 'the start serves its question at every step of the entry').to.deep.equal([]);
    expect(live.servingOwner()?.rows.opening?.['opening-disagree'] ?? 0, 'the opening agrees with its screen').to.equal(0);
  });

  it('what it opens is the corporation\'s own step: Poseidon\'s colony stands under its name, in the whole room (the crumb said «Preludes» in a game that dealt none)', async () => {
    const live = await standOnTheFirstAction();
    const doc = (globalThis as unknown as {window: {document: Document}}).window.document;
    expect(await live.press('Enter'), 'A performs it').to.equal('consumed');
    expect(await live.until(() => doc.querySelector('.con-start__colonystep .con-colonies') !== null, 10_000, 100), `the colonies stand inside the start — bar «${live.bar()}»`).to.equal(true);
    await live.advance(1_000);
    expect(doc.querySelector('.con-start__wshead .con-wshead__subject')?.textContent?.trim()).to.equal('Poseidon');
    expect(doc.querySelector('.con-start__deploy')?.hasAttribute('data-seat-released'), 'the seat behind the step is let go: no room is kept for it').to.equal(true);
  });

  it('nested in the bonus window («Фора»): down into the first action and back up with B, the seat handed over both ways', async () => {
    const server = bottleServer();
    const table = server.bootNewGame(1, {
      preludeExtension: true, promoCardsOption: true, corporateEra: true,
      customCorporationsList: [CardName.INVENTRIX], customPreludes: [CardName.HEAD_START, CardName.ALLIED_BANK],
    }, '-first-action-nested');
    const live = await bootBottle(table);
    await live.advance(3_000);
    const opened = await server.answerAs(live.seatId, {type: 'initialCards', responses: [
      {type: 'card', cards: [CardName.INVENTRIX]}, {type: 'card', cards: [CardName.HEAD_START, CardName.ALLIED_BANK]}, {type: 'card', cards: []},
    ]} as never);
    expect(opened.status, opened.body.slice(0, 200)).to.equal(200);
    for (let i = 0; i < 30 && start(live).bonusAct.stage !== 'standing'; i++) {
      await live.advance(1_000);
      if (start(live).bonusAct.stage === 'idle' && offers(live, 'Enter') !== undefined) {
        await live.press('Enter');
      }
    }
    expect(start(live).bonusAct.stage, `the window stands — bar «${live.bar()}»`).to.equal('standing');
    await live.advance(1_500);
    expect(offers(live, 'Enter'), 'the overview: the first action is its first item').to.equal('Go to the first action');
    expect(await live.press('Enter'), 'A — down into the first action').to.equal('consumed');
    expect(await live.until(() => start(live).firstAct.stage === 'standing', 5_000, 50), `the first action stands — «${start(live).firstAct.stage}»`).to.equal(true);
    await live.advance(1_500);
    expect(offers(live, 'Escape'), 'the first action\'s own plate, B is back').to.equal('Back');
    expect(await live.press('Escape'), 'B — back up').to.equal('consumed');
    expect(await live.until(() => start(live).firstAct.stage === 'idle', 5_000, 50), 'the overview again').to.equal(true);
    await live.advance(2_000);
    expect(offers(live, 'Enter'), 'the overview stands').to.equal('Go to the first action');
    expect(apart(live), 'the start serves its question at every step').to.deep.equal([]);
    expect(live.servingOwner()?.rows.opening?.['opening-disagree'] ?? 0, 'the opening agrees with its screen').to.equal(0);
  });

  /*
   * THE WAY OUT IS THE STAGE's OWN BEAT, WHOEVER GAVE THE ANSWER. Performed here, the stage knew it (`performing`, its leave due). Answered on another
   * device it still STOOD, and for the frame its leave is confirmed in the start said «the first action is served» under the game's own menu — every
   * walk of the gate with life elsewhere had it (`or:actionMenu · game>firstAction`, 16 ms, thirteen tables of nine seeds).
   */
  it('answered on another device: the stage that stands goes straight into its leave', async () => {
    const live = await bootBottle(await bottleServer().bootFixture('first-action-owed-opening'));
    expect(await live.until(() => start(live).firstAct.stage === 'standing', 10_000, 100), `the first action stands — stage «${start(live).firstAct.stage}»`).to.equal(true);
    await live.advance(1_000);
    const answered = await bottleServer().answerAs(live.seatId, {type: 'or', index: 0, response: {type: 'option'}} as never);
    expect(answered.status, answered.body.slice(0, 200)).to.equal(200);
    // (Its three cards are the player's to take here.)
    for (let i = 0; i < 40 && start(live).firstAct.stage !== 'idle'; i++) {
      await live.advance(500);
      if (/take/i.test(offers(live, 'Enter') ?? '')) {
        await live.press('Enter');
      }
    }
    expect(start(live).firstAct.stage, `the stage has left — bar «${live.bar()}», frames ${live.frames().join(' > ')}`).to.equal('idle');
    await live.advance(3_000);
    const measured = live.servingOwner() as unknown as {rows: Record<string, Record<string, number>>, spans?: Record<string, {n: number}>} | undefined;
    expect(Object.keys(measured?.spans ?? {}).filter((key) => /^opening\|or:actionMenu · game>firstAction/.test(key)), 'no frame says the first action is still served')
      .to.deep.equal([]);
    expect(measured?.rows.opening?.['opening-disagree'] ?? 0, 'the opening agrees with its screen').to.equal(0);
  });

  /*
   * THE OTHER SIDE OF «A HAND-OVER IS ONE TURN»: the turns are closed, and the entry itself is no beat. A stage left
   * between its two beats with nothing in the air serves nothing, says so, and the opening's door ends it by its own
   * heal — as it did before. Counted as a beat (`staging` as motion), this stage would stand empty with no net.
   */
  it('control — a stage STUCK in its entry with nothing in the air still reads as serving nothing, and the opening\'s door ends it', async () => {
    const live = await standOnTheFirstAction();
    const cures = () => live.lines().filter((line) => line.includes('[start-shadow] cure'));
    expect(cures(), 'a healthy entry: nothing is cured').to.deep.equal([]);
    start(live).firstAct.stage = 'staging';
    await live.advance(50);
    expect(start(live).serves, 'what the scene says of itself').to.equal('none');
    expect(cures(), 'inside the door\'s quiet nothing acts').to.deep.equal([]);
    expect(await live.until(() => start(live).firstAct.stage === 'standing', 2_000, 20), `the stage stands again — «${start(live).firstAct.stage}»`).to.equal(true);
    await live.advance(500);
    expect(cures(), 'one cure').to.have.length(1);
    expect(cures()[0], 'the heal of a stuck entry').to.match(/cure «heal» by level — expected «firstAction», on screen «none»: .*first-action-seated/);
  });
});
