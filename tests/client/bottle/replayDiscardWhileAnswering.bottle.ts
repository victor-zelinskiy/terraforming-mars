/*
 * ANOTHER CARD, PRESSED WHILE THE DISCARD'S ANSWER IS STILL ON ITS WAY (FREEZE ZERO — issue #255).
 *
 * The server asks for one card, and the player answers. On a slow wire the discard's scene used to give up before the
 * answer came (its own seven seconds), and the album offered the same question again. The player moved to ANOTHER card
 * and pressed A. The funnel refused the press, so only the first card was discarded, but the scene had already been armed
 * with the second one: the screen was ready to discard a card that the server kept.
 *
 * Since #585 the scene's clock stands while the answer is on the wire: the album offers nothing, the bar says the answer
 * is being carried out, and a press that comes all the same is named by the gate that took it.
 *
 * The question is the engine's own, raised off-turn by its seam. From there it is the player's keys, and only the wire
 * is ours: it holds the first answer.
 */
import {expect} from 'chai';
import {bootBottle, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

/** Past the scene's own seven seconds (it used to offer the question again there); far inside the wire's minute. */
const OFFERED_AGAIN_MS = 9_000;

describe('ANOTHER CARD, PRESSED WHILE THE DISCARD\'S ANSWER IS ON ITS WAY', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(300_000);
  let restoreRandom: (() => void) | undefined;

  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(0.42);
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
  });

  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const cursor = (): string | undefined => doc().querySelector('.con-hand__slot--selected')?.getAttribute('data-zoom-slot') ?? undefined;
  const refused = (live: ConsoleBottle): number => live.pageModules.gameTransport.transportState.refusedWhileBusy;
  const scene = (live: ConsoleBottle) => {
    const {active, phase, names} = live.pageModules.consoleCardDiscard.cardDiscardTransaction;
    return {active, phase, names: [...names]};
  };
  const told = (live: ConsoleBottle): string =>
    `cursor «${cursor()}» scene ${JSON.stringify(scene(live))} in flight ${live.wire.inFlight()} frames [${live.frames().join(' > ')}] bar «${live.bar().slice(0, 80)}»`;
  /** The hand as the SERVER holds it, asked past the wire. */
  async function serverHand(live: ConsoleBottle): Promise<Array<string>> {
    const answer = await bottleServer().request('GET', `/api/player?id=${live.seatId}`);
    return (JSON.parse(answer.body) as {cardsInHand: Array<{name: string}>}).cardsInHand.map((card) => card.name).sort();
  }

  /** The hand stands for the server's discard; A answers it with the card under the cursor, and that request is held. */
  async function discardHeld(): Promise<{live: ConsoleBottle, release: () => void, chosen: string, hand: Array<string>}> {
    const live = await bootBottle(await bottleServer().bootFixture('pluto-settlements-foreign'));
    await live.advance(4_000);
    expect(bottleServer().seatIsAskedOffTurn(live.seatId, 'discard'), 'the server asks the discard').to.equal('card');
    expect(await live.until(() => live.view()?.waitingFor?.type === 'card', 15_000, 50), `the page holds the question · ${told(live)}`).to.equal(true);
    await live.advance(2_500);
    await live.press('Enter');
    await live.advance(2_500);
    const hand = await serverHand(live);
    const chosen = cursor();
    expect(chosen !== undefined && hand.includes(chosen) && hand.length > 1, `the hand stands for it, on a card of several · ${told(live)}`).to.equal(true);
    const release = live.wire.hold((method, url) => method === 'POST' && url.includes('/player/input'));
    await live.press('Enter');
    expect({flying: live.wire.inFlight(), scene: scene(live)}, `the answer is on its way, and its own card is armed · ${told(live)}`)
      .to.deep.equal({flying: 1, scene: {active: true, phase: 'armed', names: [chosen]}});
    return {live, release, chosen: chosen ?? '', hand};
  }

  /** The held answer comes: the first card has left the server's hand, and only that one. */
  async function onlyTheFirstIsGone(live: ConsoleBottle, release: () => void, chosen: string, hand: Array<string>): Promise<void> {
    release();
    expect(await live.until(() => live.view()?.cardsInHand.length === hand.length - 1 && live.ready().transport?.requestInProgress !== true, 30_000, 50),
      `the answer is in · ${told(live)}`).to.equal(true);
    expect(await serverHand(live), 'only the card the player first chose has left').to.deep.equal(hand.filter((name) => name !== chosen));
    await live.advance(20_000); // (past everything that judges a standing screen)
    expect(live.liveness().defects.map((defect) => defect.cls), `nothing is filed · ${told(live)}`).to.deep.equal([]);
  }

  it('THE CONTROL: nothing more is pressed', async () => {
    const {live, release, chosen, hand} = await discardHeld();
    await onlyTheFirstIsGone(live, release, chosen, hand);
  });

  it('another card is pressed: it arms nothing and sends nothing, and the gate says who took the press', async () => {
    const {live, release, chosen, hand} = await discardHeld();
    const before = refused(live);
    await live.advance(OFFERED_AGAIN_MS);
    expect({scene: scene(live).names, bar: live.bar().includes('Performing')}, `the question is not offered again · ${told(live)}`)
      .to.deep.equal({scene: [chosen], bar: true});
    await live.press('ArrowRight');
    await live.advance(1_000);
    const other = cursor();
    expect(other !== undefined && other !== chosen, `the cursor stands on another card · ${told(live)}`).to.equal(true);
    const stood = scene(live);
    const echo = await live.press('Enter');
    await live.advance(1_000);
    expect({scene: scene(live), refused: refused(live) - before, flying: live.wire.inFlight()}, `A on «${other}» → «${echo}» · ${told(live)}`)
      .to.deep.equal({scene: stood, refused: 0, flying: 1});
    expect(echo, 'and it says who took it').to.contain('answer-on-its-way');
    await onlyTheFirstIsGone(live, release, chosen, hand);
  });
});
