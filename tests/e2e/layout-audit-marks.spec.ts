import {test, expect} from './consoleTest';
import {LAYOUT_UNITS, LAYOUT_UNITS_NOT_ASKED, layoutRead} from './layoutAudit';
import {judgeLayout, underAnotherLayer} from './layoutAuditJudge';

/**
 * POSITIVE CONTROL of the layout audit's reading «A MARK PARTS TWO THINGS OF ONE LINE» (`text/hang`, `layoutAudit.ts`): where a
 * line wraps is the ENGINE's answer, so the reading is proven on a page of its own — no game, no build. The field's cases
 * (a plate whose name went to its second line, a requirement's note, a chip with the colon of its line behind it) are named;
 * the same words on one line, a column and a grid are not.
 */
const PAGE = `<html><body style="margin: 0; font: 20px/24px sans-serif; width: 900px">
  <div style="display: flex; flex-wrap: wrap; gap: 6px; width: 190px"><span>КЛЕТКА ПОЛЯ</span><span class="plate-dot">·</span><span>Бонус размещения</span></div>
  <p class="note-dot" style="width: 215px">С учётом правок: 2 · Инвентрикс</p>
  <p style="width: 192px"><span>эффект партии</span> <b style="display: inline-block; width: 190px">Марс вперёд</b><span class="colon">: 2 делегата</span></p>
  <div style="display: flex; flex-wrap: wrap; gap: 6px"><span>ИСТОЧНИК</span><span class="one-line">·</span><span>Опрос марсиан</span></div>
  <div style="display: flex; flex-direction: column"><span>Поколение 3 ·</span><span class="column">Бот</span></div>
  <div style="display: grid; grid-template-columns: 200px"><span class="grid">Миссия 1 ·</span><span>Эллада</span></div>
  <p class="one-text">Вскрыто 6 · получено 3 · сброшено 3</p>
</body></html>`;

test('a dot alone at the end of a line and a colon that opens one are read off the page — one line, a column and a grid are not', async ({page}) => {
  await page.setContent(PAGE);
  const read = await page.evaluate(layoutRead, {max: 400, units: LAYOUT_UNITS, unitsNotAsked: LAYOUT_UNITS_NOT_ASKED});
  const hung = read.texts.filter((t) => t.hang !== undefined).map((t) => `${t.hang!.edge} ${t.hang!.mark} ${t.text}`);
  expect(hung, JSON.stringify(read.texts.map((t) => [t.text, t.box]))).toEqual(['end · ·', 'end · С учётом правок: 2 · Инвентрикс', 'start : : 2 делегата']);
});

/**
 * …AND OF «THE CURSOR STANDS CLEAR OF THE WORDS BESIDE IT» (`cursor/over`): the certificate of a campaign's legacy grew under the
 * cursor and its ring lay over the top of the name beneath it. Named: that name, and a caption at the tile's side. Not: the tile's
 * own words, the pill that hangs on its foot (its part), a name with room, a word another surface covers, one wholly under the tile —
 * nor the words of a plate that lies ON the tile and runs past it: there the cursor is under them. Named too: a caption whose LETTERS stand on the
 * ring, though its line has room under them; one that keeps clear of it is not.
 */
const CURSOR = `<html><body style="margin: 0; font: 20px/24px sans-serif; width: 1200px; height: 700px; position: relative">
  <style>
    .tile { position: absolute; width: 180px; height: 120px; background: #124; color: #fff; --con-cursor-on: 0 }
    .on { --con-cursor-on: 1; box-shadow: 0 0 0 6px rgb(120, 200, 240); z-index: 2 }
    .w { position: absolute; white-space: nowrap }
  </style>
  <div class="tile on" style="left: 40px; top: 40px"><span>слово плитки</span><span class="w" style="left: 30px; top: 110px; background: #041">Разыграть</span></div>
  <span class="w under" style="left: 60px; top: 158px">Открытый конкурс</span>
  <span class="w beside" style="left: 214px; top: 60px">Реструктуризация</span>
  <div class="tile on" style="left: 440px; top: 40px"></div>
  <span class="w room" style="left: 460px; top: 172px">Имя на своём месте</span>
  <span class="w" style="left: 460px; top: 80px">под плиткой</span>
  <div class="tile on" style="left: 840px; top: 40px"></div>
  <span class="w veiled" style="left: 860px; top: 158px">Под другой плашкой</span>
  <div style="position: absolute; left: 830px; top: 150px; width: 300px; height: 60px; background: #300; z-index: 3"></div>
  <div class="tile on" style="left: 440px; top: 340px"></div>
  <span class="w against" style="left: 50px; top: 540px">КОРПОРАЦИЯ</span><div class="tile on" style="left: 40px; top: 565px"></div>
  <span class="w clear" style="left: 250px; top: 540px">ПРОЛОГИ</span><div class="tile on" style="left: 240px; top: 571px"></div>
  <div style="position: absolute; left: 360px; top: 380px; width: 340px; height: 40px; background: #300; color: #fff; z-index: 3"><span class="w" style="left: 20px; top: 8px">Плашка лежит на самой плитке и шире её</span></div>
</body></html>`;

test('a cursor that lies over the words beside its tile is read off the page — the tile\'s own words, its pill, a name with room are not', async ({page}) => {
  await page.setContent(CURSOR);
  const read = await page.evaluate(layoutRead, {max: 400, units: LAYOUT_UNITS, unitsNotAsked: LAYOUT_UNITS_NOT_ASKED});
  expect((read.rings ?? []).length, 'six tiles wear the ring').toBe(6);
  expect((read.touched ?? []).map((t) => t.text).sort(), JSON.stringify(read.touched)).toEqual(['КОРПОРАЦИЯ', 'Открытый конкурс', 'Реструктуризация']);
});

/**
 * …AND OF «A PLATE KEEPS TO ITS COLUMN» (`frame/out`): the plate of a source that may not shrink ran past the edge every other plate of
 * its panel keeps. Named: that plate, however deep in the line it stands. Not: one that wraps, one moved on purpose (a transform, a
 * negative margin, a place of its own), one inside a list that scrolls sideways, and the words of a tile, which have a question of their own.
 */
const COLUMN = `<html><body style="margin: 0; font: 20px/24px sans-serif; width: 1200px">
  <style>.con-p { background: #124; color: #fff; white-space: nowrap } .con-col { width: 200px; margin: 10px }</style>
  <div class="con-col"><div class="con-p con-kept">в своей колонке</div>
    <div class="con-line" style="display: flex"><div class="con-root" style="flex-shrink: 0"><div class="con-p con-long">Источник · Бонусная отметка температуры</div></div></div></div>
  <div class="con-col"><div class="con-p con-wraps" style="white-space: normal">Источник · Бонусная отметка температуры</div></div>
  <div class="con-col"><div class="con-p con-moved" style="width: 200px; transform: translateX(40px)">сдвинута</div><div class="con-p con-pulled" style="margin-right: -40px">шире на поля</div></div>
  <div class="con-col" style="position: relative; height: 40px"><div class="con-p con-placed" style="position: absolute; width: 320px">поставлена сама</div></div>
  <div class="con-col" style="overflow-x: auto"><div class="con-p con-listed" style="width: 320px">в листаемом ряду</div></div>
</body></html>`;

/**
 * …AND OF A PLATE PINNED TO A CARD: a line of words placed over a card and wider than it hangs over its edge. Not: the same line where the card
 * has the room, a small mark on the card's corner, a tab that stands across the whole edge of a card it was centred on, a head in the card's
 * own flow that hangs into its margin.
 */
const PINNED = `<html><body style="margin: 0; font: 20px/24px sans-serif; width: 1200px">
  <style>.con-card { position: relative; width: 240px; height: 300px; margin: 30px; padding: 10px; background: #124; display: inline-block; vertical-align: top }
    .con-tag { position: absolute; left: 10px; top: 10px; padding: 2px 8px; white-space: nowrap; box-shadow: inset 0 0 0 1px #a8f; color: #fff }</style>
  <div class="con-card"><div class="con-tag con-wide">СЛУЧАЙНЫЕ ДОСТИЖЕНИЯ</div></div>
  <div class="con-card"><div class="con-tag con-fits">КЛЕТКИ</div><div class="con-tag con-mark" style="left: auto; right: -30px; width: 44px">×2</div></div>
  <div class="con-card"><div class="con-tag con-head" style="position: static; margin-right: -20px">НАГРАДЫ · ДОСТУПНО</div></div>
</body></html>`;

test('a line of words pinned over a card and wider than it is read off the page — one that fits and a mark on the corner are not', async ({page}) => {
  await page.setContent(PINNED);
  const read = await page.evaluate(layoutRead, {max: 400, units: LAYOUT_UNITS, unitsNotAsked: LAYOUT_UNITS_NOT_ASKED});
  expect((read.jutting ?? []).map((j) => `${j.sig} ← ${j.column}`), JSON.stringify(read.jutting)).toEqual(['div.con-tag.con-wide ← div.con-card']);
});

/**
 * …AND OF A CARD OVER A PLATE THAT IS NOT ITS OWN: one that fell out of its row lies across the edge of the shelf under it. Not: the card inside its
 * shelf, one that stands clear of it, one a hair over the edge, one placed there on purpose (a fan, a lifted card), one of another layer, and one
 * under a window laid over its page.
 */
const FALLEN = `<html><body style="margin: 0; font: 20px/24px sans-serif; width: 1200px">
  <style>.pcard { width: 100px; height: 140px; background: #a63 } .con-row { display: flex; gap: 20px; margin: 20px; height: 150px }
    .con-shelf { height: 220px; margin: 0 20px; background: #124; display: flex; gap: 20px }</style>
  <div class="con-row"><div class="con-clear"><div class="pcard">стоит</div></div>
    <div class="con-fell" style="margin-top: 60px"><div class="pcard">упала</div></div>
    <div class="con-hair" style="margin-top: 34px"><div class="pcard">на волос</div></div>
    <div class="con-lift" style="transform: translateY(60px)"><div class="pcard">поднята</div></div>
    <div class="con-pin" style="position: absolute; left: 700px; top: 90px"><div class="pcard">поставлена</div></div></div>
  <div class="con-shelf"><div class="con-own"><div class="pcard">своя</div></div></div>
  <div class="con-modal" style="position: fixed; left: 900px; top: 100px"><div class="pcard">в окне</div></div>
  <div class="con-over" style="position: absolute; left: 0; top: 60px"><div class="con-dossier" style="width: 200px; height: 90px; background: #345">досье</div></div>
</body></html>`;

test('a card that lies across the edge of a plate that is not its own is read off the page — its own, a clear one, a placed one are not', async ({page}) => {
  await page.setContent(FALLEN);
  const read = await page.evaluate(layoutRead, {max: 400, units: LAYOUT_UNITS, unitsNotAsked: LAYOUT_UNITS_NOT_ASKED});
  expect((read.across ?? []).map((f) => `${f.sig} ← ${f.plate}`), JSON.stringify(read.across)).toEqual(['div.con-fell ← div.con-shelf']);
});

/**
 * …AND OF THE PAGE UNDER A MODAL'S VEIL: the command bar gone dim under the card viewer said «Выбрать» a line below the viewer's own. Named as
 * under another layer: the page's words, with the dialog open over a veil. Not: the dialog's words, and the same page once it is closed.
 */
const VEILED = `<html><body style="margin: 0; font: 20px/24px sans-serif; width: 1200px">
  <style>dialog::backdrop { background: none }</style>
  <div class="veil" style="position: fixed; inset: 0; z-index: 50; background: rgba(0, 0, 10, .9)"></div>
  <span class="page" style="position: absolute; left: 40px; top: 240px">Выбрать</span>
  <dialog style="position: fixed; left: 40px; top: 200px; margin: 0; border: 0; padding: 0"><span class="own">Выбрать</span></dialog>
</body></html>`;

test('the words of a page under a modal\'s veil are read as under another layer — the dialog\'s own, and the page without it, are not', async ({page}) => {
  await page.setContent(VEILED);
  const under = async (): Promise<Array<string>> => {
    const read = await page.evaluate(layoutRead, {max: 400, units: LAYOUT_UNITS, unitsNotAsked: LAYOUT_UNITS_NOT_ASKED});
    return read.texts.filter(underAnotherLayer).map((t) => t.sig);
  };
  await page.evaluate(() => document.querySelector('dialog')!.showModal());
  expect(await under()).toEqual(['span.page']);
  await page.evaluate(() => {
    document.querySelector('dialog')!.close();
    document.querySelector('.veil')!.remove();
  });
  expect(await under(), 'CONTROL — no dialog, no veil').toEqual([]);
});

/**
 * …AND OF A PANEL'S OWN VEIL: the journal's plate of a standard project stands over a dimmed list, and its words lay «over» the row beneath. Not
 * named: a plate on a veil of the whole panel. Named: the same plate laid over the rows with no veil.
 */
const listed = (veil: string): string => `<html><body style="margin: 0; font: 20px/24px sans-serif; width: 1200px">
  <div style="position: relative; display: flow-root; width: 600px; height: 300px"><p class="row" style="margin: 100px 0 0 20px">Бот разыграл бонусную карту на резолюции</p>
    <div style="position: absolute; ${veil}"><div class="plate" style="position: absolute; left: 120px; top: 96px; background: rgb(16, 26, 39); color: #fff"><span class="own">Стандартный проект</span></div></div>
  </div></body></html>`;

test('the words of a plate on a veil of its own panel are not laid over the list it dims — without the veil they are', async ({page}) => {
  const over = async (veil: string): Promise<Array<string>> => {
    await page.setContent(listed(veil));
    const read = await page.evaluate(layoutRead, {max: 400, units: LAYOUT_UNITS, unitsNotAsked: LAYOUT_UNITS_NOT_ASKED});
    return read.texts.filter((t) => t.over !== undefined).map((t) => `${t.sig} × ${t.over!.sig}`);
  };
  expect(await over('inset: 0; background: rgba(5, 9, 15, .55)')).toEqual([]);
  expect(await over('left: 0; top: 0'), 'CONTROL — no veil').toEqual(['p.row × span.own']);
});

test('a plate that runs past the edge of its column is read off the page — a wrapped, a moved, a placed and a scrolled one are not', async ({page}) => {
  await page.setContent(COLUMN);
  const read = await page.evaluate(layoutRead, {max: 400, units: LAYOUT_UNITS, unitsNotAsked: LAYOUT_UNITS_NOT_ASKED});
  expect((read.jutting ?? []).map((j) => `${j.sig} ← ${j.column}`), JSON.stringify(read.jutting)).toEqual(['div.con-p.con-long ← div.con-line']);
});

/**
 * WHAT NO SCROLL BRINGS BACK IS CUT, though it stands in a list: the panel's fade gave up its height in a full column and kept its negative margin —
 * the first line went over the panel's top, and there is no way up from the top. Not named: the lines under the fold, and the head of a list turned down.
 */
const panelled = (shrink: string): string => `<html><body style="margin: 0; font: 20px/24px sans-serif">
  <div class="panel" style="position: relative; margin: 40px; width: 320px; height: 200px; overflow-y: auto; display: flex; flex-direction: column; gap: 8px">
    <i style="display: block; height: 32px; margin-bottom: -40px; ${shrink}"></i><b class="head" style="flex: none">Перемещение тайла</b>
    ${Array.from({length: 12}, (_, i) => `<p class="row" style="flex: none; margin: 0">Строка ${i + 1}</p>`).join('')}
  </div></body></html>`;

test('a line over the top of a panel that stands at its top is cut — the lines under the fold and a list turned down are not', async ({page}) => {
  const cut = async (): Promise<Array<string>> => {
    const read = await page.evaluate(layoutRead, {max: 400, units: LAYOUT_UNITS, unitsNotAsked: LAYOUT_UNITS_NOT_ASKED});
    return judgeLayout(read).filter((f) => f.kind === 'cut').map((f) => f.cls);
  };
  await page.setContent(panelled(''));
  expect(await cut()).toEqual(['text/cut/b.head']);
  await page.setContent(panelled('flex: none'));
  expect(await cut(), 'CONTROL — the fade keeps its height').toEqual([]);
  await page.locator('.panel').evaluate((el) => el.scrollTo(0, 90));
  expect(await cut(), 'CONTROL — turned down, and there is a way back').toEqual([]);
});

/**
 * A TILE IS ALSO WHAT WEARS A KANT: the console's plates draw their edge inside, by a shadow, over a ground too thin to count. Named: a name that
 * runs out of such a plate. Not named: the same name in it, and the same row with no edge at all.
 */
const plated = (edge: string, width: number): string => `<html><body style="margin: 40px; font: 20px/24px sans-serif">
  <div class="plate" style="width: ${width}px; height: 40px; ${edge}"><span class="name" style="white-space: nowrap">Бактерии, выделяющие парниковые газы</span></div></body></html>`;

test('a name that runs out of a plate drawn by its kant is outside its tile — in the plate, or with no edge, it is not', async ({page}) => {
  const out = async (html: string): Promise<Array<string>> => {
    await page.setContent(html);
    const read = await page.evaluate(layoutRead, {max: 400, units: LAYOUT_UNITS, unitsNotAsked: LAYOUT_UNITS_NOT_ASKED});
    return judgeLayout(read).filter((f) => f.kind === 'outside').map((f) => f.cls);
  };
  const kant = 'background: rgba(255, 255, 255, .025); box-shadow: inset 0 0 0 1.4px rgba(231, 200, 90, .6), 0 4px 12px rgba(0, 0, 0, .4)';
  expect(await out(plated(kant, 200))).toEqual(['text/outside/span.name']);
  expect(await out(plated(kant, 600)), 'CONTROL — it stands inside').toEqual([]);
  expect(await out(plated('', 200)), 'CONTROL — a row with no edge is no tile').toEqual([]);
});

/** A PLATE THAT STANDS IS NOT CUT BY ITS STAGE: named — a panel centred in a zone lower than it is. Not: one that fits, one a list still scrolls to, a drawer put away. */
const staged = (panel: string, stage = 'overflow: hidden'): string => `<html><body style="margin: 0; font: 20px/24px sans-serif">
  <div class="con-stage" style="position: relative; margin: 60px; width: 700px; height: 300px; ${stage}">
    <div class="con-panel" style="width: 400px; background: rgb(16, 26, 39); color: #fff; ${panel}"><p style="margin: 60px 20px">Выполнить первое действие</p></div>
  </div></body></html>`;

test('a panel cut by its stage is named, though none of its words is — one that fits, one a list scrolls to and a drawer put away are not', async ({page}) => {
  const out = async (html: string): Promise<Array<string>> => {
    await page.setContent(html);
    const read = await page.evaluate(layoutRead, {max: 400, units: LAYOUT_UNITS, unitsNotAsked: LAYOUT_UNITS_NOT_ASKED});
    return (read.jutting ?? []).map((j) => `${j.sig} ← ${j.column}`);
  };
  const centred = 'position: absolute; left: 0; top: 50%; transform: translateY(-50%);';
  expect(await out(staged(`${centred} height: 340px`))).toEqual(['div.con-panel ← div.con-stage']);
  expect(await out(staged(`${centred} height: 260px`)), 'CONTROL — it fits').toEqual([]);
  // (A picture set into the tile's corner: the same box, the same clip — with words on it, or with no hand that moved it, it is a plate that is cut.)
  const world = (style: string, words = ''): string => `<html><body style="margin: 0; font: 20px/24px sans-serif"><div class="con-stage" style="margin: 60px; width: 400px; height: 300px;
    overflow: hidden; display: flex; justify-content: flex-end; align-items: flex-start"><div class="con-world" style="flex: none; width: 200px; height: 200px; box-shadow: inset 0 0 0 1px #abc;
    background: rgb(90, 60, 40) url(data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=); ${style}">${words}</div></div></body></html>`;
  expect(await out(world('margin: -40px -40px 0 0')), 'CONTROL — a picture that bleeds').toEqual([]);
  expect(await out(world('margin: -40px -40px 0 0', 'Каллисто'))).toEqual(['div.con-world ← div.con-stage']);
  expect(await out(staged(`${centred} height: 340px; background: radial-gradient(circle, rgba(230, 190, 90, .24), transparent 68%)`)),
    'CONTROL — a light that fades to nothing has no edge to be cut').toEqual([]);
  expect(await out(staged('height: 340px', 'overflow-y: auto')), 'CONTROL — the list scrolls to its foot').toEqual([]);
  expect(await out(staged('position: absolute; left: 640px; top: 0; height: 200px')), 'CONTROL — a drawer put away').toEqual([]);
  expect(await out(staged('position: absolute; left: 100px; top: 60px; height: 100px; transform: rotate(-12deg); clip-path: inset(0)')), 'CONTROL — a stamp turned on its corner').toEqual([]);
  // The frame around a list that scrolls: its edge is a hair inside the list's, and the row under the fold is the list's.
  expect(await out(`<!doctype html><html><body style="margin: 0"><div class="con-frame" style="position: relative; width: 600px; height: 300px; overflow: hidden">
    <div class="con-list" style="height: 304px; overflow-y: auto">${['a', 'b', 'c'].map((n) =>
    `<div class="con-row-${n}" style="width: 400px; height: 140px; margin: 0 0 16px; background: rgb(16, 26, 39); box-shadow: inset 0 0 0 1px rgb(90, 120, 150); color: #fff"><p style="margin: 20px">Ряд ${n}</p></div>`).join('')}</div>
  </div></body></html>`), 'CONTROL — a row under the fold of a framed list').toEqual([]);
});

test('a plate of the flow that runs out of its frame below is named — one that fits, one that is pinned and one a list clips are not', async ({page}) => {
  const kant = 'background: rgb(16, 26, 39); box-shadow: inset 0 0 0 1px rgb(90, 120, 150); color: #fff';
  const frame = (second: string, body = '', height = 300): string => `<!doctype html><html><body style="margin: 0"><div class="con-frame" style="width: 600px; height: ${height}px; ${kant}">
    <div class="con-body" style="${body}"><div class="con-row" style="height: 160px"></div><div class="con-verdict" style="width: 400px; height: 180px; ${kant}; ${second}"><p style="margin: 20px">Условие не выполнено</p></div></div>
  </div></body></html>`;
  const out = async (html: string): Promise<Array<string>> => {
    await page.setContent(html);
    const read = await page.evaluate(layoutRead, {max: 400, units: LAYOUT_UNITS, unitsNotAsked: LAYOUT_UNITS_NOT_ASKED});
    return (read.jutting ?? []).map((j) => `${j.sig} ← ${j.column}`);
  };
  expect(await out(frame(''))).toEqual(['div.con-verdict ← div.con-frame']);
  expect(await out(frame('', '', 360)), 'CONTROL — the frame holds it').toEqual([]);
  expect(await out(frame('position: absolute; top: 160px')), 'CONTROL — placed there on purpose').toEqual([]);
  expect(await out(frame('', 'height: 280px; overflow-y: auto')), 'CONTROL — a list scrolls to it').toEqual([]);
});

/**
 * A NOTICE HANGS OVER WHAT STANDS BELOW IT — but never over the plate that ASKS: «Открыть» is the word the player has to press. Named: that word under a
 * card of the feed. Not named: any other word there, and the same plate with the card hung under it.
 * (The page is a SHARE of the screen: which layer a plate is on is read by how much of the screen holds both, and 1200 px is a screen at 1080 and a
 * corner of one at 4K.)
 */
const noticed = (host: string, top: number): string => `<!doctype html><html><body style="margin: 0; font: 20px/24px sans-serif; width: 62.5vw; height: 64.8vh">
  <div class="${host}" style="position: absolute; left: 400px; top: 60px; width: 420px; height: 60px"><span class="verb" style="position: absolute; left: 330px; top: 18px">Открыть</span></div>
  <div class="notifications-layer" style="position: fixed; left: 700px; top: ${top}px"><div class="card" style="width: 320px; height: 120px; background: rgb(12, 18, 28); color: #fff"><p style="margin: 0; padding: 70px 20px 0">Ход завершён</p></div></div>
</body></html>`;

test('a card of the feed over the plate that asks is named by the word it covers — over any other line, or hung under the plate, it is not', async ({page}) => {
  const beneath = async (html: string): Promise<Array<string>> => {
    await page.setContent(html);
    const read = await page.evaluate(layoutRead, {max: 400, units: LAYOUT_UNITS, unitsNotAsked: LAYOUT_UNITS_NOT_ASKED});
    return judgeLayout(read).filter((f) => f.kind === 'beneath').map((f) => f.sig);
  };
  expect(await beneath(noticed('con-mandatory', 40))).toEqual(['span.verb']);
  expect(await beneath(noticed('con-stage', 40)), 'CONTROL — a notice over a line of the screen').toEqual([]);
  expect(await beneath(noticed('con-mandatory', 130)), 'CONTROL — hung under the plate').toEqual([]);
});

/** THE QUEUE'S TAIL UNDER A NOTICE («Дальше +1») is a part of the notice: over a line of the screen it is no collision, over its own card it is. */
const tailed = (cls: string, under: string): string => `<!doctype html><html><body style="margin: 0; font: 20px/24px sans-serif; width: 1200px; height: 700px">
  <p class="line" style="position: absolute; left: 300px; top: 200px; margin: 0; width: 700px">Наибольшее количество меток энергии в игре</p>
  <div class="notifications-layer" style="position: fixed; left: 400px; top: 60px; width: 320px"><div class="con-notif" style="height: 120px; background: rgb(12, 18, 28); color: #fff">${under}</div>
    <div class="${cls}" style="position: absolute; left: 20px; top: ${under === '' ? 140 : 10}px; color: #fff"><span class="tail">Дальше</span></div></div>
</body></html>`;

test('the tail of the feed over a line of the screen is no collision — over its own card, or a word of nobody, it is', async ({page}) => {
  const overlaid = async (html: string): Promise<Array<string>> => {
    await page.setContent(html);
    const read = await page.evaluate(layoutRead, {max: 400, units: LAYOUT_UNITS, unitsNotAsked: LAYOUT_UNITS_NOT_ASKED});
    // (Two words of one tile are named by the cover, two of the screen by the overlap: either is a word laid over a word.)
    return judgeLayout(read).filter((f) => f.kind === 'overlap' || f.kind === 'covered').map((f) => f.cls);
  };
  expect(await overlaid(tailed('con-notifq', ''))).toEqual([]);
  expect(await overlaid(tailed('chip', '')), 'CONTROL — a chip that is no notice').toHaveLength(1);
  expect(await overlaid(tailed('con-notifq', '<p style="margin: 10px 20px">Карта сыграна</p>')), 'CONTROL — over its own card').toHaveLength(1);
});

/** THE INK OF A WORD OVER ITS GROUND: what counts is what is painted — its colour through every opacity it stands in. */
const INKS = `<!doctype html><html class="con-profile-tv" style="font-size: 20px; --con-t-floor: .8rem"><body style="margin: 0; font: 24px/32px sans-serif; width: 1200px; height: 700px; background: rgb(8, 12, 20); color: rgb(150, 165, 180)">
  <style>.badge { position: relative; width: 60px; background: rgb(240, 240, 230); } .badge::before { content: ''; position: absolute; inset: 4px; background: rgb(12, 18, 28); } .badge span { position: relative; }</style>
  <div class="badge"><span class="in-a-disc">5</span></div>
  <p class="quiet">Призовых мест: 2</p>
  <div style="opacity: .42"><p class="stepped-back" style="opacity: .6">Пока без очков</p></div>
  <p class="through" style="color: rgba(150, 165, 180, .2)">Городов нет</p>
  <p class="on-amber" style="background: rgb(230, 170, 60); color: rgb(30, 20, 5)">Подтвердить</p>
  <p class="on-grey" style="background: linear-gradient(rgb(110, 120, 130), rgb(130, 140, 150)); color: rgb(160, 170, 180)">Недоступно</p>
  <p class="behind-a-strip" style="background: repeating-linear-gradient(-55deg, rgba(255, 92, 72, .85) 0 4px, transparent 4px 8px) left / 6px 100% no-repeat, rgba(255, 92, 72, .2); color: rgb(255, 176, 166)">Убыток</p>
  <p class="on-the-hatch" style="background: repeating-linear-gradient(-55deg, rgba(255, 92, 72, .85) 0 4px, transparent 4px 8px); color: rgb(255, 176, 166)">Убыток</p>
  <p class="on-a-picture" style="background: url(data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=); color: rgb(40, 45, 50)">Марс</p>
</body></html>`;

test('a word whose ink hardly differs from its ground is read off the page — a quiet one, dark letters on a bright plate and a word over a picture are not', async ({page}) => {
  await page.setContent(INKS);
  const read = await page.evaluate(layoutRead, {max: 400, units: LAYOUT_UNITS, unitsNotAsked: LAYOUT_UNITS_NOT_ASKED});
  expect(judgeLayout(read).filter((f) => f.kind === 'faint').map((f) => f.sig)).toEqual(['p.stepped-back', 'p.through', 'p.on-grey', 'p.on-the-hatch']);
});

/** A WORD MADE SMALL BY A `zoom` IS READ AT THAT SIZE; a card's face, and what a transform has made smaller, is a picture. (The floor here is 16 px.) */
const SMALL = `<!doctype html><html class="con-profile-tv" style="font-size: 20px; --con-t-floor: .8rem"><body style="margin: 0; font: 16px/20px sans-serif; width: 1200px; height: 700px">
  <div style="zoom: 1.1"><span class="band" style="zoom: .5">Выбрана</span></div>
  <p><span class="pill" style="zoom: .9">Оплатить</span></p>
  <div class="pcard" style="zoom: .4; width: 320px; height: 200px"><span class="printed">Птицы</span></div>
  <div style="transform: scale(.5); transform-origin: 0 0; width: 300px"><span class="in-a-pile">Рыба</span></div>
  <p class="whole">Домашние любимцы</p>
</body></html>`;

test('a word that a zoom has made smaller than the couch reads is tiny — a card\'s own print, a pile and a word over the floor are not', async ({page}) => {
  await page.setContent(SMALL);
  const read = await page.evaluate(layoutRead, {max: 400, units: LAYOUT_UNITS, unitsNotAsked: LAYOUT_UNITS_NOT_ASKED});
  expect(judgeLayout(read).filter((f) => f.kind === 'tiny').map((f) => f.sig)).toEqual(['span.band']);
});

/** A ROW ON ITS WAY OUT is read by nobody: the length of a leave, its words are asked nothing. The same row standing there is cut. */
const leaving = (cls: string): string => `<!doctype html><html><body style="margin: 0; font: 20px/24px sans-serif"><div class="list" style="width: 300px; height: 40px; overflow: hidden">
  <p style="margin: 0; height: 30px">Банкир</p><p class="row ${cls}" style="margin: 0">Теплотехник</p></div></body></html>`;

test('the words of a row that is being taken away are not asked — the same row left standing is cut', async ({page}) => {
  const cut = async (html: string): Promise<Array<string>> => {
    await page.setContent(html);
    const read = await page.evaluate(layoutRead, {max: 400, units: LAYOUT_UNITS, unitsNotAsked: LAYOUT_UNITS_NOT_ASKED});
    return judgeLayout(read).filter((f) => f.kind === 'cut').map((f) => f.cls);
  };
  expect(await cut(leaving('rail-leave-active'))).toEqual([]);
  expect(await cut(leaving('')), 'CONTROL — it stands').toEqual(['text/cut/p.row']);
});

/** A NARROW RUN UNDER ANOTHER LAYER: the «1» of a board's scale behind the start scene is no more on the screen than the «12» beside it. */
const digits = (scene: string): string => `<!doctype html><html><body style="margin: 0; font: 9px/12px sans-serif; width: 62.5vw; height: 64.8vh">
  <span class="one" style="position: absolute; left: 40px; top: 240px">1</span><span class="twelve" style="position: absolute; left: 80px; top: 240px">12</span>
  ${scene}</body></html>`;

test('a digit too narrow to be asked along is under another layer like its neighbour — with no layer over them neither is', async ({page}) => {
  const read = async (html: string): Promise<{under: Array<string>, narrow: boolean}> => {
    await page.setContent(html);
    const {texts} = await page.evaluate(layoutRead, {max: 400, units: LAYOUT_UNITS, unitsNotAsked: LAYOUT_UNITS_NOT_ASKED});
    return {under: texts.filter(underAnotherLayer).map((t) => t.sig), narrow: texts.some((t) => t.sig === 'span.one' && t.box[2] < 6)};
  };
  expect(await read(digits('<div style="position: fixed; inset: 0; z-index: 50; background: rgb(8, 12, 20)"></div>'))).toEqual({under: ['span.one', 'span.twelve'], narrow: true});
  expect(await read(digits('')), 'CONTROL — nothing stands over them').toEqual({under: [], narrow: true});
});
