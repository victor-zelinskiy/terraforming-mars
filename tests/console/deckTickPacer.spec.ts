import {expect} from 'chai';
import {readFileSync} from 'fs';
import {join} from 'path';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {FlowScope, openFlowRoot, resetFlowKernel, waitTable} from '@/client/console/kernel/flowScope';
import {createDeckTickPacer, DECK_TICK_NO_FRAME_MS, DeckTickPacer} from '@/client/console/deckDraw/deckTickPacer';

/** One frame of the manual kernel clock: `advance(FRAME)` paints once. */
const FRAME = 16;

/**
 * The pacer as the layer wires it: the discard stream's ticks, on the SCENE's scope (`ConsoleDeckDrawLayer.vue` —
 * `owner: sceneScope()`).
 */
function pacerOn(owner: FlowScope, tick: () => void): DeckTickPacer {
  return createDeckTickPacer({tick, owner});
}

/** A page that does not paint (an occluded window, a suspended TV): the kernel's timers run, no frame ever comes. */
function quietPage(): ManualFlowClock {
  const clock = createManualClock(0);
  return {...clock, nextFrame: () => () => {}};
}

describe('deckTickPacer — one card, one tick, its own frame (CI 43066263512: 283 → 280 in one step)', () => {
  let clock: ManualFlowClock;
  let owner: FlowScope;
  beforeEach(() => {
    resetFlowKernel();
    clock = createManualClock(0);
    setFlowClock(clock);
    owner = openFlowRoot('test', 'the deck-draw scene');
  });
  afterEach(() => {
    owner.end();
    setFlowClock(undefined);
    resetFlowKernel();
  });

  it('the first owed tick is written at once — the departure IS the event', () => {
    const log: Array<string> = [];
    const pacer = pacerOn(owner, () => log.push('tick'));
    pacer.owe();
    expect(log).to.deep.eq(['tick']);
  });

  it('cards that leave in ONE task tick in successive frames, never merged into one repaint', () => {
    const log: Array<string> = [];
    const pacer = pacerOn(owner, () => log.push('tick'));
    // Two beats started on one starved GSAP tick: both «drawn» calls land in the same task.
    pacer.owe();
    pacer.owe();
    expect(log, 'only the first in this frame').to.deep.eq(['tick']);
    clock.advance(FRAME);
    expect(log, 'the second a frame later').to.deep.eq(['tick', 'tick']);
    expect(pacer.ticked).to.eq(2);
  });

  it('a backstop that catches up N cards writes them one per frame, never one jump', () => {
    let held = 283;
    const seen: Array<number> = [held];
    const pacer = pacerOn(owner, () => {
      held--;
      seen.push(held);
    });
    pacer.owe(3);
    clock.advance(FRAME);
    clock.advance(FRAME);
    clock.advance(FRAME);
    expect(seen).to.deep.eq([283, 282, 281, 280]);
  });

  it('«drained» runs a frame AFTER the last tick — the owner\'s release never shares its repaint', () => {
    const log: Array<string> = [];
    const pacer = pacerOn(owner, () => log.push('tick'));
    pacer.owe();
    pacer.owe();
    pacer.whenDrained(() => log.push('release'));
    expect(log).to.deep.eq(['tick']);
    clock.advance(FRAME);
    expect(log, 'the second tick, still no release in its frame').to.deep.eq(['tick', 'tick']);
    clock.advance(FRAME);
    expect(log).to.deep.eq(['tick', 'tick', 'release']);
    expect(clock.pending(), 'the pump stops once drained — no frame, no net left armed').to.eq(0);
    expect(waitTable().filter((row) => row.owner === owner.id), 'and no row of the scene').to.deep.eq([]);
  });

  it('«drained» with nothing owed runs at once; a release is never called twice by one wait', () => {
    let releases = 0;
    const pacer = pacerOn(owner, () => undefined);
    pacer.whenDrained(() => releases++);
    expect(releases).to.eq(1);
    pacer.owe();
    pacer.whenDrained(() => releases++);
    clock.advance(FRAME);
    clock.advance(FRAME);
    expect(releases).to.eq(2);
    clock.advance(DECK_TICK_NO_FRAME_MS * 2);
    expect(releases, 'the net does not release it again').to.eq(2);
  });

  it('owe(0) changes nothing', () => {
    let ticks = 0;
    const pacer = pacerOn(owner, () => ticks++);
    pacer.owe(0);
    expect(ticks).to.eq(0);
    expect(clock.pending()).to.eq(0);
  });

  it('while it pumps, its frames and the net beside them are rows of the scene\'s scope in the kernel\'s wait table', () => {
    const pacer = pacerOn(owner, () => undefined);
    pacer.owe(2);
    const rows = waitTable().filter((row) => row.owner === owner.id).map((row) => row.what);
    expect(rows).to.include('a tick of the discard stream');
    expect(rows).to.include('the discard stream\'s ticks — no frame came');
  });

  it('a page that paints SLOWLY (a software-rastered 4K: a frame every 600 ms) keeps one tick per frame — the net never cuts in', () => {
    let held = 10;
    const seen: Array<number> = [];
    const pacer = pacerOn(owner, () => {
      held--;
      seen.push(held);
    });
    const slow = createManualClock(0);
    // Each frame comes 600 ms after it was asked for — slower than GSAP's lag threshold, faster than the net.
    setFlowClock({...slow, nextFrame: (fn) => {
      const id = slow.setTimeout(fn, 600);
      return () => slow.clearTimeout(id);
    }});
    pacer.owe(4);
    expect(seen, 'the departure').to.deep.eq([9]);
    slow.advance(600);
    expect(seen, 'one more per slow frame').to.deep.eq([9, 8]);
    slow.advance(600);
    slow.advance(600);
    expect(seen).to.deep.eq([9, 8, 7, 6]);
  });

  describe('a wait bounded and owned (FREEZE ZERO, stage 3)', () => {
    it('A PAGE THAT DOES NOT PAINT still lets the owner go: the ticks it owed are written, then the drain — at the net, not before', () => {
      const quiet = quietPage();
      setFlowClock(quiet);
      let held = 283;
      let released = 0;
      const pacer = pacerOn(owner, () => {
        held--;
      });
      pacer.owe(3);
      pacer.whenDrained(() => released++);
      expect(held, 'the departure ticks at once').to.eq(282);
      quiet.advance(DECK_TICK_NO_FRAME_MS - 1);
      expect(released, 'no frame yet — the pump still waits for one').to.eq(0);
      quiet.advance(1);
      expect(released, 'the owner is released on a page that does not paint').to.eq(1);
      expect(held, 'every card that left the deck is on the counter').to.eq(280);
      expect(pacer.ticked).to.eq(3);
      expect(quiet.pending(), 'nothing of the pump stands').to.eq(0);
    });

    it('THE OWNER ENDS mid-stream (the scene torn down): the owner is told it is drained, nothing more is written, nothing stands', async () => {
      let ticks = 0;
      let released = 0;
      const pacer = pacerOn(owner, () => ticks++);
      pacer.owe(3);
      pacer.whenDrained(() => released++);
      expect(ticks).to.eq(1);
      owner.end({how: 'cancelled', reason: 'the scene was torn down'});
      await Promise.resolve();
      expect(released, 'the release comes due with its owner').to.eq(1);
      clock.advance(DECK_TICK_NO_FRAME_MS * 2);
      expect(ticks, 'a dead scene writes no tick').to.eq(1);
      expect(released, 'once').to.eq(1);
      expect(clock.pending()).to.eq(0);
      expect(waitTable().filter((row) => row.owner === owner.id)).to.deep.eq([]);
    });
  });
});

describe('the discard stream ticks the deck through the pacer (source guard)', () => {
  const src = readFileSync(join(__dirname, '../../src/client/components/console/deckDraw/ConsoleDeckDrawLayer.vue'), 'utf8');
  const start = src.indexOf('playDiscardStream(req: DiscardStreamRequest)');
  const end = src.indexOf('endDiscardStream(eventId: number, lease: string)');
  const body = src.slice(start, end);

  it('finds the stream', () => {
    expect(start).to.be.greaterThan(0);
    expect(end).to.be.greaterThan(start);
  });

  it('a peel OWES its tick — it never writes the deck count itself', () => {
    expect(body).to.contain('createDeckTickPacer(');
    expect(body.match(/tickDeckDisplay\(\)/g)?.length, 'tickDeckDisplay is called only inside the pacer\'s own tick').to.eq(1);
    expect(body).to.match(/onDrawn: \(\) => \{[\s\S]*?owe\(beat\.index\)/);
  });

  it('the pacer\'s frames are the scene\'s — a teardown takes them back', () => {
    expect(body).to.match(/createDeckTickPacer\(\{[\s\S]*?owner: sceneScope\(\)/);
  });

  it('nothing hands the owner «all peeled» except through the pacer\'s drain (the net catches up, it never jumps)', () => {
    const direct = body.split('\n').filter((line) => /\ballPeeled\(\)/.test(line) && !/const allPeeled/.test(line));
    expect(direct, `direct «all peeled» calls in the stream:\n${direct.join('\n')}`).to.deep.eq([]);
    expect(body).to.contain('pacer.whenDrained(allPeeled)');
  });
});
