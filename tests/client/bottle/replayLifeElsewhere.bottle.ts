/*
 * THE SEAT GOES ON ON ANOTHER DEVICE — three walks of the monkey's seed `else6` (2026-12-29), kept whole: each named a class no replay had, and each is
 * the presses and the moves that made it. A walk is read by its classes: none may be named, the last word included.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {monkeyRng, MonkeyStep, replaySteps} from './monkeyWalk';

type Step = [BottleKey, number] | 'seats' | {elsewhere: ReadonlyArray<number>};
const WALKS: ReadonlyArray<{table: string, what: string, steps: ReadonlyArray<Step>}> = [
  {
    table: 'scenario-parliament',
    what: 'two draws in one answer, a walk of the Agenda behind them: the player reads, and nobody is late (`agendaWalk` flow:walk, the first presentation\'s bound)',
    steps: [
      ['Period', 1747], ['ArrowUp', 1014], ['Enter', 1174], ['ArrowRight', 499], ['ArrowLeft', 712], ['Enter', 1046], ['Period', 343],
      ['Comma', 1076], ['Period', 357], ['Comma', 126], ['Period', 133], 'seats', ['Comma', 377],
      {elsewhere: [1344231667, 891243441, 131341774, 1273381362, 1289003623, 1181965160]}, ['ArrowLeft', 472], ['Enter', 361], ['ArrowLeft', 388],
      ['Comma', 486], ['ArrowRight', 231], ['Escape', 426], ['Period', 278], ['Escape', 281], {elsewhere: [1797219891]},
      {elsewhere: [1690161177, 520651737, 1668441777, 755000076, 474367976, 937019283]}, 'seats', ['Escape', 353], ['Comma', 225], ['Escape', 229],
      ['ArrowLeft', 178], ['Period', 999], ['Comma', 158], {elsewhere: [1991631969, 2022629941, 1885579747, 1789799379, 1885545735]},
      ['ArrowLeft', 445], ['Period', 1166], ['ArrowRight', 274], ['ArrowLeft', 172], ['ArrowLeft', 418], 'seats', ['Enter', 1539], ['Escape', 294],
      ['Escape', 454], ['ArrowRight', 960], ['Period', 457], ['Escape', 1298], ['Period', 344], ['Escape', 486], ['ArrowUp', 195], ['Period', 435],
      ['ArrowLeft', 429], ['Comma', 230], 'seats', ['Period', 7446], ['Comma', 385], ['Period', 294], ['Comma', 396], ['Period', 331],
      ['Comma', 1923], ['Period', 995], ['Comma', 128], ['Enter', 476], ['ArrowUp', 653], ['ArrowLeft', 266], {elsewhere: [1348937542, 513054049]},
      'seats', {elsewhere: [1877604538, 1296094213, 834081004, 1920011472]},
    ],
  },
  {
    table: 'bot-rumours',
    what: 'a sitting held and answered without this page: another seat\'s tile waits for no sitting that is over (`sittingRise`)',
    steps: [
      ['ArrowLeft', 454], ['Period', 351], ['Comma', 904], ['Escape', 620], ['ArrowRight', 220], ['Comma', 5636], ['Period', 390],
      ['ArrowRight', 149], ['Enter', 324], ['KeyX', 1838], ['ArrowDown', 1316], 'seats', ['ArrowLeft', 1403], ['Comma', 226], ['ArrowDown', 391],
      ['Enter', 423], ['Comma', 367], {elsewhere: [1550483689, 1688974912, 567795645, 1635029418, 592438597, 1603765944]}, ['Escape', 152],
      ['Period', 1290], ['Comma', 450], ['Period', 194], ['Escape', 450], ['Escape', 404], 'seats', ['Comma', 145],
      {elsewhere: [1423387036, 623361739, 461811260, 1200407003, 1866288227, 1957992580]}, {elsewhere: [1080963904, 1729639794, 652650580]},
      ['Enter', 406], ['Period', 412], ['Comma', 160], ['Period', 1125], ['Comma', 5408], ['Escape', 436], ['Enter', 489], ['KeyX', 1951],
      ['KeyX', 245], 'seats', ['Escape', 466], ['Enter', 250], ['KeyX', 257], ['ArrowLeft', 207], ['ArrowLeft', 944], ['ArrowDown', 1452],
      ['Escape', 209], ['ArrowLeft', 317], ['KeyX', 293], ['ArrowRight', 428], ['ArrowDown', 468], ['ArrowUp', 149], 'seats', ['Escape', 169],
      ['Escape', 198], ['Escape', 349], ['Comma', 1878], ['ArrowUp', 146], ['Period', 221], ['ArrowDown', 305], ['ArrowDown', 463], ['KeyX', 753],
      ['KeyX', 472], ['ArrowUp', 5267], ['Enter', 1541], 'seats', ['ArrowRight', 324],
    ],
  },
  {
    table: 'pluto-settlements-empty-hand',
    what: 'Pluto\'s second discard made on another device: the trade put aside leaves with its end (`colonyBonusSequence`, `whenColonyResolutionLiveChanges`)',
    steps: [
      ['Period', 227], ['Comma', 172], ['ArrowLeft', 1814], ['Period', 199], ['Comma', 456], ['Period', 498], ['Comma', 298], ['ArrowRight', 200],
      ['ArrowUp', 970], ['Period', 224], ['Comma', 183], 'seats', ['Period', 360], ['ArrowRight', 1648], ['Enter', 439], ['KeyX', 419],
      ['ArrowUp', 315], ['ArrowUp', 400], ['ArrowLeft', 647], ['ArrowDown', 231], ['ArrowLeft', 154], ['Enter', 380], ['Enter', 390],
      ['ArrowDown', 146], 'seats', ['Enter', 474], ['ArrowDown', 1135], ['Enter', 215], ['ArrowDown', 225], ['Enter', 180], ['Enter', 911],
      ['Escape', 473], ['ArrowDown', 7336], ['Enter', 6762], ['ArrowUp', 365], {elsewhere: [400059080, 1071667957, 2023849544, 515214659]},
      ['ArrowDown', 499], 'seats', {elsewhere: [1966469153, 1546848992, 1867179907, 766106833]}, ['Enter', 705], ['ArrowUp', 180], ['Escape', 195],
      ['ArrowRight', 1471], ['ArrowUp', 197], ['ArrowLeft', 1118], ['Comma', 727], ['ArrowRight', 457], ['Period', 202], ['Escape', 180],
      ['Enter', 406], 'seats', ['Enter', 758], ['Period', 486], ['ArrowDown', 470], ['ArrowRight', 121], ['ArrowDown', 294], ['ArrowDown', 170],
      ['Enter', 451], ['KeyX', 602], ['ArrowUp', 150], ['ArrowLeft', 270], ['ArrowRight', 367], ['ArrowDown', 1935], 'seats', ['Escape', 1554],
    ],
  },
];
const stepOf = (step: Step): MonkeyStep => step === 'seats' ? {do: 'seats'} : Array.isArray(step) ? {do: 'press', key: step[0], pauseMs: step[1]} : {do: 'elsewhere', seeds: step.elsewhere};

describe('replay · walks with a life elsewhere', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let restoreRandom: (() => void) | undefined;
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
  });
  for (const walk of WALKS) {
    it(`${walk.table}: ${walk.what}`, async () => {
      restoreRandom = bottleServer().seedProcessRandom(monkeyRng(`else6:${walk.table}:world`)());
      const table = await bottleServer().bootFixture(walk.table);
      let live = await bootBottle(table);
      await live.advance(3_000);
      live = await replaySteps(live, table.seats.length, walk.steps.map(stepOf));
      await live.advance(18_000);
      expect(live.liveness().defects.map((defect) => `${defect.cls} — ${defect.text.slice(0, 200)}`)).to.deep.equal([]);
    });
  }
});
