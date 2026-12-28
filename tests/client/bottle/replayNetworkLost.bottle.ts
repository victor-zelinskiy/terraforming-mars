/*
 * THE NETWORK IS GONE FOR A MINUTE (FREEZE ZERO, 2026-12-27 — the pilot with an evening beside its games, 600213 and 600238). A scene was on
 * stage, so the view that had come was parked behind it; the network went; the scene ended, and the view asked for anew never came. The view
 * already here had been thrown away: the page stood on an older table, the server asked the player, nobody held the question, and the arbiter
 * climbed its whole ladder to the last line. It REBUILT THE PAGE, with no network to rebuild it from: in a browser that is «this site can't
 * be reached» in the place of a game that goes on by itself a minute later, and a gamepad has no way back from there.
 *
 *  · what came before the network went is shown when its scene is over;
 *  · a server that does not answer is no stall: the player is told so by an alert, and no net acts;
 *  · whoever does replace the page (here: a machine that slept in a scene, and woke before its Wi-Fi did) waits until it is served.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {monkeyRng} from './monkeyWalk';

const OUTAGE_MS = 60_000;

describe('replay · the network lost for a minute', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(900_000);
  let restoreRandom: (() => void) | undefined;
  let live: ConsoleBottle;
  let seat = '';
  let lost = false;
  /** The rival's move brings the viewer's question, a scene of the viewer's own is on stage, and the network goes under it. */
  async function untilTheNetworkGoesUnderAScene(): Promise<void> {
    restoreRandom = bottleServer().seedProcessRandom(0.42);
    const table = bottleServer().bootNewGame(2, {}, '-net');
    const [viewer, rival] = table.seats.map((one) => one.id);
    seat = viewer;
    // (The opening by the server's doors, up to a turn of the rival's.)
    const rivalsTurn = (): boolean => bottleServer().seatTruth(rival).waitingFor === 'or' && bottleServer().seatTruth(viewer).waitingFor === undefined;
    for (let i = 0; i < 400 && !rivalsTurn(); i++) {
      for (const one of [viewer, rival]) {
        if (!rivalsTurn() && bottleServer().seatTruth(one).waitingFor !== undefined) {
          await bottleServer().seatAnswersRandomly(one, 7 + i, 0);
        }
      }
    }
    expect(rivalsTurn(), 'the premise: the rival is on the move').to.equal(true);
    live = await bootBottle(table);
    live.wire.storm = () => lost ? 'network' : undefined;
    await live.advance(8_000);
    expect(shown(), 'the premise: nothing is asked of the viewer').to.equal(undefined);
    // A SCENE OF THE VIEWER'S PLAYS (one of the nine a view waits behind; its flag, raised by hand, ends on its own safety a little later).
    const {tradeFleetState} = live.pageModules.consoleTradeFleet;
    tradeFleetState.active = true;
    for (let i = 0; i < 60 && asked() === undefined; i++) {
      await bottleServer().seatAnswersRandomly(rival, 900 + i, 1);
    }
    expect(asked(), 'the premise: the turn is the viewer\'s').to.not.equal(undefined);
    await live.advance(3_000);
    expect(live.pageModules.deferredViewRefresh.deferredViewRefreshParked()?.why, 'the view has come, and waits behind the scene').to.equal('trade-fleet');
    lost = true;
    tradeFleetState.active = false;
  }
  afterEach(async () => {
    lost = false;
    restoreRandom?.();
    restoreRandom = undefined;
    await disposeLiveBottle();
    bottleServer().reset();
  });
  const asked = (): number | undefined => bottleServer().seatTruth(seat).promptId;
  const shown = (): number | undefined => live.view()?.waitingFor?.promptId;
  const defects = (): Array<string> => live.liveness().defects.map((defect) => defect.cls);

  it('the view that came before it is shown when its scene is over, and no net takes the silence for a stall', async () => {
    await untilTheNetworkGoesUnderAScene();
    const question = asked();
    await live.advance(OUTAGE_MS);
    expect(live.wire.faulted.some((row) => /\/api\/player\b/.test(row.url)), 'the premise: the view was asked for anew, and nobody answered').to.equal(true);
    expect(shown(), 'the question the page already had').to.equal(question);
    expect(defects(), 'nobody has a cure for a network').to.deep.equal([]);
    expect({rebuilds: live.rebuildsAsked(), left: live.navigationsAsked()}, 'the page stays').to.deep.equal({rebuilds: 0, left: 0});
    expect(document.querySelector('.con-sysalert, .con-alert, [data-system-alert]'), 'the player is told').to.not.equal(null);
    lost = false;
    await live.advance(12_000);
    expect(document.querySelector('.con-sysalert, .con-alert, [data-system-alert]'), '…and the word is taken back by itself').to.equal(null);
    expect(shown()).to.equal(asked());
    expect(defects()).to.deep.equal([]);
  });

  it('a preview it cost is asked for again with the first word of the server, not with the looker\'s next turn', async () => {
    restoreRandom = bottleServer().seedProcessRandom(0.42);
    const table = bottleServer().bootNewGame(1, {}, '-net-previews');
    seat = table.seats[0].id;
    live = await bootBottle(table);
    live.wire.storm = () => lost ? 'network' : undefined;
    await live.advance(4_000);
    const {previewsAskedAgain, previewLost, fetchPreview} = live.pageModules.previewFetch;
    lost = true;
    const url = `/api/card/play-preview?id=${seat}&card=Asteroid`;
    let told = false;
    void fetchPreview(url).then(() => {
      told = true;
    });
    // (Past the looker's quick turns: its next one is half a minute away.)
    await live.advance(40_000);
    expect({told, lost: previewLost(url)}, 'the premise').to.deep.equal({told: true, lost: true});
    const before = previewsAskedAgain.value;
    lost = false;
    const looks = live.wire.log.length;
    for (let i = 0; i < 60 && previewsAskedAgain.value === before; i++) {
      await live.advance(250);
    }
    expect({moved: previewsAskedAgain.value - before, lost: previewLost(url)}).to.deep.equal({moved: 1, lost: false});
    const first = live.wire.log.slice(looks).find((row) => row.status === 200 && /\/api\/waitingfor/.test(row.url));
    expect(first, 'the page\'s own look found the server').to.not.equal(undefined);
    expect(live.wire.log.slice(looks).some((row) => row.url.includes('play-preview')), 'before the looker\'s next turn').to.equal(false);
  });

  // The sheets of the cards are asked for again (above); the CELL's forecast was asked for once, as the cursor came to it. The player stood on the cell, the
  // network came back, and the panel went on with the tile's name alone: a city was placed with no word of what the cell pays (the pilot's game 314009).
  it('the forecast of the cell under the cursor is asked for again too: the player need not walk away and back', async () => {
    restoreRandom = bottleServer().seedProcessRandom(monkeyRng('faults:5000000:124')());
    const table = bottleServer().bootQuestion(5_000_000, 124);
    const at = table.seats.findIndex((one) => bottleServer().seatTruth(one.id).waitingFor === 'space');
    live = await bootBottle(table, {seat: at, layout: 'synthetic'});
    live.wire.storm = () => lost ? 'network' : undefined;
    await live.advance(4_000);
    for (let i = 0; i < 3 && document.querySelector('.con-mandatory') !== null; i++) {
      await live.press('Enter');
      await live.advance(2_600);
    }
    const rows = (): number => document.querySelectorAll('.con-context .con-dossier-row').length;
    const offered = (): boolean => live.offered().some((verb) => verb.key === 'Enter');
    const way: ReadonlyArray<BottleKey> = ['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowLeft', 'ArrowDown'];
    lost = true;
    for (let i = 0; i < 60 && (i === 0 || !offered() || rows() > 0); i++) {
      await live.press(way[i % way.length]);
      await live.advance(500);
    }
    expect(offered(), 'the premise: the cursor stands on a cell that may be taken').to.equal(true);
    await live.advance(20_000);
    expect(rows(), 'the premise: with no network there is no forecast').to.equal(0);
    lost = false;
    await live.advance(12_000);
    expect(rows(), 'what the cell pays, on the cell the player stands on').to.be.greaterThan(0);
  });

  it('a page that must go waits for a page to come: whoever sends it away, there is nobody to meet it yet', async () => {
    restoreRandom = bottleServer().seedProcessRandom(0.42);
    const table = bottleServer().bootNewGame(1, {}, '-net-leaves');
    seat = table.seats[0].id;
    live = await bootBottle(table);
    live.wire.storm = () => lost ? 'network' : undefined;
    await live.advance(4_000);
    const {loadingScreenState, navigateWithCurtain} = live.pageModules.loadingScreenState;
    lost = true;
    expect(navigateWithCurtain(window.location.href, 'sync')).to.equal(true);
    await live.advance(60_000);
    expect(live.navigationsAsked(), 'a minute with no network: it has not gone').to.equal(0);
    expect({up: loadingScreenState.active, says: loadingScreenState.textShown && loadingScreenState.unserved, error: loadingScreenState.error}, 'the curtain says why it stands')
      .to.deep.equal({up: true, says: true, error: ''});
    lost = false;
    await live.advance(4_000);
    expect(live.navigationsAsked(), 'the server answers, and the page goes, once').to.equal(1);
  });
});
