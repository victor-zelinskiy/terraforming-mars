import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A SURFACE THAT LEAVES IS LAID OUT AS IT STOOD — the static guard of the case that taught the law.
 *
 * The draft's wait stage is a `v-show` under a `<Transition>`: it stays painted through its leave. Its layout (the
 * pass lane at the stage's TOP) was declared under a state class of the workspace's ROOT — `.con-draftws--waiting`,
 * bound to the very fact that ends: the class fell in the patch that started the leave, the stage was laid out by the
 * default rule for the whole 180 ms, and its plate «Выбор зафиксирован» dropped 377–559 px (4K) in the leave's first
 * frame, at full opacity (the browser's own shift record, every census of the draft, 2026-12-03 / 05).
 *
 * What lays a surface out is the surface's own rule, or a state that outlives its leave. The proof in a browser is
 * `console-draft-workspace.spec.ts` (the plate's `offsetTop` recorded through the leave); this guard is the cheap net.
 */
const STYLES = path.resolve(__dirname, '..', '..', 'src', 'styles');
const sheets = (): Array<[string, string]> => fs.readdirSync(STYLES).filter((name) => /^console.*\.less$/.test(name))
  .map((name): [string, string] => [name, fs.readFileSync(path.join(STYLES, name), 'utf8').replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '))]);

/** Selectors that lay the wait STAGE out under the root's `--waiting` state: `file: selector`. */
function staged(sources: ReadonlyArray<[string, string]>): Array<string> {
  const out: Array<string> = [];
  for (const [file, less] of sources) {
    // ONE PASS: the sheet cut at its braces and semicolons — a selector is the piece that stands before a `{`. (A
    // pattern that looks for the two marks inside `[^{};]*…{` re-reads every piece from each of its characters: 1.7 s
    // on the console's sheet, and a timeout on a loaded machine — the guard went red with nothing wrong, 2026-12-05.)
    const pieces = less.split(/([{};])/);
    for (let i = 0; i + 1 < pieces.length; i += 2) {
      if (pieces[i + 1] !== '{') {
        continue;
      }
      const waiting = pieces[i].indexOf('--waiting');
      if (waiting !== -1 && pieces[i].indexOf('__stage--wait', waiting) !== -1) {
        out.push(`${file}: ${pieces[i].replace(/\s+/g, ' ').trim()}`);
      }
    }
  }
  return out;
}

describe('a surface that leaves is laid out as it stood — the draft\'s wait stage', () => {
  it('no rule lays the wait stage out under the root\'s `--waiting` state (it falls in the patch that starts the leave)', () => {
    expect(staged(sheets())).to.deep.eq([]);
  });

  it('the stage\'s OWN rule holds its layout: the pass lane at the top', () => {
    const less = sheets().find(([name]) => name === 'console.less')![1];
    const at = less.indexOf('\n    &__stage--wait {', less.indexOf('\n.con-draftws {'));
    expect(at, 'the wait stage\'s own rule in the draft workspace\'s block').to.be.greaterThan(-1);
    const body = less.slice(at, less.indexOf('\n    }', at));
    expect(body).to.match(/justify-content:\s*flex-start;/);
    expect(body).to.match(/padding-top:/);
  });

  it('CONTROL — the rule as it stood IS named', () => {
    const before: Array<[string, string]> = [['planted.less', '.con-draftws {\n    &--waiting &__stage--wait {\n        justify-content: flex-start;\n    }\n}']];
    expect(staged(before)).to.deep.eq(['planted.less: &--waiting &__stage--wait']);
  });
});
