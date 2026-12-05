/*
 * THE SYNTHETIC LAYOUT, AND A PREMISE DECLARED (`BottleOptions.offscreen` / `onscreen` — `bottleDom.ts` § a geometric
 * premise is declared, never inherited).
 *
 * A synthetic rect is a hash of the element's PATH. A replay whose premise was «this face is off the screen» held it
 * by that hash's luck, and one element put beside the face moved the made-up rect onto the screen (2026-12-05 — the
 * start seat's own ring; `classReplays` § a reaction cut while its place still waits for the corporation's face). A
 * replay that needs an element off the screen — or on it — says so; this file pins what saying it does: the named
 * element AND what stands inside it are placed (a face is read through its children), its siblings and everything else
 * keep their rects, and a premise declared both ways is an error, never a coin.
 */
import {expect} from 'chai';
import {bootBottle, ConsoleBottle, expectGeometry} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {checkSyntheticPremise, SYNTHETIC_RECT_HEIGHT, SYNTHETIC_RECT_WIDTH, SYNTHETIC_SCATTER_HEIGHT, SYNTHETIC_SCATTER_WIDTH, syntheticHash, syntheticRect} from './bottleDom';

type PageWindow = {document: Document, innerWidth: number, innerHeight: number};
const page = (): PageWindow => (globalThis as unknown as {window: PageWindow}).window;
const at = (el: Element): string => `${el.tagName.toLowerCase()}.${(el.getAttribute('class') ?? '').split(' ')[0]}`;
/** The element's rect WITHOUT any declaration — the plain hash rect, as the model makes it. */
const plain = (el: Element): {left: number, top: number} => {
  const r = syntheticRect(el);
  return {left: r.left, top: r.top};
};
/** The element's rect as the page reads it. */
const read = (el: Element): {left: number, top: number, width: number, height: number} => {
  const r = el.getBoundingClientRect();
  return {left: r.left, top: r.top, width: r.width, height: r.height};
};
/** Displayed elements only (a hidden one reads 0×0 in every world). */
const shown = (els: Iterable<Element>): Array<Element> => [...els].filter((el) => el.getClientRects().length > 0);

describe('the bottle · a synthetic layout takes a declared premise — `offscreen`, `onscreen`', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let bottle: ConsoleBottle | undefined;
  afterEach(async () => {
    await bottle?.dispose();
    bottle = undefined;
  });

  /** The command bar stands (the subject of every row: a named element with children and siblings). */
  async function barStands(premise: {offscreen?: ReadonlyArray<string>, onscreen?: ReadonlyArray<string>}): Promise<{live: ConsoleBottle, named: Element}> {
    const table = await bottleServer().bootFixture('first-action-poseidon-opening');
    bottle = await bootBottle(table, {layout: 'synthetic', ...premise});
    const live = bottle;
    await live.until(() => /Take first action/.test(live.bar()), 10_000, 100);
    const named = page().document.querySelector('.con-cmdbar');
    expect(named, 'the subject stands: the command bar').to.not.equal(null);
    return {live, named: named!};
  }

  /** EVERYTHING outside the declared subtree keeps the rect it has without a declaration — the bar's siblings first. */
  function othersKeepTheirRects(named: Element): void {
    const siblings = shown([...named.parentElement!.children].filter((el) => el !== named));
    const changed = (el: Element): boolean => {
      const now = read(el);
      const was = plain(el);
      return now.left !== was.left || now.top !== was.top;
    };
    expect(siblings.filter(changed).map(at), 'the bar\'s SIBLINGS keep their rects').to.deep.equal([]);
    const others = shown(page().document.querySelectorAll('.con-root *')).filter((el) => el.closest('.con-cmdbar') === null).slice(0, 400);
    expect(others.length, 'the page stands (elements to compare)').to.be.greaterThan(50);
    expect(others.filter(changed).map(at), 'no element outside the declared subtree moved').to.deep.equal([]);
    expect(others.some((el) => read(el).left < SYNTHETIC_SCATTER_WIDTH - SYNTHETIC_RECT_WIDTH && read(el).width === SYNTHETIC_RECT_WIDTH),
      'the others stand inside the scatter').to.equal(true);
  }

  it('`offscreen`: the named element stands a whole scatter to the right — in a rect and in the list of rects — and so does every element inside it; its siblings and everything else keep their rects', async () => {
    const {live, named} = await barStands({offscreen: ['.con-cmdbar']});
    const rect = read(named);
    // OFF the screen: past the edge of the whole scatter (and so of any viewport inside it) — the same size.
    expect(rect.left, 'left of the named element').to.be.at.least(SYNTHETIC_SCATTER_WIDTH);
    expect(rect.left, '…and of the page\'s own viewport').to.be.greaterThan(page().innerWidth);
    expect([rect.width, rect.height]).to.deep.equal([SYNTHETIC_RECT_WIDTH, SYNTHETIC_RECT_HEIGHT]);
    // It is its OWN hash rect, moved — nothing else about it changed.
    const own = plain(named);
    expect([rect.left - SYNTHETIC_SCATTER_WIDTH, rect.top]).to.deep.equal([own.left, own.top]);
    // Every reader of geometry sees the same model: the list of rects too.
    expect(named.getClientRects()[0].left, 'the list of rects').to.equal(rect.left);
    // …and the premise reads as an assertion where a replay needs it.
    expect(expectGeometry(live, '.con-cmdbar', 'off', 'the bar is off the screen'), 'the elements the assertion read').to.be.at.least(1);
    // A CHILD FOLLOWS: what stands inside the named element is off the screen too — each its own hash rect, moved.
    const inside = shown(named.querySelectorAll('*'));
    expect(inside.length, 'the bar has children (its commands, their glyphs)').to.be.greaterThan(0);
    expect(inside.filter((el) => read(el).left !== plain(el).left + SYNTHETIC_SCATTER_WIDTH || read(el).top !== plain(el).top).map(at),
      'every element inside the bar stands a whole scatter to the right, the same row').to.deep.equal([]);
    expect(expectGeometry(live, '.con-cmdbar *', 'off', 'the bar\'s children are off the screen'), 'every displayed element inside a bar')
      .to.equal(shown(page().document.querySelectorAll('.con-cmdbar *')).length);
    othersKeepTheirRects(named);
  });

  it('`onscreen`: the named element\'s own hash rect is folded INSIDE the viewport — and every element inside it; its siblings and everything else keep their rects', async () => {
    const {live, named} = await barStands({onscreen: ['.con-cmdbar']});
    const {innerWidth, innerHeight} = page();
    /** The model of a declared-visible rect: the element's own hash, folded into the viewport. */
    const folded = (el: Element): {left: number, top: number} => {
      const h = syntheticHash(el);
      return {left: h % (innerWidth - SYNTHETIC_RECT_WIDTH), top: (h >>> 11) % (innerHeight - SYNTHETIC_RECT_HEIGHT)};
    };
    const rect = read(named);
    // ON the screen: the whole box inside the page's viewport — the same size.
    expect({left: rect.left >= 0, top: rect.top >= 0, right: rect.left + rect.width <= innerWidth, bottom: rect.top + rect.height <= innerHeight},
      `the named element stands inside the viewport ${innerWidth} × ${innerHeight} (${JSON.stringify(rect)})`).to.deep.equal({left: true, top: true, right: true, bottom: true});
    expect([rect.width, rect.height]).to.deep.equal([SYNTHETIC_RECT_WIDTH, SYNTHETIC_RECT_HEIGHT]);
    // ITS OWN RECT, MOVED: the very hash its plain rect is made of (scattered over 1920 × 1080), folded into the viewport.
    const h = syntheticHash(named);
    expect(plain(named), 'the plain rect is that hash, scattered').to.deep.equal({left: h % (SYNTHETIC_SCATTER_WIDTH - SYNTHETIC_RECT_WIDTH), top: (h >>> 11) % (SYNTHETIC_SCATTER_HEIGHT - SYNTHETIC_RECT_HEIGHT)});
    expect({left: rect.left, top: rect.top}, 'the declared rect is the same hash, folded into the viewport').to.deep.equal(folded(named));
    expect(named.getClientRects()[0].left, 'the list of rects').to.equal(rect.left);
    expect(expectGeometry(live, '.con-cmdbar', 'on', 'the bar is on the screen'), 'the elements the assertion read').to.be.at.least(1);
    // A CHILD FOLLOWS: every element inside the named one is folded into the viewport too, each by its own hash.
    const inside = shown(named.querySelectorAll('*'));
    expect(inside.length, 'the bar has children (its commands, their glyphs)').to.be.greaterThan(0);
    // (How many of them the hash alone had put OFF the screen — the coin the declaration takes away; said, never judged.)
    const byHashOff = [named, ...inside].filter((el) => plain(el).left + SYNTHETIC_RECT_WIDTH / 2 > innerWidth ||
      plain(el).top + SYNTHETIC_RECT_HEIGHT / 2 > innerHeight).length;
    expect(inside.filter((el) => read(el).left !== folded(el).left || read(el).top !== folded(el).top).map(at),
      `every element inside the bar is its own hash, folded into the viewport (${byHashOff} of ${inside.length + 1} stood off the screen by the hash alone)`)
      .to.deep.equal([]);
    expect(expectGeometry(live, '.con-cmdbar *', 'on', 'the bar\'s children are on the screen'), 'every displayed element inside a bar')
      .to.equal(shown(page().document.querySelectorAll('.con-cmdbar *')).length);
    othersKeepTheirRects(named);
  });

  it('the same element is never declared both ways: a selector in both lists is refused at boot, an element under both throws at its read and the page says so at its end', async () => {
    // (A premise with no layout to hold it is refused the same way — before anything of the page is taken.)
    expect(() => checkSyntheticPremise('none', {offscreen: ['.con-cmdbar']}), 'a premise on a page with no layout').to.throw(/needs the synthetic layout/);
    expect(() => checkSyntheticPremise('synthetic', {offscreen: ['.con-cmdbar'], onscreen: []})).to.not.throw();
    const table = await bottleServer().bootFixture('first-action-poseidon-opening');
    const refused = await bootBottle(table, {layout: 'synthetic', offscreen: ['.con-cmdbar'], onscreen: ['.con-cmdbar']})
      .then(async (stood) => {
        await stood.dispose();
        return 'booted';
      }, (error: unknown) => (error instanceof Error ? error.message : String(error)));
    expect(refused, 'the bottle refuses the boot').to.match(/declared both ways/);
    // …and nothing of a page was taken: the next boot stands. Two DIFFERENT selectors that meet on one element — an
    // off-screen holder with an on-screen part inside — are a contradiction only an element can show.
    bottle = await bootBottle(table, {layout: 'synthetic', offscreen: ['.premise-holder'], onscreen: ['.premise-part']});
    const holder = page().document.createElement('div');
    holder.className = 'premise-holder';
    const part = page().document.createElement('span');
    part.className = 'premise-part';
    holder.append(part);
    page().document.body.append(holder);
    expect(read(holder).left, 'the holder alone is plainly off the screen').to.be.at.least(SYNTHETIC_SCATTER_WIDTH);
    expect(() => part.getBoundingClientRect(), 'the part inside it is under both declarations').to.throw(/declared both ways/);
    // (A reader may swallow the throw — the page remembers it, and its end says it.)
    const live = bottle;
    bottle = undefined;
    const ended = await live.dispose().then(() => 'disposed quietly', (error: unknown) => (error instanceof Error ? error.message : String(error)));
    expect(ended, 'the bottle\'s end names the contradiction').to.match(/declared both ways/);
  });
});
