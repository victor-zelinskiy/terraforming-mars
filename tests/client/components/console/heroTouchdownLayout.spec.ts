import {expect} from 'chai';
import {gsap} from 'gsap';
import {glideHeroOnto, heroProxyLaid, HeroStageEls, placeHeroProxy, playHeroFlight} from '@/client/console/played/playedHeroDirector';
import {HeroRect, planHeroPath} from '@/client/console/played/playedHeroModel';

/**
 * THE TOUCHDOWN IS LAID OUT AS ITS PLACE (`playedHeroDirector.layHeroProxyAs`).
 *
 * The owner's defect (2026-12-03): a played card hops onto its place in one frame at the very end of its flight. The
 * geometry of the handoff was exact; a film of the landing showed the PICTURE stepping — 6–9 % of the pixels inside the
 * landed card's own box at the frame the proxy went, on every landing: the proxy was the natural face under a
 * `transform: scale`, the real card is laid out at its size by a CSS `zoom`. What is pinned here is the construction
 * that makes the two one picture: on the flight's last frame the proxy takes the place's box at a whole pixel, the
 * identity transform, and the place's zoom on its face. (That the pictures then agree is the film's to say — on the Steam Machine.)
 */
describe('the played hero\'s touchdown is laid out as its place', () => {
  const STEP = 1 / 120;
  const SOURCE: HeroRect = {x: 1700, y: 500, w: 520, h: 747.5};
  const SLOT = {x: 834.5, y: 1472, w: 269, h: 386};

  const stage = (): HeroStageEls => {
    const proxy = document.createElement('div');
    const flip = document.createElement('div');
    proxy.appendChild(flip);
    document.body.appendChild(proxy);
    return {proxy, flip, shade: undefined, sweep: undefined};
  };
  const fly = (els: HeroStageEls, place: () => HeroRect | undefined, isEvent = false): void => {
    expect(placeHeroProxy(els, SOURCE)).to.equal(true);
    const plan = planHeroPath({source: SOURCE, sourceRest: SOURCE, target: SLOT, viewportW: 3840, viewportH: 2160, safeTop: 120});
    void playHeroFlight(els, plan, {isEvent, durationMs: 600, uiScale: 2, retarget: place});
    // GSAP's clock stepped by hand past the flight's end: 90 steps of 8.3 ms = 750 ms of a 600 ms flight.
    for (let i = 0; i < 90; i++) {
      gsap.globalTimeline.time(gsap.globalTimeline.time() + STEP);
    }
  };
  const pose = (els: HeroStageEls) => ({
    x: Number(gsap.getProperty(els.proxy, 'x')), y: Number(gsap.getProperty(els.proxy, 'y')), scale: Number(gsap.getProperty(els.proxy, 'scale')),
    w: Number(gsap.getProperty(els.proxy, 'width')), h: Number(gsap.getProperty(els.proxy, 'height')), zoom: els.flip?.style.getPropertyValue('zoom') ?? '',
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('a place that says its zoom: the proxy takes its box at a whole pixel, the identity scale, and the zoom on its face', () => {
    const els = stage();
    fly(els, () => ({...SLOT, zoom: 0.84}));
    expect(heroProxyLaid(), 'the proxy is laid out as its place').to.equal(true);
    expect(pose(els)).to.deep.equal({x: 835, y: 1472, scale: 1, w: 269, h: 386, zoom: '0.84'});
  });

  it('a place that says nothing keeps the scaled natural face (the pose every flight had)', () => {
    const els = stage();
    fly(els, () => SLOT);
    expect(heroProxyLaid()).to.equal(false);
    const landed = pose(els);
    expect(landed.zoom).to.equal('');
    expect(landed.w, 'the natural width').to.equal(320);
    expect(landed.scale, 'scaled onto the slot').to.be.closeTo(269 / 320, 0.001);
  });

  it('an event lands face down on its pile — its back has no layout to match, it keeps the transform pose', () => {
    const els = stage();
    fly(els, () => ({...SLOT, zoom: 0.84}), true);
    expect(heroProxyLaid()).to.equal(false);
  });

  it('the next flight leaves as the scaled natural face again', () => {
    const els = stage();
    fly(els, () => ({...SLOT, zoom: 0.84}));
    expect(heroProxyLaid()).to.equal(true);
    expect(placeHeroProxy(els, SOURCE)).to.equal(true);
    expect(heroProxyLaid()).to.equal(false);
    expect(els.flip?.style.getPropertyValue('zoom')).to.equal('');
    expect(Number(gsap.getProperty(els.proxy, 'width'))).to.equal(320);
  });

  it('a stage with no face to zoom still LANDS — the touchdown frame writes the transform pose', () => {
    const els: HeroStageEls = {...stage(), flip: undefined};
    fly(els, () => ({...SLOT, zoom: 0.84}));
    expect(heroProxyLaid(), 'nothing to lay out').to.equal(false);
    const landed = pose(els);
    expect(landed.w, 'the natural width').to.equal(320);
    expect(landed.scale, 'scaled onto the slot').to.be.closeTo(269 / 320, 0.001);
    expect(landed.x + 160, 'centred on the slot').to.be.closeTo(SLOT.x + SLOT.w / 2, 0.01);
  });

  it('a re-fit after the touchdown: the glide carries the box AND the zoom of the face — the face still fills its box', () => {
    const els = stage();
    const glide = (target: HeroRect): void => {
      void glideHeroOnto(els, target, 200);
      for (let i = 0; i < 40; i++) {
        gsap.globalTimeline.time(gsap.globalTimeline.time() + STEP);
      }
    };
    fly(els, () => ({...SLOT, zoom: 0.84}));
    // A place that says its new zoom is believed…
    // (Whole pixels: GSAP rounds a box's width and height to the pixel — `autoRound` — as the real slot's are.)
    glide({x: 900.4, y: 1500, w: 300, h: 430, zoom: 0.9375});
    expect(pose(els)).to.deep.equal({x: 900, y: 1500, scale: 1, w: 300, h: 430, zoom: '0.9375'});
    // …and one that says none keeps the face's proportion to the box (the box grew by a fifth: so does the zoom).
    glide({x: 900, y: 1500, w: 360, h: 516});
    expect(Number(pose(els).zoom)).to.be.closeTo(0.9375 * 1.2, 1e-6);
    expect(pose(els).w).to.equal(360);
  });

  it('before the touchdown the proxy is never laid out — the switch is the flight\'s LAST frame', () => {
    const els = stage();
    expect(placeHeroProxy(els, SOURCE)).to.equal(true);
    const plan = planHeroPath({source: SOURCE, sourceRest: SOURCE, target: SLOT, viewportW: 3840, viewportH: 2160, safeTop: 120});
    void playHeroFlight(els, plan, {isEvent: false, durationMs: 600, uiScale: 2, retarget: () => ({...SLOT, zoom: 0.84})});
    const seen: Array<boolean> = [];
    for (let i = 0; i < 60; i++) {
      gsap.globalTimeline.time(gsap.globalTimeline.time() + STEP);
      seen.push(heroProxyLaid());
    }
    // 60 steps of 8.3 ms = 500 ms of a 600 ms flight: past the retarget mark, short of the touchdown.
    expect(seen.every((laid) => !laid), 'not laid out in the air').to.equal(true);
  });
});
