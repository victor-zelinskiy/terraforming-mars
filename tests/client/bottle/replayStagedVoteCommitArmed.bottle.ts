/*
 * REPLAY — CI's e2e of 2026-12-02 (`console-martian-media-center.spec.ts` · T07, all three attempts): the staged action
 * vote for 3 M€ landed (20 → 17 M€, the delegate on the card's resolution), and the price token never left the rail.
 *
 * THE CAUSE: the vote's A is ONE press — `commitStagedTail` marks the play committing and sends the batch in the same
 * task. The composer under the step played the card's ACTION COMMIT off the committing edge by a `watch` (a scheduler
 * job, AFTER that task): by then the batch was on its way, and the commit's own arm (`armActionCommit` — «a press made
 * while another is on its way arms nothing», #255) refused it as a second press. Nothing armed → nothing seeded → the
 * vote's landing flew no price (`flyStagedVotePrice` → undefined) and lifted the cube at once.
 *
 * THE LAW (`transport/pressUnwind.ts`): what a press arms is armed in the task that makes its submit. Here: A on the
 * vote → the commit is armed, and it is that press's; the server takes the vote; nothing broke on the way. Rows:
 * `T07|<line>` with TM_BOTTLE_REPLAY_DEBUG=1.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

const CARD = 'Martian Media Center';
const DEBUG = process.env.TM_BOTTLE_REPLAY_DEBUG === '1';

describe('replay · the staged action vote arms its commit in the press that sends it (T07)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(300_000);
  afterEach(async () => {
    await disposeLiveBottle();
  });
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const has = (selector: string): boolean => doc().querySelector(selector) !== null;
  const focusedTile = (): string => doc().querySelector('.con-cardactions__tile--focused')?.getAttribute('data-action-card') ?? '';
  async function pressUntil(live: ConsoleBottle, key: BottleKey, done: () => boolean, tries = 10): Promise<boolean> {
    for (let i = 0; i < tries && !done(); i++) {
      await live.press(key);
      await live.advance(1_000);
    }
    return done();
  }

  it('Martian Media Center: A on the vote arms the action commit, the server takes the vote, nothing is said', async () => {
    const live = await bootBottle(await bottleServer().bootFixture('martian-media-center'), {layout: 'synthetic'});
    await live.advance(8_000);
    const rows: Array<string> = [];
    const wheel = await pressUntil(live, 'Period', () => has('.con-quick'), 6);
    const actions = await pressUntil(live, 'ArrowUp', () => has('.con-cardactions'), 6);
    const onCard = await pressUntil(live, 'ArrowDown', () => focusedTile() === CARD, 16);
    const setUp = await pressUntil(live, 'Enter', () => has('.con-cardactions .con-composer'), 6);
    const door = await pressUntil(live, 'Enter', () => has('.con-cardactions .con-parl--embedded [data-parl-vote-door="card"]'), 6);
    rows.push(`reach | wheel ${wheel} actions ${actions} card ${onCard} (at «${focusedTile()}») set-up ${setUp} vote ${door} · bar «${live.bar().slice(0, 90)}»`);
    expect({wheel, actions, onCard, setUp, door}, `the road to the vote (${rows.join(' / ')})`).to.deep.eq({wheel: true, actions: true, onCard: true, setUp: true, door: true});
    await live.advance(3_000);

    const commit = live.pageModules.consoleActionCommit.actionCommitState;
    const staged = live.pageModules.stagedPlay.stagedPlayState;
    expect({active: commit.active, committing: staged.committing, arm: staged.arm?.cardName}, 'the premise: the vote stands, nothing armed yet')
      .to.deep.eq({active: false, committing: false, arm: CARD});
    // THE PRESS — and what it armed, read in the press's own aftermath (every microtask of it), before any frame.
    await live.press('Enter');
    const armed = {active: commit.active, card: commit.plan?.sourceCard ?? '-', committing: staged.committing};
    rows.push(`press | ${JSON.stringify(armed)}`);
    let seen = armed.active;
    for (let i = 0; i < 60 && !seen; i++) {
      await live.advance(50);
      seen = commit.active;
    }
    await live.advance(15_000);
    const mc = live.view()?.thisPlayer.megacredits;
    const said = live.liveness().defects.filter((d) => /press-arm/.test(d.cls)).map((d) => `${d.cls}×${d.count}`);
    rows.push(`after | seen ${seen} · M€ ${mc} · said ${said.join(',') || '-'} · defects ${live.liveness().defects.map((d) => `${d.cls}×${d.count}`).join(',') || '-'}`);
    if (DEBUG) {
      for (const row of rows) {
        console.log(`T07|${row}`);
      }
    }
    expect(armed, `A on the vote armed the card's action commit in its own press (${rows.join(' / ')})`).to.deep.include({active: true, committing: true});
    expect(armed.card, 'the commit is the card\'s').to.include(CARD);
    expect(mc, 'the server took the vote: the card\'s 3 M€').to.eq(17);
    expect(said, 'no arm was refused on the way').to.deep.eq([]);
  });
});
