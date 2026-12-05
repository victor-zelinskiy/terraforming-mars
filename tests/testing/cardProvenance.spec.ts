import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {cardsTheDoorPlayed, cardsWithProvenance, CardsBy} from './cardProvenance';

/** WHO PLAYED EACH CARD (stage M ⑥ — the cards axis counts only the pilot's own hands). */
describe('cardProvenance', () => {
  it('a card on the tableau at the first look is the fixture\'s, one a door answer brought into play the door\'s, the rest the hands\'', () => {
    const by: CardsBy = {fixture: ['Tharsis Republic'], door: []};
    by.door.push(...cardsTheDoorPlayed(['Tharsis Republic', 'Algae'], ['Tharsis Republic', 'Algae', 'Lichen'], by));
    expect(by.door).to.deep.eq(['Lichen']);
    expect(cardsWithProvenance(['Tharsis Republic', 'Algae', 'Lichen', 'Moss'], by, 'pad')).to.deep.eq([
      {name: 'Tharsis Republic', by: 'fixture'},
      {name: 'Algae', by: 'pad'},
      {name: 'Lichen', by: 'door'},
      {name: 'Moss', by: 'pad'},
    ]);
    expect(cardsWithProvenance(['Moss'], by, 'keys'), 'the bottle\'s and the keyboard\'s hands are keys').to.deep.eq([{name: 'Moss', by: 'keys'}]);
  });

  it('a pilot UNSURE of what it saw (a read failed, its game threw) files a card it did not place as an unknown hand — never walked', () => {
    const by: CardsBy = {fixture: ['Tharsis Republic'], door: ['Lichen'], unsure: true};
    expect(cardsWithProvenance(['Tharsis Republic', 'Lichen', 'Algae'], by, 'pad')).to.deep.eq([
      {name: 'Tharsis Republic', by: 'fixture'},
      {name: 'Lichen', by: 'door'},
      {name: 'Algae', by: 'unknown'},
    ]);
  });

  /*
   * THE PILOTS' WIRING — the provenance is only as good as the brackets around the doors: every door that answers for the
   * viewer reads what is in play on both sides of its answer; the browser marks a failed read, and files a thrown game as
   * unsure. Read off the sources: a door call with no bracket is a card of the door counted as the hands'.
   */
  it('every door of both pilots is bracketed — the cards in play read before and after its answer; a failed read or a thrown game is unsure', () => {
    const read = (rel: string): string => fs.readFileSync(path.resolve(__dirname, '..', '..', rel), 'utf8').replace(/\r\n/g, '\n');
    const bottle = read('tests/client/bottle/autopilot.ts').split('\n');
    const doors = bottle.map((line, i) => ({line, i})).filter(({line}) => /server\.(seatAnswersRandomly|otherSeatMoves)\(viewer\b/.test(line));
    expect(doors.length, 'the bottle answers for the viewer through two doors').to.equal(2);
    for (const {line, i} of doors) {
      expect(bottle[i - 1].trim(), `before «${line.trim()}»`).to.equal('const playedBefore = server.seatPlayed(viewer);');
      expect(bottle.slice(i + 1, i + 4).some((after) => after.includes('result.cardsBy.door.push(...cardsTheDoorPlayed(playedBefore, server.seatPlayed(viewer), result.cardsBy));')),
        `after «${line.trim()}»`).to.equal(true);
    }
    const browser = read('tests/e2e/console-autopilot.spec.ts');
    const door = browser.slice(browser.indexOf('const byDoor = async'), browser.indexOf('\n  };', browser.indexOf('const byDoor = async')));
    const before = door.indexOf('const before = await playedNow(');
    const send = door.indexOf('await sendPlayerInput(request, viewer');
    const after = door.indexOf('const after = before === undefined ? undefined : await playedNow(');
    expect(before > -1 && send > before && after > send, 'the browser\'s door reads what is in play before and after its answer').to.equal(true);
    expect(door, 'and a failed read makes the pilot unsure').to.contain('} else {\n        cardsBy.unsure = true;\n      }');
    expect(browser, 'an unread first look makes it unsure').to.contain('if (first === undefined) {\n    cardsBy.unsure = true;');
    expect(browser, 'a thrown game is filed unsure').to.contain('cardsWithProvenance(tableau, played === undefined ? {...cardsBy, unsure: true} : cardsBy, PAD ? \'pad\' : \'keys\')');
  });

  it('a card keeps its FIRST hand: one the door played is never the hands\' later, and the fixture\'s never the door\'s', () => {
    const by: CardsBy = {fixture: ['Tharsis Republic'], door: ['Lichen']};
    // (An event the door played, back in the hand and played again: it was in play before the second answer too.)
    expect(cardsTheDoorPlayed(['Algae'], ['Algae', 'Lichen', 'Tharsis Republic', 'Moss', 'Moss'], by), 'only what is new, once').to.deep.eq(['Moss']);
    expect(cardsWithProvenance(['Lichen', 'Lichen'], by, 'keys'), 'one row per card').to.deep.eq([{name: 'Lichen', by: 'door'}]);
  });
});
