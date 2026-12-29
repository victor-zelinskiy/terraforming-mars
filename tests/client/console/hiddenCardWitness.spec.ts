import {expect} from 'chai';
import {HIDDEN_CARD_LOOKS, HiddenLook, initialHiddenSpell, observeHiddenCards, readHiddenCards} from '@/client/console/supervisor/hiddenCardWitness';

/*
 * WHAT THE SCREEN OFFERS IS THERE TO BE SEEN (FREEZE ZERO, stage 9): a card hidden for a flight, or thrown away by an answer, is a moment
 * of a motion; on a screen at rest it is a hole in the question.
 */
describe('a card the screen offers is there to be seen', () => {
  const NONE = {hidden: [], rejected: [], unasked: []};
  const LOOK: HiddenLook = {screen: 'draft:browse|card#1', cards: NONE, rest: true};
  const said = (looks: ReadonlyArray<Partial<HiddenLook>>): Array<string> => {
    let spell = initialHiddenSpell();
    return looks.flatMap((look) => {
      const next = observeHiddenCards(spell, {...LOOK, ...look});
      spell = next.state;
      return next.say === undefined ? [] : [`${next.say.kind}: ${next.say.what}`];
    });
  };
  const times = (n: number, look: Partial<HiddenLook>): Array<Partial<HiddenLook>> => Array.from({length: n}, () => look);
  const PICKED = {cards: {...NONE, hidden: ['Birds']}};
  const THROWN = {cards: {...NONE, rejected: ['Donation', 'Supplier']}};

  it('a card still hidden, cards still thrown away: each said once, after its looks in a row', () => {
    expect(said(times(HIDDEN_CARD_LOOKS - 1, PICKED))).to.deep.equal([]);
    expect(said(times(12, PICKED))).to.deep.equal(['hidden: hidden for a flight that is over: Birds']);
    expect(said(times(12, THROWN))).to.deep.equal(['rejected: thrown away by an answer that was never taken: Donation, Supplier']);
    expect(said(times(12, {cards: {...NONE, hidden: ['Birds'], rejected: ['Donation']}})).length, 'two faults, two words').to.equal(2);
  });

  it('a motion that is playing, a card that came back in time, the next question — silent', () => {
    expect(said(times(12, {...PICKED, rest: false}))).to.deep.equal([]);
    expect(said([...times(2, PICKED), {}, ...times(2, PICKED)])).to.deep.equal([]);
    expect(said([...times(2, PICKED), ...times(2, {...PICKED, screen: 'draft:browse|card#2'})])).to.deep.equal([]);
  });

  it('it reads the places of cards, by the name the place has, and nothing beside them', () => {
    const root = document.createElement('div');
    root.innerHTML = '<div data-zoom-slot="Birds"><div class="pcard con-deal-hold"></div></div><div data-zoom-slot="Ants"><div class="pcard"></div></div>' +
      '<div data-queue-slot="Donation" data-exit-reject="tumble"></div><i class="con-deal-hold"></i>';
    expect(readHiddenCards(root)).to.deep.equal({...NONE, hidden: ['Birds'], rejected: ['Donation']});
  });

  it('the card under the cursor of a row to choose from is one the question offers — the last purchase over the next one\'s question is said', () => {
    const root = document.body.appendChild(document.createElement('div'));
    root.innerHTML = '<div class="con-cards__slot con-cards__slot--focused" data-zoom-slot="Birds"></div><div class="con-cards__slot" data-zoom-slot="Ants"></div>';
    try {
      expect(readHiddenCards(root, ['Fish', 'Moss'])).to.deep.equal({...NONE, unasked: ['Birds']});
      expect(readHiddenCards(root, ['Birds', 'Moss']), 'only the cursor\'s: a row may show more than it offers').to.deep.equal(NONE);
      expect(readHiddenCards(root), 'no question of cards').to.deep.equal(NONE);
    } finally {
      root.remove();
    }
    expect(said(times(12, {cards: {...NONE, unasked: ['Birds']}}))).to.deep.equal(['unasked: offered under the cursor, and not among the cards the server asks about: Birds']);
  });

  it('a card on loan is in its other place: its own slot is no hole — unless that place is out of sight as well', () => {
    const root = document.body.appendChild(document.createElement('div'));
    root.innerHTML = '<div data-zoom-slot="Birds"><div class="pcard con-deal-hold"></div></div><section><div data-composer-card="Birds"><div class="pcard"></div></div></section>';
    try {
      expect(readHiddenCards(root), 'the composer presents it').to.deep.equal(NONE);
      root.querySelector<HTMLElement>('section')!.style.display = 'none';
      expect(readHiddenCards(root), 'the composer is put away').to.deep.equal({...NONE, hidden: ['Birds']});
      root.querySelector('[data-zoom-slot]')!.setAttribute('data-on-loan', '');
      expect(readHiddenCards(root), 'the hand says it lent it').to.deep.equal(NONE);
    } finally {
      root.remove();
    }
  });
});
