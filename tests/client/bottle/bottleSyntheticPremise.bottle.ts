/*
 * THE SYNTHETIC LAYOUT, AND A PREMISE DECLARED (`BottleOptions.offscreen` — `bottleDom.ts` § a geometric premise is
 * declared, never inherited).
 *
 * A synthetic rect is a hash of the element's PATH. A replay whose premise was «this face is off the screen» held it
 * by that hash's luck, and one element put beside the face moved the made-up rect onto the screen (2026-12-05 — the
 * start seat's own ring; `classReplays` § a reaction cut while its place still waits for the corporation's face). A
 * replay that needs an element off the screen says so; this file pins what saying it does — and what it leaves alone.
 */
import {expect} from 'chai';
import {bootBottle, ConsoleBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {SYNTHETIC_SCATTER_WIDTH, syntheticRect} from './bottleDom';

describe('the bottle · a synthetic layout takes a declared premise — `offscreen`', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let bottle: ConsoleBottle | undefined;
  afterEach(async () => {
    await bottle?.dispose();
    bottle = undefined;
  });

  it('an element named off-screen stands a whole scatter to the right — in a rect and in the list of rects; every other element keeps the rect it has without the option', async () => {
    const table = await bottleServer().bootFixture('first-action-poseidon-opening');
    bottle = await bootBottle(table, {layout: 'synthetic', offscreen: ['.con-cmdbar']});
    const live = bottle;
    await live.until(() => /Take first action/.test(live.bar()), 10_000, 100);
    const page = (globalThis as unknown as {window: {document: Document, innerWidth: number}}).window;
    const named = page.document.querySelector('.con-cmdbar');
    expect(named, 'the subject stands: the command bar').to.not.equal(null);
    const rect = named!.getBoundingClientRect();
    // OFF the screen: past the edge of the whole scatter (and so of any viewport inside it) — the same size.
    expect(rect.left, 'left of the named element').to.be.at.least(SYNTHETIC_SCATTER_WIDTH);
    expect(rect.left, '…and of the page\'s own viewport').to.be.greaterThan(page.innerWidth);
    expect([rect.width, rect.height]).to.deep.equal([120, 60]);
    // It is its OWN hash rect, moved — nothing else about it changed.
    const own = syntheticRect(named!);
    expect([rect.left - SYNTHETIC_SCATTER_WIDTH, rect.top]).to.deep.equal([own.left, own.top]);
    // Every reader of geometry sees the same model: the list of rects too.
    expect(named!.getClientRects()[0].left, 'the list of rects').to.equal(rect.left);
    // EVERYTHING ELSE keeps the rect it has without the option — the bar's own children and its neighbours among them.
    const others = [...page.document.querySelectorAll('.con-root *')].filter((el) => !el.matches('.con-cmdbar')).slice(0, 400);
    expect(others.length, 'the page stands (elements to compare)').to.be.greaterThan(50);
    const moved = others.filter((el) => {
      const now = el.getBoundingClientRect();
      const plain = syntheticRect(el);
      return now.width > 0 && (now.left !== plain.left || now.top !== plain.top);
    });
    expect(moved.map((el) => el.className), 'no other element\'s rect moved').to.deep.equal([]);
    expect(others.some((el) => el.getBoundingClientRect().left < SYNTHETIC_SCATTER_WIDTH - 120 && el.getBoundingClientRect().width === 120),
      'the others stand inside the scatter').to.equal(true);
  });
});
