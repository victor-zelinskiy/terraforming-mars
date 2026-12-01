import {expect} from 'chai';
import {computed, nextTick, shallowRef, watch} from 'vue';
import {CardName} from '../../src/common/cards/CardName';
import {createStartSeat, SeatFlights, StartSeat} from '../../src/client/console/startSeat';

/*
 * THE START's SEAT HANDS OVER IN ONE TURN (`startSeat.ts` — FREEZE ZERO, the autopilot's `opening-disagree` of game
 * 170002). Between two writes a flush reads the scene, so every hand-over has its own test here: read at EVERY flush,
 * by a pre-flush watcher, as the product's own readers do. The scene's half (what it feeds the seat and what it makes
 * of the answer) is the bottle's: `tests/client/bottle/replayFirstActionEntry.bottle.ts`.
 */
const A = CardName.INVENTRIX;
const B = CardName.PHILARES;

/** A scene whose flights end when the test says so: its own motion, what stands, and what each flush read of them. */
function table(over: Partial<SeatFlights> = {}) {
  const errors: Array<unknown> = [];
  const steps: Array<string> = [];
  let held: CardName | undefined;
  let next: Array<() => void> = [];
  const pause = (): Promise<void> => new Promise((resolve) => next.push(resolve));
  // (The scene's reactive half: what it would say it serves.)
  const motion = shallowRef<string | undefined>(undefined);
  const stage = shallowRef<'idle' | 'staging' | 'standing' | 'overview'>('idle');
  const seat: StartSeat = createStartSeat({
    holds: (card) => held === card,
    occupied: () => held !== undefined,
    emerge: async (card, say) => {
      steps.push(`rise ${card}`);
      await pause(); // (the face is waited for)
      motion.value = `fly ${card}`;
      say.flying();
      await pause(); // (the flight)
      held = card;
      motion.value = undefined;
      say.seated();
      await pause(); // (…and its tail, after the landing)
      steps.push(`seated ${card}`);
    },
    settle: async (say) => {
      steps.push(`settle ${held}`);
      motion.value = `home ${held}`;
      say.flying();
      await pause(); // (the flight home)
      held = undefined;
      motion.value = undefined;
      say.home();
      await pause(); // (…and its tail)
    },
    failed: (error) => errors.push(error),
    ...over,
  });
  const serves = computed(() => {
    if (stage.value === 'standing' || stage.value === 'overview') {
      return stage.value;
    }
    return motion.value !== undefined || seat.starting.value ? 'beat' : 'none';
  });
  const read: Array<string> = [];
  watch(serves, (now) => read.push(now), {flush: 'pre'});
  return {
    seat, steps, errors, read, stage, motion, serves,
    held: () => held,
    hold: (card: CardName | undefined) => {
      held = card;
    },
    /** Let whatever waits go on, and let every flush and microtask it brings run out. */
    async go(): Promise<void> {
      const now = next;
      next = [];
      now.forEach((resolve) => resolve());
      await settle();
    },
  };
}

async function settle(): Promise<void> {
  for (let i = 0; i < 20; i++) {
    await Promise.resolve();
    await nextTick();
  }
}

describe('the start\'s seat — a hand-over is one turn', () => {
  it('STAGING → FLYING: a take says it is starting in its caller\'s own turn, and its flight takes that over', async () => {
    const t = table();
    t.stage.value = 'staging';
    void t.seat.take('firstAction', A);
    expect(t.serves.value, 'in the very turn the stage begins').to.eq('beat');
    await settle();
    expect(t.seat.starting.value, 'while its face is waited for').to.eq(true);
    await t.go();
    expect(t.motion.value, 'the flight').to.eq(`fly ${A}`);
    expect(t.seat.starting.value, 'and nothing is said twice').to.eq(false);
    expect(t.read, 'no flush read «nothing» on the way').to.not.include('none');
  });

  it('LANDED → STANDING: what the landing means is written by the landing, not when its flight\'s tail has ended', async () => {
    const t = table();
    t.stage.value = 'staging';
    let ended = false;
    void t.seat.take('firstAction', A, {seated: () => {
      t.stage.value = 'standing';
    }}).then(() => {
      ended = true;
    });
    await settle();
    await t.go();
    await t.go();
    expect(t.held(), 'the card has landed').to.eq(A);
    expect(ended, 'its flight still has a tail').to.eq(false);
    expect(t.serves.value, 'and the briefing stands').to.eq('standing');
    expect(t.read, 'no flush read «nothing» on the way').to.deep.eq(['beat', 'standing']);
  });

  it('a seat that HOLDS the card already: the meaning is written by the operation itself, with no flight', async () => {
    const t = table();
    t.hold(A);
    t.stage.value = 'staging';
    await t.seat.take('firstAction', A, {seated: () => {
      t.stage.value = 'standing';
    }});
    expect(t.steps, 'nothing flew').to.deep.eq([]);
    expect(t.stage.value).to.eq('standing');
    expect(t.seat.owner.value).to.eq('firstAction');
    expect(t.seat.starting.value, 'and nothing goes on starting').to.eq(false);
    expect(t.read).to.not.include('none');
  });

  it('STANDING → LEAVING: a release says it is starting in its caller\'s own turn, and its settle takes that over', async () => {
    const t = table();
    t.hold(A);
    t.seat.owner.value = 'firstAction';
    t.stage.value = 'staging';
    void t.seat.release('firstAction');
    expect(t.serves.value, 'in the very turn the stage lets go').to.eq('beat');
    await settle();
    expect(t.motion.value, 'the card goes home').to.eq(`home ${A}`);
    expect(t.seat.starting.value, 'and nothing is said twice').to.eq(false);
    expect(t.read, 'no flush read «nothing» on the way').to.not.include('none');
  });

  it('HOME → THE LEVEL ABOVE: what the free seat means is written by the settle, not when its flight\'s tail has ended', async () => {
    const t = table();
    t.hold(A);
    t.seat.owner.value = 'firstAction';
    t.stage.value = 'staging';
    let ended = false;
    void t.seat.release('firstAction', {home: () => {
      t.stage.value = 'overview';
    }}).then(() => {
      ended = true;
    });
    await settle();
    await t.go();
    expect(t.held(), 'the seat is free').to.eq(undefined);
    expect(ended, 'its flight still has a tail').to.eq(false);
    expect(t.serves.value).to.eq('overview');
    expect(t.read, 'no flush read «nothing» on the way').to.deep.eq(['beat', 'overview']);
  });

  it('HOME → RISING, in one operation: another card goes home first, and the take goes on starting to its own flight', async () => {
    const t = table();
    t.hold(B);
    t.stage.value = 'staging';
    void t.seat.take('firstAction', A);
    await settle();
    expect(t.motion.value).to.eq(`home ${B}`);
    await t.go();
    expect(t.held(), 'the seat is free, its next card has not risen yet').to.eq(undefined);
    expect(t.serves.value).to.eq('beat');
    await t.go();
    await t.go();
    expect(t.motion.value).to.eq(`fly ${A}`);
    expect(t.read).to.not.include('none');
    expect(t.steps).to.deep.eq([`settle ${B}`, `rise ${A}`]);
  });

  it('HOME → RISING, across two operations: a release hands its free seat to the take that waited for it', async () => {
    const t = table();
    t.hold(B);
    t.seat.owner.value = 'effect';
    void t.seat.release('effect');
    await settle();
    t.stage.value = 'staging';
    void t.seat.take('firstAction', A);
    await t.go();
    expect(t.held(), 'the seat came free').to.eq(undefined);
    expect(t.serves.value, 'and its turn went on').to.eq('beat');
    await t.go();
    await t.go();
    expect(t.motion.value, 'the next card flies').to.eq(`fly ${A}`);
    expect(t.read, 'no flush read «nothing» between the two').to.not.include('none');
  });

  it('CONTROL — an operation QUEUED behind one that never ends says nothing: its stage still reads as serving nothing', async () => {
    // (As it happened: a flight torn down under its operation. Its motion is gone, and its promise never resolves.)
    const t = table({settle: async (say) => {
      say.flying();
      await new Promise<void>(() => undefined);
    }});
    t.hold(B);
    t.seat.owner.value = 'effect';
    void t.seat.release('effect');
    await settle();
    t.stage.value = 'staging';
    void t.seat.take('firstAction', A);
    void t.seat.release('firstAction');
    await settle();
    expect(t.seat.starting.value, 'a queue is not motion').to.eq(false);
    expect(t.serves.value, 'the watchdog must see this stage').to.eq('none');
    // …and once it has put the seat right, whatever hung or waited is over, and the seat takes the next one.
    t.seat.reset();
    t.hold(undefined);
    void t.seat.take('firstAction', A);
    await settle();
    expect(t.steps, 'the next take runs').to.deep.eq([`rise ${A}`]);
    expect(t.seat.starting.value).to.eq(true);
    for (let i = 0; i < 3; i++) {
      await t.go();
    }
    expect(t.steps, 'to its end').to.deep.eq([`rise ${A}`, `seated ${A}`]);
    expect(t.seat.starting.value, 'and nobody of the era before is waited for: the next stuck stage is seen too').to.eq(false);
  });

  it('an operation of an era that is over writes nothing: not its landing, not the seat\'s word, not its owner', async () => {
    const t = table();
    let stood = 0;
    void t.seat.take('effect', B, {seated: () => stood++});
    await settle();
    t.seat.reset();
    void t.seat.take('firstAction', A);
    await settle();
    expect(t.seat.starting.value).to.eq(true);
    await t.go(); // (both flights start)
    await t.go(); // (both land)
    await t.go();
    expect(stood, 'the old take means nothing').to.eq(0);
    expect(t.seat.owner.value, 'the new one owns the seat').to.eq('firstAction');
  });

  it('a flight that throws is said, its operation ends, and the next one runs', async () => {
    let calls = 0;
    const t = table({emerge: async () => {
      calls++;
      throw new Error('a detached node');
    }});
    await t.seat.take('effect', B);
    expect(t.errors.map((error) => (error as Error).message)).to.deep.eq(['a detached node']);
    expect(t.seat.starting.value, 'nothing goes on starting').to.eq(false);
    await t.seat.take('firstAction', A);
    expect(calls).to.eq(2);
  });

  it('one operation at a time, and an owner\'s seat is its own: a foreign release settles nothing, an effect\'s take keeps the stage\'s card', async () => {
    const t = table();
    void t.seat.take('firstAction', A);
    void t.seat.release('effect', {home: () => {
      throw new Error('a refused release frees nothing');
    }});
    void t.seat.take('effect', A);
    for (let i = 0; i < 6; i++) {
      await t.go();
    }
    expect(t.steps, 'one rise, no settle').to.deep.eq([`rise ${A}`, `seated ${A}`]);
    expect(t.errors).to.deep.eq([]);
    expect(t.seat.owner.value, 'the stage keeps its seat').to.eq('firstAction');
    expect(t.held()).to.eq(A);
    expect(t.seat.starting.value, 'and nothing goes on starting').to.eq(false);
  });

  it('a release with nothing to move says nothing: an empty seat, or somebody else\'s', async () => {
    const t = table();
    void t.seat.release('effect');
    expect(t.seat.starting.value, 'an empty seat').to.eq(false);
    for (let i = 0; i < 3; i++) {
      await t.go();
    }
    t.hold(A);
    t.seat.owner.value = 'firstAction';
    void t.seat.release('effect');
    expect(t.seat.starting.value, 'another owner\'s').to.eq(false);
    await t.go();
    expect(t.held()).to.eq(A);
  });

  it('`prepare` runs inside the take, before anything flies, and the take is starting meanwhile', async () => {
    const t = table();
    let ready: () => void = () => undefined;
    t.hold(B);
    t.stage.value = 'staging';
    void t.seat.take('firstAction', A, {prepare: () => new Promise((resolve) => {
      ready = resolve;
    })});
    await settle();
    expect(t.steps, 'nothing flies yet').to.deep.eq([]);
    expect(t.serves.value).to.eq('beat');
    ready();
    await settle();
    expect(t.steps).to.deep.eq([`settle ${B}`]);
    expect(t.read).to.not.include('none');
  });
});
