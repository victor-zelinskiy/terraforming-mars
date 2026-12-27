import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * THE PARLIAMENT BAND'S LINE CONCEDES BY MEASURE, ON ANY FRAME — the static guard of the line's ladder (the screen
 * census on a 1920×1080 desk, 2026-12-08: a budget's reward line — «−10 → 1 + 2 + 2 + 2 → +7 = −3», then two «каждому
 * игроку» readings, 920 px of members in a 744 px row — stood with its readings over each other and its kicker at
 * «ВА…»; `text/cut/span.con-iyield__who` to `span.con-band__chips`).
 *
 * The handheld gave up the plate's inputs and a reaction's party name by a PROFILE rule; every other frame had no rung
 * at all, and the readings were allowed to shrink under their own content — so they overlapped instead of overflowing,
 * and nothing could even measure it. Three things make the ladder:
 *
 *   · a reading's groups are RIGID in the band — what does not fit runs past the row, where it is measured;
 *   · the band reads every line of its strip after each change of the line and of its own box, and gives the line the
 *     gentlest rung at which its members stand inside the row (`resolveLineFit`, the shared composer);
 *   · the rungs are the sheet's, on the line itself: 1 — a plate's inputs, 2 — a reaction's party name, 3 — what
 *     a wait means for the viewer, 4 — the caption of a seat, 5 — a party chip's name (its emblem stays), 6 — a seat chip's name (its figure stays),
 *     7 — the kicker beside a word of state (the crumb over the line says it). The levy, the result, who receives,
 *     every number and every COUNT are on no rung (the rally's recount on the handheld's 720 stood 240 px past the
 *     band, cut by the row — #371 · #388).
 *
 * What a browser shows is the contract's (`console-parliament-greens.spec.ts`: a witness over every line of the vote
 * and the sitting — no member past the row, no reading wider than its box).
 */
const ROOT = path.resolve(__dirname, '..', '..');
const read = (...parts: Array<string>): string => fs.readFileSync(path.join(ROOT, ...parts), 'utf8').replace(/\r\n/g, '\n');
const sheet = read('src', 'styles', 'console_parliament.less').replace(/\/\*[\s\S]*?\*\//g, '');
const band = read('src', 'client', 'components', 'console', 'parliament', 'ConsoleParliamentBand.vue');
const fit = read('src', 'client', 'console', 'consoleDetailFit.ts');

/** The line's ladder as the sheet states it: per rung, what goes at it. */
function rungsOf(text: string): Array<{from: number, goes: string}> {
  const out: Array<{from: number, goes: string}> = [];
  const rule = /&__line\[data-band-fit\]((?::not\(\[data-band-fit="\d"\]\))+) &__(?:yield|reaction) (\.[a-z_-]+(?: \+ \.[a-z_-]+)?)[,\s]*(?=[^{]*\{ display: none; \})/g;
  for (let m = rule.exec(text); m !== null; m = rule.exec(text)) {
    out.push({from: (m[1].match(/:not/g) ?? []).length, goes: m[2]});
  }
  return out;
}

describe('the Parliament band\'s line concedes by measure, on any frame', () => {
  it('a reading\'s groups are rigid in the band — an overflow runs past the row, where it is measured', () => {
    expect(sheet).to.match(/\n\s{4}&__yield \.con-iyield__group \{ flex-shrink: 0; \}/);
    const at = sheet.indexOf('\n    &__chips {', sheet.indexOf('\n.con-band {'));
    expect(sheet.slice(at, sheet.indexOf('\n    }', at)), 'the row clips').to.match(/overflow: hidden;/);
  });

  it('THE ORDER: a plate\'s inputs (with their arrow) first, a reaction\'s party name second — nothing else', () => {
    expect(rungsOf(sheet)).to.deep.equal([
      {from: 1, goes: '.con-iyield__in'},
      {from: 1, goes: '.con-iyield__in + .con-iyield__arrow'},
      {from: 2, goes: '.con-preact__party'},
    ]);
  });

  it('RUNGS 3 TO 7: what the bar says already, then the caption of a seat, go before any name; a party chip keeps its emblem, then a seat chip its figure; the kicker goes last, whole, and only beside a word of state — and no count, no number is on any rung', () => {
    expect(sheet).to.contain('&__line:is([data-band-fit="3"], [data-band-fit="4"], [data-band-fit="5"], [data-band-fit="6"], [data-band-fit="7"]) [data-sit-asking-viewer] { display: none; }');
    expect(sheet).to.contain('&__line:is([data-band-fit="4"], [data-band-fit="5"], [data-band-fit="6"], [data-band-fit="7"]) [data-parl-band-caption="player"] { display: none; }');
    // (…the word of a wait beside the seat it waits for: «ОЖИДАН… playe… · ВЫБОР КА…» on 4K, three cuts for a word the other two say.)
    expect(sheet).to.contain('&__line:is([data-band-fit="4"], [data-band-fit="5"], [data-band-fit="6"], [data-band-fit="7"]) [data-sit-asking-word] { display: none; }');
    expect(band).to.contain('class="con-band__text con-band__text--dim" data-sit-asking-word>{{ $t(\'Waiting for the other seats\') }}');
    expect(sheet).to.contain('&__line:is([data-band-fit="5"], [data-band-fit="6"], [data-band-fit="7"]) [data-parl-band-chip="party"] .con-band__text { display: none; }');
    expect(sheet).to.contain('&__line:is([data-band-fit="6"], [data-band-fit="7"]) [data-parl-band-chip="player"] .con-band__text { display: none; }');
    expect(sheet).to.contain('&__line[data-band-fit="7"] &__kicker:has(+ .con-band__state) { display: none; }');
    expect(sheet, 'a track at its end takes its short word with the first rung').to.match(/&__line\[data-band-fit\]:not\(\[data-band-fit="0"\]\) &__text\[data-text-short\] \{/);
    expect(band).to.contain(`:data-text-short="$t('Max.')">{{ $t('track at its maximum') }}`);
    expect(band, 'a walk of five steps: the word, not the phrase').to.contain(`:data-text-short="$t('Step')">{{ $t('Agenda step') }}`);
    const hides = sheet.match(/&__line[^{\n]*\{ display: none; \}/g) ?? [];
    expect(hides.filter((r) => /con-band__num|data-parl-band-chip="count"|con-parl__tick|con-iyield__result/.test(r)), 'a count stands on every rung').to.deep.equal([]);
  });

  it('EVERY GROUP OF A READING IS ONE LINE OF ITS OWN SIZE (`line-height: 1`): at the page\'s leading the levy stood taller than the strip', () => {
    const plate = read('src', 'styles', 'console_influence_yield.less').replace(/\/\*[\s\S]*?\*\//g, '');
    const bodyOf = (name: string): string => {
      const at = plate.indexOf(`\n    ${name} {`);
      expect(at, `${name} is declared`).to.be.greaterThan(-1);
      return plate.slice(at, plate.indexOf('\n    }', at));
    };
    for (const group of ['&__in, &__out', '&__levy', '&__net']) {
      const own = `${bodyOf(group)}${group.startsWith('&__in,') ? '}' : ''}`;
      expect(own, group).to.match(/line-height: 1;/);
    }
  });

  it('the band reads every line of its strip, after each change of the line and of its box', () => {
    expect(band).to.match(/const BAND_FIT_MAX = 7;/);
    expect(band).to.match(/for \(const lineEl of Array\.from\(band\.querySelectorAll<HTMLElement>\('\[data-parl-band-line\]'\)\)\) \{/);
    expect(band).to.match(/resolveLineFit\(row, \(level\) => lineEl\.setAttribute\('data-band-fit', String\(level\)\), BAND_FIT_MAX,\s*\(\) => words\.reduce\(/);
    expect(band).to.match(/watch\(line, fitLines, \{flush: 'post'\}\);/);
    expect(band).to.match(/onMounted\(fitLines\);/);
    expect(band).to.match(/useResizeObserver\(bandEl, fitLines\);/);
    // (A watcher evaluates its source when it is created: it stands under every `const` the line reads.)
    expect(band.indexOf('watch(line, fitLines'), 'the watcher stands at the end of the script').to.be.greaterThan(band.indexOf('function skipUnitClass('));
  });

  it('the composer judges a rail on WIDTH, from rung 0 every time', () => {
    const at = fit.indexOf('export function resolveLineFit(');
    const body = fit.slice(at, fit.indexOf('\n}\n', at));
    expect(body).to.match(/let level = 0;\s*for \(; level <= max && least > 0; level\+\+\) \{\s*apply\(level\);\s*if \(row\.scrollWidth <= row\.clientWidth \+ TOLERANCE\)/);
  });

  it('CONTROL — a ladder that gives up the result, or in the other order, is told apart', () => {
    const wrong = '&__line[data-band-fit]:not([data-band-fit="0"]) &__reaction .con-preact__party { display: none; }\n' +
      '&__line[data-band-fit]:not([data-band-fit="0"]):not([data-band-fit="1"]) &__yield .con-iyield__result { display: none; }';
    expect(rungsOf(wrong)).to.deep.equal([{from: 1, goes: '.con-preact__party'}, {from: 2, goes: '.con-iyield__result'}]);
  });
});
