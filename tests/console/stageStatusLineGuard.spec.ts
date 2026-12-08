import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A STAGE'S STATUS LINE IS NEVER WIDER THAN ITS STAGE, AND ITS REASON YIELDS LAST — the static guard of the one-line
 * row under an embedded stage's cards (the screen census on the handheld, 2026-12-08: under a standard project's draw
 * the line read «…рибы-симбионты ◆ ТРЕБОВАНИЕ ПОКА НЕ ВЫПОЛНЕНО Температура -30/-14°» — both its ends cut by the stage,
 * `text/cut/span.con-cards__verdict-name`, `text/cut/span.con-cardavail__text`).
 *
 * The line stands in a centring column, where a one-line row takes the width of its words: nothing bounded it, so its
 * members — each able to yield in its own box — were never asked to. And once bounded, WHO yields is the rail's law
 * (PL-092): the name, which the card above the line already prints; the verdict and its reason are the one thing only
 * this line says.
 *
 * What a browser shows is the contract's (`console-card-trade-resume.spec.ts` asks the audit of the line on the
 * handheld); this guard holds the construction.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const sheet = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'console.less'), 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');

/** The body of the first rule whose selector list ends with `head` (`''` — no such rule). */
function ruleOf(text: string, head: string): string {
  const at = text.indexOf(`${head} {`);
  return at < 0 ? '' : text.slice(at, text.indexOf('\n}', at));
}
/** What lets a one-line row stand out of its column — an empty list is a bounded line. */
function unbounded(rule: string): Array<string> {
  const out: Array<string> = [];
  if (!/\n\s*max-width:\s*100%;/.test(rule)) {
    out.push('the line is not bounded by its column (max-width: 100%)');
  }
  if (!/\n\s*min-width:\s*0;/.test(rule)) {
    out.push('the line keeps the width of its words (min-width: 0)');
  }
  return out;
}

describe('a stage\'s status line is never wider than its stage, and its reason yields last', () => {
  const chassis = ruleOf(sheet, '.con-deckpick__status.con-ws-stage-status');

  it('the premise: the four status lines of the embedded stages share ONE chassis, a centred one-line row', () => {
    expect(sheet).to.match(/\.con-cards__verdictbar\.con-ws-stage-status,\n\.con-reveal__namebar\.con-ws-stage-status,\n\.con-composer__beatstatus\.con-ws-stage-status,\n\.con-deckpick__status\.con-ws-stage-status \{/);
    expect(chassis).to.match(/\n\s*display:\s*flex;/);
    expect(chassis).to.match(/\n\s*justify-content:\s*center;/);
  });

  it('the line is bounded by its column', () => {
    expect(unbounded(chassis)).to.deep.equal([]);
  });

  it('the name yields in its own box; the reason does not shrink, and is bounded by the line less the name\'s gap', () => {
    const at = sheet.indexOf('\n    &__verdict-name {');
    const name = sheet.slice(at, sheet.indexOf('\n    }', at));
    expect(name).to.match(/flex:\s*0 1 auto;/);
    expect(name).to.match(/min-width:\s*0;/);
    expect(name).to.match(/text-overflow:\s*ellipsis;/);
    const reason = ruleOf(sheet, '\n.con-reveal__avail');
    expect(reason, 'the reason keeps its words while the name has any to give').to.match(/flex:\s*0 0 auto;/);
    expect(reason, '…and a reason longer than the line ellipsizes in its own box').to.match(/max-width:\s*calc\(100% - \.6rem\);/);
    expect(chassis, 'the gap the bound speaks of').to.match(/\n\s*gap:\s*\.6rem;/);
  });

  /** What a held status bar still paints — an empty list is a bar that is its room alone. */
  function paintsHeld(text: string): Array<string> {
    const at = text.indexOf('\n    &__verdictbar--held {');
    const held = at < 0 ? '' : text.slice(at, text.indexOf('\n    }', at));
    const out: Array<string> = [];
    if (!/background-color:\s*transparent;/.test(held)) {
      out.push('its ground');
    }
    if (!/box-shadow:\s*none;/.test(held)) {
      out.push('its hairline');
    }
    return out;
  }

  it('THE FRAME ARRIVES WITH ITS WORDS: held, the status bar is its room alone — no ground, no hairline round nothing', () => {
    // (#371: a refused take's alert stood over a framed, empty band of 1074×44 — `frame/empty/div.con-cards__verdictbar…`.)
    expect(paintsHeld(sheet)).to.deep.equal([]);
    expect(sheet, 'the words of a held bar are hidden, its row stays').to.match(/&__verdictbar--held > \.con-cards__verdict-inner \{\s*opacity: 0;/);
    expect(sheet, 'the frame comes and goes on the family\'s curve').to.match(/&__verdictbar \{\s*transition:\s*background-color calc\(160ms \* var\(--motion-scale, 1\)\) @con-ease-standard,/);
  });

  it('CONTROL — a held bar that keeps its frame is told apart', () => {
    expect(paintsHeld('\n    &__verdictbar--held > .con-cards__verdict-inner {\n        opacity: 0;\n    }')).to.deep.equal(['its ground', 'its hairline']);
  });

  it('CONTROL — the chassis as it stood is told apart', () => {
    const stood = '.con-deckpick__status.con-ws-stage-status {\n    height: 2.4rem;\n    min-height: 0;\n    display: flex;\n    justify-content: center;\n    gap: .6rem;\n';
    expect(unbounded(stood)).to.deep.equal([
      'the line is not bounded by its column (max-width: 100%)',
      'the line keeps the width of its words (min-width: 0)',
    ]);
  });
});
