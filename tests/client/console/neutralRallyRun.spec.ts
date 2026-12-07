import {expect} from 'chai';
import {Color} from '@/common/Color';
import {CardName} from '@/common/cards/CardName';
import {PartyName} from '@/common/turmoil/PartyName';
import {ParliamentRallyModel} from '@/common/models/ParliamentModel';
import {neutralRallyFlow, resetNeutralRallyFlow} from '@/client/console/parliament/neutralRally';
import {NeutralRallyHandle, NeutralRallyStage, runNeutralRally} from '@/client/console/parliament/neutralRallyDirector';
import {flyDelegate, killParliamentFlights, parliamentFlights, setFlightEl} from '@/client/console/parliament/parliamentFlights';
import {waitTable} from '@/client/console/kernel/flowScope';
import {beginConsoleSession, consoleSessionLive, endConsoleSession} from '@/client/console/session/consoleSession';
import {setReduceMotionOverride} from '@/client/utils/reducedMotion';
import {installMotionClock, MotionClock} from '../testing/motionClock';

/*
 * «ДЕЛЕГАТЫ» — THE RALLY'S PHRASE IS ONE OWNED RUN (FREEZE ZERO, stage 3 — every wait bounded and owned).
 *
 * The phrase (`neutralRallyDirector.ts`) chained its beats by hand: a cube's touchdown callback launched the next act, a
 * Parliament beat on the session's motion clock paced the gaps and the recount. Two holes stood beside that:
 *  · the silent teardown of every Parliament flight (`killParliamentFlights` — a sitting stage forcing its poses, a
 *    section's leave) FORGETS a flight's waiter: the cube in the air never called back, and the phrase stood suspended,
 *    its beat «votes» for good, until the rally hold's ceiling cut the whole rally;
 *  · a beat was a GUARANTEED release of the session, so whatever ended under the phrase — the rally's record reset, the
 *    session leaving — FIRED the next act instead of ending it, and the phrase played on over a screen that was gone.
 * Now the phrase is `scene:neutral-rally-phrase`, opened inside the rally's own run: every wait of it is a row of that
 * run (a cube is a bounded wait its flight's ending meets — the teardown included —, a pause is a beat of the run), and
 * whatever ends the run ends them all.
 *
 * The cubes fly through the section's own `fly` — the real `flyDelegate`, a proxy standing for the flight layer's —
 * and both clocks are the spec's (`installMotionClock`): a flight lands only when the spec moves GSAP.
 */
const BLUE = 'blue' as Color;
const HC = 'RDX_REDS_HEAT_CAPTURE#0';
const AA = 'RDX_MARS_ARCHITECTURE_AWARD#0';
const R = PartyName.REDS;
const M = PartyName.MARS;

/** TR31's record: two votes, one area that takes a cube and one that takes none, a recount of five marks. */
const RALLY: ParliamentRallyModel = {
  seq: 42, player: BLUE, card: CardName.NATIONALIST_MOVEMENT, winnerBefore: undefined,
  votes: [
    {instance: HC, resolution: 'RDX_REDS_HEAT_CAPTURE', party: R, seq: 11, votes: 2, winnerAfter: HC},
    {instance: AA, resolution: 'RDX_MARS_ARCHITECTURE_AWARD', party: M, seq: 12, votes: 2, winnerAfter: HC},
  ],
  missing: [], votesCut: [],
  support: [{party: R, current: 1, gained: 1, resulting: 2, printed: 1}, {party: M, current: 3, gained: 0, resulting: 3, printed: 1, limit: 'area'}],
  counted: {votes: [{instance: HC, seqs: [11]}, {instance: AA, seqs: [12]}], support: [{party: R, count: 2}, {party: M, count: 1}]},
  inUse: {before: 2, after: 5}, recount: true, megacredits: 5, generation: 3,
} as ParliamentRallyModel;

const PLACE = {left: 10, top: 10, width: 20, height: 24};
const SOCKET = {left: 240, top: 140, width: 20, height: 24};

/** The rows of the kernel's wait table the PHRASE owns (`scene:neutral-rally-phrase#n`). */
function phraseRows(): Array<{owner: string, family: string, what: string, boundMs?: number}> {
  return waitTable().filter((row) => row.owner.startsWith('scene:neutral-rally-phrase#'))
    .map((row) => ({owner: row.owner, family: row.family, what: row.what, ...(row.boundMs !== undefined ? {boundMs: row.boundMs} : {})}));
}

describe('«ДЕЛЕГАТЫ» — the rally\'s phrase is ONE owned run (stage 3)', () => {
  let clock: MotionClock;

  /** A stage whose cubes fly for real (`flyDelegate`, a proxy in the layer's place), and a trail of every act heard. */
  function stage(trail: Array<string>): NeutralRallyStage {
    return {
      pool: () => PLACE,
      votePlace: () => SOCKET,
      supportPlace: () => SOCKET,
      fly: (from, to, onLanded, onLifted) => {
        const id = flyDelegate('neutral', from, to, 0, onLanded, {onLifted});
        if (id !== undefined) {
          // (The flight layer's proxy: the flight takes off on the next tick and lands on GSAP's clock.)
          setFlightEl(id, document.createElement('div'));
        }
        return id;
      },
      coinOrigin: () => ({x: 5, y: 5}),
      coin: () => {
        trail.push('coin');
        return Promise.resolve();
      },
      onBeat: (beat) => trail.push(`beat:${beat}`),
      onLifted: () => trail.push('lift'),
      onVoteLanded: (vote) => trail.push(`vote:${vote.instance}`),
      onSupportLanded: (entry) => trail.push(`support:${entry.party}`),
      onSupportRead: (entry) => trail.push(`read:${entry.party}`),
      onCounted: (item) => trail.push(`count:${item.key}`),
      onDegraded: (why) => trail.push(`degraded:${why}`),
      onDone: () => trail.push('done'),
    };
  }

  function cubeInTheAir(): boolean {
    return parliamentFlights.flights.length > 0;
  }

  beforeEach(() => {
    resetNeutralRallyFlow();
    killParliamentFlights();
    setReduceMotionOverride(false);
    clock = installMotionClock();
    beginConsoleSession();
  });

  afterEach(() => {
    if (consoleSessionLive()) {
      endConsoleSession('the row ended');
    }
    killParliamentFlights();
    resetNeutralRallyFlow();
    clock.uninstall();
  });

  it('a cube whose flight the scene\'s teardown takes (`killParliamentFlights`) is heard: it stands at its place, and the phrase plays on to its end', async () => {
    const trail: Array<string> = [];
    const handle = runNeutralRally(RALLY, stage(trail));
    await clock.until(() => cubeInTheAir() && trail.includes('lift'), 'the first vote\'s cube is in the air');
    expect(trail, 'premise: the first cube has left the supply and not landed').deep.eq(['beat:votes', 'lift']);

    // THE WHOLE SCENE'S SILENT TEARDOWN: every flight goes, and the flight's own waiter is forgotten unfired.
    killParliamentFlights();
    await clock.until(() => trail.includes('done'), 'the phrase reaches its read and its end — it never stands suspended on the torn-down cube', 12_000);

    expect(trail.filter((t) => t.startsWith('vote:')), 'the torn-down cube stands at its place, then the next one flies').deep.eq([`vote:${HC}`, `vote:${AA}`]);
    expect(trail.filter((t) => t === 'lift'), 'every cube left the supply once — the pool\'s count reads the record').to.have.length(3);
    expect(trail.slice(-3), 'the coin, the read, the end').deep.eq(['coin', 'beat:read', 'done']);
    expect(handle.active(), 'the phrase is over').eq(false);
    expect(phraseRows(), 'nothing of it stands').deep.eq([]);
  });

  it('every wait of the phrase is a row of ONE run: the cube in the air (bounded), each beat of the recount', async () => {
    const trail: Array<string> = [];
    runNeutralRally(RALLY, stage(trail));
    await clock.until(() => cubeInTheAir() && trail.includes('lift'), 'the first vote\'s cube is in the air');
    const atTheCube = phraseRows();
    expect(atTheCube.map((row) => [row.family, row.what]), 'the cube in the air is a wait of the phrase\'s run')
      .deep.eq([['motion', `a neutral cube lands — vote ${RALLY.votes[0].resolution}`]]);
    expect(atTheCube[0].boundMs, 'bounded').to.be.a('number');

    await clock.until(() => trail.includes('beat:count'), 'the recount has begun');
    const atTheCount = phraseRows();
    expect(atTheCount.map((row) => row.family), 'a beat of the recount is a declared motion beat of the same run').deep.eq(['motion']);
    expect(atTheCount[0].owner, 'ONE run plays the phrase').eq(atTheCube[0].owner);
  });

  it('the rally\'s record reset under the phrase ends it: nothing of it acts after, nothing of it stands', async () => {
    neutralRallyFlow.owed = {...RALLY, host: 'hand'};
    neutralRallyFlow.live = true;
    const trail: Array<string> = [];
    const handle = runNeutralRally(RALLY, stage(trail));
    await clock.until(() => trail.includes('beat:count'), 'the recount has begun');
    const heard = trail.length;

    resetNeutralRallyFlow();
    await clock.advance(4_000);

    expect(trail.slice(heard), 'not one more act after the record is gone').deep.eq([]);
    expect(handle.active(), 'the phrase ended with its record').eq(false);
    expect(phraseRows(), 'nothing of it stands').deep.eq([]);
  });

  it('the session leaving under the phrase: its pending beat ENDS — it never plays the next act on a screen that is gone', async () => {
    const trail: Array<string> = [];
    const handle = runNeutralRally(RALLY, stage(trail));
    await clock.until(() => trail.includes('beat:count'), 'the recount has begun');
    const heard = trail.length;

    endConsoleSession('the game screen left');
    await clock.advance(4_000);

    expect(trail.slice(heard), 'not one more act after the session is gone').deep.eq([]);
    expect(handle.active(), 'the phrase ended with its session').eq(false);
    expect(phraseRows(), 'nothing of it stands').deep.eq([]);
  });

  it('a newer phrase ends the one that stood — two phrases never play at once — and the old one\'s skip never ends the new one', async () => {
    const first: Array<string> = [];
    const old: NeutralRallyHandle = runNeutralRally(RALLY, stage(first));
    await clock.until(() => first.includes('beat:count'), 'the first phrase counts');
    const heard = first.length;

    const second: Array<string> = [];
    const next = runNeutralRally({...RALLY, seq: 43}, stage(second));
    expect(old.active(), 'the newer phrase ended the one that stood').eq(false);
    old.skip();
    expect(next.active(), 'the old phrase\'s skip is its own').eq(true);

    await clock.until(() => second.includes('done'), 'the newer phrase plays to its end', 12_000);
    expect(first.slice(heard), 'the ended phrase played nothing more').deep.eq([]);
    expect(phraseRows(), 'nothing of either stands').deep.eq([]);
  });

  it('skip ends the phrase: nothing fires after it, nothing of it stands (the control)', async () => {
    const trail: Array<string> = [];
    const handle = runNeutralRally(RALLY, stage(trail));
    await clock.until(() => trail.includes(`vote:${HC}`), 'the first vote landed');
    handle.skip();
    handle.skip();
    const heard = trail.length;
    await clock.advance(4_000);
    expect(trail.slice(heard)).deep.eq([]);
    expect(handle.active()).eq(false);
    expect(phraseRows()).deep.eq([]);
  });
});
