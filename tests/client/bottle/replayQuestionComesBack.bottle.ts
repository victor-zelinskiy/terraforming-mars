/*
 * A LIVE QUESTION COMES BACK BY ITSELF, whatever is stood up over it behind the product's back (`?screenControl=1`). One workspace used to take it away for good:
 * the list of card actions hosted a question whatever it stood in, was taken for the colonies' host, had no place for them, and went with them — the stack empty
 * over a question still asked, and the screen director's cure the only way out (`console-screen-director-cure.spec.ts` lived on that road until 2026-12-28).
 */
import {expect} from 'chai';
import {bootBottle, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {CardName} from '@/common/cards/CardName';
import {Payment} from '@/common/inputs/Payment';

type Option = {title?: string | {message?: string}};
type Seam = {__conScreenControl?: {standWorkspace(kind: string): void, dropStack(): void}};
const titleOf = (option: Option): string | undefined => (typeof option.title === 'string' ? option.title : option.title?.message);

describe('replay · a live question under a workspace that is not its own', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  const server = bottleServer();
  afterEach(async () => {
    await disposeLiveBottle();
  });
  const page = (): Seam => (globalThis as unknown as {window: Seam}).window;

  /** Exclusive Colony played over the API: the server asks the colony on its own, and the colonies serve it. */
  async function liveColonyPick(): Promise<ConsoleBottle> {
    const table = await server.bootFixture('exclusive-colony');
    const seat = table.seats[0].id;
    const menu = (JSON.parse((await server.request('GET', `/api/player?id=${seat}`)).body) as {waitingFor?: {options?: Array<Option>}}).waitingFor;
    const index = (menu?.options ?? []).findIndex((option) => titleOf(option) === 'Play project card');
    expect((await server.answerAs(seat, {type: 'or', index, response: {type: 'projectCard', card: CardName.EXCLUSIVE_COLONY, payment: Payment.of({megacredits: 10})}})).status).to.equal(200);
    const live = await bootBottle(table, {query: 'screenControl=1'});
    await live.advance(8_000);
    for (let i = 0; i < 3 && !live.frames().join('>').includes('colonies'); i++) {
      await live.press('Enter');
      await live.advance(3_000);
    }
    expect(live.frames(), 'the premise: the colonies serve the question').to.deep.equal(['colonies:browse']);
    return live;
  }
  const said = (live: ConsoleBottle): Array<string> => live.lines().filter((line) => line.includes('[screen-shadow]')).map((line) => line.slice(0, 200));

  it('whatever workspace is stood up over it, the routing brings the colonies back by itself', async () => {
    const live = await liveColonyPick();
    for (const kind of ['card-actions', 'milestones', 'awards', 'hand', 'standard-projects', 'hydro', 'draft', 'start']) {
      page().__conScreenControl!.standWorkspace(kind);
      await live.advance(4_000);
      expect(live.frames(), `${kind}: the colonies stand again`).to.deep.equal(['colonies:browse']);
    }
    page().__conScreenControl!.dropStack();
    await live.advance(4_000);
    expect(live.frames(), 'the stack dropped: the colonies stand again').to.deep.equal(['colonies:browse']);
    expect(said(live), 'the director has nothing to plan').to.deep.equal([]);
  });
});
