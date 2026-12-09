import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A VERDICT NEVER LEAVES ITS CARD'S COLUMN (the start's deployment queue).
 *
 * The verdict under a queue card («Можно разыграть») is a root-rem word hung under its card, out of flow. A card of a
 * low queue is narrower than that word, and two neighbours' lines stood over each other — «Можно разыграМожно
 * разыграть» (the Deck's tight queue and the 720p frame, 2026-12-08). No detector saw it: the layout audit names no
 * word laid over a word.
 *
 * What a browser shows is the witness's — `tests/e2e/console-start-queue-scene.spec.ts`, law (и): no two reading lines
 * of a queue stand over each other. This guard holds the CONSTRUCTION that makes it so, in the sheet — of the line under
 * every queue card (`&__qcard > &__qread`):
 *   · its box is bound by its card's width plus LESS than the row's gap (two neighbours keep the rest between them);
 *   · its type follows the card's width through the queue's own zoom, with the same allowance as the bound, and its
 *     ceiling is the line's comfortable type — a card wide enough changes nothing;
 *   · its word may shrink inside that box and end in an ellipsis;
 * and, in the component, that the line IS a verdict alone: a choice's branches («Выбор: …») stood in it once, twice the
 * card's width, over the neighbour's verdict (the census, 4K, 2026-12-09) — they speak on the status rail now, beside the
 * focused card's name.
 */
const SHEET = path.resolve(__dirname, '..', '..', 'src', 'styles', 'console.less');
const SCENE = path.resolve(__dirname, '..', '..', 'src', 'client', 'components', 'console', 'ConsoleStartScene.vue');
const LINE = '&__qcard > &__qread';

type Reading = {
  rowGapRem?: number, baseFontRem?: number, overRem?: number,
  type?: {floorRem: number, allowanceRem: number, divisor: number, ceilingRem: number, byQueueZoom: boolean},
  ellipsis: boolean,
};

/** The body of the FIRST rule whose head is exactly `head`, comments apart. */
function ruleBody(sheet: string, head: string): string | undefined {
  const at = sheet.indexOf(`\n    ${head} {`);
  if (at < 0) {
    return undefined;
  }
  const open = sheet.indexOf('{', at + head.length);
  let depth = 1;
  let i = open + 1;
  for (; i < sheet.length && depth > 0; i++) {
    depth += sheet[i] === '{' ? 1 : sheet[i] === '}' ? -1 : 0;
  }
  return sheet.slice(open + 1, i - 1);
}

const remOf = (body: string | undefined, property: string): number | undefined => {
  const hit = body === undefined ? null : new RegExp(`(?:^|[;{\\s])${property}:\\s*(\\.?\\d[\\d.]*)rem\\s*;`).exec(body);
  return hit === null ? undefined : Number(hit[1]);
};

function read(source: string): Reading {
  const sheet = source.replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');
  const line = ruleBody(sheet, LINE);
  const word = ruleBody(sheet, `${LINE} > &__qread-verdict`);
  const over = line === undefined ? null : /max-width:\s*calc\(100% \+ (\.?\d[\d.]*)rem\)\s*;/.exec(line);
  const type = line === undefined ? null :
    /font-size:\s*clamp\((\.?\d[\d.]*)rem,\s*calc\(\(320px \* (var\(--con-start-qzoom,[^;]*?\)\)\)) \+ (\.?\d[\d.]*)rem\) \/ (\d[\d.]*)\),\s*(\.?\d[\d.]*)rem\)\s*;/.exec(line);
  return {
    rowGapRem: remOf(ruleBody(sheet, '&__queue-row'), 'gap'),
    baseFontRem: remOf(ruleBody(sheet, '&__qread'), 'font-size'),
    overRem: over === null ? undefined : Number(over[1]),
    type: type === null ? undefined : {
      floorRem: Number(type[1]), allowanceRem: Number(type[3]), divisor: Number(type[4]), ceilingRem: Number(type[5]),
      byQueueZoom: type[2].startsWith('var(--con-start-qzoom,'),
    },
    ellipsis: word !== undefined && /min-width:\s*0\s*;/.test(word) && /overflow:\s*hidden\s*;/.test(word) && /text-overflow:\s*ellipsis\s*;/.test(word),
  };
}

/** What is wrong with a reading, by name — nothing when the construction stands. */
function wrong(r: Reading): Array<string> {
  const out: Array<string> = [];
  if (r.rowGapRem === undefined || r.baseFontRem === undefined) {
    out.push('the queue row\'s gap or the line\'s own type is not read');
    return out;
  }
  if (r.overRem === undefined) {
    out.push('the verdict line has no bound (`max-width: calc(100% + …rem)`)');
  } else if (!(r.overRem < r.rowGapRem)) {
    out.push(`the verdict line may run ${r.overRem}rem past its card — the row's whole gap is ${r.rowGapRem}rem: two neighbours meet`);
  }
  if (r.type === undefined) {
    out.push('the verdict line\'s type does not follow its card (`font-size: clamp(…, calc((320px * var(--con-start-qzoom, …) + …rem) / …), …)`)');
  } else {
    if (r.type.ceilingRem !== r.baseFontRem) {
      out.push(`the type's ceiling (${r.type.ceilingRem}rem) is not the line's comfortable type (${r.baseFontRem}rem) — a comfortable queue would change`);
    }
    if (!(r.type.floorRem < r.type.ceilingRem)) {
      out.push('the type has no room to follow (its floor is not under its ceiling)');
    }
    if (r.overRem !== undefined && r.type.allowanceRem !== r.overRem) {
      out.push(`the type is fitted to another box (${r.type.allowanceRem}rem past the card) than the bound's (${r.overRem}rem)`);
    }
  }
  if (!r.ellipsis) {
    out.push('the verdict cannot shrink to an ellipsis (min-width: 0 · overflow: hidden · text-overflow: ellipsis)');
  }
  return out;
}

/** What the reading line under a queue card holds, and whether the choice's branches stand on the status rail. */
function lineParts(scene: string): {underCard: Array<string>, choiceOnRail: boolean} {
  const at = scene.indexOf('class="con-start__qread"');
  const open = at < 0 ? -1 : scene.lastIndexOf('<div', at);
  const close = at < 0 ? -1 : scene.indexOf('</div>', at);
  const line = open < 0 || close < 0 ? '' : scene.slice(open, close);
  const underCard = [...line.matchAll(/class="(con-start__qread-[a-z-]+)"/g)].map((m) => m[1]);
  const rail = scene.indexOf('class="con-start__status-inner"');
  const railEnd = rail < 0 ? -1 : scene.indexOf('</div>', rail);
  const railBody = rail < 0 || railEnd < 0 ? '' : scene.slice(rail, railEnd);
  return {underCard, choiceOnRail: /class="con-start__status-choice"[^>]*data-qcard-variants/.test(railBody)};
}

describe('the start queue\'s verdict line', () => {
  const source = fs.readFileSync(SHEET, 'utf8').replace(/\r\n/g, '\n');

  it('never leaves its card\'s column: bound under the row\'s gap, a type that follows the card, an ellipsis in its own box', () => {
    const reading = read(source);
    expect(wrong(reading), JSON.stringify(reading)).to.deep.equal([]);
  });

  it('CONTROL — the judge names a sheet without the bound, with a bound as wide as the gap, without the fitted type, with another ceiling, without the ellipsis', () => {
    const cut = (from: string, to: string): string => {
      expect(source.includes(from), `the sheet still writes «${from}»`).to.equal(true);
      return source.replace(from, to);
    };
    const said = (sheet: string): string => wrong(read(sheet)).join(' | ');
    expect(said(cut('        max-width: calc(100% + .6rem);\n        font-size: clamp(', '        font-size: clamp('))).to.contain('has no bound');
    expect(said(cut('max-width: calc(100% + .6rem);\n        font-size: clamp(', 'max-width: calc(100% + .9rem);\n        font-size: clamp('))).to.contain('two neighbours meet');
    expect(said(cut('+ .6rem) / 8.8), .82rem);', '+ .6rem) / 8.8), .9rem);'))).to.contain('is not the line\'s comfortable type');
    expect(said(cut('+ .6rem) / 8.8), .82rem);', '+ 1.2rem) / 8.8), .82rem);'))).to.contain('fitted to another box');
    expect(said(source.replace(/ {8}font-size: clamp\(\.66rem,[^\n]*\n/, ''))).to.contain('does not follow its card');
    expect(said(cut('        min-width: 0;\n        overflow: hidden;\n        text-overflow: ellipsis;\n    }\n    &__buy-meta {', '        min-width: 0;\n    }\n    &__buy-meta {')))
      .to.contain('cannot shrink to an ellipsis');
  });

  it('is a verdict alone — the branches of a choice stand on the status rail, beside the focused card\'s name', () => {
    const scene = fs.readFileSync(SCENE, 'utf8').replace(/\r\n/g, '\n');
    expect(lineParts(scene)).to.deep.equal({underCard: ['con-start__qread-verdict'], choiceOnRail: true});
    // CONTROL — the judge names a second part under the card, and a rail without the branches.
    const verdictEnd = '{{ queueReadingText(entry.reading) }}</span>';
    expect(scene.includes(verdictEnd), 'the verdict part is still written').to.equal(true);
    const back = scene.replace(verdictEnd, `${verdictEnd}\n<span class="con-start__qread-variants" data-qcard-variants>x</span>`);
    expect(lineParts(back).underCard).to.deep.equal(['con-start__qread-verdict', 'con-start__qread-variants']);
    expect(lineParts(scene.replace('class="con-start__status-choice" data-qcard-variants', 'class="con-start__status-choice"')).choiceOnRail).to.equal(false);
  });
});
