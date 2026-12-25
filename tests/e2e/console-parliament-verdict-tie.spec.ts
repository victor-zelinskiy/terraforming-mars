import {test, expect} from './consoleTest';
import {bootFixture, settle} from './consoleStart';
import {enterSittingByPass, turnTo} from './parliamentDrive';
import {armWitness} from './witness';

/**
 * THE VERDICT OF A TIE IS READ WHOLE. The strip of the sitting says the resolution, its delegates, whose vote it was, the step it earns — and,
 * in a tie, the rule that broke it: five members and a sentence in one line. Words that yield their width never overflow, so the strip's
 * ladder was never asked, and a whole game's census read «ВЕРД… · Спонсируемые прое… · Ничья: решает более ран…» (2026-12-25).
 * The verdict is a beat: what it said is RECORDED from before the pass.
 */
type Verdict = {fit: string, cut: Array<string>, said: string} | null;

test.describe('the verdict of a tied vote', () => {
  test.use({viewport: {width: 1920, height: 1080}});

  test('every word of the line stands: the resolution, the winner\'s name and the rule that broke the tie', async ({page, request}) => {
    test.setTimeout(300_000);
    const blue = await bootFixture(page, request, 'parliament-tie-verdict', {query: '&consoleProfile=tv'});
    await settle(page);
    const strip = await armWitness<Verdict>(page, 'verdict-strip', () => {
      const line = document.querySelector<HTMLElement>('[data-parl-band-kicker="Verdict"] [data-parl-band-line]');
      if (line === null) {
        return null;
      }
      const words = Array.from(line.querySelectorAll<HTMLElement>('.con-band__kicker, .con-band__text')).filter((word) => word.clientWidth > 0);
      return {
        fit: line.getAttribute('data-band-fit') ?? '',
        cut: words.filter((word) => word.scrollWidth > word.clientWidth + 1).map((word) => word.innerText),
        said: words.map((word) => word.innerText).join(' · '),
      };
    }, {settled: true});
    await enterSittingByPass(page, request, blue);
    expect(await turnTo(page, 'enact'), 'the sitting goes on to the enactment').toBe(true);
    const verdicts = (await strip.stop()).map((sample) => sample.v).filter((v): v is NonNullable<Verdict> => v !== null);
    expect(verdicts.length, 'the verdict was said').toBeGreaterThan(0);
    // (The last word of the beat: the line is measured once it stands.)
    const last = verdicts[verdicts.length - 1];
    expect(last.said, 'the rule that broke the tie').toMatch(/Ничья: решает более ранний делегат/i);
    expect(last.said, 'whose vote it was').toContain('player2');
    expect(last.cut, `no word ends in «…» (rung ${last.fit}): ${last.said}`).toEqual([]);
  });
});
