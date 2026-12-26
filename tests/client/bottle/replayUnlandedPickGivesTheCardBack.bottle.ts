/*
 * A CARD HIDDEN FOR A PRESS THAT DID NOT LAND IS GIVEN BACK (Autopilot 51904951597, games 305010 and 305004, 2026-12-26 — the first word of
 * the cursor's witness that proved true: «a cursor on a card that is not painted», three times, each after a lost answer).
 *
 * The flying copy stands over the picked card and the card itself is hidden, on the element. The answer's render takes the element away; a
 * press the server never answered has no such render. The question stood, the grid was the same grid, and the picked card stayed a hole
 * in it: in the draft, where the round came back by a six-second safety, and in the purchase, where it never did. The cards the answer
 * throws away go by a mark of the same kind: at the start two preludes of three were gone from the question that still offered them.
 *
 * THE PROPERTY, for every fault of the wire: within a second of the refusal every card of the question is there to be seen, and the same
 * press, made again, is taken.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

const HIDDEN = 'con-deal-hold';

describe('A CARD HIDDEN FOR A PRESS THAT DID NOT LAND IS GIVEN BACK', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);

  afterEach(async () => {
    await disposeLiveBottle();
  });

  const grid = (): Array<HTMLElement> => [...document.querySelectorAll<HTMLElement>('.con-draftws .con-cards__slot[data-zoom-slot]')];
  const missing = (): Array<string> => grid()
    .filter((slot) => slot.classList.contains(HIDDEN) || slot.querySelector(`.${HIDDEN}`) !== null)
    .map((slot) => slot.getAttribute('data-zoom-slot') ?? '');
  /** …and the page's own witness of a card left hidden (`hiddenCardWitness.ts`) looked, and found none. */
  const witnessed = (): Array<string> => {
    const book = (window as unknown as {__conCoverage: () => {shadows: Record<string, {n: number, first: string}>}}).__conCoverage().shadows;
    expect(book['looked/hidden-card']?.n ?? 0, 'the witness looked').to.be.greaterThan(0);
    return Object.entries(book).filter(([cls]) => cls.startsWith('card/')).map(([cls, row]) => `${cls}: ${row.first}`);
  };
  const where = (live: ConsoleBottle): string => `${live.frames().join(' > ')} · «${live.bar()}» · #${live.view()?.waitingFor?.promptId}`;

  for (const {road, fixture, choose, commit} of [
    {road: 'the draft\'s pick', fixture: 'draft-showcase-pick', choose: [] as Array<BottleKey>, commit: 'Enter' as BottleKey},
    {road: 'the purchase', fixture: 'draft-showcase-solo-buy', choose: ['Enter'] as Array<BottleKey>, commit: 'Period' as BottleKey},
  ]) {
    for (const fault of ['network', 'refused'] as const) {
      it(`${road}, ${fault === 'network' ? 'its answer lost' : 'refused by the server'}`, async () => {
        const live = await bootBottle(await bottleServer().bootFixture(fixture), {query: 'coverage=1', layout: 'synthetic', onscreen: ['.con-draftws', '.con-cards__strip']});
        const press = async (key: BottleKey, ms: number): Promise<void> => {
          await live.press(key);
          await live.advance(ms);
        };
        await live.advance(12_000);
        // (The plate on the board: A opens the draft.)
        for (let i = 0; i < 6 && !live.frames().includes('draft:browse'); i++) {
          await press('Enter', 2_500);
        }
        expect(live.frames(), where(live)).to.deep.equal(['draft:browse']);
        for (const key of choose) {
          await press(key, 700);
        }
        const cards = grid().map((slot) => slot.getAttribute('data-zoom-slot'));
        expect(cards.length, 'the question\'s cards stand').to.be.greaterThan(1);
        const asked = live.view()?.waitingFor?.promptId;
        live.wire.faultNext((method, url) => method === 'POST' && url.includes('player/input'), fault);
        await press(commit, 1_500);
        expect(live.wire.faulted.map((f) => f.fault), 'the press broke on the wire').to.deep.equal([fault]);
        expect(missing(), `every card of the question is back — ${where(live)}`).to.deep.equal([]);
        expect(grid().map((slot) => slot.getAttribute('data-zoom-slot')), 'the same cards').to.deep.equal(cards);
        // (The alert's own A, where one stands — and the question again.)
        for (let i = 0; i < 3 && /OK/.test(live.bar()); i++) {
          await press('Enter', 800);
        }
        expect(live.view()?.waitingFor?.promptId, 'nothing was taken').to.equal(asked);
        await live.advance(8_000);
        expect(witnessed()).to.deep.equal([]);
        await press(commit, 5_000);
        expect(live.view()?.waitingFor?.promptId, `the same press is taken now — ${where(live)}`).to.not.equal(asked);
      });
    }
  }

  it('the start\'s choice of one prelude of three, its answer lost: the two that tumbled to the discard are the question\'s again', async () => {
    const live = await bootBottle(await bottleServer().bootFixture('valley-trust-burn'), {query: 'coverage=1', layout: 'synthetic', onscreen: ['.con-start']});
    const press = async (key: BottleKey, ms: number): Promise<void> => {
      await live.press(key);
      await live.advance(ms);
    };
    const queue = (): Array<HTMLElement> => [...document.querySelectorAll<HTMLElement>('.con-start [data-queue-slot]')];
    const away = (): Array<string> => queue().filter((slot) => slot.hasAttribute('data-exit-reject') || slot.classList.contains(HIDDEN))
      .map((slot) => slot.getAttribute('data-queue-slot') ?? '');
    await live.advance(12_000);
    await press('Enter', 12_000);
    expect(queue().length, `the corporation's first action drew three preludes — ${where(live)}`).to.equal(3);
    // (The first of them would play with no effect and asks about it; its neighbour is taken at once.)
    await press('ArrowRight', 800);
    const asked = live.view()?.waitingFor?.promptId;
    live.wire.faultNext((method, url) => method === 'POST' && url.includes('player/input'), 'network');
    await press('Enter', 1_500);
    expect(live.wire.faulted.length, 'the press broke on the wire').to.equal(1);
    expect(away(), `every prelude is back — ${where(live)}`).to.deep.equal([]);
    for (let i = 0; i < 3 && /OK/.test(live.bar()); i++) {
      await press('Enter', 800);
    }
    expect(live.view()?.waitingFor?.promptId, 'nothing was taken').to.equal(asked);
    await live.advance(8_000);
    expect(witnessed()).to.deep.equal([]);
    await press('Enter', 6_000);
    expect(live.view()?.waitingFor?.promptId, `the same press is taken now — ${where(live)}`).to.not.equal(asked);
  });
});
