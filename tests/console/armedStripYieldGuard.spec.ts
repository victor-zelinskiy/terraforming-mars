import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * THE ARMED STRIP NEVER CUTS ITS OWN PLATE — the static guard of the strip's yield order (the screen census,
 * 2026-12-08: in the hand's head on the couch's 4K «ГЛОБАЛЬНЫЕ ПАРАМЕТРЫ» lost 8 px to the strip's edge; on the
 * 1280×720 frame of the start the source's name lost 123 px and the badge «−25» 168 —
 * `text/cut/span.con-armed__struck`, `…__source`, `…__badge` to `div.con-armed.con-armed--strip`).
 *
 * The strip is ONE line that clips, and it shrinks with the head it stands in. Its formula took only free room and its
 * expiry yielded by an ellipsis — and then nothing else could: the kicker («ВЗВЕДЕНО НА СЛЕДУЮЩУЮ КАРТУ», the widest
 * member and the one that carries the least), the source and the plate were all rigid, so a strip narrower than the
 * three of them took the END of the line — the plate, the one member that is never to yield.
 *
 * The kicker yields by the family's rule for a line's kicker (the Parliament band's): `flex-basis: 0`, up to its own
 * words, an ellipsis in its own box.
 *
 * What a browser shows is the contract's (`console-wg-play-from-hand.spec.ts` asks the audit of the hand's head).
 */
const ROOT = path.resolve(__dirname, '..', '..');
const sheet = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'console_armed_effects.less'), 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');

/** The body of a member's rule inside the block (`''` — no such rule). */
const rule = (text: string, selector: string): string => {
  const at = text.indexOf(`\n    ${selector} {`);
  return at < 0 ? '' : text.slice(at, text.indexOf('\n    }', at));
};
/** The members of the strip that CAN give room — by the line's one rule, or by an ellipsis in their own box. */
function yielding(text: string): Array<string> {
  const out: Array<string> = [];
  for (const [name, selector] of [['kicker', '&--strip &__kicker'], ['formula', '&__formula'], ['expiry', '&__expiry']] as const) {
    const body = rule(text, selector);
    if (/text-overflow:\s*ellipsis;/.test(body) && /min-width:\s*0;/.test(body) && /flex:\s*(?:1 1 0|0 1 auto);/.test(body)) {
      out.push(name);
    }
  }
  return out;
}

describe('the armed strip never cuts its own plate: the kicker yields before the plate loses a letter', () => {
  it('the premise: the strip is one line that clips and may shrink', () => {
    const block = sheet.slice(sheet.indexOf('\n.con-armed {'));
    expect(block).to.match(/\n\s{4}white-space:\s*nowrap;/);
    expect(block).to.match(/\n\s{4}overflow:\s*hidden;/);
    expect(rule(sheet, '&--strip')).to.match(/flex:\s*0 1 auto;/);
  });

  it('the plate and the badge are rigid — they are what the line is for', () => {
    expect(rule(sheet, '&__badge')).to.match(/flex:\s*0 0 auto;/);
    expect(rule(sheet, '&__struck')).to.match(/flex:\s*0 0 auto;/);
  });

  it('the kicker, the formula and the expiry give room — each in its own box', () => {
    expect(yielding(sheet)).to.deep.equal(['kicker', 'formula', 'expiry']);
    expect(rule(sheet, '&--strip &__kicker'), 'the kicker takes free room alone, up to its own words').to.match(/flex:\s*1 1 0;[\s\S]*max-width:\s*max-content;/);
  });

  it('CONTROL — the strip as it stood (a rigid kicker) is told apart', () => {
    const stood = sheet.replace(/\n {4}&--strip &__kicker \{[\s\S]*?\n {4}\}/, '');
    expect(yielding(stood)).to.deep.equal(['formula', 'expiry']);
  });
});
