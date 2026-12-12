/*
 * A PROJECT PLAYED FROM THE HAND STEP OF A PRELUDE DRAWS — its card presides over the draw, and «РАЗЫГРАНО» steps back
 * (issue #412, found by the 4K census on `console-start-sponsor`).
 *
 * Eccentric Sponsor opens the hand INSIDE the start; the player plays Research there, and the server answers with its two
 * cards. The answer lands while the hand step still holds the claim, and the claim comes to the start as that step
 * leaves. The start asked its seat for the source at the EVENT's edge only — passed by then: the card stayed on the
 * shelf, the shelf waited for it to be taken, and lay over the drawn cards for as long as they stood.
 */
import {expect} from 'chai';
import {CardName} from '@/common/cards/CardName';
import {bootBottle, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

describe('issue #412 — the sponsor\'s project draws: its card in the seat, the shelf away from the drawn cards', function() {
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

  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const label = (live: ConsoleBottle): string | undefined => live.offered().find((offer) => offer.key === 'Enter')?.label;
  /** The seat of the step's source, and whether the shelf has stepped back. */
  const room = () => ({
    seat: doc().querySelector('[data-embed-source-slot]') !== null,
    // (The release is a tween's own inline visibility — `runPlayedDockRelease`.)
    shelf: doc().querySelector<HTMLElement>('.con-splayed')?.style.visibility === 'hidden' ? 'released' : 'stands',
  });

  it('Eccentric Sponsor → Research: the source presides, the shelf is released', async () => {
    const live = await bootBottle(await bottleServer().bootFixture('space-lanes-start', (game) => {
      const me = game.players[0] as unknown as {preludeCardsInHand: Array<string>, cardsInHand: Array<string>};
      me.preludeCardsInHand = [CardName.ECCENTRIC_SPONSOR, CardName.DONATION];
      me.cardsInHand = [CardName.RESEARCH, CardName.POWER_PLANT];
    }));
    const played = (): boolean => live.view()?.thisPlayer.tableau.some((card) => card.name === CardName.RESEARCH) === true;
    await live.advance(6_000);
    // By what A offers: the prelude, the project in the hand it opens, the composer's own confirm.
    const pressed: Array<string | undefined> = [];
    for (let i = 0; i < 14 && !played(); i++) {
      pressed.push(label(live));
      await live.press('Enter');
      await live.advance(1_500);
    }
    expect(played(), `Research is played from the hand step (${pressed.join(' / ')})`).to.equal(true);
    expect(await live.until(() => label(live) === 'Take card', 20_000, 100), `the two cards are offered (bar «${live.bar()}»)`).to.equal(true);
    await live.advance(3_000);
    const said = live.lines().filter((line) => /start-step|start-emerge/.test(line));
    expect({...room(), said}, `the step's room (bar «${live.bar()}», frames ${live.frames().join(' > ')})`).to.deep.equal({seat: true, shelf: 'released', said: []});

    // …and the way back: both cards taken, the source goes home and the deployment stands again.
    for (let i = 0; i < 6 && label(live) === 'Take card'; i++) {
      await live.press('Enter');
      await live.advance(1_500);
    }
    await live.advance(6_000);
    expect(room(), `the step is over (bar «${live.bar()}»)`).to.deep.equal({seat: false, shelf: 'stands'});
    expect(live.liveness().defects.map((defect) => defect.cls), 'nothing is filed').to.deep.equal([]);
  });
});
