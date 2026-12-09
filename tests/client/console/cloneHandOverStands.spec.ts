/*
 * A CLONE HANDS OVER TO A PLACE THAT STANDS (`cardFlight/cloneFlights.ts` — `whenPlaceStands`, the `place` a flight
 * names; #381).
 *
 * A clone lands on the rect its card will REST in, and at the touchdown the real card is revealed under it. The flight
 * runs on GSAP's clock; the zone the place stands in arrives on the compositor's. On CI's 4K software frames the
 * draft's inspect card was revealed while its stage still stood 8.1 px low at 0.9986 of its size — the last sixth of
 * the stage's entrance — and the clone left a frame later: the card stepped there (run 48297435781; its retry: the
 * very same clone rect, the card under it to 0.1 px). What a browser shows is the draft's e2e contract («the clone
 * lands where its card rests»); this spec pins the ORDER the cure writes: no hand-over while the place is still in a
 * motion, the hand-over on that motion's own end — under a ceiling, and never lost.
 */
import {expect} from 'chai';
import {gsap} from 'gsap';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {waitTable} from '@/client/console/kernel/flowScope';
import {CloneFlightHandle, flyCardClones, PLACE_STANDS_CEILING_MS, whenPlaceStands} from '@/client/console/cardFlight/cloneFlights';
import {motionCeilingMs} from '@/client/components/motion/motionTokens';
import {CardName} from '@/common/cards/CardName';

/** A zone's entrance as the browser reports it: a running transition that moves AND fades, ending on its own. */
type Entrance = {anim: Animation, end: () => void, cancel: () => void};
function entrance(): Entrance {
  let resolve: () => void = () => {};
  let reject: (error: unknown) => void = () => {};
  const finished = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  let playState: 'idle' | 'running' | 'paused' | 'finished' = 'running';
  const anim = {
    get playState() {
      return playState;
    },
    effect: {
      getTiming: () => ({iterations: 1}),
      getKeyframes: () => [{opacity: 0, transform: 'translateY(44px) scale(0.992)'}, {opacity: 1, transform: 'none'}],
    },
    finished,
  } as unknown as Animation;
  return {
    anim,
    end: () => {
      playState = 'finished';
      resolve();
    },
    cancel: () => {
      playState = 'idle';
      reject(new Error('the transition was cancelled'));
    },
  };
}

/** The microtasks a settled `finished` takes to reach the hand-over. */
async function microtasks(): Promise<void> {
  for (let i = 0; i < 20; i++) {
    await Promise.resolve();
  }
}

describe('a clone hands over to a place that stands', () => {
  const NAME = CardName.MINE;
  let clock: ManualFlowClock;
  let stage: HTMLElement;
  let card: HTMLElement;
  let motions: Array<Animation>;
  let handles: Array<CloneFlightHandle>;

  beforeEach(() => {
    clock = createManualClock(0);
    setFlowClock(clock);
    motions = [];
    handles = [];
    stage = document.body.appendChild(document.createElement('div'));
    card = stage.appendChild(document.createElement('div'));
    // The ZONE wears the motion (the draft's inspect stage), never the card itself — the place is still in it.
    (stage as HTMLElement & {getAnimations: () => Array<Animation>}).getAnimations = () => motions;
  });
  afterEach(() => {
    handles.forEach((h) => h.dispose());
    stage.remove();
    document.querySelectorAll('.spec-clone-flights').forEach((el) => el.remove());
    setFlowClock(undefined);
  });

  const fly = (place: boolean): {lands: Array<CardName>} => {
    const source = stage.appendChild(document.createElement('div'));
    const lands: Array<CardName> = [];
    handles.push(flyCardClones({
      names: [NAME],
      from: new Map([[NAME, {left: 120, top: 1820, width: 200, height: 287.5}]]),
      to: new Map([[NAME, {left: 1804.1, top: 366.6, width: 749.8, height: 1077.8}]]),
      sourceEl: () => source,
      place: place ? {owner: consoleSessionScope(), elOf: () => card} : undefined,
      layerClass: 'spec-clone-flights',
      onLand: (name) => lands.push(name),
      onDone: () => {},
    }));
    return {lands};
  };
  /** GSAP's clock stepped by hand well past the flight (400 × 8.3 ms — the travel is 460 ms at ×1). */
  const pastTheTouchdown = (): void => {
    for (let i = 0; i < 400; i++) {
      gsap.globalTimeline.time(gsap.globalTimeline.time() + 1 / 120);
    }
  };

  it('THE DEFECT: while the place\'s zone is still in its entrance the touchdown does NOT hand over — it does on the entrance\'s own end', async () => {
    const zone = entrance();
    motions = [zone.anim];
    const {lands} = fly(true);
    pastTheTouchdown();
    await microtasks();
    expect(lands, 'the clone rests on its landing; the card under it stays held while its stage still arrives').to.deep.eq([]);
    zone.end();
    motions = [];
    await microtasks();
    expect(lands, 'handed over the moment the place stands').to.deep.eq([NAME]);
  });

  it('CONTROL — a flight that names no place hands over on its own clock, the zone still arriving (the shape of #381)', () => {
    motions = [entrance().anim];
    const {lands} = fly(false);
    pastTheTouchdown();
    expect(lands).to.deep.eq([NAME]);
  });

  it('a place that STANDS is handed over in the touchdown itself — nothing changes for it', () => {
    const {lands} = fly(true);
    pastTheTouchdown();
    expect(lands).to.deep.eq([NAME]);
  });

  it('a motion that is CANCELLED ends the wait too (a zone that left mid-entrance stands nowhere to wait for)', async () => {
    const zone = entrance();
    motions = [zone.anim];
    const {lands} = fly(true);
    pastTheTouchdown();
    zone.cancel();
    motions = [];
    await microtasks();
    expect(lands).to.deep.eq([NAME]);
  });

  it('A CEILING, never a schedule: a motion that never ends is waited out to its bound, then handed over as the place stands', () => {
    motions = [entrance().anim];
    const {lands} = fly(true);
    pastTheTouchdown();
    clock.advance(motionCeilingMs(PLACE_STANDS_CEILING_MS) - 20);
    expect(lands, 'a slow frame is waited out').to.deep.eq([]);
    clock.advance(40);
    expect(lands).to.deep.eq([NAME]);
  });

  it('NEVER LOST: the flight disposed mid-wait hands over at once, and no wait of it is left standing', () => {
    motions = [entrance().anim];
    const {lands} = fly(true);
    pastTheTouchdown();
    expect(waitTable().some((row) => row.what === 'a landing place ends the motion it is still in'), 'the wait stands in the table').to.eq(true);
    handles[0].dispose();
    expect(lands, 'the touchdown its caller counts to finish').to.deep.eq([NAME]);
    expect(waitTable().some((row) => row.what === 'a landing place ends the motion it is still in'), 'and its wait went with the flight').to.eq(false);
  });

  it('the shared tool: a place not there is no place to wait for', () => {
    let answered = 0;
    whenPlaceStands(consoleSessionScope(), null, () => answered++);
    expect(answered).to.eq(1);
  });
});
