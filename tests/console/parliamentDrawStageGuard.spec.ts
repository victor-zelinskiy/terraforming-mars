import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * THE PARLIAMENT'S DRAW STAGE IS EXACTLY THE ROOM — the static guard of #285 («Получена карта»: the received card cut
 * by the bottom edge of its stage — its effect box and its points under the Career band; the field, 2026-12-05; the
 * screen census on the quest's Career card, 2026-12-08: `unit/cut/div.pcard…/div.con-parl__stage.con-parl__stage--draw`,
 * 162 px on the 7-inch frame).
 *
 * The stage's chassis is as tall as its content (from the room's height up to the room plus the Career band). The
 * embedded reveal FITS its card to the height it is given — and a height that follows the content is none: the fit
 * read its own output, the card stood at its natural size, and the stage's clip took what the room did not hold. The
 * draw kind states its height. What a browser shows is the contract's (`console-parliament-quest-card.spec.ts`).
 *
 * …and so does the ANSWER kind, the stage beside it («ИСТРЕБИТЕЛЬ»: which card takes the unit): the same fit, the same
 * content-high stage — nothing was cut there, the two candidates stood small over an empty third of the room.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const sheet = (name: string): string => fs.readFileSync(path.join(ROOT, 'src', 'styles', name), 'utf8')
  .replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');
const chassis = sheet('console_parliament.less');
const sitting = sheet('console_parliament_sitting.less');

/** The body of a stage kind's rule (`''` — no such rule). */
const kindRule = (kind: 'draw' | 'answer', text: string): string => {
  const at = text.indexOf(`\n.con-parl .con-parl__stage.con-parl__stage--${kind} {`);
  return at < 0 ? '' : text.slice(at, text.indexOf('\n}', at));
};
const drawRule = (text: string): string => kindRule('draw', text);
/** What leaves a stage with no height for its guest to be fitted to — an empty list is a stage that is the room. */
function followsItsContent(rule: string): Array<string> {
  const found: Array<string> = [];
  if (!/\n\s*height:\s*100%;/.test(rule)) {
    found.push('the stage\'s height follows its content (no height of its own)');
  }
  if (!/\n\s*max-height:\s*100%;/.test(rule)) {
    found.push('the stage may grow past the room (over the Career band)');
  }
  return found;
}

describe('the Parliament\'s draw stage is exactly the room', () => {
  it('the premise: the stage\'s chassis is as tall as its content — the room at least, the room and the Career band at most', () => {
    const at = chassis.indexOf('\n    &__stage {');
    const stage = chassis.slice(at, chassis.indexOf('\n    }', at));
    expect(stage).to.match(/position:\s*absolute;/);
    expect(stage).to.match(/bottom:\s*auto;/);
    expect(stage).to.match(/min-height:\s*100%;/);
    expect(stage).to.match(/max-height:\s*calc\(100% \+ var\(--con-parl-agenda-h\) \+ \.4rem\);/);
  });

  it('the draw kind states its height — the reveal\'s fit has a room to solve the card for', () => {
    expect(drawRule(sitting), 'the draw kind\'s rule').to.not.equal('');
    expect(followsItsContent(drawRule(sitting))).to.deep.equal([]);
  });

  it('…and its guest takes that room: the stage is a flex column whose one child fills it and may shrink', () => {
    expect(drawRule(sitting)).to.match(/> \.con-pdraw \{ flex: 1 1 auto; \}/);
    const pdrawAt = sitting.indexOf('\n.con-pdraw {');
    const pdraw = sitting.slice(pdrawAt, sitting.indexOf('\n    &--solo', pdrawAt));
    expect(pdraw).to.match(/min-height:\s*0;/);
  });

  it('the answer kind states its height too, and its guest takes the room', () => {
    expect(kindRule('answer', sitting), 'the answer kind\'s rule').to.not.equal('');
    expect(followsItsContent(kindRule('answer', sitting))).to.deep.equal([]);
    expect(kindRule('answer', sitting)).to.match(/> \.con-tans \{ flex: 1 1 auto; \}/);
  });

  it('CONTROL — the rule as it stood is told apart', () => {
    const stood = '\n.con-parl .con-parl__stage.con-parl__stage--draw {\n    border-radius: 0;\n    padding: .2rem 0 .3rem;\n    display: flex;\n    > .con-pdraw { flex: 1 1 auto; }\n}\n';
    expect(followsItsContent(drawRule(stood))).to.deep.equal([
      'the stage\'s height follows its content (no height of its own)',
      'the stage may grow past the room (over the Career band)',
    ]);
  });
});
