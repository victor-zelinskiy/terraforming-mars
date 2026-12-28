/*
 * A BOUND THAT ENDS A PHRASE ENDS ITS MOTION TOO. A phrase between two levels of a workspace has a safety: past it the phrase is
 * over for its owner (`done`), whatever the page painted. On a page of one frame a second the timeline was then a few frames in, and it
 * went on: the player had already pressed B, the way back had cleared what the way in had dimmed, and the old timeline dimmed it again —
 * a milestone's tile stood at 42 % for the rest of the workspace's life, with the cursor on it (the monkey, 2026-12-27: #548, #550).
 */
import {expect} from 'chai';
import {gsap} from 'gsap';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {guardedDescend, hurryDescendEpisode} from '@/client/console/surfaceMotion/workspaceDescend';
import {handStageEnterHook, handStageLeaveHook, resetHandStageMotion} from '@/client/console/consoleHandStageMotion';

describe('a phrase whose bound came first leaves no motion behind', () => {
  let clock: ManualFlowClock;
  let host: HTMLElement;

  /** The page paints again, long after. */
  const laterFrames = (): void => {
    for (let i = 1; i <= 40; i++) {
      gsap.updateRoot(gsap.ticker.time + i);
    }
  };

  beforeEach(() => {
    clock = createManualClock(0);
    setFlowClock(clock);
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(() => {
    gsap.killTweensOf('*');
    host.remove();
    resetHandStageMotion();
    setFlowClock(undefined);
  });

  it('the way in is caught up at its bound, and never dims again what the way back has cleared', () => {
    host.innerHTML = '<i></i><b></b>';
    const [stage, tile] = [host.querySelector('i')!, host.querySelector('b')!];
    let entered = 0;
    guardedDescend(stage, 300, () => entered++, (finish) => gsap.timeline({onComplete: finish}).to(tile, {opacity: 0.42, duration: 0.2}, 0));
    clock.advance(5_000);
    expect(entered, 'the bound ended the way in').to.eq(1);
    expect(Number(tile.style.opacity), 'its end state stands').to.be.closeTo(0.42, 0.001);

    guardedDescend(stage, 300, () => {}, (finish) => {
      gsap.set(tile, {clearProps: 'opacity'});
      return gsap.timeline({onComplete: finish}).to(stage, {x: 5, duration: 0.2}, 0);
    });
    laterFrames();
    expect(tile.style.opacity, 'the tile is at rest').to.eq('');
    expect(entered, 'and the way in ended once').to.eq(1);
  });

  it('the bound of a phrase another one has replaced does not take the newer one\'s place', () => {
    host.innerHTML = '<i></i><b></b>';
    const [stage, tile] = [host.querySelector('i')!, host.querySelector('b')!];
    let first = 0;
    guardedDescend(stage, 100, () => first++, (finish) => gsap.timeline({onComplete: finish}).to(tile, {opacity: 0.42, duration: 5}, 0));
    let second: gsap.core.Timeline | undefined;
    guardedDescend(stage, 60_000, () => {}, (finish) => (second = gsap.timeline({onComplete: finish}).to(tile, {opacity: 1, duration: 5}, 0)));
    clock.advance(2_000);
    expect(first, 'the replaced phrase still answers its owner').to.eq(1);
    hurryDescendEpisode(stage, 3);
    expect(second?.timeScale(), 'the newer phrase is still the element\'s own').to.eq(3);
    expect(second?.progress(), 'and nobody ended it').to.be.lessThan(1);
  });

  it('the hand comes back whole when the way into a card\'s stage was still running', () => {
    host.innerHTML = '<div class="con-hand"><div class="con-hand__browse"><div class="con-hand__slot con-hand__slot--selected"></div>' +
      '<div class="con-hand__slot"></div></div><div class="con-hand__stage"><p data-unfold-item></p></div></div>';
    const browse = host.querySelector<HTMLElement>('.con-hand__browse')!;
    const stage = host.querySelector<HTMLElement>('.con-hand__stage')!;
    Object.defineProperty(stage, 'offsetParent', {value: host});
    let ends = 0;
    handStageEnterHook(stage, () => ends++);
    clock.advance(10_000);
    handStageLeaveHook(stage, () => ends++);
    clock.advance(10_000);
    laterFrames();
    expect(browse.style.opacity, 'nothing hides the hand').to.eq('');
    expect(browse.style.visibility).to.eq('');
    expect([...browse.querySelectorAll<HTMLElement>('.con-hand__slot')].map((slot) => slot.style.opacity), 'nor any card of it').to.deep.eq(['', '']);
  });
});
