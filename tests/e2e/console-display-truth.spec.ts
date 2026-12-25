import {expect, PLANTS_A_FIGURE, test} from './consoleTest';
import {bootFixture, settle} from './consoleStart';
import {armDisplayTruth} from './displayTruth';

/**
 * DISPLAY TRUTH SEES THE LIVE PRODUCT (`displayTruth.ts`) — the proof the pure reader's spec cannot give. A witness that
 * hears no answer of the server, or whose selectors match nothing, files no lies: on its first shard of the census it
 * heard ONE view over 169 tests (the product asks by a relative path) and every map it drew was a clean one.
 *
 * So, on a real board: the page's own request IS heard · every instrument is READ with both words in hand · a board at
 * rest tells no lie · and a figure put wrong by hand is named, with both figures.
 */
const INSTRUMENTS = [
  ...['megacredits', 'steel', 'titanium', 'plants', 'energy', 'heat'].flatMap((unit) => [`rail/${unit}`, `rail/${unit}-production`]),
  'rail/tr', 'rail/vp', 'strip/temperature', 'strip/oxygen', 'strip/oceans', 'strip/deck', 'strip/generation', 'dock/hand',
];

test.describe('console: the display-truth witness hears and reads the live product', () => {
  test.use({viewport: {width: 3840, height: 2160}});

  test('every instrument of the board is read against the server\'s last view, and a wrong figure is named', async ({page, request}) => {
    test.setTimeout(240_000);
    const truth = await armDisplayTruth(page, {standMs: 1000});
    await bootFixture(page, request, 'bot-shipyard', {query: '&consoleProfile=tv'});
    await settle(page);

    await expect.poll(() => truth.views(), {message: 'the page\'s own request for its view is heard'}).toBeGreaterThan(0);
    await expect.poll(async () => {
      const read = await truth.read();
      return INSTRUMENTS.filter((name) => (read[name] ?? 0) === 0);
    }, {message: 'the instruments the witness is blind to', timeout: 20_000}).toEqual([]);
    expect(Object.keys(await truth.read()).some((name) => name.startsWith('tags/')), 'the tag cells are read').toBe(true);

    // THE PLANTED LIE: the plants' own digits say another figure than the server's — and nothing redraws them.
    test.info().annotations.push({type: PLANTS_A_FIGURE, description: 'rail/plants'});
    const digits = page.locator('.con-res__row--plants .con-res__digits');
    const said = await digits.evaluate((el) => {
      const node = Array.from(el.childNodes).find((n) => n.nodeType === 3 && /\d/.test(n.nodeValue ?? ''));
      const was = Number(node?.nodeValue?.trim());
      if (node !== undefined) {
        node.nodeValue = `${was + 7}`;
      }
      return {was, shown: was + 7};
    });
    let lies: Awaited<ReturnType<typeof truth.told>> = [];
    await expect.poll(async () => {
      lies = await truth.told();
      return lies.map((lie) => lie.instrument);
    }, {message: 'the one wrong figure is named — and no other instrument of a board at rest', timeout: 20_000}).toEqual(['rail/plants']);
    expect([lies[0].shown, lies[0].applied]).toEqual([`${said.shown}`, `${said.was}`]);
  });
});
