import {expect} from 'chai';
import {AtlasPage, kindAsked, MENU_KIND, questionAtlas, questionKind, standOn, tableAfter} from './questionAtlas';
import {NOTICE, noticeAtlas} from './noticeAtlas';

/**
 * THE ATLAS OF THE QUESTIONS keeps a PLACE for every kind the engine asks, and the place holds: the same game played again stands on the same
 * question. What a kind is, is what the question shows — never its words, its amounts, its cards' names.
 */
describe('the atlas of the questions', () => {
  it('a kind is what the question shows: its words, amounts and names are not it; a marker, a warning, a list grown past a few are', () => {
    const option = (title: string, more: Record<string, unknown> = {}) => ({type: 'option', title, buttonLabel: 'Select', ...more});
    const ask = (options: ReadonlyArray<unknown>, more: Record<string, unknown> = {}) => ({type: 'or', title: 'Select one option', buttonLabel: 'Save', promptId: 7, options, ...more});
    const plain = questionKind(ask([option('Gain 1 plant'), option('Gain 3 heat')]));
    expect(questionKind({...ask([option('Do nothing'), option('Raise Venus')]), title: 'Another', promptId: 9}), 'other words').to.eq(plain);
    expect(questionKind(ask([option('Gain 1 plant'), option('Gain 3 heat', {warnings: ['removeOwnPlants']})])), 'an option that warns').not.to.eq(plain);
    expect(questionKind(ask([option('Gain 1 plant'), option('Gain 3 heat')], {choiceContext: {mode: 'reward', source: {kind: 'card', card: 'Pets'}}})), 'a marker').not.to.eq(plain);
    const share = (cards: ReadonlyArray<string>) => questionKind(ask([option('a')], {prompt: {byCard: Object.fromEntries(cards.map((card) => [card, 'Animal']))}}));
    expect(share(['Pets', 'Fish']), 'the cards a map is keyed by').to.eq(share(['Birds']));
    expect(questionKind(ask(Array.from({length: 12}, (_, i) => option(`${i}`)))), 'a crowd').not.to.eq(plain);
  });

  it('the same games give the same atlas, and every page of it stands where it was found', () => {
    const seeds = [5_000_000, 5_000_001];
    const atlas = questionAtlas(seeds);
    expect(atlas.length, 'kinds of two games').to.be.greaterThan(20);
    expect(new Set(atlas.map((page) => page.kind)).size, 'one page a kind').to.eq(atlas.length);
    expect(questionAtlas(seeds)).to.deep.eq(atlas);
    const some: ReadonlyArray<AtlasPage> = atlas.filter((page) => page.kind !== MENU_KIND).filter((_, i) => i % 7 === 0);
    for (const page of some) {
      const seat = standOn(page).players.find((player) => player.id === page.seat);
      expect(seat === undefined ? '' : kindAsked(seat)).to.eq(page.kind);
    }
  }).timeout(120_000);

  it('…and of the NOTICES: what another seat\'s answer tells the one who looks — the table before it holds a shorter journal, the table after it the notice', () => {
    const seeds = [5_300_000];
    const atlas = noticeAtlas(seeds);
    expect(atlas.length, 'kinds of one game').to.be.greaterThan(5);
    expect(atlas.every((page) => page.kind.startsWith(NOTICE) && page.step > 0)).to.eq(true);
    expect(noticeAtlas(seeds)).to.deep.eq(atlas);
    const {seed, step} = atlas[Math.floor(atlas.length / 2)];
    expect(tableAfter(seed, step).gameLog.length).to.be.greaterThan(tableAfter(seed, step - 1).gameLog.length);
  }).timeout(120_000);

  it('CONTROL — a page whose game no longer comes to it is told, never shown as another question', () => {
    const [first, second] = questionAtlas([5_000_000]).slice(0, 2);
    expect(() => standOn({...first, kind: second.kind})).to.throw('the atlas\'s page is not where it was');
  }).timeout(60_000);
});
