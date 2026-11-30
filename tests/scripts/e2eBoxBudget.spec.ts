import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {pathToFileURL} from 'url';

/*
 * WHAT ONE e2e RUN MAY TAKE OF THE BOX (`scripts/e2e-box-budget.mjs`, the rule of `scripts/e2e-remote.mjs`).
 * The owner, 2026-11-25: e2e may run while they play, more gently. The owner, 2026-11-30: the checks need not wait for
 * the game's end, the timing ones included.
 */
type Ask = {exclusive?: boolean, args?: Array<string>, gameRunning?: boolean, ownerPlays?: boolean, envBudget?: number, storyboard?: boolean};
type Lib = {
  BUDGET_FREE: number, BUDGET_WITH_GAME: number, BUDGET_OWNER_PLAYS: number,
  workersOf: (args: Array<string>) => number | undefined,
  boxShare: (ask: Ask) => {budget?: number, need?: number, refused?: string},
};
const ROOT = path.join(__dirname, '..', '..');
const load = (): Promise<Lib> => import(pathToFileURL(path.join(ROOT, 'scripts', 'e2e-box-budget.mjs')).href) as Promise<Lib>;

describe('what one e2e run may take of the box', () => {
  it('a shared run holds as many tokens as its workers: out of 8 on a free box, 6 beside our game, 3 while the owner plays', async () => {
    const {boxShare} = await load();
    expect(boxShare({args: ['--workers=2']})).to.deep.eq({budget: 8, need: 2});
    expect(boxShare({args: ['--workers=2'], gameRunning: true})).to.deep.eq({budget: 6, need: 2});
    expect(boxShare({args: ['--workers', '8'], gameRunning: true}), 'never more than there is').to.deep.eq({budget: 6, need: 6});
    expect(boxShare({args: ['-j', '2'], ownerPlays: true})).to.deep.eq({budget: 3, need: 2});
    expect(boxShare({args: ['--workers=8'], ownerPlays: true}), 'the gentle mode').to.deep.eq({budget: 3, need: 3});
  });

  it('a count it cannot read takes the whole budget; `TM_E2E_BUDGET` is the caller\'s word, but never more than 3 of a shared run while the owner plays', async () => {
    const {boxShare, workersOf} = await load();
    expect(workersOf(['-g', 'x'])).to.eq(undefined);
    expect(workersOf(['--workers=50%'])).to.eq(undefined);
    expect(boxShare({args: ['--workers=50%']})).to.deep.eq({budget: 8, need: 8});
    expect(boxShare({args: ['--workers=1'], envBudget: 4})).to.deep.eq({budget: 4, need: 1});
    expect(boxShare({args: ['--workers=8'], ownerPlays: true, envBudget: 6})).to.deep.eq({budget: 3, need: 3});
  });

  it('an exclusive run takes the larger set — nothing of ours stands beside it', async () => {
    const {boxShare} = await load();
    expect(boxShare({exclusive: true, args: ['--workers=1']}).budget).to.eq(8);
    expect(boxShare({exclusive: true, args: ['--workers=2'], gameRunning: true}).budget).to.eq(8);
  });

  it('WHILE THE OWNER PLAYS a timing run goes beside the game: one worker, and EVERY token (a run from before the game may hold the higher ones)', async () => {
    const {boxShare} = await load();
    expect(boxShare({exclusive: true, args: ['--workers=1'], ownerPlays: true})).to.deep.eq({budget: 8, need: 1});
    expect(boxShare({exclusive: true, args: ['--workers=1'], ownerPlays: true, gameRunning: true}).refused).to.eq(undefined);
    expect(boxShare({exclusive: true, args: ['--workers=1'], ownerPlays: true, envBudget: 3}).budget,
      'a smaller set of tokens would let another run stand beside it').to.eq(8);
  });

  it('…and only that: more than one worker, a count it cannot read and a 4K storyboard still do not run beside the game', async () => {
    const {boxShare} = await load();
    expect(boxShare({exclusive: true, args: ['--workers=2'], ownerPlays: true}).refused).to.contain('--workers=1');
    expect(boxShare({exclusive: true, args: [], ownerPlays: true}).refused).to.contain('--workers=1');
    expect(boxShare({exclusive: true, args: ['--workers=1'], ownerPlays: true, storyboard: true}).refused).to.contain('storyboard');
    expect(boxShare({exclusive: true, args: ['--workers=1'], storyboard: true}).refused, 'on a free box it runs').to.eq(undefined);
  });

  it('the wrapper asks this rule and keeps none of its own; a refusal is its exit 4', () => {
    const wrapper = fs.readFileSync(path.join(ROOT, 'scripts', 'e2e-remote.mjs'), 'utf8');
    expect(wrapper).to.contain('from \'./e2e-box-budget.mjs\'').and.to.contain('boxShare({').and.to.contain('storyboard: ');
    expect(wrapper, 'one home for the numbers').not.to.match(/const BUDGET_(WITH_GAME|FREE|OWNER_PLAYS)\b/);
    expect(wrapper).to.match(/refused !== undefined\) \{[\s\S]{0,240}process\.exit\(4\)/);
  });
});
