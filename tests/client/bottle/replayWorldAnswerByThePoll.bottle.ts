/*
 * WHAT NOBODY's PRESS CAUSED IS TOLD WHEN IT COMES BY THE POLL (FREEZE ZERO, stage 8 — the first E2E over the parliament's
 * stories, 2026-12-25: `story/untold/token:ruling-table-answer/no-source` on both profiles of `console-eden-alliance`).
 *
 * The last pass of the generation is ANOTHER seat's, so the whole sitting reaches the viewer by the poll. Its enactment
 * changes the power, Eden Alliance pays a rating, and the Greens pay their M€ for that rating: a record whose root is the
 * political phase — no player's. The poll's road took only records under «another seat's root», asked as «a player, and not
 * me»: a root with no player answered no, no submit of the viewer would ever bring it, and the charter that paid never came
 * forward — two M€ were a number that changed.
 */
import {expect} from 'chai';
import {bootBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

describe('replay · the table\'s answer to a sitting that came by the poll', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  afterEach(async () => {
    await disposeLiveBottle();
  });

  it('the Greens\' charter comes forward for the M€ it pays', async () => {
    const table = await bottleServer().bootFixture('eden-alliance-enact-remote');
    const live = await bootBottle(table, {layout: 'synthetic'});
    await live.advance(3_000);
    expect(await live.otherSeatMoves(1), 'the other seat passes — the last pass of the generation').to.equal('pass');
    const doc = (globalThis as unknown as {window: {document: Document}}).window.document;
    const answered = (): boolean => doc.querySelector('.con-reaction__face[data-reaction-card="Greens"]') !== null;
    let seen = false;
    for (let i = 0; i < 700 && !seen; i++) {
      await live.advance(100);
      seen = answered();
      if (i % 30 === 29 && live.offered().some((o) => o.key === 'Enter')) {
        await live.press('Enter');
      }
    }
    const answers = (live.view()?.game.cardReactions ?? []).map((r) => `${r.root.category ?? '-'} · ${r.root.player ?? 'nobody'} · ${r.card}`);
    expect(answers, 'the premise: the Greens answered, and nobody\'s press is the root').to.include('political-phase · nobody · Greens');
    expect(seen, `the charter that paid was seen (${live.frames().join('>')} · ${live.bar()})`).to.equal(true);
    expect(live.clock.errors.map(String), 'nothing threw on the way').to.deep.equal([]);
  });
});
