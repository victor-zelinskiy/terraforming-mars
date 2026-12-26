import {expect} from 'chai';
import {AtlasPage, kindAsked, MENU_KIND, questionAtlas, questionKind, standOn, tableAfter} from './questionAtlas';
import {IPlayer} from '../../src/server/IPlayer';
import {NOTICE, noticeAtlas} from './noticeAtlas';
import {ACTION, COLONY, HYDRO, PLAY, pressAtlas, sheetMoved} from './pressAtlas';
import {campaignAtlas, standOnCampaign} from './campaignAtlas';
import {leaveCampaign} from './campaignFuzz';
import {fuzzConfig, runFuzzGame} from './engineFuzz';

/**
 * THE ATLAS OF THE QUESTIONS keeps a PLACE for every kind the engine asks, and the place holds: the same game played again stands on the same
 * question. What a kind is, is what the question shows — never its words, its amounts, its cards' names.
 */
describe('the atlas of the questions', () => {
  it('a kind is what the question shows: its words, amounts and names are not it; a marker, a warning, a list grown past a few are', () => {
    const option = (title: string, more: Record<string, unknown> = {}) => ({type: 'option', title, buttonLabel: 'Select', ...more});
    const ask = (options: ReadonlyArray<unknown>, more: Record<string, unknown> = {}) => ({type: 'or', title: 'Select one option', buttonLabel: 'Save', promptId: 7, options, ...more});
    const plain = questionKind(ask([option('Gain 1 plant'), option('Gain 3 heat')]));
    expect(questionKind(ask([option('Do nothing'), option('Raise Venus')], {title: 'Another', promptId: 9})), 'other words').to.eq(plain);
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

  it('the cards of the PAST are taken on its tables: a page opens on its question, not on every draw the game ever made', () => {
    const batches = (players: ReadonlyArray<IPlayer>) => players.map((player) => player.cardDrawReveals.map((reveal) => reveal.id));
    let untaken: ReturnType<typeof batches> = [];
    const [seed, step] = [5_000_006, 140];
    runFuzzGame({...fuzzConfig(seed, {space: 2, viewEvery: 1000}), maxSteps: step + 1}, {afterAnswer: (game, at) => {
      untaken = at === step ? batches(game.players) : untaken;
    }});
    expect(untaken, 'a game nobody looked at').to.deep.include([1, 2, 3, 4, 5]);
    expect(batches(tableAfter(seed, step).players), 'the last answer\'s own still waits').to.deep.eq([[], [5]]);
  }).timeout(60_000);

  it('…and of the PRESSES: the sheets a turn opens itself — a play, an action, the Hydronetwork, a colony — each where it was found', () => {
    const seeds = [5_070_000, 5_070_001, 5_070_002];
    const atlas = pressAtlas(seeds);
    for (const press of [PLAY, ACTION, HYDRO, COLONY]) {
      expect(atlas.filter((page) => page.kind.startsWith(press)).length, press).to.be.greaterThan(2);
    }
    expect(pressAtlas(seeds)).to.deep.eq(atlas);
    for (const page of atlas.filter((_, i) => i % 9 === 0)) {
      const seat = tableAfter(page.seed, page.step).players.find((player) => player.id === page.seat)!;
      expect(sheetMoved(page, seat), page.kind).to.eq(undefined);
    }
  }).timeout(180_000);

  it('…and of the CAMPAIGNS: the map, the end of a mission, the start of the next — the same campaign played again stands there, its world behind it', async () => {
    const atlas = await campaignAtlas([5_080_000]);
    for (const what of ['map', 'end', 'start']) {
      expect(atlas.filter((page) => page.kind.startsWith(`campaign ${what} `)).length, what).to.be.greaterThan(2);
    }
    try {
      for (const page of atlas.filter((_, i) => i % 11 === 0)) {
        await standOnCampaign(page); // (It throws where the campaign no longer comes to the page.)
      }
    } finally {
      leaveCampaign();
    }
  }).timeout(180_000);

  it('CONTROL — a page whose game no longer comes to it is told, never shown as another question', () => {
    const [first, second] = questionAtlas([5_000_000]).slice(0, 2);
    expect(() => standOn({...first, kind: second.kind})).to.throw('the atlas\'s page is not where it was');
  }).timeout(60_000);
});
