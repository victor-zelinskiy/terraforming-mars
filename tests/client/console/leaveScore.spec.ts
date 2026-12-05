/*
 * A LEAVE IS NOT EATEN BY THE MOUNT THAT FOLLOWS IT — the score and its two players
 * (`src/client/console/surfaceMotion/leaveScore.ts`).
 *
 * A leave built on GSAP's clock in the task of a press is over at the first tick after a heavy mount: the quick wheel
 * opening the Parliament was taken away whole. Written as a SCORE and played by the compositor, the leave's end is its
 * animations' own finish — no clock that ran while nothing was painted can end it. What a browser shows is the film's
 * and the frame probe's (the Steam Machine); this spec pins the players: every voice becomes its animations, on the
 * motion scale; `done` comes once, with the LAST of them; a kill gives everything back and calls nothing; the net is
 * answered as the section leave answers it; and the defect is here as the control, on real GSAP.
 */
import {expect} from 'chai';
import {gsap} from 'gsap';
import {MOTION_EASE, motionMs} from '@/client/components/motion/motionTokens';
import {
  leavePlaysOnCompositor, LeaveScore, leaveScoreMs, playLeaveOnCompositor, playLeaveScore, playLeaveTweened, poseKeyframe, startKeyframe,
} from '@/client/console/surfaceMotion/leaveScore';

type FakeAnimation = {
  frames: Array<Record<string, unknown>>,
  options: {duration: number, delay: number, easing: string, fill: string},
  pending: boolean,
  playState: string,
  onfinish: (() => void) | null,
  cancelled: boolean,
  cancel(): void,
  finish(): void,
};

describe('a leave is a score — played on the compositor\'s clock', () => {
  const made: Array<HTMLElement> = [];
  let animations: Array<FakeAnimation> = [];

  /** An element the compositor can animate: `animate` answers a recorded, hand-driven animation. */
  const animatable = (): HTMLElement => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    made.push(el);
    (el as unknown as {animate: unknown}).animate = (frames: Array<Record<string, unknown>>, options: FakeAnimation['options']): FakeAnimation => {
      const a: FakeAnimation = {
        frames, options, pending: true, playState: 'running', onfinish: null, cancelled: false,
        cancel() {
          this.cancelled = true;
          this.playState = 'idle';
          this.pending = false;
        },
        finish() {
          this.pending = false;
          this.playState = 'finished';
          this.onfinish?.();
        },
      };
      animations.push(a);
      return a;
    };
    return el;
  };
  /** A plain element of the test DOM: it cannot animate. */
  const plain = (): HTMLElement => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    made.push(el);
    return el;
  };

  afterEach(() => {
    for (const el of made.splice(0, made.length)) {
      gsap.killTweensOf(el);
      el.remove();
    }
    animations = [];
  });

  it('a pose is ONE end keyframe: opacity as it is, the transform absolute — and nothing it does not name', () => {
    expect(poseKeyframe({opacity: 0, y: 6, scale: 0.972})).to.deep.equal({opacity: 0, transform: 'translate(0px, 6px) scale(0.972)'});
    expect(poseKeyframe({x: -5, y: 0, opacity: 0})).to.deep.equal({opacity: 0, transform: 'translate(-5px, 0px)'});
    expect(poseKeyframe({scale: 0.94})).to.deep.equal({transform: 'scale(0.94)'});
    expect(poseKeyframe({opacity: 0})).to.deep.equal({opacity: 0});
  });

  it('WHERE A VOICE STARTS is said: the element\'s own opacity and transform, for the properties its pose names — and no other', () => {
    const el = animatable();
    el.style.opacity = '0.88';
    el.style.transform = 'translateY(-2px)';
    const start = startKeyframe(el, {opacity: 0, y: 3, scale: 0.982});
    expect(start.opacity).to.equal(0.88);
    expect(String(start.transform)).to.not.equal('');
    expect(startKeyframe(el, {scale: 0.94})).to.not.have.property('opacity');
    expect(startKeyframe(el, {opacity: 0})).to.not.have.property('transform');
    // An element with nothing written starts whole and unmoved.
    const plainEl = animatable();
    expect(startKeyframe(plainEl, {opacity: 0, scale: 0.9}).opacity).to.equal(1);
  });

  it('the score\'s length is the end of its last voice', () => {
    const el = animatable();
    expect(leaveScoreMs([{els: [el], to: {opacity: 0}, at: 0, ms: 60}, {els: [el], to: {opacity: 0}, at: 70, ms: 110}, {els: [el], to: {scale: 0.9}, at: 95, ms: 80}])).to.equal(180);
    expect(leaveScoreMs([])).to.equal(0);
  });

  it('EVERY VOICE BECOMES ITS ANIMATIONS — one per element, its delay and length on the motion scale, the end held', () => {
    const [a, b, panel] = [animatable(), animatable(), animatable()];
    const score: LeaveScore = [
      {els: [a, b], to: {y: 2, scale: 0.985, opacity: 0}, at: 50, ms: 85},
      {els: [panel], to: {opacity: 0, y: 6, scale: 0.972}, at: 70, ms: 110, origin: '50% 58%'},
    ];
    expect(leavePlaysOnCompositor(score)).to.equal(true);
    playLeaveOnCompositor(score, () => {});
    expect(animations).to.have.length(3);
    expect(animations.map((x) => x.options)).to.deep.equal([
      {duration: motionMs(85), delay: motionMs(50), easing: MOTION_EASE.exit, fill: 'both'},
      {duration: motionMs(85), delay: motionMs(50), easing: MOTION_EASE.exit, fill: 'both'},
      {duration: motionMs(110), delay: motionMs(70), easing: MOTION_EASE.exit, fill: 'both'},
    ]);
    // BOTH ENDS ARE WRITTEN: where the voice starts (the element's own opacity / transform, read at the leave's start)
    // and the pose it ends in — never a start left to the underlying value.
    expect(animations[0].frames).to.have.length(2);
    expect(animations[0].frames[1]).to.deep.equal({opacity: 0, transform: 'translate(0px, 2px) scale(0.985)'});
    expect(Object.keys(animations[0].frames[0]).sort()).to.deep.equal(['opacity', 'transform']);
    expect(panel.style.transformOrigin, 'the origin is the voice\'s').to.equal('50% 58%');
    expect(a.style.transformOrigin, 'and only its own').to.equal('');
    // NOTHING is written inline but the origin: the animation is the compositor's, not a script's frame-by-frame write.
    expect([a.style.opacity, a.style.transform, panel.style.opacity]).to.deep.equal(['', '', '']);
  });

  it('`done` comes ONCE — when the LAST animation has finished by itself', () => {
    const [a, b] = [animatable(), animatable()];
    let done = 0;
    playLeaveOnCompositor([{els: [a], to: {opacity: 0}, at: 0, ms: 60}, {els: [b], to: {opacity: 0}, at: 70, ms: 110}], () => done++);
    animations[0].finish();
    expect(done, 'the first voice ending ends nothing').to.equal(0);
    animations[1].finish();
    expect(done).to.equal(1);
  });

  it('NO CLOCK ENDS IT: GSAP\'s time may run a second ahead — the leave still stands until its animations finish', () => {
    const el = animatable();
    let done = 0;
    const episode = playLeaveOnCompositor([{els: [el], to: {opacity: 0}, at: 0, ms: 180}], () => done++);
    gsap.globalTimeline.time(gsap.globalTimeline.time() + 1);
    gsap.ticker.tick();
    expect(done).to.equal(0);
    expect(episode.moving?.(), 'a start still pending is a motion on its way').to.equal(true);
    animations[0].finish();
    expect(done).to.equal(1);
  });

  it('CONTROL — the defect: the same score on GSAP\'s clock is over at the first tick after a long task', () => {
    const el = plain();
    let done = 0;
    const tl = playLeaveTweened([{els: [el], to: {opacity: 0}, at: 0, ms: 180}], () => done++);
    // The mounting task: GSAP's clock runs through it, nothing is painted meanwhile.
    gsap.globalTimeline.time(gsap.globalTimeline.time() + 0.3);
    gsap.ticker.tick();
    expect(done, 'the leave ended with not one frame of it painted').to.equal(1);
    expect(Number(tl.progress())).to.equal(1);
  });

  it('a KILL cancels every animation and calls nothing — then or later', () => {
    const [a, b] = [animatable(), animatable()];
    let done = 0;
    const episode = playLeaveOnCompositor([{els: [a, b], to: {opacity: 0}, at: 0, ms: 60}], () => done++);
    episode.kill();
    expect(animations.map((x) => x.cancelled)).to.deep.equal([true, true]);
    expect(animations.map((x) => x.onfinish)).to.deep.equal([null, null]);
    expect(done).to.equal(0);
    expect(episode.moving?.()).to.equal(false);
  });

  it('THE NET\'s two questions: `moving` while one still runs; `finish` ends them all — and `done` comes by their own end', () => {
    const [a, b] = [animatable(), animatable()];
    let done = 0;
    const episode = playLeaveOnCompositor([{els: [a], to: {opacity: 0}, at: 0, ms: 60}, {els: [b], to: {opacity: 0}, at: 70, ms: 110}], () => done++);
    animations[0].finish();
    expect(episode.moving?.(), 'the second voice still runs').to.equal(true);
    episode.finish?.();
    expect(done).to.equal(1);
    expect(episode.moving?.()).to.equal(false);
    // An animation that cannot be finished (cancelled / detached) does not strand the others.
    const c = animatable();
    const second = playLeaveOnCompositor([{els: [c], to: {opacity: 0}, at: 0, ms: 60}], () => done++);
    animations[2].finish = () => {
      throw new Error('InvalidStateError');
    };
    expect(() => second.finish?.()).to.not.throw();
  });

  it('a voice with nobody in it is no voice; a score with no voice at all ends at once', () => {
    const el = animatable();
    let done = 0;
    playLeaveOnCompositor([{els: [], to: {scale: 0.94}, at: 15, ms: 70}, {els: [el], to: {opacity: 0}, at: 0, ms: 60}], () => done++);
    expect(animations).to.have.length(1);
    expect(done).to.equal(0);
    playLeaveOnCompositor([{els: [], to: {opacity: 0}, at: 0, ms: 60}], () => done++);
    expect(done).to.equal(1);
  });

  it('ONE DESCRIPTION, TWO CLOCKS: where an element cannot animate the same score is played by GSAP, to the same pose', () => {
    const [el, panel] = [plain(), plain()];
    const score: LeaveScore = [
      {els: [el], to: {x: 5, y: -5, opacity: 0}, at: 0, ms: 75},
      {els: [panel], to: {opacity: 0, scale: 0.975}, at: 15, ms: 95, origin: '50% 58%'},
    ];
    expect(leavePlaysOnCompositor(score)).to.equal(false);
    let done = 0;
    const episode = playLeaveScore(score, () => done++);
    expect(typeof episode.progress, 'a GSAP timeline').to.equal('function');
    episode.progress?.(1);
    expect(done).to.equal(1);
    expect(el.style.opacity).to.equal('0');
    expect(el.style.transform).to.contain('translate(5px, -5px)');
    expect(panel.style.opacity).to.equal('0');
    // …and with every element able to animate, the choice is the compositor's.
    const live = animatable();
    const onCompositor = playLeaveScore([{els: [live], to: {opacity: 0}, at: 0, ms: 60}], () => {});
    expect(typeof onCompositor.moving).to.equal('function');
    expect(animations).to.have.length(1);
  });
});
