import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * THE COLONY STAGE'S RESULT RAIL CONCEDES IN ITS OWN ORDER, AND NEVER ITS PRICE — the static guard of the rail's ladder
 * (the screen census on the couch's 4K, 2026-12-08: under the card actions, a free trade with an owned Venus — three
 * totals, three rows of their arithmetic, a notice — left the rail's last section, «ОПЛАТА», under its edge: the
 * heading shown, its row lost; `text/cut/div.con-colfocus__rrow.con-colfocus__rrow--cost>b`).
 *
 * The rail has no scroller: it asks its stage for the room its comfortable composition needs, and a stage that stands
 * alone gives it. A HOSTED stage's box is its workspace's band — it has nothing to give. What the stage could not give
 * the rail concedes itself, by the shared measured ladder (`consoleDetailFit`):
 *
 *   · the room ASKED is always the comfortable composition's (rung 0) — a need read off a folded rail would shrink the
 *     stage under the sections it folded;
 *   · the ladder is judged only in the box the request PRODUCED — never on the box that stood before it (a stage that
 *     can grow would fold for a frame);
 *   · the order: the statement of a null first, the total's arithmetic second — and what carries the decision (the
 *     total, what follows the confirm, the price) is on no rung.
 *
 * What a browser shows is the contract's (`console-colony-venus-unity-bonus.spec.ts` asks the audit of the rail).
 */
const ROOT = path.resolve(__dirname, '..', '..');
const read = (...parts: Array<string>): string => fs.readFileSync(path.join(ROOT, ...parts), 'utf8').replace(/\r\n/g, '\n');
const sheet = read('src', 'styles', 'console.less').replace(/\/\*[\s\S]*?\*\//g, '');
const stage = read('src', 'client', 'components', 'console', 'ConsoleColonyFocusStage.vue');

/** The rail's ladder as the sheet states it: per rung (1…), the section modifiers that go at it. */
function rungsOf(text: string): Array<{from: number, goes: string}> {
  const out: Array<{from: number, goes: string}> = [];
  const rule = /&__result\[data-fit\]((?::not\(\[data-fit="\d"\]\))+) &__rsec--([a-z]+) \{ display: none; \}/g;
  for (let m = rule.exec(text); m !== null; m = rule.exec(text)) {
    out.push({from: (m[1].match(/:not/g) ?? []).length, goes: m[2]});
  }
  return out.sort((a, b) => a.from - b.from);
}

describe('the colony stage\'s result rail concedes in its own order, and never its price', () => {
  it('the premise: the rail clips and has no scroller', () => {
    const at = sheet.indexOf('\n    &__result {\n        flex: 0 0 var(--colfocus-rail-w);');
    expect(at, 'the rail\'s rule').to.be.greaterThan(0);
    expect(sheet.slice(at, sheet.indexOf('\n    }', at))).to.match(/\n\s*overflow:\s*hidden;/);
  });

  it('THE ORDER: the statement of a null goes first, the total\'s arithmetic second — nothing else is on the ladder', () => {
    expect(rungsOf(sheet)).to.deep.equal([{from: 1, goes: 'none'}, {from: 2, goes: 'parts'}]);
  });

  it('the template names the two sections the ladder may fold — and the null only while it IS a null', () => {
    expect(stage).to.match(/<div v-if="rewardPackage\.sources\.length > 0" class="con-colfocus__rsec con-colfocus__rsec--parts"/);
    expect(stage).to.match(/<div class="con-colfocus__rsec" :class="\{'con-colfocus__rsec--none': otherOwnerRows\.length === 0\}"/);
    // The price and the lead are sections of their own, on no rung.
    expect(stage).to.match(/class="con-colfocus__rsec con-colfocus__rsec--pay"/);
    expect(sheet).to.not.match(/&__result\[data-fit\][^{]*&__rsec--(?:pay|lead) \{ display: none/);
  });

  it('THE MEASURE: the room asked is rung 0\'s; a request just made is answered before the ladder is judged; the composer is the shared one', () => {
    const at = stage.indexOf('function measureFit(): void {');
    const measure = stage.slice(at, stage.indexOf('\n}\n', at));
    const asks = measure.indexOf('rail.setAttribute(\'data-fit\', \'0\');');
    const reads = measure.indexOf('need = Math.max(need, panelH - rail.clientHeight + rail.scrollHeight);');
    const restores = measure.indexOf('rail.setAttribute(\'data-fit\', rung ?? \'0\');');
    expect(asks, 'the rail is read at rung 0').to.be.greaterThan(0);
    expect(reads, '…its need read there').to.be.greaterThan(asks);
    expect(restores, '…and its rung given back').to.be.greaterThan(reads);
    const waits = measure.indexOf('fitNeedPx.value = rounded;\n      // The stage has not been given this request yet');
    const again = measure.indexOf('measureFit();\n      return;', waits);
    const ladder = measure.indexOf('resolveDetailFit(rail, rail, (level) => rail.setAttribute(\'data-fit\', String(level)));');
    expect(waits, 'a new request is published').to.be.greaterThan(restores);
    expect(again, '…and the measure comes back for it instead of judging the old box').to.be.greaterThan(waits);
    expect(ladder, 'the ladder is the shared composer, after the request has stood').to.be.greaterThan(again);
    expect(stage).to.match(/import \{resolveDetailFit\} from '@\/client\/console\/consoleDetailFit';/);
  });

  it('CONTROL — a ladder that folds the price, or folds in the other order, is told apart', () => {
    const wrong = '&__result[data-fit]:not([data-fit="0"]) &__rsec--parts { display: none; }\n' +
      '&__result[data-fit]:not([data-fit="0"]):not([data-fit="1"]) &__rsec--pay { display: none; }';
    expect(rungsOf(wrong)).to.deep.equal([{from: 1, goes: 'parts'}, {from: 2, goes: 'pay'}]);
  });
});
