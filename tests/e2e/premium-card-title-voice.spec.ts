import {test, expect, Page} from './consoleTest';
import {readSettled} from './settledRead';

/**
 * A CARD'S NAME SPEAKS IN ONE VOICE, AND NEVER LOSES A LINE — the nameplate over the WHOLE catalog, in the real font
 * (`src/client/components/premiumCard/titleFit.ts` · `nameplateFit`; the sheet's tiers `pcard__title--t1…t4`).
 *
 * The plate's engraved caps were given by a name's total length: in one stack «ГОРНЫЕ МЕХИ» stood in caps and
 * «Гражданские истребители» in small lowercase — two decks in one row (182 of the Russian names). The voice is the
 * name's now, decided by its lines: caps whenever the best break into two lines has no line over eighteen characters
 * (what a discounted three-tag plate still carries above the floor).
 * What decides the tier is pinned by name on the server runner (`tests/console/cardTitleVoice.spec.ts`); what the
 * BROWSER makes of it — on every plate, with its own cost and tags eating the width — is calibrated HERE, never
 * eyeballed: the premium playground's catalog renders every face of the scope, module by module.
 *
 *   · NO NAME LOSES A LINE — the name's content needs no more height than its two-line box (the clamp cuts in
 *     silence: a third line is a word the player never reads);
 *   · THE SHEET AND THE TIER AGREE — t1…t3 compute `uppercase`, t4 does not; the mixed tier is the exception (a
 *     handful of names) and the caps tier of long names is really in use;
 *   · CAPS STAY ABOVE THE CLAMP'S FLOOR — a caps name standing ON the floor is one the plate had no room for.
 *
 * The bill and the charter keep tiers of their own and are not read here.
 */
type NameRead = {name: string, tier: number, caps: boolean, px: number, over: number, room: number};

async function readCatalog(page: Page): Promise<Array<NameRead>> {
  return page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('.pcpg__row--catalog .pcard')).flatMap((card) => {
    if (card.classList.contains('pcard--bill') || card.classList.contains('pcard--charter')) {
      return [];
    }
    const title = card.querySelector<HTMLElement>('.pcard__title');
    const span = title === null ? null : title.querySelector<HTMLElement>('span');
    if (title === null || span === null) {
      return [];
    }
    const cs = getComputedStyle(span);
    const tier = Number((/pcard__title--t(\d)/.exec(title.className) ?? ['', '0'])[1]);
    return [{
      name: (span.textContent ?? '').trim(), tier, caps: cs.textTransform === 'uppercase',
      px: Math.round(parseFloat(cs.fontSize) * 100) / 100,
      // The name's content against the box the clamp leaves it (layout pixels of the face's own scale).
      over: span.scrollHeight - span.clientHeight,
      // The width the plate leaves the name (its content box): the cost and the tags have eaten the rest.
      room: Math.round(title.clientWidth - parseFloat(getComputedStyle(title).paddingLeft) - parseFloat(getComputedStyle(title).paddingRight)),
    }];
  }));
}

/** The clamp's floor in the sheet (`font-size: clamp(9px, …)`): a name computed there is one the plate had no room for. */
const CLAMP_FLOOR_PX = 9;

test.describe('premium card · the nameplate over the whole catalog', () => {
  test.use({viewport: {width: 1920, height: 1080}});

  test('every face of every module: no name loses a line; caps are the rule and mixed case the exception; no caps name stands on the clamp\'s floor', async ({page}) => {
    test.setTimeout(420_000);
    await page.goto('/?premiumCardsPlayground');
    const chips = page.locator('.pcpg__chip');
    await expect(chips.first(), 'the catalog offers its modules').toBeVisible({timeout: 60_000});
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const modules = (await chips.allTextContents()).map((m) => m.trim());
    expect(modules.length, 'the scope\'s modules').toBeGreaterThan(5);
    const all: Array<NameRead & {module: string}> = [];
    for (let i = 0; i < modules.length; i++) {
      await chips.nth(i).click();
      await expect(chips.nth(i), `the catalog shows ${modules[i]}`).toHaveClass(/pcpg__chip--on/);
      const read = await readSettled(page, () => readCatalog(page), {settle: false, timeoutMs: 30_000, message: `the catalog of ${modules[i]}`});
      all.push(...read.map((r) => ({...r, module: modules[i]})));
    }
    const caps = all.filter((r) => r.caps);
    const mixed = all.filter((r) => !r.caps);
    const smallest = [...caps].sort((a, b) => a.px - b.px).slice(0, 6);
    console.log(`[one voice] ${all.length} name(s) in ${modules.length} module(s) · tiers ${[1, 2, 3, 4].map((t) => `t${t}:${all.filter((r) => r.tier === t).length}`).join(' ')}` +
      ` · mixed case: ${JSON.stringify(mixed.map((r) => r.name))}` +
      ` · the smallest caps: ${smallest.map((r) => `«${r.name}» ${r.px}px in ${r.room}px`).join(' · ')}` +
      ` · caps under 11 px: ${caps.filter((r) => r.px < 11).length}`);
    expect(all.length, 'the catalog was read').toBeGreaterThan(300);

    // NO NAME LOSES A LINE.
    expect(all.filter((r) => r.over > 1).map((r) => `${r.module} · «${r.name}» needs ${r.over} px more (t${r.tier}, ${r.px}px in ${r.room}px)`),
      'no name needs a third line').toEqual([]);
    // THE SHEET AND THE TIER AGREE; mixed case is the exception, and the long names' caps tier is in use.
    expect(all.filter((r) => r.tier < 1 || r.tier > 4).map((r) => r.name), 'every name wears a tier').toEqual([]);
    expect(all.filter((r) => (r.tier <= 3) !== r.caps).map((r) => `«${r.name}» t${r.tier} caps=${r.caps}`), 't1…t3 are caps, t4 is not').toEqual([]);
    // (Twenty-one Russian names of the whole game are pinned by name on the server runner; the scope's catalog holds a part of them.)
    expect(mixed.length, `mixed case is the exception: ${JSON.stringify(mixed.map((r) => r.name))}`).toBeLessThanOrEqual(24);
    expect(all.filter((r) => r.tier === 3).length, 'the caps tier of long names is in use').toBeGreaterThan(40);
    // CAPS STAY ABOVE THE CLAMP'S FLOOR.
    expect(caps.filter((r) => r.px <= CLAMP_FLOOR_PX + 0.05).map((r) => `${r.module} · «${r.name}» ${r.px}px in ${r.room}px`),
      'no caps name stands on the clamp\'s floor').toEqual([]);
  });
});
