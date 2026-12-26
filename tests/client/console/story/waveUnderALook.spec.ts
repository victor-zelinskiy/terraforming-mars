import {expect} from 'chai';
import {createManualClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {beginConsoleSession, resetConsoleSession} from '@/client/console/session/consoleSession';
import type {ResourceTransferSpec} from '@/client/console/resourceTransfer/resourceTransferModel';
import {declareStory, storyBookSnapshot} from '@/client/console/story/storyBook';
import {waveUnits} from '@/client/console/story/waveUnits';

/*
 * A TOKEN WITH NOWHERE TO LAND WHILE THE PLAYER READS A CARD (the Autopilot's browser, game 306020 — Eden Alliance's rating under the card
 * viewer, a defect): skipped by their choice, whoever tells the wave — the rule stood in one teller of five.
 */
describe('a wave under a look the player opened', () => {
  const WAVE = declareStory('token:spec-look', {says: 'a spec\'s wave', witness: 'touchdown', measured: true});
  const spec = {channel: 'stock', resource: 'rating', amount: 1, direction: 'gain'} as unknown as ResourceTransferSpec;
  let said: Array<string>;
  const warn = console.warn;
  beforeEach(() => {
    resetConsoleSession();
    setFlowClock(createManualClock(0));
    beginConsoleSession();
    said = [];
    console.warn = (...args: Array<unknown>) => {
      said.push(args.map(String).join(' '));
    };
  });
  afterEach(() => {
    console.warn = warn;
    document.body.innerHTML = '';
    resetConsoleSession();
    setFlowClock(undefined);
  });
  const row = () => storyBookSnapshot().tally['token:spec-look'];
  const unlanded = (): void => {
    const story = WAVE.open({units: 1});
    story.telling();
    const units = waveUnits(story, [spec], 'Eden Alliance');
    units.degraded(spec, 'no-destination', 'covered by card-zoom-container');
    units.close();
  };

  it('the card viewer stands over the rail: the player\'s cut, and not a word', () => {
    document.body.innerHTML = '<dialog class="con-zoom"></dialog>';
    unlanded();
    expect(row()?.cut).to.equal(1);
    expect(said).to.deep.equal([]);
  });

  it('THE CONTROL: nothing of theirs stands — a defect, by its words', () => {
    unlanded();
    expect(row()?.untold).to.have.property('no-destination@painted');
    expect(said.join('\n')).to.contain('[story] untold token:spec-look — no-destination, shown ticked — Eden Alliance — nowhere on screen to land');
  });
});
