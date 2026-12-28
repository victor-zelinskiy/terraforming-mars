/*
 * «ОСМОТРЕТЬ» OVER A COLONY THAT LEFT THE GAME (#534 — the nightly monkey, seed fz0, three presses of a lit X in the journal and nothing on screen).
 *
 * The opening of a colonies game takes tiles away, and says so in the journal: «You discarded Luna». X on that entry asked for the dossier of a colony
 * the game no longer holds: the look was MARKED open and nothing was drawn — and an open look owns the pad, so B went into it too. The journal stood
 * locked until a second X. A tile out of the game is looked at as it lies in the box.
 */
import {expect} from 'chai';
import {bootBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {ColonyName} from '@/common/colonies/ColonyName';
import {LogMessageDataType} from '@/common/logs/LogMessageDataType';

describe('bottle · the journal looks at a colony that left the game', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(300_000);
  afterEach(async () => {
    await disposeLiveBottle();
  });

  it('X shows the tile as it lies in the box, and B takes it back to the journal', async () => {
    const table = await bottleServer().bootFixture('habitat-science-pluto2', (game) => {
      const held = game.colonies.map((colony) => colony.name);
      const gone = [ColonyName.LUNA, ColonyName.CERES, ColonyName.TRITON].find((name) => !held.includes(name));
      game.gameLog.push({message: 'You discarded ${0}', data: [{type: LogMessageDataType.COLONY, value: gone}], timestamp: Date.now()} as never);
    });
    const live = await bootBottle(table, {layout: 'synthetic'});
    const doc = (globalThis as unknown as {window: {document: Document}}).window.document;
    await live.advance(6_000);
    for (let i = 0; i < 4 && doc.querySelector('.con-journal') === null; i++) {
      await live.press('KeyR');
      await live.advance(2_000);
    }
    expect(doc.querySelector('.con-journal'), `the journal stands — ${live.bar()}`).not.eq(null);
    expect(live.offered().some((o) => o.label === 'Inspect'), 'X is offered over the entry').eq(true);

    await live.press('KeyX');
    await live.advance(900);
    expect(doc.querySelector('.con-colinspect'), 'the dossier of the tile stands').not.eq(null);

    await live.press('Escape');
    await live.advance(900);
    expect(doc.querySelector('.con-colinspect'), 'B took the dossier away').eq(null);
    expect(doc.querySelector('.con-journal'), 'and the journal is where the player is').not.eq(null);
  });
});
