import {test, expect} from './consoleTest';
import {LAYOUT_UNITS, LAYOUT_UNITS_NOT_ASKED, layoutRead} from './layoutAudit';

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
