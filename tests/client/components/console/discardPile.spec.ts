import {expect} from 'chai';
import {
  discardPileAnchorOf, discardPileClearance, discardPileHeldBy, discardPileState, ensureDiscardPileCount, expectDiscardPileCount,
  landOnDiscardPile, noteDiscardPileClosed, openDiscardPile, releaseDiscardPile, releaseDiscardPileExcept,
  resetDiscardPile, settleDiscardPile, whenDiscardPileClosed,
} from '@/client/console/discardPile/discardPile';

/**
 * «СБРОШЕННЫЕ» — THE DISCARD PILE, one object of the table (TR52, the owner's concept (a) of 2026-10-13).
 *
 * The pure half: WHERE the pile hangs (beside the HUD deck, under the strip — measured, never a viewport share) and
 * WHO holds it out (named leases; the last release closes it; an episode's count lives until the pile has fully
 * closed). The DOM half (the slide, the landings) is the stand's and the e2e's.
 */
describe('discardPile', () => {
  beforeEach(() => {
    resetDiscardPile();
  });
  after(() => {
    resetDiscardPile();
  });

  describe('the home — UNDER the HUD deck, below the strip\'s chip lane (PL-260, PL-271)', () => {
    const base = {stripBottom: 104, viewportW: 3840, plateW: 424, safeRight: 36};

    it('the plate\'s left edge is the deck pile\'s — the stack under the stack; its clip hangs from the strip\'s bottom edge', () => {
      const a = discardPileAnchorOf({...base, deck: {left: 3240, top: 20, width: 53, height: 76}, count: {left: 3300, top: 30, width: 50, height: 44}});
      expect(a).deep.eq({left: 3240, top: 104});
    });

    it('a deck near the right edge: the plate shifts left to stay inside the safe edge, never off screen (the 1080 strip after the events counter left)', () => {
      // Measured 2026-10-13 at 1080: the deck pile ~1700, the count 1747–1783, the plate 212 px, the safe edge 18.
      const a = discardPileAnchorOf({stripBottom: 44, viewportW: 1920, plateW: 212, safeRight: 18,
        deck: {left: 1700, top: 8, width: 40, height: 30}, count: {left: 1747, top: 8, width: 36, height: 28}});
      expect(a).deep.eq({left: 1920 - 18 - 212, top: 44});
      expect(a.left).lessThanOrEqual(1700);
    });

    it('the board\'s right rail is an edge like the viewport\'s: the plate ends before «ДОСТИЖЕНИЯ», never on its heading', () => {
      // Measured at 1080: the deck pile 1660, the plate 212, the rail from 1692 — the plate lay on the rail\'s heading.
      const at = {stripBottom: 44, viewportW: 1920, plateW: 212, safeRight: 18,
        deck: {left: 1660, top: 4, width: 28, height: 38}, count: {left: 1698, top: 8, width: 52, height: 30}};
      expect(discardPileAnchorOf({...at, railLeft: 1692})).deep.eq({left: 1692 - 18 - 212, top: 44});
      expect(discardPileAnchorOf(at), 'no rail on the screen — the stack under the stack').deep.eq({left: 1660, top: 44});
    });

    it('no pile measurable: the count is the anchor; nothing measurable: the top-right corner', () => {
      const viaCount = discardPileAnchorOf({...base, deck: undefined, count: {left: 3300, top: 30, width: 50, height: 44}});
      expect(viaCount.left).eq(3300);
      const corner = discardPileAnchorOf({...base, deck: undefined, count: undefined});
      expect(corner).deep.eq({left: 3840 - 36 - 424, top: 104});
    });
  });

  describe('the clearance — a centred line of a workspace draws in to stand clear of the plate, by the least that clears it', () => {
    // The Deck's drawn reveal, as measured: the head's line 197…1236 on the row 100…136, the plate from 1050.
    const line = {left: 197, top: 100, width: 1039, height: 36};
    const plate = {left: 1050, top: 62, width: 212, height: 88};

    it('a content that ends under the plate: the box gives up TWICE the overlap — a centred content moves by half of it', () => {
      // «Получены карты» + the search's summary: 823 px centred in 1039 → ends at 1128; the limit is 1050 − 10.
      const clear = discardPileClearance({line, contentRight: 1128, plate, gapPx: 10});
      expect(clear).eq(2 * (1128 - 1040));
      // …and with that padding the same content, centred in what is left, ends exactly at the limit.
      const left = line.left + (line.width - clear - 823) / 2;
      expect(left + 823).eq(1040);
    });

    it('never more than what the plate covers of the line: a content too wide to be centred clear yields in the room that is left', () => {
      expect(discardPileClearance({line, contentRight: 1230, plate, gapPx: 10})).eq(line.left + line.width - 1040);
    });

    it('nothing when the content already ends before the plate — the head keeps its centre (the wide frames)', () => {
      expect(discardPileClearance({line, contentRight: 1040, plate, gapPx: 10})).eq(0);
      expect(discardPileClearance({line, contentRight: 900, plate, gapPx: 10})).eq(0);
    });

    it('nothing when the plate is in, stands above or below the line, or lies beyond its end', () => {
      expect(discardPileClearance({line, contentRight: 1128, plate: undefined, gapPx: 10})).eq(0);
      expect(discardPileClearance({line, contentRight: 1128, plate: {...plate, top: 20, height: 80}, gapPx: 10}), 'above: it ends where the line begins').eq(0);
      expect(discardPileClearance({line, contentRight: 1128, plate: {...plate, top: 136}, gapPx: 10}), 'below').eq(0);
      expect(discardPileClearance({line, contentRight: 1128, plate: {...plate, left: 1300}, gapPx: 10}), 'beyond the line\'s end').eq(0);
    });
  });

  describe('the leases — one pile, held out by its owners, closed by the last one', () => {
    it('the first lease brings the pile out; another owner joins the SAME pile; the last release closes it', () => {
      openDiscardPile('scene:7');
      expect(discardPileState.visible).eq(true);
      openDiscardPile('reveal:7');
      expect(discardPileState.holders).deep.eq(['reveal:7', 'scene:7']);
      releaseDiscardPile('scene:7');
      expect(discardPileState.visible, 'the reveal still holds it').eq(true);
      releaseDiscardPile('reveal:7');
      expect(discardPileState.visible).eq(false);
      expect(discardPileHeldBy('reveal:7')).eq(false);
    });

    it('a lease is idempotent per name, and releasing a name nobody holds changes nothing', () => {
      openDiscardPile('hand-discard');
      openDiscardPile('hand-discard');
      releaseDiscardPile('colony');
      expect(discardPileState.visible).eq(true);
      releaseDiscardPile('hand-discard');
      expect(discardPileState.visible).eq(false);
    });

    it('a family sweep releases its own names and keeps the rest', () => {
      openDiscardPile('stream:3');
      openDiscardPile('stream:4');
      openDiscardPile('colony');
      releaseDiscardPileExcept('stream:', ['stream:4']);
      expect(discardPileState.holders).deep.eq(['colony', 'stream:4']);
    });
  });

  describe('the count — landings, the server\'s floor, the episode', () => {
    it('ticks on each landing and answers with a pulse', () => {
      openDiscardPile('scene:1');
      landOnDiscardPile();
      landOnDiscardPile();
      expect(discardPileState.count).eq(2);
      expect(discardPileState.pulseNonce).eq(2);
    });

    it('a reveal that never saw the flights raises the count to the server\'s number — and never lowers it', () => {
      openDiscardPile('reveal:2');
      ensureDiscardPileCount(3);
      expect(discardPileState.count).eq(3);
      ensureDiscardPileCount(1);
      expect(discardPileState.count).eq(3);
    });

    it('the episode ends only once the pile has fully CLOSED: a lease taken during the leave carries the count on', async () => {
      openDiscardPile('scene:5');
      landOnDiscardPile();
      releaseDiscardPile('scene:5');
      openDiscardPile('hand-discard'); // re-opened before the leave finished
      noteDiscardPileClosed();
      expect(discardPileState.count, 'the same pile carries on').eq(1);
      releaseDiscardPile('hand-discard');
      const closed = whenDiscardPileClosed();
      noteDiscardPileClosed();
      await closed;
      expect(discardPileState.count).eq(0);
      expect(discardPileState.anchor).eq(undefined);
    });
  });

  describe('the TRUTH — the pile reads the server’s discards at the read and at any abort (P86, «СБРОШЕНО: 0»)', () => {
    let warns: Array<string> = [];
    let warn: typeof console.warn;
    beforeEach(() => {
      warns = [];
      warn = console.warn;
      console.warn = (...args: Array<unknown>) => {
        warns.push(args.map(String).join(' '));
      };
    });
    afterEach(() => {
      console.warn = warn;
    });

    it('a touchdown that never came (the carry’s guard fired first, an abort): the settle brings the count to the declared truth — no sentinel', () => {
      openDiscardPile('hand-discard');
      expectDiscardPileCount('hand-discard', 1);
      expect(discardPileState.expected).eq(1);
      // …no landOnDiscardPile(): the timeline never reached its contact.
      settleDiscardPile('hand-discard');
      expect(discardPileState.count).eq(1);
      releaseDiscardPile('hand-discard');
      expect(warns.filter((w) => w.includes('[discard-pile]'))).deep.eq([]);
    });

    it('the touchdowns tick it on contact; the settle then changes nothing (it never raises past the truth)', () => {
      openDiscardPile('hand-discard');
      expectDiscardPileCount('hand-discard', 2);
      landOnDiscardPile();
      landOnDiscardPile();
      settleDiscardPile('hand-discard');
      expect(discardPileState.count).eq(2);
    });

    it('the declaration counts what lay there before: a second owner’s cards stack on the first’s', () => {
      openDiscardPile('scene:7');
      expectDiscardPileCount('scene:7', 2);
      landOnDiscardPile();
      landOnDiscardPile();
      openDiscardPile('hand-discard');
      expectDiscardPileCount('hand-discard', 1);
      settleDiscardPile('hand-discard');
      expect(discardPileState.count).eq(3);
    });

    it('POSITIVE CONTROL — an owner that lets go WITHOUT its settle is NAMED by the sentinel, and healed on the spot', () => {
      openDiscardPile('hand-discard');
      expectDiscardPileCount('hand-discard', 1);
      releaseDiscardPile('hand-discard');
      expect(warns.some((w) => w.includes('[discard-count] released under its count owner=hand-discard expected=1 count=0'))).is.true;
      expect(discardPileState.count, 'truth before story').eq(1);
    });

    it('the episode’s close forgets the declarations (the next episode starts from its own truth)', () => {
      openDiscardPile('scene:9');
      expectDiscardPileCount('scene:9', 1);
      settleDiscardPile('scene:9');
      releaseDiscardPile('scene:9');
      noteDiscardPileClosed();
      expect(discardPileState.count).eq(0);
      expect(discardPileState.expected).eq(0);
      settleDiscardPile('scene:9');
      expect(discardPileState.count, 'a forgotten declaration settles nothing').eq(0);
    });
  });
});
