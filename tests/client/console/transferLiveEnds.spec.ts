import {expect} from 'chai';
import {registerResourceTransferStage, runResourceTransfers, transferEndPointNow} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {runTransferFlight} from '@/client/console/resourceTransfer/resourceTransferDirector';
import {unpaintedUnder} from '@/client/console/resourceTransfer/transferEndVisible';
import {resolveGainIconEnds, resolvePlayGainIconEnds} from '@/client/console/consoleActionCommitMotion';
import {seatChipEnd} from '@/client/console/tilePlacement/cityDataPayoutBeat';
import {railAnswerTags} from '@/client/console/played/receivingStageModel';
import {Tag} from '@/common/cards/Tag';
import {EffectForecastFact} from '@/common/models/EffectForecastModel';
import {installMotionClock, MotionClock} from '../testing/motionClock';
import {CardName} from '@/common/cards/CardName';

/*
 * «ОБА КОНЦА ПОЛЁТА — ЖИВЫЕ» (T06) — the DOM half. An end is an object measured NOW: where it is painted (a source) or
 * where it rests (a destination), through the ONE verdict of a visible end; gone means no point at all (the run then
 * does not fly — never a token out of / into the pose the object had). The sentinel names a bare point over nothing.
 */
describe('a flight end is an object — measured now', () => {
  let root: HTMLElement;
  /** A flight is told on the motion clock: a spec that waits for it on the wall measures the machine. */
  let motion: MotionClock | undefined;
  const originalFromPoint = document.elementsFromPoint;

  const box = (el: Element, rect: {left: number, top: number, width: number, height: number}) => {
    (el as HTMLElement).getBoundingClientRect = () => ({
      ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height, x: rect.left, y: rect.top, toJSON: () => ({}),
    }) as DOMRect;
  };

  beforeEach(() => {
    root = document.createElement('div');
    root.className = 'con-root';
    document.body.appendChild(root);
    Object.defineProperty(window, 'innerWidth', {value: 1920, configurable: true});
    Object.defineProperty(window, 'innerHeight', {value: 1080, configurable: true});
  });

  afterEach(() => {
    motion?.uninstall();
    motion = undefined;
    root.remove();
    document.elementsFromPoint = originalFromPoint;
  });

  it('an object end answers the place on its CURRENT box — it follows the object that moved', () => {
    const icon = document.createElement('span');
    root.appendChild(icon);
    box(icon, {left: 100, top: 100, width: 20, height: 20});
    document.elementsFromPoint = () => [icon];
    const end = {el: icon, fx: 0.5, fy: 0.5};
    expect(transferEndPointNow(end, 'source')).deep.eq({x: 110, y: 110});
    box(icon, {left: 400, top: 60, width: 20, height: 20});
    expect(transferEndPointNow(end, 'source'), 'measured again, never cached').deep.eq({x: 410, y: 70});
  });

  it('a gone object is NO end — unmounted, hidden or covered by a foreign band surface', () => {
    const icon = document.createElement('span');
    root.appendChild(icon);
    box(icon, {left: 100, top: 100, width: 20, height: 20});
    const end = {el: icon, fx: 0.5, fy: 0.5};
    // Covered by a standing workspace that does not contain it.
    const glass = document.createElement('div');
    glass.className = 'con-ws con-cardactions';
    root.appendChild(glass);
    document.elementsFromPoint = () => [glass];
    expect(transferEndPointNow(end)).eq(undefined);
    // Hidden.
    document.elementsFromPoint = () => [icon];
    icon.style.visibility = 'hidden';
    expect(transferEndPointNow(end)).eq(undefined);
    icon.style.visibility = '';
    // Unmounted (the composer folded).
    icon.remove();
    expect(transferEndPointNow(end)).eq(undefined);
  });

  it('a bare point answers itself (it has no object to re-measure)', () => {
    expect(transferEndPointNow({x: 5, y: 6})).deep.eq({x: 5, y: 6});
  });

  it('the sentinel: nothing painted under a point is named — the page or the console\'s bare root; anything real is not', () => {
    document.elementsFromPoint = () => [root, document.body, document.documentElement];
    expect(unpaintedUnder({x: 10, y: 10})).to.match(/con-root/);
    const cell = document.createElement('div');
    cell.className = 'board-space';
    root.appendChild(cell);
    document.elementsFromPoint = () => [cell, root];
    expect(unpaintedUnder({x: 10, y: 10})).eq(undefined);
    expect(unpaintedUnder({x: -4, y: 10})).eq('off-screen');
  });

  it('a BARE POINT whose place left the screen gives no birth: the board it was measured on is gone, the bare hull stands there', async () => {
    const cell = document.createElement('div');
    cell.className = 'board-space';
    root.appendChild(cell);
    const clock = motion = installMotionClock();
    const fly = async () => {
      const chip = document.createElement('div');
      root.appendChild(chip);
      const handles = runTransferFlight({chip, beat: undefined}, {from: {x: 40, y: 40}, to: {x: 400, y: 300}, index: 0, delayMs: 0, uiScale: 1, hold: false});
      await clock.drive(handles.touched, 'the flight\'s end', 6_000);
      return handles.report.born;
    };
    document.elementsFromPoint = () => [cell, root];
    expect(await fly(), 'the cell is on screen: the token is born on it').eq('painted');
    document.elementsFromPoint = () => [root, document.body, document.documentElement];
    expect(await fly(), 'the Parliament took the board away').eq('unpainted');
  });

  it('a birth is judged in ITS frame: the board leaves while the token is in the air, and nobody says it was born out of nothing', async () => {
    // (The autopilot's browser game 251048: an ocean's M€ was born on its cell, the player opened the hand under the
    // flying coin, and the touchdown asked the birth's place — the bare hull by then.)
    const cell = document.createElement('div');
    cell.className = 'board-space';
    const row = document.createElement('div');
    root.append(cell, row);
    box(row, {left: 400, top: 300, width: 80, height: 30});
    let boardStands = true;
    document.elementsFromPoint = (x: number, y: number) => x >= 400 && x <= 480 && y >= 300 && y <= 330 ? [row, root] : boardStands ? [cell, root] : [root];
    const chip = document.createElement('div');
    const beat = document.createElement('div');
    root.append(chip, beat);
    const unstage = registerResourceTransferStage({piece: () => ({chip, beat})});
    const said: Array<string> = [];
    const original = console.warn;
    console.warn = (...args: Array<unknown>) => said.push(args.map(String).join(' '));
    let born: string | undefined;
    const clock = motion = installMotionClock();
    try {
      await clock.drive(runResourceTransfers({
        specs: [{channel: 'stock', resource: 'megacredits', amount: 1}], source: {}, origins: [{x: 40, y: 40}],
        destination: {el: row, fx: 0.5, fy: 0.5}, arrival: 'auto',
        onLeft: () => {
          boardStands = false;
        },
        onTouchdown: (_spec, report) => {
          born = report.born;
        },
      }), 'the flight\'s end', 6_000);
    } finally {
      console.warn = original;
      unstage();
    }
    expect({born, boardStands}, 'the premise: the token was born on its cell, then the board went').deep.eq({born: 'painted', boardStands: false});
    expect(said.filter((line) => line.includes('[transfer]'))).deep.eq([]);
  });

  it('the ACTION COMMIT\'s origins are the printed icon ELEMENTS (re-measured at the birth), never the points of the press', () => {
    const card = document.createElement('div');
    const icon = document.createElement('span');
    icon.className = 'pcard-ic';
    icon.style.backgroundImage = 'url(assets/resources/plant.png)';
    card.appendChild(icon);
    root.appendChild(card);
    box(icon, {left: 50, top: 50, width: 20, height: 20});
    const [end] = resolveGainIconEnds({cardEl: card, groupEl: undefined, resultEl: undefined, costEl: undefined},
      [{channel: 'stock', resource: 'plants', amount: 1}]);
    expect(end?.el).eq(icon);
    expect(end).to.include({fx: 0.5, fy: 0.5});
  });

  it('a PLAY\'s gains are born on the ON-PLAY row\'s printed icons — every channel, the k-th on the k-th, never inside a frame (P84 · DK)', () => {
    const face = document.createElement('div');
    const ic = (url: string, parent: HTMLElement, at: number) => {
      const el = document.createElement('span');
      el.className = 'pcard-ic';
      el.style.backgroundImage = `url(assets/resources/${url})`;
      parent.appendChild(el);
      box(el, {left: at, top: 10, width: 20, height: 20});
      return el;
    };
    // The card's action frame prints a floater too («spend 1 floater») — it is NOT the play's.
    const frame = document.createElement('div');
    frame.className = 'pcard-effect';
    face.appendChild(frame);
    ic('floater.png', frame, 10);
    const f1 = ic('floater.png', face, 100);
    const f2 = ic('floater.png', face, 130);
    const plant = ic('plant.png', face, 160);
    const prod = document.createElement('div');
    prod.className = 'pcard-prod';
    face.appendChild(prod);
    const energy = ic('power.png', prod, 200);
    const mc = document.createElement('span');
    mc.className = 'pcard-mi pcard-mi--mc';
    mc.textContent = '3';
    face.appendChild(mc);
    box(mc, {left: 240, top: 10, width: 20, height: 20});
    root.appendChild(face);
    const ends = resolvePlayGainIconEnds(face, [
      {channel: 'card-resource', resource: 'floater', amount: 1, targetCard: CardName.DIRIGIBLES},
      {channel: 'card-resource', resource: 'floater', amount: 1, targetCard: CardName.DIRIGIBLES},
      {channel: 'stock', resource: 'plants', amount: 2},
      {channel: 'production', resource: 'energy', amount: 1},
      {channel: 'stock', resource: 'megacredits', amount: 3},
      {channel: 'stock', resource: 'heat', amount: 2},
    ]);
    expect(ends.map((e) => e?.el)).deep.eq([f1, f2, plant, energy, mc, undefined]);
  });

  it('a PRODUCTION\'s M€ is born on the M€ tile printed ON the plate, a stock M€ on the tile OFF it — whatever the print order (PC03 · PL-1860)', () => {
    const face = document.createElement('div');
    const tile = (text: string, parent: HTMLElement, at: number) => {
      const el = document.createElement('span');
      el.className = 'pcard-mi pcard-mi--mc';
      el.textContent = text;
      parent.appendChild(el);
      box(el, {left: at, top: 10, width: 20, height: 20});
      return el;
    };
    // The plate FIRST in print order — a reading that took «the first M€ tile» gave the stock the production's «2».
    const prod = document.createElement('div');
    prod.className = 'pcard-prod';
    face.appendChild(prod);
    box(prod, {left: 0, top: 0, width: 60, height: 40});
    const energy = document.createElement('span');
    energy.className = 'pcard-ic';
    energy.style.backgroundImage = 'url(assets/resources/power.png)';
    prod.appendChild(energy);
    box(energy, {left: 5, top: 10, width: 20, height: 20});
    const prodMc = tile('2', prod, 30);
    const stockMc = tile('31', face, 100);
    root.appendChild(face);
    const ends = resolvePlayGainIconEnds(face, [
      {channel: 'stock', resource: 'megacredits', amount: 31},
      {channel: 'production', resource: 'energy', amount: 1},
      {channel: 'production', resource: 'megacredits', amount: 2},
    ]);
    expect(ends.map((e) => e?.el)).deep.eq([stockMc, energy, prodMc]);
  });

  it('another seat\'s chip is the destination as an OBJECT — and no chip on screen is no destination (never the top of the screen)', () => {
    expect(seatChipEnd('red'), 'no strip').eq(undefined);
    const chip = document.createElement('span');
    chip.className = 'con-status__player';
    const dot = document.createElement('span');
    dot.className = 'con-status__dot player_bg_color_red';
    chip.appendChild(dot);
    root.appendChild(chip);
    box(dot, {left: 300, top: 20, width: 12, height: 12});
    expect(seatChipEnd('red')?.el).eq(dot);
    expect(seatChipEnd('blue')).eq(undefined);
  });
});

describe('the table\'s answer on the rail has a printed cause on the played card (T06 GMO Contract)', () => {
  const fact = (over: Partial<EffectForecastFact>): EffectForecastFact => ({
    source: {kind: 'card', name: CardName.GMO_CONTRACT, owner: 'blue', channel: 'card-played'},
    recipient: {kind: 'you'},
    certainty: 'exact',
    effects: [{icon: 'megacredits', amount: 2, direction: 'gain'}],
    reason: 'You play a card with an animal, plant or microbe tag',
    reasonTag: Tag.PLANT,
    ...over,
  } as EffectForecastFact);

  it('an exact card answer for you, woken by a tag: its rail row carries that tag and its share — one cause per printed tag', () => {
    expect(railAnswerTags([fact({})])).deep.eq({'stock:megacredits': [{tag: Tag.PLANT, amount: 2}]});
    expect(railAnswerTags([fact({}), fact({reasonTag: Tag.ANIMAL}), fact({reasonTag: Tag.MICROBE})])).deep.eq({'stock:megacredits': [
      {tag: Tag.PLANT, amount: 2}, {tag: Tag.ANIMAL, amount: 2}, {tag: Tag.MICROBE, amount: 2},
    ]});
  });

  it('a party\'s answer, a question, another seat\'s gain, an answer with no tag: nothing to be born on', () => {
    expect(railAnswerTags([fact({source: {kind: 'party', name: 'Greens', channel: 'card-played'} as unknown as EffectForecastFact['source']})])).deep.eq({});
    expect(railAnswerTags([fact({certainty: 'asks'})])).deep.eq({});
    expect(railAnswerTags([fact({recipient: {kind: 'player', color: 'red'} as unknown as EffectForecastFact['recipient']})])).deep.eq({});
    expect(railAnswerTags([fact({reasonTag: undefined})])).deep.eq({});
  });
});
