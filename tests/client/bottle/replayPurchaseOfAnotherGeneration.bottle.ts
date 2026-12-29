/*
 * THE PURCHASE SHOWS THE CARDS IT ASKS ABOUT (the monkey with a life elsewhere, 2026-12-29 — `unexpected-application-sole`, its own walk to the place; four
 * tables more named the same refusal).
 *
 * The page stood in one generation's purchase while the seat bought, played and came to the next one on another device. The stage never left «buy», so its
 * frozen row stood on: four cards of the last generation over a question that offered four others, and RT answered «Card Cupola City not found».
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {monkeyRng, MonkeyStep, replaySteps} from './monkeyWalk';

type Step = [BottleKey, number] | 'seats' | {elsewhere: ReadonlyArray<number>};
const WALK: ReadonlyArray<Step> = [
  ['KeyX', 5877], ['ArrowLeft', 322], ['Enter', 445], ['Enter', 308], ['KeyX', 1951], ['KeyX', 415], ['KeyX', 1529], ['KeyX', 172], ['KeyX', 350],
  ['Escape', 391], ['Escape', 187], 'seats', ['Period', 7211], ['Comma', 320], ['Period', 302], ['ArrowRight', 171], ['Escape', 141],
  ['Period', 1339], {elsewhere: [1030734326, 1049924759, 2079502998, 649974901, 1649546107]}, {elsewhere: [1076232088, 1591343869]}, ['Comma', 240],
  ['Period', 292], ['Comma', 429], {elsewhere: [1994274568, 1171234605]}, 'seats', {elsewhere: [573612237, 59972060, 462749477]},
  {elsewhere: [764913767, 721513698, 355254013]}, {elsewhere: [1229380582, 1670952834, 747360516, 303193543]}, ['Period', 1010], ['Comma', 217],
  ['ArrowUp', 152], ['Period', 176], {elsewhere: [1495103259]}, ['Comma', 165], ['ArrowDown', 1536], ['ArrowUp', 270], ['Enter', 463], 'seats',
  {elsewhere: [1409257398, 1810306150, 2144002817, 723322054, 1732171431, 1559343454]},
];
const stepOf = (step: Step): MonkeyStep => step === 'seats' ? {do: 'seats'} : Array.isArray(step) ? {do: 'press', key: step[0], pauseMs: step[1]} : {do: 'elsewhere', seeds: step.elsewhere};

describe('replay · a purchase the page had not left, and the next one asked', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let restoreRandom: (() => void) | undefined;
  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(monkeyRng('else4:unexpected-application-sole:world')());
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
  });
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;

  it('the row is the question\'s own: a card of it is chosen, RT buys it, and nothing is refused', async () => {
    const table = await bottleServer().bootFixture('unexpected-application-sole');
    let live = await bootBottle(table);
    await live.advance(3_000);
    live = await replaySteps(live, table.seats.length, WALK.map(stepOf));
    const asked = live.view()?.waitingFor as unknown as {type?: string, promptId?: number, cards?: ReadonlyArray<{name: string}>} | undefined;
    expect({asks: asked?.type, stands: live.frames()}, `the premise: the next purchase is asked over the one that stood — «${live.bar()}»`).to.deep.equal({asks: 'card', stands: ['draft:browse']});
    await live.advance(6_000);
    const row = (): Array<string | null> => [...doc().querySelectorAll('[data-draft-buy-slot]')].map((el) => el.getAttribute('data-draft-buy-slot'));
    expect(row(), 'the cards on the table').to.deep.equal(asked?.cards?.map((card) => card.name));
    await live.press('Enter');
    await live.advance(900);
    expect(live.bar(), 'one is chosen').to.contain('Buy 1');
    await live.press('Period');
    expect(await live.until(() => bottleServer().seatTruth(live.seatId).promptId !== asked?.promptId, 6_000), 'and bought').to.equal(true);
    await live.advance(12_000);
    expect(live.lines().filter((line) => line.includes('answer refused'))).to.deep.equal([]);
    expect(live.liveness().defects.map((defect) => `${defect.cls} — ${defect.text.slice(0, 160)}`)).to.deep.equal([]);
  });
});
