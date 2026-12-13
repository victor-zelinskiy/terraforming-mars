import {expect} from 'chai';
import {bootBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

/*
 * #421 — A WALK OF THE CAREER SET DOWN EARLY PAYS EVERY STEP IT CROSSED.
 *
 * Red Lawyers walks the marker two steps: ⑥ is a rating, ⑦ a card. Where the marker has nowhere to glide (here: a page
 * that lays nothing out; in a browser: a walk cut by its own ceiling, one displaced by a rival's) the tier sets it down
 * on the last step at once, and the owner's landing hook gave the LAST step's reward alone. The card of ⑦ was shown and
 * taken over a rating the rail still held back — twelve seconds of it, until the play left the screen — and the feed
 * filed the hold as leaked (the Freeze gate's seed of the day, 2026-12-13).
 */
describe('REPLAY · a walk set down early pays every step it crossed', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(120_000);

  afterEach(async () => {
    await disposeLiveBottle();
  });

  it('Red Lawyers: the rating of ⑥ is in the rail before the card of ⑦ is offered, and the play leaves nothing held', async () => {
    const page = await bootBottle(await bottleServer().bootFixture('red-lawyers-tr-first'), {layout: 'none'});
    /** The steps whose bonus the rail still holds back. */
    const holds = () => page.pageModules.parliamentRewardBeat.parliamentRewardState.agendaBonuses.map(({kind, step}) => ({kind, step}));
    await page.advance(3_000);
    for (const [key, ms] of [['Escape', 400], ['Period', 1_850], ['Enter', 3_000], ['KeyE', 500], ['ArrowLeft', 300], ['Enter', 1_700]] as const) {
      await page.press(key);
      await page.advance(ms);
    }
    expect(page.frames().join('>'), `the play sheet stands (bar «${page.bar()}»)`).to.equal('hand:configure');
    await page.press('Enter');
    expect(await page.until(() => holds().length === 2, 8_000, 50), `premise: the walk owes both steps (${JSON.stringify(holds())})`).to.equal(true);
    expect(holds()).to.deep.equal([{kind: 'tr', step: 6}, {kind: 'card', step: 7}]);
    expect(await page.until(() => page.offered().some((offer) => offer.key === 'Enter' && /take/i.test(offer.label)), 15_000, 50), `the card is offered (bar «${page.bar()}»)`).to.equal(true);
    expect(holds().filter(({kind}) => kind === 'tr'), 'the rating is not held under the card').to.deep.equal([]);
    await page.advance(12_000); // (the player reads the card)
    await page.press('Enter');
    expect(await page.until(() => page.frames().length === 0, 20_000, 100), `the play leaves (frames ${page.frames().join('>')}, bar «${page.bar()}»)`).to.equal(true);
    expect(holds()).to.deep.equal([]);
    expect(page.liveness().defects.map((defect) => defect.cls), 'and files nothing').to.deep.equal([]);
  });
});
