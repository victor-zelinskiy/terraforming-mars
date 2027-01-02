/*
 * THE WALKS OF THE GATE OF 2027-01-02 (the landing's head 85a1607fdf), kept whole: six of its parts were red, each by a class no replay had. A walk is read by its
 * classes: none may be named, the last word included.
 */
import {expect} from 'chai';
import {replayWalks, WalkRow} from './walkRows';

const WALKS: ReadonlyArray<WalkRow> = [
  {
    seed: 'else20',
    table: 'vp-cell-rival',
    dressed: true,
    what: 'the seat\'s own effects are read inside the Parliament as a sitting begins and its law asks: the reading gives the stage to it (`question:held-by-nobody`)',
    then: {after: 45, play: async (live) => {
      // (The card they were reading over it closes first; the chamber is the sitting\'s by then.)
      for (let i = 0; i < 4 && document.querySelector('.con-zoom, .card-zoom-container') !== null; i++) {
        await live.press('Escape');
        await live.advance(1_500);
      }
      await live.advance(6_000);
      expect({stage: live.pageModules.consoleParliamentFlow.parliamentFlow.stage, asked: live.view()?.waitingFor?.type}, 'the sitting stands in the chamber, with its question').to.deep.equal({stage: 'sitting', asked: 'card'});
    }},
    steps: [
      ['ArrowLeft', 297], ['Comma', 4689], ['ArrowUp', 381], ['Period', 485], ['ArrowDown', 474], ['Enter', 298], ['KeyX', 123], ['ArrowUp', 360],
      ['KeyX', 370], ['Escape', 1371], ['Enter', 254], 'seats', ['ArrowDown', 301], ['ArrowDown', 301], ['Escape', 161], ['ArrowDown', 359],
      ['ArrowLeft', 446], ['ArrowUp', 720], ['Enter', 1597], ['ArrowDown', 241], ['Enter', 203], ['ArrowUp', 1248], ['KeyX', 401], ['Escape', 7091],
      'seats', ['KeyX', 244], ['Enter', 154], ['ArrowDown', 374], ['Enter', 211], ['KeyX', 398], ['ArrowRight', 1032], ['KeyX', 318], ['KeyX', 157],
      ['Enter', 1019], ['Enter', 334], ['Enter', 1896], ['Enter', 333], 'seats', ['Escape', 433], ['ArrowUp', 267], ['ArrowLeft', 426],
      {elsewhere: [1361712594, 1541667853, 367694531, 1610689913, 937530832]}, ['Enter', 308], ['KeyX', 321], {elsewhere: [1707807851, 1369857025]},
      ['Escape', 415], ['Escape', 153], ['ArrowUp', 327], ['KeyQ', 6905], ['ArrowRight', 1760], 'seats', ['Enter', 166], ['Period', 144],
      ['KeyX', 137],
    ],
  },  {
    seed: 'd20270102',
    table: 'first-action-philares-opening',
    dressed: true,
    what: 'the opening\'s question is put by and the hand opened from the wheel: it is a look of its own, never a step inside the opening that hid with the question (`flow-line:gone:start>hand:browse`)',
    then: {after: 17, play: async (live) => {
      const hand = document.querySelector('.con-hand');
      const hidden = ((): boolean => {
        for (let el: Element | null = hand; el !== null; el = el.parentElement) {
          if ((el as HTMLElement).style.visibility === 'hidden') {
            return true;
          }
        }
        return false;
      })();
      expect({frames: live.frames(), stands: hand !== null, hidden}, 'the hand they opened is on the screen').to.deep.equal({frames: ['start:browse', 'hand:browse'], stands: true, hidden: false});
      await live.press('Escape');
      await live.advance(2_000);
      expect({frames: live.frames(), bar: /Return to the decision/.test(live.bar())}, 'B, and the question put by is offered again').to.deep.equal({frames: ['start:browse'], bar: true});
    }},
    steps: [
      ['Period', 171], ['Enter', 197], ['ArrowRight', 6570], ['Enter', 277], ['Escape', 238], ['ArrowRight', 136], ['Enter', 472], ['Enter', 1052],
      ['KeyE', 329], ['Enter', 1279], ['Enter', 1475], 'seats', ['ArrowUp', 406], ['Enter', 174], ['Escape', 1490], ['Period', 1988],
      ['Enter', 1828], ['ArrowLeft', 1389], ['ArrowDown', 259], ['Period', 1080], ['ArrowUp', 315], ['ArrowUp', 215], ['ArrowLeft', 292],
      ['KeyV', 356], 'seats', ['Enter', 412], ['ArrowUp', 214], ['KeyQ', 319], ['Enter', 147], ['ArrowDown', 401], ['Enter', 1179], ['ArrowUp', 396],
      ['Escape', 330], ['Enter', 282], ['Escape', 164], ['ArrowLeft', 268], ['Enter', 841], 'seats', ['KeyX', 497], ['ArrowLeft', 219],
      ['KeyE', 356], ['ArrowRight', 1726], ['Enter', 211], ['KeyE', 342], ['ArrowDown', 319], ['KeyQ', 1194], ['ArrowRight', 1871], ['KeyY', 353],
      ['Enter', 260], ['Escape', 184], 'seats', ['Enter', 319], ['ArrowDown', 165], ['Enter', 401], ['Escape', 407], ['ArrowUp', 258],
      ['Period', 497], ['Escape', 428], ['KeyV', 1678], ['Enter', 170], ['Enter', 661], ['Period', 1469], ['Escape', 342], 'seats', ['Enter', 393],
    ],
  },
  {
    seed: 'dense5',
    table: 'ecotec-viral',
    dressed: true,
    what: 'a standard project\'s cell is chosen on another device while a scene still holds the placement here: the project goes back to its list (`liveness/stall/unserved/actionmenu/standard-projects:executing`)',
    steps: [
      ['Period', 1919], ['ArrowLeft', 393], ['ArrowRight', 228], {elsewhere: [1478619874, 1493474504]}, {elsewhere: [1929251079]}, ['KeyQ', 315],
      {elsewhere: [978280415, 240052427]}, ['Comma', 7217], ['Period', 7181], ['Enter', 370], ['ArrowUp', 488], 'seats', ['Enter', 355],
      ['ArrowRight', 343], ['Escape', 280], {elsewhere: [60514969, 1280863931, 365231563, 220085611, 1613931530, 1054038577]},
      {elsewhere: [12181900]}, ['Comma', 154], ['ArrowLeft', 1762], ['ArrowDown', 368], ['Enter', 1178],
      {elsewhere: [1090879141, 1665541974, 1207366829]}, ['Period', 276], ['Escape', 187], 'seats', ['ArrowUp', 429], ['Escape', 1588],
      ['Period', 225], ['Escape', 477], ['Period', 162], ['Comma', 178], {elsewhere: [109213710, 915952575, 1649207813, 399725952]},
      ['ArrowUp', 1132], {elsewhere: [1945647276, 1469039022, 184220456]}, ['ArrowLeft', 495], ['Enter', 193], ['ArrowUp', 294], 'seats',
      ['Enter', 1446], {elsewhere: [1325545507]}, ['Period', 192], ['Escape', 455], {elsewhere: [276926331, 1230277215]}, ['Comma', 472],
      ['Escape', 355], ['Enter', 7540], ['ArrowDown', 476], ['ArrowDown', 202], ['KeyR', 288],
      {elsewhere: [68862785, 2129997242, 1747612825, 1298510365, 1092743534, 540313069]}, 'seats', ['Enter', 198], ['ArrowLeft', 157],
      ['ArrowUp', 1920], {elsewhere: [93988650]}, {elsewhere: [1070512364]}, ['KeyC', 696], ['ArrowRight', 233], ['Escape', 300],
      ['ArrowRight', 1295], ['Period', 169], ['ArrowUp', 465], ['ArrowRight', 186], 'seats', ['ArrowLeft', 1353],
    ],
  },
  {
    seed: 'dense5',
    table: 'spire-start',
    dressed: true,
    what: 'two cards of the opening untaken, their source being read, as the generation turns elsewhere: the opening leaves with the last card (`opening-outlived`)',
    then: {after: 65, play: async (live) => {
      // (L3 reads where the cards came from; B comes back to them, and the last one taken, the opening has nothing left to keep.)
      await live.press('Escape');
      await live.advance(1_500);
      for (let i = 0; i < 4 && live.frames().length > 0; i++) {
        await live.press('Enter');
        await live.advance(4_000);
      }
      await live.advance(6_000);
      expect({asked: live.view()?.waitingFor?.type, frames: live.frames()}, 'the opening has left with its last card').to.deep.equal({asked: 'or', frames: []});
    }},
    steps: [
      ['KeyX', 327], ['Enter', 219], {elsewhere: [539033441, 105409924]}, {elsewhere: [736095835, 1832645254, 2137237222, 2035128478, 504257939]},
      ['KeyC', 1979], ['Enter', 1066], {elsewhere: [2094494414]}, {elsewhere: [34764925, 1153070604]},
      {elsewhere: [937869840, 569981170, 1222613901, 502496838, 660251300, 1007687781]}, ['KeyC', 4683], ['Enter', 305], 'seats', ['Enter', 393],
      {elsewhere: [331252455]}, {elsewhere: [1502597584, 819798872, 1786328032, 1687776428, 181824011, 141411656]}, ['Enter', 460], ['Enter', 1838],
      ['Enter', 1912], ['ArrowLeft', 1608], ['KeyC', 402], ['Enter', 6033], ['ArrowDown', 145], {elsewhere: [255876748]},
      {elsewhere: [638622094, 545311630, 1731171355, 1566687415, 1606947625, 36347331]}, 'seats', ['ArrowRight', 411], ['KeyC', 474],
      ['Escape', 1878], ['Enter', 257], {elsewhere: [756253194, 1523282083, 1848660849, 748608311]}, ['KeyC', 469],
      {elsewhere: [426172392, 94675258]}, ['Enter', 230], ['Enter', 1923], ['KeyC', 242], ['ArrowRight', 164], ['Escape', 415], 'seats',
      ['KeyC', 272], ['Enter', 229], ['Escape', 460], ['KeyC', 437], ['KeyC', 809], {elsewhere: [1533899314, 469613804]},
      {elsewhere: [1849752466, 186837031, 1879140801, 341826934]},
      {elsewhere: [1645569867, 1598261466, 1619124187, 1098114384, 1584051520, 1855334557]}, {elsewhere: [1733128198]}, ['ArrowDown', 145],
      ['KeyC', 276], ['KeyC', 678], 'seats', ['Escape', 1632], ['ArrowLeft', 3217], ['ArrowRight', 224], ['Enter', 1196], ['Enter', 139],
      {elsewhere: [1191203744, 913092530, 935284081]}, ['Enter', 121], ['ArrowDown', 1775], ['Escape', 843], ['Enter', 1477], ['KeyC', 191],
      ['ArrowLeft', 439], 'seats', {elsewhere: [1003677728, 183304954, 1279457034, 1383307270]},
    ],
  },
  {
    seed: 'dense4',
    table: 'council-seat',
    dressed: true,
    what: 'B in the chamber as a sitting waits to rise in it: the beat goes back to its plate (`mandatory-gate/loan-returned/parliament`)',
    steps: [
      ['Period', 883], {elsewhere: [1860803691, 801852551]}, ['Escape', 421],
      {elsewhere: [1694407490, 1930394875, 1588658172, 630890130, 1064865456, 1037233335]}, ['Enter', 640], {elsewhere: [732890832]}, ['Enter', 359],
      ['ArrowUp', 7528], ['ArrowDown', 314], {elsewhere: [2014014412, 1644615890, 103163684, 1900683881]}, ['ArrowUp', 352], 'seats',
      ['Period', 449], ['Comma', 637], ['Period', 123], ['ArrowDown', 222], ['ArrowLeft', 245], ['Escape', 1199], ['KeyX', 234],
      {elsewhere: [249035033]}, {elsewhere: [1652390608, 1636942995, 283321662, 911836258, 516020799, 2143430823]}, {elsewhere: [192246194]},
      {elsewhere: [1092740773, 17686340, 1834599089, 468864828, 1290145371, 898219479]}, ['Escape', 941], 'seats', ['Escape', 889],
      {elsewhere: [45840259, 511778438, 1153381823, 1920646414]}, {elsewhere: [1703355109]}, ['Enter', 710], ['Enter', 669], ['Escape', 938],
      ['Period', 198], ['Comma', 3340], ['Period', 309], ['ArrowRight', 369], ['Escape', 365], {elsewhere: [1292366743, 177655427]}, 'seats',
      {elsewhere: [1869709788, 1276859272, 1977297158, 634338576]}, ['ArrowUp', 489], ['Enter', 601],
      {elsewhere: [322686481, 515591444, 1022553768, 1181154650, 23127249, 69070305]}, {elsewhere: [1313494468, 524439786, 843188863, 767556872]},
      ['Escape', 275], ['Escape', 198], ['ArrowRight', 335], ['Escape', 3450],
      {elsewhere: [518165959, 889069032, 1957000900, 1926368400, 1451361632]}, ['Escape', 359], ['Escape', 664], 'seats', ['ArrowLeft', 1194],
      ['Escape', 4127], ['Escape', 1709], ['ArrowRight', 134], ['Escape', 1060], ['ArrowUp', 439], ['Escape', 392], ['Enter', 7062],
      ['ArrowLeft', 354], ['Escape', 191], ['Enter', 348], ['ArrowDown', 259], 'seats', ['Escape', 135],
    ],
  },
  {
    seed: 'dense3',
    table: 'parliament-standing-metal-vote',
    dressed: true,
    what: 'a card taken flies into the dock beside a sitting on its way up: another seat\'s tile waits for the rise, and the rise is inside its own time (`remote-placement:watchable-board`)',
    steps: [
      ['ArrowRight', 356], ['Period', 255], ['Comma', 160], ['Period', 317], ['ArrowLeft', 1168], ['Comma', 140], ['ArrowRight', 472],
      {elsewhere: [10627755, 1124809576, 1738236897, 113474864, 411151267]}, {elsewhere: [271300041, 60548622, 91112430]}, ['Escape', 1459],
      ['ArrowRight', 343], 'seats', ['Escape', 454], ['Escape', 386], ['ArrowUp', 399], ['ArrowUp', 7998], ['Period', 132],
      {elsewhere: [1715512969, 736795761, 838643458]}, ['ArrowDown', 316], ['Enter', 478],
      {elsewhere: [1330785842, 2004157657, 155329193, 502147401, 1351836791, 2143082835]}, ['KeyX', 202],
      {elsewhere: [1688711562, 1132591632, 641871225, 1265178594, 642473322]},
      {elsewhere: [1590312038, 561188228, 1905587509, 328447574, 729949363, 711243947]}, 'seats', ['ArrowUp', 476], ['KeyX', 423],
      {elsewhere: [724118856, 1102467112, 529487319, 1912298048, 784726281]}, ['Enter', 941], ['Escape', 371], ['ArrowDown', 161],
      {elsewhere: [993458348, 1947836016, 1626970478]}, ['Escape', 262], {elsewhere: [1412505969, 812389560, 182095767]}, ['Enter', 356],
      ['ArrowUp', 450], ['KeyX', 142], 'seats', {elsewhere: [882384184, 88926484, 741711781, 2102909562, 1469917944, 1806761617]}, ['KeyX', 1388],
      ['KeyX', 896], {elsewhere: [1042643327, 1977047374, 412149316, 507967489]}, {elsewhere: [786549178, 1169178659]}, ['Enter', 226],
      ['ArrowUp', 180], ['ArrowUp', 336], ['ArrowRight', 695], ['ArrowDown', 1594],
      {elsewhere: [670470024, 1107985198, 10219932, 223546990, 1139454881, 1995313849]},
      {elsewhere: [1865602, 38519974, 802904655, 725831024, 200359014]}, 'seats', ['Comma', 1227], ['ArrowRight', 186], ['Period', 123],
      {elsewhere: [1119886322, 1447028311, 896755669, 726958444]}, ['Comma', 127], ['ArrowLeft', 1768], {elsewhere: [162441867]},
      {elsewhere: [919013424, 1613318690, 362553631, 815653457, 400774128, 2103365288]},
      {elsewhere: [1975448039, 85498085, 1390015444, 163046083, 606186103]}, ['KeyX', 416],
      {elsewhere: [4688960, 1524399695, 217062773, 1036427091, 1919062635, 1939515061]}, ['KeyX', 1135], 'seats', ['Escape', 219],
    ],
  },
  {
    seed: 'dense5',
    table: 'arwind-sitting-win',
    dressed: true,
    what: 'a fighter of Arwind\'s reaction goes to a card that is not on screen: it lands on that card\'s own extra-resource cell, split by role (`token:card-reaction/no-destination`)',
    steps: [
      ['Period', 1347], {elsewhere: [577716566, 1899267116, 1790135367, 1069663852]}, ['Escape', 439], ['ArrowDown', 166], ['Enter', 385],
      {elsewhere: [1530114625, 1371199801, 1535873669, 1641564081]}, {elsewhere: [34266678]}, ['ArrowDown', 223], ['ArrowRight', 394],
      ['KeyX', 1193], {elsewhere: [1112576137, 1717710471]}, 'seats', ['ArrowDown', 946], {elsewhere: [284151133, 227602992, 99160788, 1931422341]},
      ['ArrowRight', 346], ['Escape', 333], {elsewhere: [1475491567, 19002034, 268496928, 568148832, 1438728646]}, ['Enter', 387], ['Comma', 183],
    ],
  },
];

replayWalks('replay · the walks of the gate of 2027-01-02', WALKS);
