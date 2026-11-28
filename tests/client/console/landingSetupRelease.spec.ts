import {expect} from 'chai';
import {
  LANDING_SETUP_RELEASING_ATTR,
  releaseSetupUnderLanding,
  restoreSetupAfterLanding,
  settleLandingSetupRelease,
} from '@/client/console/played/landingSetupRelease';

/**
 * THE SETUP LETS GO UNDER THE RISING STAGE — ONE DRIVER, AND AN END THE SCENE OWNS (FREEZE ZERO, stage 8).
 *
 * The field red: `console-parliament-live` «the law's setup never shows through the landing» — 10 of 38 on a loaded 4K
 * box. The release was a per-frame fade written over a CSS transition of the same opacity, ending 5 ms after the lift
 * hands the card to its arc. These are the module's three promises; the ORDER against the scene's phase is pinned in
 * `consolePlayedHero.spec.ts` § the workspace host, the wiring of the law's composer in `composerLawPlay.spec.ts`.
 */
describe('landingSetupRelease — the setup under a landing stage', () => {
  let layers: Array<HTMLElement> = [];

  function layer(): HTMLElement {
    const el = document.createElement('div');
    document.body.appendChild(el);
    layers.push(el);
    return el;
  }

  afterEach(() => {
    restoreSetupAfterLanding(layers);
    layers.forEach((el) => el.remove());
    layers = [];
  });

  it('a release owns the opacity for its whole length — the layer says so, and no CSS transition runs beside the fade', () => {
    const el = layer();
    releaseSetupUnderLanding([el]);
    expect(el.hasAttribute(LANDING_SETUP_RELEASING_ATTR), 'the layer is marked while its release plays').to.be.true;
    expect(el.style.transition, 'ONE driver: the stylesheet\'s transition of the same property is off').to.eq('none');
    expect(el.style.visibility, 'still standing — the fade has not ended').to.not.eq('hidden');
  });

  it('the scene\'s edge ends EVERY release still playing, at once — hidden, and no longer «releasing»', () => {
    const a = layer();
    const b = layer();
    const bystander = layer();
    releaseSetupUnderLanding([a, b]);
    settleLandingSetupRelease();
    for (const el of [a, b]) {
      expect(el.style.visibility).to.eq('hidden');
      expect(el.style.opacity).to.eq('0');
      expect(el.hasAttribute(LANDING_SETUP_RELEASING_ATTR)).to.be.false;
    }
    expect(bystander.style.visibility, 'a layer nobody released is not the edge\'s to hide').to.eq('');
    expect(bystander.style.opacity).to.eq('');
  });

  it('with nothing releasing the edge writes nothing', () => {
    const el = layer();
    settleLandingSetupRelease();
    expect(el.getAttribute('style') ?? '').to.eq('');
  });

  it('a refusal brings the setup back as the stylesheet draws it — no inline word of the release is left', () => {
    const el = layer();
    releaseSetupUnderLanding([el]);
    settleLandingSetupRelease();
    restoreSetupAfterLanding([el]);
    expect(el.style.opacity).to.eq('');
    expect(el.style.visibility).to.eq('');
    expect(el.style.transition, 'the stylesheet\'s own transition is back for the next step').to.eq('');
    expect(el.hasAttribute(LANDING_SETUP_RELEASING_ATTR)).to.be.false;
  });

  it('a restore in the middle of a release leaves no mark for a later edge to act on', () => {
    const el = layer();
    releaseSetupUnderLanding([el]);
    restoreSetupAfterLanding([el]);
    settleLandingSetupRelease();
    expect(el.style.visibility, 'the restored setup stands').to.eq('');
    expect(el.style.opacity).to.eq('');
  });
});
