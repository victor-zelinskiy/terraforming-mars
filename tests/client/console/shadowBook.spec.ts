import {expect} from 'chai';
import {noteLooked, noteShadow, resetShadowBook, shadowBook, shadowsWatched, watchShadows} from '@/client/console/supervisor/shadowBook';

/*
 * THE SHADOW BOOK (FREEZE ZERO, stage 9): a law of the screen that is still being measured counts its words, and prints none — a
 * line of any tier is a finding of a whole game (the zero bar), and a player's journal is no place for a measurement.
 */
describe('the shadow book', () => {
  const warn = console.warn;
  let printed = 0;
  beforeEach(() => {
    resetShadowBook();
    printed = 0;
    console.warn = () => {
      printed++;
    };
  });
  afterEach(() => {
    console.warn = warn;
    resetShadowBook();
  });

  it('on a player\'s page it is closed: nothing is kept', () => {
    noteShadow('cursor/lost/gone/hand:browse', 'x');
    expect(shadowsWatched()).to.equal(false);
    expect(shadowBook()).to.deep.equal({});
  });

  it('on a pilot\'s page a class is counted, with its first words — over the reloads of one walk, and with no line printed', () => {
    watchShadows({'cursor/lost/gone/hand:browse': {n: 2, first: 'before the reload'}});
    noteShadow('cursor/lost/gone/hand:browse', 'after it');
    noteShadow('crumb/broken/gone/hand:browse', 'a new one');
    expect(shadowBook()).to.deep.equal({
      'cursor/lost/gone/hand:browse': {n: 3, first: 'before the reload'}, 'crumb/broken/gone/hand:browse': {n: 1, first: 'a new one'},
    });
    expect(printed).to.equal(0);
  });

  it('a judge that looked and said nothing is told from one that never looked', () => {
    noteLooked('crumb');
    expect(shadowBook(), 'closed: nobody measures').to.deep.equal({});
    watchShadows();
    noteLooked('crumb');
    noteLooked('crumb');
    expect(shadowBook()).to.deep.equal({'looked/crumb': {n: 2, first: 'a look at rest'}});
  });

  it('it is bounded: a word that is another class every time cannot fill the page', () => {
    watchShadows();
    for (let i = 0; i < 1_000; i++) {
      noteShadow(`cursor/lost/${i}`, 'x');
    }
    expect(Object.keys(shadowBook()).length).to.equal(200);
  });
});
