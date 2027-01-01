/*
 * THE SEAT GOES ON ON ANOTHER DEVICE — walks of the monkey's seeds `else…` (2026-12-29), kept whole: each named a class no replay had, and each is
 * the presses and the moves that made it. A walk is read by its classes: none may be named, the last word included.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {monkeyRng, MonkeyStep, replaySteps} from './monkeyWalk';
import {oneOfEachCard} from './oneOfEachCard';

type Step = [BottleKey, number] | 'seats' | {elsewhere: ReadonlyArray<number>};
/** `ends` — what the server asks at the end, over a board with nothing of the walk left on it: the player got THROUGH, not only past the judges. `tail` — how long the page is looked at after the last press (ms; the story's own due is thirty seconds). `dressed` — recorded on a table that holds one of each card (`oneOfEachCard`), as the gate's are since 2026-12-29. */
const WALKS: ReadonlyArray<{seed: string, table: string, dressed?: boolean, tail?: number, ends?: string, what: string, steps: ReadonlyArray<Step>}> = [
  {
    seed: 'else6',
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
    seed: 'else6',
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
    seed: 'else6',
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
  {
    seed: 'else4',
    table: 'nuclear-warhead-locked',
    what: 'a card marked for the sale is played on another device: the sale sells what is in the hand (`letGoOfCardsThatLeft`)',
    steps: [
      ['Comma', 4853], ['ArrowUp', 123], ['Enter', 181], ['Enter', 4712], ['Escape', 314], ['Enter', 1593], ['ArrowRight', 469], ['Enter', 296],
      ['Enter', 697], ['ArrowLeft', 145], ['Enter', 3350], 'seats', ['ArrowUp', 1869], ['Enter', 960],
      {elsewhere: [613527361, 1330122559, 428172254, 82403841, 26736735, 1420319284]}, ['ArrowRight', 172], ['KeyX', 445], ['ArrowDown', 357],
      ['ArrowDown', 1347], ['ArrowDown', 220], ['Enter', 142], ['KeyX', 317], ['ArrowUp', 1680],
      {elsewhere: [1997568420, 1539705473, 922885675, 484573872, 553833373]}, 'seats', ['Enter', 359], ['ArrowLeft', 1362], ['Enter', 1089],
      ['ArrowRight', 479], ['Enter', 6565], ['ArrowDown', 394], ['Enter', 276], ['Enter', 684], ['ArrowDown', 4778], ['ArrowUp', 205],
      ['Enter', 146], ['Period', 145], 'seats', ['KeyX', 131], ['Enter', 147], ['Comma', 1626], ['Escape', 457], ['Period', 170], ['Escape', 1482],
      ['Comma', 233], ['Period', 1760], ['Escape', 1203], ['Comma', 491], ['Escape', 1434], ['Comma', 485], 'seats', ['Period', 418],
      ['Escape', 172], ['Period', 131], ['Comma', 338], ['Period', 246], ['Comma', 426], ['Period', 354], ['ArrowRight', 693], ['Enter', 386],
      ['ArrowRight', 302], ['ArrowLeft', 1901], ['Escape', 422], 'seats', ['Escape', 238],
    ],
  },
  {
    seed: 'else3',
    table: 'nationalist-movement-reds-rule',
    what: 'neutral delegates of a card played elsewhere, the Parliament open here: with nobody to play the rally nothing is held back (`neutralRallyHostFor`)',
    steps: [
      ['Period', 314], ['Comma', 275], ['Period', 4406], ['ArrowUp', 172], ['KeyX', 1412], ['KeyX', 453], ['Enter', 157], ['Enter', 229],
      ['Enter', 1730], ['Escape', 1712], {elsewhere: [1670046670, 1653924735, 809114095, 1755029757, 647574063]}, 'seats', ['ArrowLeft', 261],
      ['ArrowUp', 859], ['Comma', 187], ['Period', 1285], ['KeyQ', 1330], ['ArrowDown', 1834], ['ArrowUp', 133], ['ArrowRight', 131],
      ['ArrowUp', 7960], {elsewhere: [2021796413, 354460751, 1634824713, 2060173617, 380513467, 738875885]}, ['Enter', 1638], ['KeyX', 342], 'seats',
      ['ArrowLeft', 1143], ['Escape', 1970], ['KeyX', 139], ['KeyX', 194], ['KeyX', 176], ['Escape', 126], ['Escape', 440], ['KeyX', 1066],
      {elsewhere: [1506138632, 1613357105, 625472677, 73695177, 700460827]}, ['KeyC', 499], ['ArrowDown', 365], ['Escape', 208], 'seats',
      ['ArrowDown', 1051], ['Escape', 1115], ['ArrowRight', 286], ['Enter', 1083], ['ArrowLeft', 861], ['ArrowDown', 270], ['KeyX', 294],
      ['KeyX', 347], ['KeyE', 1769], ['KeyX', 1101], ['KeyX', 485], ['KeyX', 172], 'seats', ['Escape', 217], ['ArrowDown', 198], ['ArrowUp', 406],
      ['KeyX', 817], ['Escape', 278], ['Enter', 447], ['ArrowUp', 239], ['ArrowUp', 247], ['Period', 399], ['ArrowRight', 482], ['Enter', 283],
      ['Escape', 682], 'seats', ['KeyX', 1417],
    ],
  },
  {
    seed: 'else1',
    table: 'parliament-research-vote',
    what: 'a card read over the board another seat\'s tile waits for: the placement behind it is the player\'s time (`admission:placement:remote-landing:look`)',
    steps: [
      ['ArrowDown', 240], {elsewhere: [1159551878, 1088924047, 1780433311, 55246466, 1052434918, 1807852558]}, ['Period', 287],
      {elsewhere: [2104739446]}, ['ArrowRight', 281], ['KeyX', 499], ['ArrowRight', 386], {elsewhere: [853033781, 955331762]}, ['ArrowUp', 1320],
      ['Enter', 323], ['Escape', 179], 'seats', ['ArrowUp', 444], {elsewhere: [1412776644, 603314745, 1512739248, 445654835]}, ['Escape', 490],
      {elsewhere: [17450893, 39525639]}, ['Enter', 1883], ['Escape', 235], ['ArrowRight', 3070], ['ArrowDown', 241], ['Enter', 178], ['Escape', 203],
      ['ArrowUp', 1094], ['Enter', 404], 'seats', ['ArrowLeft', 1585], ['ArrowUp', 1724], ['ArrowLeft', 480], ['ArrowDown', 1359], ['Escape', 237],
      ['ArrowLeft', 261], ['Escape', 1316], ['Period', 309], ['ArrowRight', 479], ['ArrowDown', 182], ['KeyY', 1123], ['Enter', 166], 'seats',
      ['Enter', 227], ['Escape', 322], ['ArrowDown', 149], ['KeyY', 167], ['KeyX', 398], ['ArrowUp', 458], ['Enter', 183], ['Escape', 389],
      ['Enter', 176], {elsewhere: [1136102775, 1277433953, 16648905, 20813160, 926250117, 1927649866]}, ['KeyX', 5588], ['ArrowUp', 313], 'seats',
      ['KeyX', 181], ['Enter', 164], ['KeyX', 205], ['KeyX', 273], {elsewhere: [449224947, 201658033, 365985677, 945060549, 416735415]},
      ['ArrowRight', 4617], ['KeyX', 406], ['Escape', 1195], ['KeyX', 1681], ['KeyX', 1367], ['Escape', 7746], ['ArrowRight', 429], 'seats',
      ['KeyX', 124],
    ],
  },
  {
    seed: 'else4',
    table: 'scenario-parliament',
    what: 'the delegate the Parliament rose for is chosen there: no «Recruit the delegate» stands over nothing (`choice-outlived`)',
    steps: [
      ['Period', 7948], ['ArrowLeft', 309], ['Escape', 228], ['KeyX', 475], ['ArrowDown', 1955], ['ArrowDown', 158], ['ArrowLeft', 309],
      ['Enter', 398], ['ArrowUp', 839], ['ArrowLeft', 257], ['ArrowLeft', 298], 'seats', ['ArrowLeft', 751], ['KeyX', 173],
      {elsewhere: [1741179909, 1146883357, 197398780]}, ['ArrowRight', 286], ['Enter', 328], {elsewhere: [480235286, 1699295060]},
    ],
  },
  {
    seed: 'else4',
    table: 'robotics-factory-one',
    what: 'a grant\'s vote is given there and a generation goes by: the Parliament does not stand over the purchase (`choice-outlived`)',
    steps: [
      ['Period', 6268], ['ArrowDown', 129], ['Enter', 1619], ['ArrowUp', 1393], {elsewhere: [2023841803, 1017154948]}, ['ArrowUp', 864],
      ['ArrowUp', 351], ['Enter', 388], ['ArrowLeft', 1527], ['KeyX', 3236], ['Enter', 194], 'seats', ['KeyX', 491], ['KeyX', 185], ['Escape', 440],
      ['Escape', 129], ['ArrowLeft', 189], ['KeyQ', 426], ['Enter', 198], ['ArrowDown', 145], ['ArrowDown', 1562],
      {elsewhere: [539602129, 701921698, 1171095331, 541663526, 1131147883, 736136927]}, ['KeyX', 1241], ['Escape', 1840], 'seats',
      ['ArrowLeft', 325], {elsewhere: [427622758, 1372681716, 810570489]}, ['Escape', 1868], ['Escape', 498], ['Enter', 374], ['KeyX', 183],
      ['ArrowUp', 416], ['Escape', 260], ['Escape', 452], {elsewhere: [529894808]}, ['Enter', 144], ['ArrowDown', 827], 'seats', ['ArrowDown', 474],
      ['KeyX', 139], ['ArrowLeft', 155], ['KeyX', 399], ['KeyX', 219], ['KeyX', 1258], ['ArrowLeft', 293], ['ArrowRight', 1027], ['KeyX', 402],
      ['ArrowDown', 898], {elsewhere: [1190695202, 749466917, 1317854238, 394318890]}, ['Enter', 397], 'seats', ['Enter', 144], ['ArrowLeft', 1254],
      ['Enter', 498], ['ArrowUp', 133], ['Enter', 1860], ['Enter', 283], {elsewhere: [1825492358, 1392525842, 1923257095, 1425326917, 1499017312]},
    ],
  },
  {
    seed: 'else7',
    table: 'parliament-reds-budget-bot',
    what: 'the seat loses its party effects there while «Your effects» stands open: no «Open» is lit over an empty list (`unanswered-intent:open`)',
    steps: [
      ['ArrowUp', 5201], ['ArrowDown', 160], ['Period', 625], ['Comma', 282], ['ArrowRight', 474], ['Period', 283], ['ArrowDown', 261],
      ['ArrowUp', 345], ['ArrowLeft', 628], ['ArrowUp', 218], ['ArrowDown', 201], 'seats', ['Enter', 242], ['Enter', 243], ['KeyE', 1485],
      ['KeyX', 331], ['ArrowDown', 137], ['Enter', 265], ['ArrowRight', 277], ['KeyE', 127],
      {elsewhere: [1285607476, 1283587824, 1098173423, 194264598, 613126192, 1125396224]}, ['ArrowDown', 414], ['KeyE', 332], ['KeyQ', 1383],
      'seats', ['Escape', 1591], ['KeyE', 1063], ['ArrowDown', 1955], ['ArrowDown', 490], ['KeyX', 1165], ['KeyQ', 358], ['KeyE', 1016],
      ['ArrowUp', 152], ['KeyQ', 1747], ['KeyE', 410], ['ArrowRight', 1668], ['KeyC', 479], 'seats', ['KeyE', 404], ['Escape', 123], ['Enter', 712],
      ['Enter', 260], ['Enter', 353], ['KeyX', 1010], {elsewhere: [1323216622, 804951347, 1570984677, 2088504393, 917474298]}, ['Enter', 129],
      ['ArrowDown', 496], ['Escape', 1269], ['KeyX', 470], ['Escape', 1738], 'seats', ['Enter', 5201], ['Enter', 459], ['ArrowDown', 229],
      ['ArrowRight', 225], ['ArrowUp', 456], ['KeyX', 162], ['Enter', 147], ['Enter', 334], ['Enter', 311], ['Enter', 442],
    ],
  },
  {
    seed: 'else7',
    table: 'parliament-chairman-quest-bot',
    what: 'a support area is chosen there and the generation ends into its sitting: the open chamber folds the choice and hosts it (`sitting-rise:door-refused`)',
    steps: [
      ['Enter', 190], ['ArrowDown', 378], ['ArrowRight', 242], ['ArrowLeft', 272], ['ArrowLeft', 178], ['ArrowLeft', 399], ['Enter', 334],
      ['Period', 233], ['Comma', 477], ['ArrowDown', 1793], ['Enter', 1985], 'seats', ['KeyX', 358], ['Enter', 375], ['KeyX', 146], ['KeyX', 125],
      ['ArrowDown', 322], ['ArrowRight', 309], ['KeyX', 240], ['KeyX', 1851], ['Escape', 1373], ['KeyY', 304], ['ArrowDown', 331], ['Enter', 230],
      'seats', {elsewhere: [1534691276, 2054990920, 1732881126, 412250634, 46591210]}, ['ArrowDown', 5641],
      {elsewhere: [375114558, 1955047676, 2027384845, 2041318645, 309361229, 1580165424]}, ['KeyQ', 139], ['KeyQ', 440], ['KeyQ', 1255],
      ['ArrowUp', 400], ['Enter', 1705], ['ArrowUp', 292], ['Escape', 234], ['KeyY', 1286],
      {elsewhere: [320282419, 2088769633, 1487162258, 932651947, 1063353169, 1781629194]}, 'seats', ['Enter', 1071], ['KeyX', 393],
      ['ArrowLeft', 290], ['ArrowUp', 207], ['ArrowUp', 184], ['Enter', 200],
    ],
  },
  {
    seed: 'else9',
    table: 'special-design-armed',
    what: 'the seat\'s own vote is being told while the generation ends into its sitting: the told vote folds for it (`sitting-rise:door-refused`, `ghost-forced/parliament`)',
    steps: [
      {elsewhere: [1926288777]}, ['ArrowLeft', 729], ['ArrowRight', 930], ['ArrowRight', 342], ['Comma', 6819], ['ArrowLeft', 5215],
      ['ArrowRight', 274], ['Period', 1267], ['ArrowDown', 315], ['Enter', 1031], ['ArrowRight', 254], 'seats', ['ArrowUp', 298], ['Enter', 1555],
      ['Comma', 257], ['Period', 969], ['Comma', 485], ['Period', 282], ['Escape', 5482], ['ArrowLeft', 1083], ['Period', 387], ['ArrowRight', 236],
      ['ArrowRight', 278], ['Enter', 202], 'seats', ['ArrowUp', 1855], ['Escape', 361], ['Escape', 1142], ['Period', 670], ['ArrowDown', 169],
      ['Enter', 377], ['Enter', 134], ['ArrowLeft', 825], ['ArrowRight', 383], ['Period', 1642], ['ArrowDown', 184], ['ArrowUp', 259], 'seats',
      ['Enter', 354], ['Enter', 720], ['ArrowUp', 399], {elsewhere: [883978912, 1150352385, 1762610279, 355041878, 162226694, 231162055]},
      ['Enter', 1790], ['ArrowDown', 1863], ['ArrowRight', 427], ['ArrowRight', 196], ['ArrowDown', 393], ['ArrowLeft', 613], ['Enter', 1616],
      ['ArrowLeft', 421], 'seats', ['ArrowLeft', 1588], ['ArrowLeft', 457], ['ArrowRight', 1248], ['ArrowDown', 278], ['ArrowLeft', 454],
      ['ArrowRight', 738], ['ArrowDown', 483],
    ],
  },
  {
    seed: 'else9',
    table: 'arabia-receive',
    what: 'a card read in the viewer over an ocean owed: the question and the scales both wait for the take, and the story keeps (`story-due/board-beat-park`)',
    steps: [
      ['ArrowUp', 1185], ['Period', 6557], ['Comma', 406], ['Period', 1994], ['Enter', 287], ['ArrowLeft', 367], ['Enter', 339],
      {elsewhere: [447531328, 349629125, 1877196444]}, ['Enter', 145], ['ArrowDown', 430], ['Escape', 415], 'seats', ['ArrowRight', 1120],
      ['Period', 279], ['Comma', 221], ['Period', 465], ['Comma', 648], ['Period', 5551], ['Comma', 246], ['ArrowUp', 180], ['Period', 749],
      ['Escape', 375], ['ArrowLeft', 830], {elsewhere: [1354696299, 1827326033, 643591606, 1457630938]}, 'seats', ['Period', 497], ['Escape', 230],
      ['Period', 692], ['ArrowRight', 243], ['Comma', 775], ['ArrowLeft', 273], ['Period', 228], ['Escape', 329], ['KeyX', 373], ['Enter', 368],
      ['KeyX', 724], ['ArrowDown', 1045], 'seats', ['Escape', 297], ['Escape', 1134], ['Enter', 370], ['ArrowLeft', 325], ['Escape', 460],
      ['Enter', 222], ['KeyX', 870], ['ArrowDown', 453], ['KeyX', 262], ['KeyX', 1107],
      {elsewhere: [309437420, 2015329823, 1185484960, 439230959, 1035557620, 1115887097]}, ['ArrowRight', 7353], 'seats', ['Enter', 345],
      ['ArrowDown', 419], ['Enter', 1332], ['Enter', 1794], ['Enter', 459], ['Enter', 406], ['ArrowUp', 1067], ['KeyC', 122], ['KeyC', 1298],
      ['Enter', 307], ['ArrowUp', 460], ['Enter', 4013], 'seats', ['Enter', 213],
    ],
  },
  {
    seed: 'else20261229',
    table: 'parliament-biodome-enact',
    what: '«To the research» is pressed at the sitting\'s end and the purchase is made there: the door does not stand a purchase up that is over (`reaped/draft`, #566)',
    steps: [
      ['Enter', 268], ['Enter', 1915], ['ArrowRight', 440], ['Enter', 1345], ['Enter', 486], ['Enter', 230], ['Enter', 426], ['Escape', 1364],
      ['Enter', 202], ['Enter', 359], ['Enter', 215], 'seats', ['ArrowUp', 448], ['Enter', 471], {elsewhere: [1874059393]},
    ],
  },
  {
    seed: 'else20261229',
    table: 'pr-office-locked',
    dressed: true,
    what: 'a trade of the ruler\'s action is over with its generation: its step leaves the sitting it stood on (#567 — an empty bar for good, and nobody said so)',
    steps: [
      ['Period', 7915], ['ArrowDown', 214], ['Enter', 350], {elsewhere: [1527368710, 2098586248, 792578182, 283612054, 1065517274, 177892808]},
      ['Escape', 439], ['ArrowLeft', 376], {elsewhere: [1249117804, 1443078084, 1644538519]}, ['ArrowDown', 1113], {elsewhere: [855010401]},
      ['KeyX', 244], ['Escape', 1082], 'seats', ['KeyX', 1089], ['KeyX', 1677], ['KeyX', 889], ['ArrowRight', 1823],
      {elsewhere: [620671712, 48741594, 2103271805]}, {elsewhere: [1827197921, 1338089068, 586281199, 1170039737]}, ['ArrowUp', 1665], ['KeyX', 142],
      ['KeyX', 7545], ['ArrowLeft', 354], ['KeyX', 1193], ['Escape', 251], 'seats', ['ArrowLeft', 281], ['ArrowDown', 236], ['Escape', 139],
      ['Enter', 448], ['ArrowLeft', 189], ['Enter', 1559], ['ArrowLeft', 467], ['Escape', 341], ['Enter', 846], ['Enter', 187], ['ArrowLeft', 1447],
      ['Enter', 1304], 'seats', ['ArrowLeft', 428], ['ArrowUp', 328], ['KeyX', 1816], ['ArrowUp', 366], ['ArrowLeft', 255], ['ArrowLeft', 219],
      ['ArrowRight', 162], {elsewhere: [794562161, 384326085, 2109579544, 1075673661, 1926176931]},
    ],
  },
  {
    seed: 'else10',
    table: 'nobel-prize-exhausted',
    dressed: true,
    tail: 40_000,
    what: 'the cell a drawn card came from is looked at (L3) over an ocean owed: the look is the player\'s, and the scales wait for them (`story-due/board-beat-park`)',
    steps: [
      ['Enter', 140], ['KeyE', 269], ['ArrowUp', 350], ['ArrowUp', 194], ['ArrowUp', 143], ['ArrowRight', 164], ['ArrowLeft', 146],
      ['ArrowDown', 1714], ['ArrowDown', 125], ['ArrowDown', 154], ['ArrowLeft', 291], 'seats', ['ArrowUp', 267], ['Enter', 294], ['Enter', 498],
      ['ArrowLeft', 876], ['ArrowRight', 4812], ['KeyX', 430], ['Enter', 222], ['ArrowDown', 334], ['Period', 1794], ['KeyX', 175], ['KeyX', 467],
      ['Escape', 5618], 'seats', ['ArrowDown', 1087], {elsewhere: [194242048, 1836211900, 928456683, 209674111]}, ['Enter', 187], ['KeyX', 3960],
      ['Escape', 456], ['KeyX', 7080], ['KeyX', 406], ['KeyX', 213], ['KeyX', 451], ['ArrowDown', 283], ['ArrowUp', 432], ['Escape', 322], 'seats',
      ['ArrowLeft', 344], ['Enter', 1420], ['Escape', 219], ['Enter', 619], ['KeyX', 484], ['ArrowUp', 219], ['ArrowLeft', 274], ['ArrowLeft', 339],
      ['Escape', 171], ['Escape', 770], ['ArrowLeft', 920], ['ArrowLeft', 3216], 'seats', ['Escape', 134], ['Enter', 370], ['KeyX', 340],
      ['KeyX', 448], ['KeyX', 1605], {elsewhere: [519497433, 397443345, 1822239359, 366430249, 972631957]}, ['Enter', 273], ['ArrowRight', 390],
      ['Enter', 5017], ['ArrowUp', 1610], ['ArrowRight', 352], ['Escape', 415], 'seats', ['KeyC', 5398],
    ],
  },
  {
    seed: 'else15',
    table: 'first-action-philares-opening',
    what: 'a resource\'s choice is put by inside the opening and the wheel opens over the board: the opening\'s scene is away by its own word, and its line is not «gone» (`flow-line:gone:start:browse`)',
    steps: [
      ['ArrowDown', 493], ['Enter', 1374], ['Enter', 426], ['Enter', 161], ['Escape', 345], ['ArrowLeft', 198], ['ArrowUp', 187], ['Comma', 376],
      ['ArrowRight', 316], ['ArrowLeft', 720], ['Period', 828], 'seats', ['Comma', 346], ['Period', 247], ['ArrowRight', 1747], ['Comma', 185],
      ['Period', 308], ['ArrowLeft', 372],
    ],
  },
  {
    seed: 'else14',
    table: 'solo-pre-endgame',
    dressed: true,
    tail: 24_000,
    what: 'the plants\' conversion is open on a cell and the planet is finished from another device: the scene does not wait for the pick\'s camera (`terraformed:armed-quiet`)',
    steps: [
      ['Comma', 426], ['ArrowLeft', 1724], {elsewhere: [223262731, 491030717, 749482110, 522857082, 1639878387]},
    ],
  },
  {
    seed: 'else16',
    table: 'field-hydro-terminal',
    dressed: true,
    what: 'a question put by is answered elsewhere and one of the same words is asked: it is not «set aside» (`dangling/deferred`)',
    steps: [
      'seats', {elsewhere: [56273630]}, {elsewhere: [2014929476, 65750301]}, ['Escape', 348],
      {elsewhere: [1129942486, 555559501, 314015851, 1346425523, 919573099]},
    ],
  },
  {
    seed: 'else16',
    table: 'venus-trade-unity-bonus-2p',
    dressed: true,
    what: 'the opening is set aside, the colonies serve its question, B: they park over it with their claim (`host-gone/colonies`)',
    steps: [
      ['Enter', 284], {elsewhere: [2112987512, 1839824660]}, ['Escape', 435], {elsewhere: [306028937, 1434192842, 909978451, 1622534149]},
      ['Escape', 1450], ['Escape', 338], ['Enter', 183], ['Escape', 496],
    ],
  },
  {
    seed: 'else20261230',
    table: 'parliament-migration-vote',
    dressed: true,
    what: 'a standard project\'s colony is chosen elsewhere and a sitting asks: the project goes back to its list (`unanswered-intent/select:option`)',
    steps: [
      ['ArrowUp', 368], ['Period', 333], ['Comma', 1304], ['Period', 213], ['Comma', 271], ['ArrowUp', 446], ['ArrowRight', 186], ['Enter', 217],
      ['ArrowRight', 329], ['ArrowDown', 455], ['Enter', 833], 'seats', ['KeyX', 231], ['Enter', 341], ['Escape', 330], {elsewhere: [1409099797]},
      ['Enter', 212], ['Enter', 1046], {elsewhere: [1527567121, 1103561157, 1622426460]}, ['ArrowDown', 456], ['Enter', 427], ['Enter', 834],
      ['Enter', 268], ['KeyY', 205], 'seats', ['Enter', 403], ['Enter', 147], ['KeyE', 419], ['KeyX', 446], ['ArrowRight', 3708],
      ['ArrowRight', 980], ['KeyQ', 293], ['KeyQ', 361], ['ArrowUp', 386], ['KeyY', 232],
      {elsewhere: [1650117479, 150711316, 1379940422, 547998750]}, ['ArrowRight', 1078], 'seats', ['Enter', 1120], ['KeyQ', 162], ['ArrowLeft', 345],
      ['ArrowRight', 201], ['Enter', 1848], ['ArrowUp', 428], ['ArrowUp', 447], ['Enter', 257], ['Enter', 308], ['ArrowLeft', 1474],
    ],
  },
  {
    seed: 'else16',
    table: 'venus-trade-unity-bonus-2p',
    dressed: true,
    ends: 'or',
    what: 'the seat trades on another device and its opening still stands here: the colonies stand over it, and the card is taken, thrown away, the turn goes on (#580 — every press was the opening\'s, its scene over them; a rival\'s trade: replayRivalsTradeUnderTheOpening)',
    steps: [
      ['Enter', 284], {elsewhere: [2112987512, 1839824660]}, ['Escape', 435], {elsewhere: [306028937, 1434192842, 909978451, 1622534149]},
      ['Enter', 3500], ['Enter', 3000], ['Enter', 3000], ['Enter', 3000], ['Enter', 3000],
    ],
  },
  {
    seed: 'else16',
    table: 'venus-trade-unity-bonus-2p',
    dressed: true,
    ends: 'or',
    what: '…and by the plate, the opening put by: the card waits behind the scales\' story, and the door shows it before the discard',
    steps: [
      ['Enter', 284], {elsewhere: [2112987512, 1839824660]}, ['Escape', 435], {elsewhere: [306028937, 1434192842, 909978451, 1622534149]},
      ['Escape', 1450], ['Escape', 338], ['Enter', 183], ['Enter', 3000], ['Enter', 3000], ['Enter', 3000], ['Enter', 3000], ['Escape', 496],
      ['Enter', 4000], ['Enter', 4000], ['Enter', 4000],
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
      restoreRandom = bottleServer().seedProcessRandom(monkeyRng(`${walk.seed}:${walk.table}:world`)());
      const table = await bottleServer().bootFixture(walk.table, walk.dressed === true ? oneOfEachCard : undefined);
      let live = await bootBottle(table);
      await live.advance(3_000);
      live = await replaySteps(live, table.seats.length, walk.steps.map(stepOf));
      await live.advance(walk.tail ?? 18_000);
      expect(live.liveness().defects.map((defect) => `${defect.cls} — ${defect.text.slice(0, 200)}`)).to.deep.equal([]);
      if (walk.ends !== undefined) {
        expect({asked: live.view()?.waitingFor?.type, frames: live.frames()}).to.deep.equal({asked: walk.ends, frames: []});
      }
    });
  }
});
