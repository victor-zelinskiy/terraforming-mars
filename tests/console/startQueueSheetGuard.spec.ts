import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {QUEUE_CARD_HEAD_REM} from '@/client/console/startQueueLayout';

/*
 * THE DEPLOYMENT'S QUEUE ON A LOW SCREEN — the static guard of the sheet's half of #373 (the Deck, a campaign's second
 * mission with a merger: the queue's top row stood under the journey rail). The solver's half — the floor yields to
 * the width — is `startQueueLayout.spec.ts`; the scene carries the solver's word to the sheet as `data-queue-tight`.
 *
 *  · THE QUEUE IS CENTRED WHILE IT FITS, AND STANDS FROM ITS HEAD WHEN IT DOES NOT. A plain centre shares an overflow
 *    between both ends, so lines a low box cannot hold lose their head to the rail above them.
 *  · WHILE THE QUEUE STANDS TIGHT ITS GROUPS STAND SMALLER — a group's plate is its mini cards plus a caption, and a
 *    plate taller than the hero is the tallest thing of its row. A state, never a function of the queue's size: the
 *    solver measures these plates' width.
 *  · …AND IT KEEPS THE HEAD ROOM ITS SOLVER RESERVED: the focused card's step up and the band on a card's top edge
 *    hang above their line, and a tight queue has no spare room of its own to give them.
 *
 * What a browser shows is the visual tour's, read under the screen census (the start of a campaign's second mission on
 * the handheld's frame).
 */
const ROOT = path.resolve(__dirname, '..', '..');
const read = (...parts: Array<string>): string => fs.readFileSync(path.join(ROOT, ...parts), 'utf8').replace(/\r\n/g, '\n');
const sheet = read('src', 'styles', 'console.less').replace(/\/\*[\s\S]*?\*\//g, '');
const scene = read('src', 'client', 'components', 'console', 'ConsoleStartScene.vue');

/** The queue's own rule (`''` — no such rule). */
const queueRule = (text: string): string => {
  const at = text.indexOf('\n    &__queue {');
  return at < 0 ? '' : text.slice(at, text.indexOf('\n    }', at));
};
/** How a wrapping box lets its lines lose their head — an empty list is a box that stands from its head. */
function losesItsHead(rule: string): Array<string> {
  const out: Array<string> = [];
  if (!/\n\s*align-content:\s*safe center;/.test(rule)) {
    out.push('its lines are centred past the box\'s own top (align-content)');
  }
  if (!/\n\s*align-items:\s*safe center;/.test(rule)) {
    out.push('a line taller than the box is centred past its top (align-items)');
  }
  return out;
}
const zoomOf = (rule: RegExp): number => Number(rule.exec(sheet)?.[1] ?? NaN);

describe('the deployment\'s queue on a low screen: it stands from its head, and a tight row\'s groups stand smaller', () => {
  it('the premise: the queue is ONE wrapping line of its cards and its groups', () => {
    expect(queueRule(sheet)).to.match(/\n\s*flex-wrap:\s*wrap;/);
  });

  it('centred while it fits — from its head when it does not', () => {
    expect(losesItsHead(queueRule(sheet))).to.deep.equal([]);
  });

  it('the scene carries the solver\'s word to the sheet: `data-queue-tight` is the plan\'s `tight`', () => {
    expect(scene).to.match(/:data-queue-tight="queueTight \? '' : undefined"/);
    expect(scene).to.match(/if \(plan\.tight !== queueTight\.value\) \{\s*queueTight\.value = plan\.tight;/);
  });

  it('while the queue stands tight a group\'s card is smaller than on any other low screen — a state, never a function of the queue\'s size', () => {
    const tight = zoomOf(/&__queue\[data-queue-tight\] &__buycard > :is\(\.card-container, \.pcard\) \{\s*zoom: calc\(([\d.]+) \* var\(--con-ui-scale, 1\)\);/);
    const low = zoomOf(/@media \(max-height: 880px\) \{[^}]*\}\s*&__buycard > :is\(\.card-container, \.pcard\) \{ zoom: calc\(([\d.]+) \* var\(--con-ui-scale, 1\)\); \}/);
    expect(tight, 'the tight state\'s size is a number of its own').to.be.greaterThan(0.15);
    expect(low, 'the low screen\'s size').to.be.greaterThan(0);
    expect(tight, 'tight is the smaller of the two').to.be.lessThan(low);
    expect(sheet, 'the size never reads the queue\'s own zoom').to.not.match(/&__buycard[^{]*\{[^}]*--con-start-qzoom/);
  });

  it('the groups take the stage only when no card of the queue stands beside them — and the couch\'s sheet reads the size the scene solved', () => {
    expect(scene).to.match(/:data-queue-alone="groupZoom !== undefined \? '' : undefined"/);
    expect(scene, 'never beside a card: its size is solved from what the groups leave').to.match(/count > 0 \|\| others\.length === 0 \? undefined :\s*startGroupsAloneZoom\(/);
    const couch = read('src', 'styles', 'console_tv.less');
    const at = couch.indexOf('&__queue[data-queue-alone] {');
    expect(at, 'the couch\'s rule').to.be.greaterThan(0);
    expect(couch.slice(at, at + 900), 'the size is solved for ONE line: nothing folds it').to.match(/\.con-start__buy-row \{ flex-wrap: nowrap; max-width: none; \}/);
    expect(couch.slice(at, at + 1200)).to.match(/\.con-start__buycard > :is\(\.card-container, \.pcard\) \{\s*zoom: var\(--con-start-gzoom\);\s*transition: zoom /);
  });

  it('a tight queue keeps the head room its solver reserved: the box\'s padding IS `QUEUE_CARD_HEAD_REM`', () => {
    const room = Number(/&__queue\[data-queue-tight\] \{ padding-top: ([\d.]+)rem; \}/.exec(sheet)?.[1] ?? NaN);
    expect(room, 'the sheet\'s room over a tight queue\'s lines').to.equal(QUEUE_CARD_HEAD_REM);
  });

  it('CONTROL — the queue as it stood is told apart', () => {
    const stood = '\n    &__queue {\n        display: flex;\n        flex-wrap: wrap;\n        align-items: center;\n        justify-content: center;\n        align-content: center;\n';
    expect(losesItsHead(stood)).to.deep.equal([
      'its lines are centred past the box\'s own top (align-content)',
      'a line taller than the box is centred past its top (align-items)',
    ]);
  });

  /*
   * WHAT STANDS IN THE ROW RE-SOLVES THE CARD. The size was asked again only when a CARD came or went: a row that shrank beside ten bought projects
   * stayed small after they had left for the hand — two preludes at the hard minimum in the middle of an empty stage. So every block the row can
   * hold is a word of the key the solve is watched by.
   */
  it('every group the row can hold is in the key that re-solves the card', () => {
    const row = scene.slice(scene.indexOf('<transition-group name="con-start-shift" tag="div" class="con-start__queue-row">'));
    const groups = Array.from(row.slice(0, row.indexOf('</transition-group>')).matchAll(/<div v-if="(\w+)[^"]*" key="#\w+"/g), (m) => m[1]);
    expect(groups, 'the premise: the row\'s groups are found').to.include.members(['bonusPlateShown', 'payProjects', 'compensationPlateShown', 'legacyRowShown']);
    const key = /const queueRowKey = computed\(([\s\S]*?)\n\}\);/.exec(scene)?.[1] ?? '';
    expect(groups.filter((g) => !key.includes(`${g}.value`)), 'in the row, and not in `queueRowKey`').to.deep.equal([]);
    expect(scene).to.match(/watch\(\(\) => queueRowKey\.value, [\s\S]{0,300}solveQueueZoom\(\);/);
  });

  it('a line the solver says is one is never broken by the sheet, and it is solved from the layout, never from the picture', () => {
    expect(scene).to.match(/:data-queue-line="queueLine \? '' : undefined"/);
    expect(scene).to.match(/if \(plan\.line !== queueLine\.value\) \{\s*queueLine\.value = plan\.line;/);
    expect(sheet).to.match(/&__queue\[data-queue-line\] &__queue-row \{ flex-wrap: nowrap; > \* \{ flex-shrink: 0; \} \}/);
    const solve = scene.slice(scene.indexOf('\nfunction solveQueueZoom('), scene.indexOf('\nconst queueRowKey = '));
    expect(solve, 'the premise: the solve is found').to.contain('startQueuePlan(');
    expect(solve, 'a client rect is the picture, not the layout').not.to.contain('getBoundingClientRect');
    expect(solve, 'a card is never rounded up past its line').to.match(/const zoom = Math\.floor\(plan\.zoom \* 1000\) \/ 1000;/);
  });
});
