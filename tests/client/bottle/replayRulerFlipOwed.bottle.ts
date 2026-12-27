/*
 * THE PLAQUES' FLIP IS OWED FROM THE MOMENT IT IS DECIDED — #254 (`wait-graph/ceiling/ruling-change:alliance-impulse`, the
 * Monkey's table `eden-alliance-enact-remote`, seed `fz-s1`: on `main` 28802b8d23 ten walks of ten on the Steam Machine filed it,
 * and the same walk files it here).
 *
 * THE ROAD. The enactment changes the government: the sitting's beat (4) decides that the plaques change places, keeps the
 * leaving ruler's state on its tile (`rulerSettling`) and hops to the next tick to start their FLIP, whose end clears it. The
 * flip was counted in the run's `pending` only once it started, so in that one hop the run counted nothing in flight, its
 * timeline was over, and it SETTLED. The hop then found the run finished and started nothing: no flip, so nothing ever
 * cleared `rulerSettling`. The chamber never came to rest (`chamberAtRest`), the alliance's impulse it owed was never shown,
 * and the enactment's tail, which waits for that impulse, ended on its 1.6 s start ceiling and filed the class.
 *
 * Everything here is the Monkey's own walk (its seed, its sixty presses) on its own table, with the bottle's synthetic layout
 * (flights land, so the sitting's beats take their time).
 *
 * WHICH FLIGHTS LAND IS DECLARED, NEVER THE HASH'S (`SITTING_ENDS`): a sitting's token flies only between two ends on the
 * screen, and the walk is BLIND — its sixty presses land wherever the beats' lengths have put the page. Left to the layout's
 * hash each end was a coin (about 39 % on the screen), so an element added anywhere before the chamber, the rail or the strip
 * could turn a flight into a tick, a beat shorter, and the same press into another state. The chamber (its steps, its
 * plaques, its government, its receipt), the rail's rows and the top strip's chips stand ON the screen, as they do in a
 * browser, where the Parliament fills it: every token of the sitting between them flies, and the FLIP measures its tiles
 * on the screen — asserted each time the plaques fly.
 *
 * WHAT THE BOTTLE CANNOT SHOW: the impulse itself. Once at rest, the chamber looks whether both seals are SEEN
 * (`document.elementsFromPoint`), which jsdom does not have: the seals stand on the screen (declared), so the look reaches
 * it and throws here, the spark is never launched, and the tail still ends on its start ceiling. That the impulse is shown in
 * a browser is the Steam Machine's to show (the Monkey's walk ×10 on this table filed the class once in each walk before
 * this cure). Here: the plaques land and the chamber comes to rest.
 */
import {expect} from 'chai';
import {bootBottle, ConsoleBottle, disposeLiveBottle, expectGeometry, SITTING_ENDS} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {monkeyRng, monkeyWalk} from './monkeyWalk';

describe('THE PLAQUES\' FLIP IS OWED FROM THE MOMENT IT IS DECIDED (#254)', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let bottle: ConsoleBottle | undefined;
  let restoreRandom: (() => void) | undefined;

  afterEach(async () => {
    await bottle?.dispose();
    bottle = undefined;
    await disposeLiveBottle();
    restoreRandom?.();
    restoreRandom = undefined;
  });

  it('the Monkey\'s walk over the enactment: the plaques FLIP, a tile keeps the state of the place it left only while it travels, the chamber comes to rest', async () => {
    const fixture = 'eden-alliance-enact-remote';
    const seed = `fz-s1:${fixture}`;
    restoreRandom = bottleServer().seedProcessRandom(monkeyRng(`${seed}:world`)());
    const table = await bottleServer().bootFixture(fixture);
    bottle = await bootBottle(table, {layout: 'synthetic', onscreen: SITTING_ENDS});
    const booted = bottle;
    await bottle.advance(3_000);
    // THE PREMISE AT THE START: the HUD's ends of the sitting's tokens — the rail, the strip — stand on the screen.
    expectGeometry(booted, ['.con-res', '.con-status'], 'on', 'the rail and the top strip stand on the screen');
    // HOW LONG A TILE KEEPS THE STATE OF THE PLACE IT LEFT (`rulerSettling`), read on the page's own clock at each edge: only while
    // it travels — the FLIP (420 ms) and the frames around it.
    const settling: Array<{party: string, from: number, to?: number}> = [];
    const {parliamentHolds: holdsOnPage} = bottle.pageModules.parliamentDisplayHolds;
    const stopWatch = bottle.pageModules.vue.watch(() => holdsOnPage.rulerSettling, (now, was) => {
      if (was !== undefined && settling.length > 0 && settling[settling.length - 1].to === undefined) {
        settling[settling.length - 1].to = Date.now();
      }
      if (now !== undefined) {
        settling.push({party: String(now), from: Date.now()});
      }
    }, {flush: 'sync'});
    // …AND THE FLIP IS PLAYED: the chamber marks the plaques' change of places (`.con-parl--swapping`) while they travel. A tile
    // released without it would have its state, and the player would never see the government change.
    let flips = 0;
    // …AND THE PREMISE WHERE IT MATTERS: whenever the plaques fly, the chamber's tiles stand on the screen (declared — the
    // FLIP measures them, and the sitting's tokens are born there). Read inside the walk; judged after it.
    const offTheScreen: Array<string> = [];
    const flipSeen = new MutationObserver(() => {
      if (document.querySelector('.con-parl--swapping') !== null) {
        flips++;
        try {
          expectGeometry(booted, '.con-parl__party', 'on', `the chamber's party tiles while the plaques fly (flip ${flips})`);
        } catch (error) {
          offTheScreen.push(error instanceof Error ? error.message : String(error));
        }
      }
    });
    flipSeen.observe(document.body, {attributes: true, attributeFilter: ['class'], subtree: true});
    bottle = (await monkeyWalk(bottle, table.seats.length, seed, 60, {mode: 'plain'})).bottle;
    // Left alone past every beat the walk set going.
    await bottle.advance(25_000);
    const live = bottle;
    const {parliamentHolds} = live.pageModules.parliamentDisplayHolds;
    const {alliedPartiesOf} = live.pageModules.allianceImpulse;
    const view = live.view();
    const access = view?.game.parliament?.players.find((p) => p.color === view.thisPlayer?.color)?.access;
    expect(alliedPartiesOf(access), 'the premise: the walk made a party the viewer\'s by the alliance road').to.not.deep.equal([]);
    // (That the enactment was walked is said by the plaques themselves, below. Its tail used to be the witness, by the line its wait for the impulse
    //  ended with; it has nothing left to tell now when the blind walk stood elsewhere past a glance: `parliamentController.sittingOwesTheRail`.)
    expect(live.ready().sitting.run, 'the premise: no sitting runs any more').to.match(/^$|\/finished$/);
    stopWatch();
    flipSeen.disconnect();
    expect(settling.length, `the premise: the plaques changed places — ${JSON.stringify(settling)}`).to.be.above(0);
    expect(flips, 'the plaques FLIP: the chamber played their change of places').to.be.above(0);
    expect(offTheScreen, 'the premise: the chamber\'s tiles stood on the screen each time the plaques flew').to.deep.equal([]);
    expect(settling.map((s) => (s.to === undefined ? 'never' : s.to - s.from)).filter((ms) => ms === 'never' || ms > 1_500),
      `a tile keeps the state of the place it left only while it travels — ${JSON.stringify(settling)}`).to.deep.equal([]);
    // THE CHAMBER AT REST (`chamberAtRest`): no beat, and no ruler or government still standing in for the new one.
    expect({beat: live.ready().sitting.beat, rulerSettling: parliamentHolds.rulerSettling, rulerBefore: parliamentHolds.rulerBefore, govBefore: parliamentHolds.govBefore},
      'the plaques landed: no tile keeps the state of the place it left').to.deep.equal({beat: '', rulerSettling: undefined, rulerBefore: undefined, govBefore: undefined});
  });
});
