import {expect} from 'chai';
import {createDockRespread, RespreadSeat} from '@/client/console/handDock/dockRespread';

/*
 * THE DOCK'S RE-SPREAD STARTS ON ITS BIRTH FRAME'S CLOCK (`handDock/dockRespread`).
 *
 * After a sale the hand is two cards shorter and the docked pack re-spreads — a 340 ms tween per body. It was built in
 * the task that asked for it (the album's teardown), and GSAP's clock stood at the tick before that task: the first
 * painted frame showed 120 px of a 122 px travel (the motion census on the box, 2026-12-03, the same two bodies in
 * two passes). The law is the cards' own (`birthFrame.spec.ts` proves the clock on real GSAP); here: WHEN the pack's
 * tweens are built, and by whose word.
 */
describe('the dock\'s re-spread is asked in one task and built on its birth frame', () => {
  type Pose = {x: number};
  const seat = (name: string, x: number): RespreadSeat<Pose> => ({name, target: {x}});
  /** A birth frame the test delivers by hand. */
  function clock() {
    const waiting: Array<() => void> = [];
    return {
      born: (): Promise<void> => new Promise<void>((resolve) => waiting.push(resolve)),
      /** The frame comes: every wait asked so far resolves (and its continuation runs). */
      frame: async (): Promise<void> => {
        waiting.splice(0).forEach((resolve) => resolve());
        await Promise.resolve();
        await Promise.resolve();
      },
    };
  }
  function pack(born: () => Promise<void>) {
    const tweened: Array<string> = [];
    const flying = new Set<string>();
    const respread = createDockRespread<Pose>({
      docked: (name) => !flying.has(name),
      tween: ({name, target}) => tweened.push(`${name}→${target.x}`),
      born,
    });
    return {respread, tweened, flying};
  }

  it('CONTROL — built where it is asked, the tween is born in the asking task (the defect)', () => {
    const {respread, tweened} = pack(() => ({then: (run: () => void) => {
      run();
      return undefined;
    }}) as unknown as Promise<void>);
    respread.ask([seat('Comet', 1817), seat('Sub-zero Salt', 1900)]);
    expect(tweened, 'tweens exist before the asking task is over').to.have.length(2);
  });

  it('nothing is built in the asking task; on the birth frame each docked body is tweened once, to its seat', async () => {
    const time = clock();
    const {respread, tweened} = pack(time.born);
    respread.ask([seat('Comet', 1817), seat('Sub-zero Salt', 1900)]);
    expect(tweened, 'the asking task builds nothing').to.deep.equal([]);
    await time.frame();
    expect(tweened).to.deep.equal(['Comet→1817', 'Sub-zero Salt→1900']);
    await time.frame();
    expect(tweened, 'once').to.have.length(2);
  });

  it('a later ask before the frame is the pack\'s last word — one tween per body, to the LATER seat', async () => {
    const time = clock();
    const {respread, tweened} = pack(time.born);
    respread.ask([seat('Comet', 1817), seat('Sub-zero Salt', 1900)]);
    respread.ask([seat('Comet', 1858)]);
    await time.frame();
    expect(tweened).to.deep.equal(['Comet→1858']);
  });

  it('anything else that poses the pack supersedes a pending re-spread (a ride, an instant seat, an unmount)', async () => {
    const time = clock();
    const {respread, tweened} = pack(time.born);
    respread.ask([seat('Comet', 1817)]);
    respread.supersede();
    await time.frame();
    expect(tweened).to.deep.equal([]);
    // …and the next ask is a word of its own.
    respread.ask([seat('Comet', 1817)]);
    await time.frame();
    expect(tweened).to.deep.equal(['Comet→1817']);
  });

  it('a body a flight took before the frame is not the pack\'s to move', async () => {
    const time = clock();
    const {respread, tweened, flying} = pack(time.born);
    respread.ask([seat('Comet', 1817), seat('Sub-zero Salt', 1900)]);
    flying.add('Comet');
    await time.frame();
    expect(tweened).to.deep.equal(['Sub-zero Salt→1900']);
  });
});
