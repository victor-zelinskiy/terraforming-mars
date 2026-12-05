import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A STATE IS A WORD, NEVER A SECOND PLATE — the start summary's readiness row (invariant 15, «a standing state is a
 * word, a weight, an icon»).
 *
 * The state card's last row — «ГОТОВО К СТАРТУ» — wore the launch plate's own material (mint text on a mint wash
 * inside a mint hairline, centred caps) one row above the launch plate itself: the side column ended in two buttons,
 * and the first of them was a state (the Steam Machine's 4K screenshot, 2026-12-05). It is a line of the card now.
 * The proof by eye is the box's screenshot; this guard keeps the plate from coming back.
 */
const less = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'styles', 'console.less'), 'utf8').replace(/\r\n/g, '\n');

/** The body of the first rule that opens with `head` (brace-matched). */
function ruleBody(source: string, head: string): string {
  const at = source.indexOf(head);
  if (at < 0) {
    return '';
  }
  const open = source.indexOf('{', at);
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') {
      depth++;
    } else if (source[i] === '}' && --depth === 0) {
      return source.slice(open + 1, i);
    }
  }
  return '';
}
const wearsPlate = (rule: string): boolean => /(^|[\s;{])background(-color)?\s*:/.test(rule) || /box-shadow\s*:/.test(rule) || /border(-[a-z]+)?\s*:/.test(rule);

describe('a state is a word, never a second plate — the start summary\'s readiness row', () => {
  const ready = ruleBody(less, '    &__hudprev-ready {');
  const launch = ruleBody(less, '    &__beginline {');

  it('the scan reads both rules', () => {
    expect(ready).to.contain('text-transform: uppercase');
    expect(ready).to.contain('&--ok');
    expect(launch).to.contain('con-verdict-go');
  });

  it('the readiness row wears no plate — no fill, no ring, no border, in either state', () => {
    expect(wearsPlate(ready), 'the row and its `--ok` state').to.eq(false);
  });

  it('…it says its state by a tick and its colour', () => {
    expect(ruleBody(ready, '&--ok {')).to.match(/&::before\s*\{[^}]*content:\s*'✓'/);
    expect(ready).to.match(/color:\s*#ffe6b0;/);
    expect(ruleBody(ready, '&--ok {')).to.match(/color:\s*@con-mint;/);
  });

  it('the launch plate — the control — keeps its material', () => {
    expect(launch).to.match(/background:\s*fade\(@con-mint/);
    expect(launch).to.match(/box-shadow:\s*inset/);
  });

  it('CONTROL — the row as it stood (a wash inside a hairline) is told apart', () => {
    const stood = 'margin-top: .1rem; padding: .28rem .6rem; border-radius: .45rem; color: #ffe6b0; background: fade(@con-amber, 10%); box-shadow: inset 0 0 0 .05rem fade(@con-amber, 45%); &--ok { color: @con-mint; background: fade(@con-mint, 10%); }';
    expect(wearsPlate(stood)).to.eq(true);
  });
});
