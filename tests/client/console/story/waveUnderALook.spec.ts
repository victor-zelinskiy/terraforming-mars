import {expect} from 'chai';
import {createManualClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {beginConsoleSession, resetConsoleSession} from '@/client/console/session/consoleSession';
import type {ResourceTransferSpec} from '@/client/console/resourceTransfer/resourceTransferModel';
import {declareStory, storyBookSnapshot} from '@/client/console/story/storyBook';
import {waveUnits} from '@/client/console/story/waveUnits';
import {collapseWorkspaceStack, enterWorkspace, resetWorkspaceStack, restoreWorkspaceStack} from '@/client/console/consoleWorkspaceStack';
import {registerPlayersScreenProbe} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {showConsoleAlert} from '@/client/console/consoleSystemAlertState';
import type {TransferDegradeReason} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import type {TransferFlightReport} from '@/client/console/resourceTransfer/resourceTransferDirector';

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
    registerPlayersScreenProbe(undefined);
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

  /*
   * …AND EVERY SCREEN OF THEIR OWN, AT EVERY MOMENT OF THE FLIGHT (the owner, 2026-12-26: an animation the player left for another screen is
   * skipped by their choice). Three of a night's records were none: the quick wheel opened as the tokens condensed (#532), «Information»
   * opened over an award's points in the air (#528) — and the hand, which the decision names.
   */
  const degraded = (why: TransferDegradeReason, detail?: string): void => {
    const story = WAVE.open({units: 1});
    story.telling();
    const units = waveUnits(story, [spec], 'a step');
    units.degraded(spec, why, detail);
    units.close();
  };

  it('the quick wheel over the row the token was going to: the player\'s cut (#532)', () => {
    document.body.innerHTML = '<div class="con-quick"></div>';
    degraded('no-destination', '.con-res-aux__cell (covered by con-quick)');
    expect({cut: row()?.cut, said}).to.deep.equal({cut: 1, said: []});
  });

  it('a look opened over a token in the air: its place went under it, and it is the player\'s cut (#528)', () => {
    document.body.innerHTML = '<div class="con-info"></div>';
    degraded('destination-gone');
    const story = WAVE.open({units: 1});
    story.telling();
    const units = waveUnits(story, [spec], 'Landlord');
    units.touchedDown(spec, {end: 'lost', resolvedBy: 'touchdown'} as unknown as TransferFlightReport, false);
    // …or it came down under the wheel they had opened meanwhile.
    document.body.innerHTML = '<div class="con-quick"></div>';
    const under = WAVE.open({units: 1});
    under.telling();
    waveUnits(under, [spec], 'Landlord').touchedDown(spec, {end: 'landed', resolvedBy: 'touchdown', paintedUnder: [{at: 'touchdown', under: 'con-quick'}]} as unknown as TransferFlightReport, false);
    expect({cut: row()?.cut, said}).to.deep.equal({cut: 3, said: []});
  });

  it('their hand over the place on the board, by the shell\'s word: the same', () => {
    registerPlayersScreenProbe(() => 'hand browse');
    degraded('no-destination', '.board-cell (covered by con-hand)');
    degraded('no-source', '.con-scale__marker (covered by con-hand)');
    expect({cut: row()?.cut, said}).to.deep.equal({cut: 2, said: []});
  });

  /*
   * …AND UNDER A SYSTEM MESSAGE (#571 · #514, the browser's games 355002 and 356019): the network was lost as a rival's tile paid, and the alert stood over the
   * seat's chip and the score. Nobody can show a token under it, and the number is true when it is dismissed.
   */
  it('a system message over the whole interface: the player reads it, and the wave is cut in silence — gone, the same loss is the game\'s again', () => {
    const takeDown = showConsoleAlert('Connection lost', 'Unable to reach the server');
    degraded('no-destination', 'span.con-status__dot (covered by con-alert)');
    expect({cut: row()?.cut, said}).to.deep.equal({cut: 1, said: []});
    takeDown();
    degraded('no-destination', 'span.con-status__dot (covered by con-ws)');
    expect({cut: row()?.cut, untold: row()?.untold['no-destination@painted']}).to.deep.equal({cut: 1, untold: 1});
  });

  /*
   * …AND A PAGE THEY FOLDED WITH ITS COINS STILL LEAVING (the monkey's `parliament-sponsored-eight`, #537: B on the sitting as the law paid eight cards of
   * the table; four had flown). Two tellers of fifty knew it, each by a word of its own.
   */
  it('the page the tokens leave from, folded by the player on the way: their cut, whoever tells the wave', () => {
    enterWorkspace('parliament');
    const story = WAVE.open({units: 2});
    story.telling();
    const units = waveUnits(story, [spec, {...spec}], 'the law');
    collapseWorkspaceStack();
    units.degraded(spec, 'source-gone');
    units.close();
    expect({cut: row()?.cut, said}).to.deep.equal({cut: 1, said: []});

    // CONTROL: folded BEFORE they set out — somebody else's page, and a place that is missing is the game's.
    const later = WAVE.open({units: 1});
    later.telling();
    const own = waveUnits(later, [spec], 'the law');
    own.degraded(spec, 'no-source', '.pcard (faded)');
    own.close();
    expect(row()?.untold, 'the control').to.not.deep.equal({});
    resetWorkspaceStack();
  });

  /*
   * …AND THE PAGE THEY HAD SET ASIDE, TAKEN UP AGAIN OVER THE BOARD THE TOKENS LEAVE (#560 — the browser's game 351005: a rival's tile paid two
   * units on the board, the player pressed «Back to the sitting» between them, and the second had no cell to leave). It is a phase's own frame:
   * nobody's «screen of their own» by the shell's word, and the press that brought it over the board was theirs.
   */
  it('a page set aside before the wave and taken up under it: the player\'s cut; the row beside it is still the game\'s', () => {
    enterWorkspace('parliament');
    collapseWorkspaceStack();
    const story = WAVE.open({units: 2});
    story.telling();
    const units = waveUnits(story, [spec, {...spec}], 'red');
    restoreWorkspaceStack();
    units.degraded(spec, 'source-gone');
    units.close();
    expect({cut: row()?.cut, said}).to.deep.equal({cut: 1, said: []});

    // CONTROLS: what it does not cover is the game's to paint; and a page that stood already as the wave set out was nobody's press.
    collapseWorkspaceStack();
    const beside = WAVE.open({units: 1});
    beside.telling();
    const rail = waveUnits(beside, [spec], 'red');
    restoreWorkspaceStack();
    rail.degraded(spec, 'no-destination', '.con-res__row (faded)');
    rail.close();
    degraded('no-source');
    expect(Object.values(row()?.untold ?? {}).reduce((sum, n) => sum + n, 0)).to.equal(2);
    resetWorkspaceStack();
  });

  it('the wave\'s own safety on a page that gave it no time: the page\'s, by the proof it hands over — and with none, the game\'s', () => {
    degraded('stalled', 'the page gave the motion 300 of 3600 ms');
    expect(Object.keys(row()?.untold ?? {})).to.deep.equal(['safety@starved']);
    degraded('stalled');
    expect(Object.keys(row()?.untold ?? {}).sort()).to.deep.equal(['safety@painted', 'safety@starved']);
  });

  it('CONTROLS: a place that is missing with nothing over it is the game\'s, whatever the player reads beside it — and so is a surface of the game\'s', () => {
    registerPlayersScreenProbe(() => 'hand browse');
    degraded('no-destination', '.con-res__row (faded)');
    registerPlayersScreenProbe(undefined);
    degraded('no-source', '.con-start__played (covered by con-composer.con-composer--play)');
    degraded('stalled');
    expect({cut: row()?.cut ?? 0, untold: Object.values(row()?.untold ?? {}).reduce((sum, n) => sum + n, 0)}).to.deep.equal({cut: 0, untold: 3});
  });
});
