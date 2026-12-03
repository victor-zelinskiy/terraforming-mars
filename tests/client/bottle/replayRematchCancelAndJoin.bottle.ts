/*
 * PILOT-RULE rematch-api, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`).
 *
 * At the finale of a table of two humans the browser's autopilot walks to «Offer a rematch», offers it, and the other
 * human declines over the API — the cancel of an offer and the join of a rival's offer were never pressed. This replay
 * presses both by the player's keys on the endgame's rich table of two (`finale-rich-2p`, its oxygen raised to the top
 * so the generation's passes end the game; both seats answered through the server's door): the results' actions
 * stand, the viewer offers (the server reads «offered» by the viewer), then CANCELS it with its own action (the offer
 * is gone); the rival offers over the API (to this page exactly what another console does), and the viewer ACCEPTS it
 * with its action — the server creates the new game. Synthetic layout; the bottle stops at the loading curtain.
 */
import {expect} from 'chai';
import {bootBottle, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

/** The synthetic layout's own geometry: what a bottle cannot measure is never this walk's. */
const GEOMETRY = /^wait-graph\/ceiling\/board-glide|^scene-transition\/hold-bound\/board-fit/;

describe('replay · a rematch offer cancelled, and a rival\'s offer joined (pilot rule rematch-api)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(900_000);
  let restoreRandom: (() => void) | undefined;
  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(0.42);
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
  });
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const action = (name: string): Element | null => doc().querySelector(`.con-eg__action[data-eg-action="${name}"]`);
  const focusedAction = (): string => doc().querySelector('.con-eg__action--focused')?.getAttribute('data-eg-action') ?? '';
  type Rematch = {status: string, offeredBy?: string};
  async function rematchOf(seat: string): Promise<Rematch> {
    const answer = await bottleServer().request('GET', `/api/game/rematch?id=${seat}`);
    return JSON.parse(answer.body) as Rematch;
  }
  /** The cursor onto the results' action `name` (↓ walks them), then A — until `done` reads the server's word. */
  async function pressAction(live: ConsoleBottle, name: string, done: () => Promise<boolean>): Promise<string> {
    const trail: Array<string> = [];
    for (let i = 0; i < 12 && focusedAction() !== name; i++) {
      trail.push(focusedAction() || '-');
      await live.press('ArrowDown');
      await live.advance(500);
    }
    expect(focusedAction(), `the cursor reaches «${name}» (walked ${trail.join(' → ')})`).to.equal(name);
    for (let i = 0; i < 3 && !(await done()); i++) {
      await live.press('Enter');
      await live.advance(2_000);
    }
    return trail.join(' → ');
  }

  it('the rich table of two at its end: offer, cancel, the rival offers, join — the server creates the new game', async () => {
    const table = await bottleServer().bootFixture('finale-rich-2p', (game) => {
      game.oxygenLevel = 14; // (the temperature at +8 °C and the nine oceans stand there already)
    });
    const [viewer, rival] = table.seats.map((seat) => seat.id);
    const live = await bootBottle(table, {layout: 'synthetic'});
    await live.advance(8_000);
    let seed = 5;
    for (let i = 0; i < 400 && bottleServer().seatTruth(viewer).phase !== 'end'; i++) {
      for (const seat of [viewer, rival]) {
        if (bottleServer().seatTruth(seat).waitingFor !== undefined) {
          await bottleServer().seatAnswersRandomly(seat, seed++, 1);
        }
      }
      await live.advance(300);
    }
    expect(bottleServer().seatTruth(viewer).phase, 'the game is over').to.equal('end');
    // The ceremony hurried by A until the results' actions stand.
    for (let i = 0; i < 40 && action('rematch-offer') === null; i++) {
      await live.press('Enter');
      await live.advance(1_000);
    }
    expect(action('rematch-offer') !== null, `the results' actions stand (bar «${live.bar()}»)`).to.equal(true);
    expect((await rematchOf(viewer)).status, 'the premise: no offer yet').to.not.equal('offered');
    await pressAction(live, 'rematch-offer', async () => (await rematchOf(viewer)).status === 'offered');
    const offered = await rematchOf(viewer);
    expect(offered.status, 'the viewer\'s A offered the rematch').to.equal('offered');
    // WALKS PILOT-RULE rematch-api
    await live.advance(1_500);
    await pressAction(live, 'rematch-cancel', async () => (await rematchOf(viewer)).status !== 'offered');
    expect((await rematchOf(viewer)).status, 'the viewer\'s cancel took the offer back').to.not.equal('offered');
    // The rival offers at its own console (the API — what another console sends), and the viewer joins it.
    const offer = await bottleServer().request('POST', `/api/game/rematch?id=${rival}&action=offer`);
    expect(offer.status, offer.body.slice(0, 200)).to.equal(200);
    // The rival's offer owes the viewer a vote: «Accept rematch» among the results' actions. Accepted, the server
    // creates the new game, and «Join rematch» takes the player there — through the loading curtain (the bottle's end).
    for (let i = 0; i < 20 && action('rematch-accept') === null; i++) {
      await live.advance(1_000);
    }
    expect(action('rematch-accept') !== null, `the rival's offer asks the viewer's vote (bar «${live.bar()}»)`).to.equal(true);
    await pressAction(live, 'rematch-accept', async () => (await rematchOf(viewer)).status === 'created');
    expect((await rematchOf(viewer)).status, 'the viewer\'s accept made the new game').to.equal('created');
    for (let i = 0; i < 20 && action('rematch-join') === null; i++) {
      await live.advance(1_000);
    }
    expect(action('rematch-join') !== null, `«Join rematch» stands (bar «${live.bar()}»)`).to.equal(true);
    expect(live.liveness().defects.map((d) => `${d.cls}×${d.count}`).filter((d) => !GEOMETRY.test(d)), 'nothing broke on the way').to.deep.equal([]);
    const curtain = live.pageModules.loadingScreenState.loadingScreenState;
    await pressAction(live, 'rematch-join', async () => curtain.active);
    expect(curtain.active, 'the join leaves for the new game through the loading curtain').to.equal(true);
  });
});
