/*
 * A LEAVE TAKEN BACK LEAVES NOTHING BEHIND (`surfaceMotionDirector.surfaceLeaveTakenBack`).
 *
 * The Parliament is ONE instance through its whole leave, and its leave is played by hand: no transition of Vue's cancels it. Brought back inside it (B, then A),
 * the section kept the fade it had cut short, and the fade holds its last frame: whole sittings were played on a surface at nothing, its verbs on the bar
 * (2027-01-02, four games of a real browser at 4K). The road itself is walked by `replaySittingBackInsideItsLeave.bottle.ts`, and every
 * leave has its way back by `tests/console/leaveHasItsWayBack.spec.ts`.
 */
import {expect} from 'chai';
import {surfaceLeaveHook, surfaceLeaveTakenBack} from '@/client/console/surfaceMotion/surfaceMotionDirector';
import {beginConsoleSession, resetConsoleSession} from '@/client/console/session/consoleSession';

type Frame = {opacity?: number};
type Played = {frames: Array<Frame>, fill: string | undefined, cancelled: boolean, onfinish: (() => void) | null};

describe('surface motion · a leave taken back', () => {
  let section: HTMLElement;
  let played: Array<Played>;

  beforeEach(() => {
    resetConsoleSession();
    beginConsoleSession();
    played = [];
    section = document.createElement('section');
    section.className = 'con-parl con-ws';
    section.dataset.motionSurface = 'section';
    // (jsdom has no Web Animations: the browser's, as far as this law reads them.)
    (section as unknown as {animate: unknown}).animate = (frames: Array<Frame>, options: {fill?: string}) => {
      const one: Played & {[key: string]: unknown} = {frames, fill: options.fill, cancelled: false, onfinish: null, pending: false, playState: 'running', finish: () => undefined, cancel: () => {
        one.cancelled = true;
      }};
      played.push(one);
      return one;
    };
    document.body.appendChild(section);
  });
  afterEach(() => {
    section.remove();
    resetConsoleSession();
  });

  it('the fade, the frozen place, the deaf pointer, the mark and the rise of the board under it all go at once', () => {
    let done = false;
    surfaceLeaveHook(section, () => {
      done = true;
    });
    expect({fades: played.length, fill: played[0].fill, place: section.style.position, pointer: section.style.pointerEvents, mark: section.dataset.motionLeaving})
      .to.deep.equal({fades: 1, fill: 'forwards', place: 'fixed', pointer: 'none', mark: '1'});
    expect(document.documentElement.classList.contains('con-section-leaving')).to.equal(true);

    surfaceLeaveTakenBack(section);
    expect(played[0].cancelled, 'the fade no longer holds the section at nothing').to.equal(true);
    expect({place: section.style.position, pointer: section.style.pointerEvents, mark: section.dataset.motionLeaving, opacity: section.style.opacity})
      .to.deep.equal({place: '', pointer: '', mark: undefined, opacity: ''});
    expect(document.documentElement.classList.contains('con-section-leaving'), 'the board rises under nobody').to.equal(false);
    expect(done, 'a leave that was taken back never ended').to.equal(false);
  });

  it('it comes back from the strength it had faded to, and that step holds nothing at its end', () => {
    surfaceLeaveHook(section, () => undefined);
    section.style.opacity = '0.4';
    surfaceLeaveTakenBack(section);
    expect(played.length).to.equal(2);
    expect(played[1].frames.map((frame) => frame.opacity)).to.deep.equal([0.4, 1]);
    expect(played[1].fill, 'cut, lost or never started, it leaves the section seen').to.equal(undefined);
  });
});
