/*
 * PILOT-RULE bill-meter, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`).
 *
 * On a bill the autopilots steer straight to the exact sum and pay once it is lit (`console-autopilot.spec.ts` and
 * `autopilot.ts` — «over > 0 ? LB : RB»): a bill walked OFF its sum — short of it, or pushed past it — is what the rule
 * avoids; the heat's own unit spec presses the bumpers through a ref, never a rearranged bill paid. This replay
 * walks it by the player's keys: Helion claims Terraformer (the milestone's 8 M€, heat counted as M€); in the claim's
 * payment step LB takes a heat off — the bill stands SHORT (the M€ row is all the player has) and A on it pays nothing —
 * then RB back to the sum and once more past it, LB back, and A pays: the server is paid exactly the bill.
 * The milestone-price spec's table (`ma-claim-helion`), synthetic layout.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

describe('replay · a bill walked off its sum and back, then paid (pilot rule bill-meter)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(300_000);
  afterEach(async () => {
    await disposeLiveBottle();
  });
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const has = (selector: string): boolean => doc().querySelector(selector) !== null;
  async function pressUntil(live: ConsoleBottle, key: BottleKey, done: () => boolean, tries = 8): Promise<boolean> {
    for (let i = 0; i < tries && !done(); i++) {
      await live.press(key);
      await live.advance(900);
    }
    return done();
  }
  const used = (unit: string): number => Number(doc().querySelector(`[data-ma-pay] .con-payrow[data-pay-unit="${unit}"] .con-payrow__used`)?.textContent?.trim() ?? 'NaN');
  const focusedUnit = (): string => doc().querySelector('[data-ma-pay] .con-payrow--focused')?.getAttribute('data-pay-unit') ?? '';

  it('Helion claims Terraformer: LB off the heat — short, A refused — RB past the sum and back, A — the server is paid the bill', async () => {
    const table = await bottleServer().bootFixture('ma-claim-helion');
    const live = await bootBottle(table, {layout: 'synthetic'});
    await live.advance(8_000);
    expect(await pressUntil(live, 'KeyQ', () => has('.con-ma'), 3), 'LB opens the milestones').to.equal(true);
    await live.advance(1_000);
    for (let hop = 0; hop < 8; hop++) {
      const cards = [...doc().querySelectorAll('.con-ma__card')];
      const cur = cards.findIndex((c) => c.classList.contains('con-ma__card--focused'));
      const target = cards.findIndex((c) => (c.getAttribute('data-ma-row') ?? '').startsWith('Terraformer'));
      if (cur === target || cur < 0 || target < 0) {
        break;
      }
      const [curRow, tgtRow] = [Math.floor(cur / 2), Math.floor(target / 2)];
      await live.press(curRow !== tgtRow ? (curRow < tgtRow ? 'ArrowDown' : 'ArrowUp') : (cur % 2 < target % 2 ? 'ArrowRight' : 'ArrowLeft'));
      await live.advance(400);
    }
    expect(await pressUntil(live, 'Enter', () => has('.con-mafocus'), 3), 'A opens Terraformer\'s detail').to.equal(true);
    await live.advance(1_000);
    expect(await pressUntil(live, 'Enter', () => has('[data-ma-pay]'), 3), 'A stands the payment in the detail').to.equal(true);
    await live.advance(800);
    const heat0 = used('heat');
    const mc0 = used('megacredits');
    const before = live.view()?.thisPlayer;
    expect(heat0 + mc0, `the premise: the bill is 8, heat first (heat ${heat0} · M€ ${mc0})`).to.equal(8);
    expect(heat0, 'the premise: some heat on the bill').to.be.greaterThan(0);

    // WALKS PILOT-RULE bill-meter
    expect(await pressUntil(live, 'ArrowUp', () => focusedUnit() === 'heat', 4) || await pressUntil(live, 'ArrowDown', () => focusedUnit() === 'heat', 4), 'the cursor on the heat row').to.equal(true);
    // LB takes a heat off: the bill stands SHORT of its sum (the M€ row cannot rise — it is all the player has).
    const isInput = (method: string, url: string): boolean => method === 'POST' && url.includes('player/input');
    const posts = (): number => live.wire.log.filter((r) => isInput(r.method, r.url)).length;
    await live.press('KeyQ');
    await live.advance(600);
    const short = {heat: used('heat'), mc: used('megacredits')};
    expect(short.heat + short.mc, `LB: the bill short of its sum (${JSON.stringify(short)})`).to.be.lessThan(8);
    const sent = posts();
    await live.press('Enter');
    await live.advance(1_500);
    expect({sent: posts() - sent, paying: has('[data-ma-pay]')}, `A on a short bill pays nothing (bar «${live.bar()}»)`).to.deep.equal({sent: 0, paying: true});
    // RB back to the sum, RB once more tries past it, LB back — the exact bill again.
    await live.press('KeyE');
    await live.advance(600);
    await live.press('KeyE');
    await live.advance(600);
    const pushed = {heat: used('heat'), mc: used('megacredits')};
    for (let i = 0; i < 4 && used('heat') > heat0; i++) {
      await live.press('KeyQ');
      await live.advance(600);
    }
    expect({heat: used('heat'), mc: used('megacredits')}, `RB to the sum and past it (${JSON.stringify(pushed)}), LB back: the exact bill`).to.deep.equal({heat: heat0, mc: mc0});
    const rearranged = {heat: heat0, mc: mc0};
    await live.press('Enter');
    expect(await live.until(() => (live.view()?.thisPlayer.heat ?? -1) !== before?.heat, 20_000, 100), 'A pays: the claim lands').to.equal(true);
    const after = live.view()?.thisPlayer;
    expect({heat: (before?.heat ?? 0) - (after?.heat ?? 0), mc: (before?.megacredits ?? 0) - (after?.megacredits ?? 0)}, 'the server is paid exactly the bill')
      .to.deep.equal({heat: rearranged.heat, mc: rearranged.mc});
  });
});
