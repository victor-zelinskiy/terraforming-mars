import {expect} from 'chai';
import {CardName} from '@/common/cards/CardName';
import {beginConsoleSession, resetConsoleSession} from '@/client/console/session/consoleSession';
import type {ResourceTransferSpec} from '@/client/console/resourceTransfer/resourceTransferModel';
import {runToldTransfers} from '@/client/console/resourceTransfer/toldTransfers';
import {declareStory, setStoryWorld, storyBookSnapshot} from '@/client/console/story/storyBook';

/*
 * A PLACE THAT IS NOT IN THE DOCUMENT IS NO MATTER OF LAYOUT (#515). The Hydronetwork's stage 9 paid two animals onto a card it had not stood up yet, on every
 * landing, and the bottle — no rect there is anything but empty — booked each as its own blindness. What a page with no layout cannot know is WHERE a
 * thing stands; whether it stands at all it knows as well as a browser.
 */
describe('a token whose place is not in the document, on a page with no layout', () => {
  const WAVE = declareStory('token:spec-absent', {says: 'a spec\'s wave', witness: 'touchdown', measured: true});
  const animals = {channel: 'card-resource', resource: 'animal', amount: 2, direction: 'gain', targetCard: CardName.PETS} as unknown as ResourceTransferSpec;
  const warn = console.warn;
  let said: Array<string>;
  beforeEach(() => {
    resetConsoleSession();
    beginConsoleSession();
    setStoryWorld({layout: false});
    said = [];
    console.warn = (...args: Array<unknown>) => {
      said.push(args.map(String).join(' '));
    };
  });
  afterEach(() => {
    console.warn = warn;
    document.body.innerHTML = '';
    setStoryWorld({layout: true});
    resetConsoleSession();
  });
  const row = () => storyBookSnapshot().tally['token:spec-absent'];
  const stop = '<div data-hydro-marker="9"></div>';
  const fly = (): Promise<void> => runToldTransfers(WAVE, 'stage 9', {
    specs: [animals], source: {selectors: ['[data-hydro-marker="9"]']}, arrival: 'auto',
  });

  it('the card it pays is nowhere: a defect, in the bottle too', async () => {
    document.body.innerHTML = stop;
    await fly();
    expect(row()?.untold).to.deep.equal({'no-destination@painted': 1});
    expect(said.join('\n')).to.contain('[story] untold token:spec-absent — no-destination, shown ticked — stage 9 — nowhere on screen to land (no element of the place is mounted)');
  });

  it('its card stands, and its box is empty: that is the layout\'s, and the page is blind to it', async () => {
    document.body.innerHTML = `${stop}<div class="con-hydro"><div data-played-key="${CardName.PETS}"><div class="pcard__res"></div></div></div>`;
    await fly();
    expect({untold: row()?.untold, blind: row()?.blind, said}).to.deep.equal({untold: {}, blind: 1, said: []});
  });

  it('a source handed as a point nobody could measure is the layout\'s: no element was named', async () => {
    document.body.innerHTML = `<div class="con-hydro"><div data-played-key="${CardName.PETS}"><div class="pcard__res"></div></div></div>`;
    await runToldTransfers(WAVE, 'a cell', {specs: [animals], source: {point: undefined}, arrival: 'auto'});
    expect({untold: row()?.untold, blind: row()?.blind}).to.deep.equal({untold: {}, blind: 1});
  });

  it('its place stands and its face is not drawn yet (a row draws them once it is measured): the layout\'s too', async () => {
    document.body.innerHTML = `${stop}<div class="con-tans"><div data-receipt-card="${CardName.PETS}"></div></div>`;
    await fly();
    expect({untold: row()?.untold, blind: row()?.blind}).to.deep.equal({untold: {}, blind: 1});
  });

  it('a host that names the landing itself, and could measure none: the layout\'s, whatever other home the card has', async () => {
    document.body.innerHTML = stop;
    await runToldTransfers(WAVE, 'a receipt', {
      specs: [animals], source: {selectors: ['[data-hydro-marker="9"]']}, arrival: 'auto', destinationOf: () => undefined,
    });
    expect({untold: row()?.untold, blind: row()?.blind}).to.deep.equal({untold: {}, blind: 1});
  });

  it('the cell it is born on is nowhere: said as well', async () => {
    document.body.innerHTML = `<div class="con-hydro"><div data-played-key="${CardName.PETS}"><div class="pcard__res"></div></div></div>`;
    await fly();
    expect(row()?.untold).to.deep.equal({'no-source@painted': 1});
  });
});
