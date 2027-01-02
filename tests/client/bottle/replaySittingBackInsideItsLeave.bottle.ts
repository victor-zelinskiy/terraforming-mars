/*
 * A SITTING BROUGHT BACK INSIDE ITS OWN LEAVE GIVES ITS STEP ITS ZONE AGAIN (FREEZE ZERO — #498 · #499 · #500: CI's autopilot
 * 51839136792, the browser's game 300012 on a page three times slower).
 *
 * The sitting stands on Pluto's «draw one, discard one», the hand is a step inside it. The player folds it for the board and
 * comes back 0.6 s later — while the section still plays its leave. The section is ONE instance through its leave, so it was never
 * unmounted and had nothing to publish again; the frame that came back from the park had its zone taken off («the hosts are about
 * to re-mount and must re-publish»). The hand had nowhere to stand: the sitting on screen, not one verb on the bar, B dead —
 * fourteen seconds there, and for good if nobody reloads the page.
 *
 * The control is the slow return, past the leave: the section is a new one, and publishes from its mount.
 *
 * …AND IT IS SEEN. The same return left the section under the fade of the leave it had cut short: the fade went on to nothing and held there, and the rest of
 * the sitting — the enactment, the reward, the results — was played on a surface nobody saw, with its verbs on the bar and the delegates flying over the
 * stars (five sittings of four whole games in a real browser at 4K, 2027-01-02). Nothing of a leave may stay on a surface that stands.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

const sees = (selector: string): boolean =>
  (globalThis as unknown as {window: {document: Document}}).window.document.querySelector(selector) !== null;
const STAGE = '.con-parl [data-embed-slot="parliament-stage"]';
/** What a leave writes on the section and has to take back when the section stays: its fade, its frozen place, its deaf pointer. */
function leftOnTheSection(): Array<string> {
  const el = (globalThis as unknown as {window: {document: Document}}).window.document.querySelector<HTMLElement>('.con-parl');
  if (el === null) {
    return ['no section'];
  }
  return [
    ...el.getAnimations().map(() => 'a fade'),
    ...(['opacity', 'visibility', 'transform', 'position', 'pointerEvents'] as const).filter((name) => el.style[name] !== '').map((name) => `${name}: ${el.style[name]}`),
    ...['data-motion-leaving', 'data-leave-waits-tokens'].filter((name) => el.hasAttribute(name)),
  ];
}
type Wire = {waitingFor?: {type?: string, discardPrompt?: unknown}};

describe('A SITTING BROUGHT BACK INSIDE ITS OWN LEAVE — its step has its zone again (#498)', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  afterEach(async () => {
    await disposeLiveBottle();
  });
  const server = bottleServer();
  const wireOf = async (seat: string): Promise<Wire> => JSON.parse((await server.request('GET', `/api/player?id=${seat}`)).body) as Wire;

  type Table = {live: ConsoleBottle, viewer: string, press(key: BottleKey, ms: number): Promise<void>};

  /** The table (`parliament-colonial-assembly`) up to the FIRST discard standing as the sitting's step — the e2e's ④ – ⑥. */
  async function standOnTheFirstDiscard(): Promise<Table> {
    const table = await server.bootFixture('parliament-colonial-assembly');
    const viewer = table.seats[0].id;
    const live = await bootBottle(table);
    const press = async (key: BottleKey, ms: number): Promise<void> => {
      await live.press(key);
      await live.advance(ms);
    };
    await live.advance(4_000);
    for (let i = 0; i < 4 && sees('.con-parl'); i++) {
      await press('Escape', 900);
    }
    expect(await live.until(() => live.view()?.waitingFor?.type === 'or', 15_000, 250), 'the viewer holds its action menu').to.equal(true);
    await press('Comma', 600);
    expect(await live.until(() => sees('.con-quick [data-quick-id="pass"]'), 3_000, 100), 'the basic wheel offers the pass').to.equal(true);
    await press('ArrowDown', 600);
    expect(await live.until(() => sees('.con-confirm'), 3_000, 100), 'the pass confirms').to.equal(true);
    await press('Enter', 900);
    expect(await live.until(() => sees('.con-parl') || sees('.con-mandatory'), 60_000, 250), 'the sitting comes up after the pass').to.equal(true);
    for (let i = 0; i < 6 && !sees('.con-parl'); i++) {
      await press('Enter', 900);
    }
    expect(await live.until(() => sees(`${STAGE} .con-task`), 60_000, 250), `the layout stands inside the sitting — bar «${live.bar()}»`).to.equal(true);
    expect(await live.until(() => sees(`${STAGE} [data-spread-blocked]`), 20_000, 250), 'the layout opens with everything to place').to.equal(true);
    await press('KeyE', 500);
    await press('KeyE', 500);
    await press('ArrowRight', 500);
    await press('Period', 700);
    expect(await live.until(() => sees(`${STAGE} [data-spread-ready]`), 5_000, 100), 'the layout is ready').to.equal(true);
    await press('Enter', 1_200);
    /** A until the server asks the next discard (a pair's take), and the hand stands as the sitting's step. */
    const aUntilDiscard = async (what: string): Promise<void> => {
      let asks = false;
      for (let i = 0; i < 40 && !asks; i++) {
        asks = (await wireOf(viewer)).waitingFor?.discardPrompt !== undefined;
        if (!asks) {
          if (live.offered().some((o) => o.key === 'Enter')) {
            await press('Enter', 600);
          }
          await live.advance(1_200);
        }
      }
      expect(asks, `${what} — the server asks the discard · bar «${live.bar()}»`).to.equal(true);
      expect(await live.until(() => sees(`${STAGE} .con-hand`) && /Discard/.test(live.bar()), 60_000, 250),
        `${what} — the hand stands as the sitting's step · frames ${live.frames().join(';')} · bar «${live.bar()}»`).to.equal(true);
      expect(live.frames().join(';'), `${what} — the pair's hand is the sitting's step`).to.equal('parliament:committed;hand:browse');
    };
    await aUntilDiscard('⑤ ⑥ the takes');
    return {live, viewer, press};
  }

  it('B, and A before the section has left: the hand stands in the sitting again, the bar offers its verbs, A discards', async () => {
    const {live, viewer, press} = await standOnTheFirstDiscard();
    const handStands = (): boolean => sees(`${STAGE} .con-hand`);
    const told = (): string => `frames ${live.frames().join(' > ')} · zones «${live.pageModules.consoleWorkspaceStack.workspaceStackState.frames.map((frame) => frame.slot).join(' | ')}» · ` +
      `hand ${handStands()} · bar «${live.bar()}»`;
    // (2 000 — the control: the leave is over, a new section mounts. The others land inside it.)
    for (const away of [2_000, 60, 250, 500]) {
      await press('Escape', away);
      expect(live.frames(), `${away} ms: folded for the board · ${told()}`).to.deep.equal([]);
      await press('Enter', 3_000);
      expect({hand: handStands(), frames: live.frames().join(';')}, `back after ${away} ms · ${told()}`)
        .to.deep.equal({hand: true, frames: 'parliament:committed;hand:browse'});
      expect(live.bar(), `${away} ms: its verbs are on the bar`).to.match(/Discard/);
      expect(leftOnTheSection(), `${away} ms: the section is seen — nothing of the leave it cut short is left on it`).to.deep.equal([]);
    }
    const asked = server.seatTruth(viewer).promptId;
    for (let i = 0; i < 8 && server.seatTruth(viewer).promptId === asked; i++) {
      await press('Enter', 1_000);
    }
    expect(server.seatTruth(viewer).promptId, `A discards · ${told()}`).to.not.equal(asked);
    expect(live.liveness().defects.map((defect) => defect.cls), 'no net had to act').to.deep.equal([]);
  });
});
