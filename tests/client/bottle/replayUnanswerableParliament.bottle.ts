/*
 * THE PARLIAMENT THAT ACCEPTS THE PAD AND CANNOT BE ANSWERED — a replay (FREEZE ZERO; the audit of 2026-11-28, Part A,
 * cluster A1; issue #212; R1-parliament-unanswerable).
 *
 * THE FIELD: CI Autopilot run 46144276012 on `983c3b60d0`, a real browser, game 632 (`vs MarsBot · vastitas borealis ·
 * colonies+prelude+deltaProject+turmoilRedux`, CPU ÷3, motion ×0.5). The walk's own tokens:
 *
 *     28823:Enter{hand:configure|or#1833|Розыгрыш A Разыграть карту …} 29417:Enter   [PLAYED Nationalist Movement]
 *     29793:ArrowLeft{hand:executing|option#1834|Разыграно}
 *     30939:ArrowLeft{hand:committed>parliament:executing|option#1834|Карты в руке A Выполняется…}
 *     31212:ArrowDown 32293:ArrowRight
 *     [WAY-BACK] 33052:Enter{-|option#1834|Карта A Открыть Парламент X Разыграно RT Действия5 LT Базовые ⧉ Журнал}
 *     33617:ArrowRight{parliament:browse|option#1834|Парламент A Выполняется…}      ← and so to the end of the game
 *
 * The play of «Nationalist Movement» (TR31) completed THE CHAIRMAN'S QUEST: the server asked its gate
 * (`chairmanQuestPrompt`) with the play's own answer, while the play's OUTCOME — the rally of neutral delegates — was
 * being told by a Parliament HOSTED IN THE HAND (`hand:committed > parliament:executing`). The rally ended, the hand
 * concluded, the board offered «A Открыть Парламент» — and the press found the hosted Parliament STILL MOUNTED, inside
 * its own leave. One instance (`ConsoleShell.vue` — `v-if="parliamentMounted"`, presence OR the leave still playing):
 * the frame came back, the leave was cancelled (`parliamentController.whenParliamentShownChanges` — «RE-SHOWN
 * MID-LEAVE», decided from «a Parliament frame renders»: by KIND), and a DIFFERENT frame went on with the instance and
 * the stage the old one had left on it — `parliamentFlow.stage === 'rally'`, its rally `done`, its ending already
 * reported. So the screen stood, for the rest of the game:
 *
 *     the frame   parliament:browse      (a fresh frame: reversible, accepts input, B = close — by the STACK's word)
 *     the stage   rally                  (a beat in flight: «A Performing…», A and B absorbed — by the SECTION's word)
 *
 * …and every judge read the frame. Not one line was printed in 35 minutes; the pilot's door answered the game.
 *
 * THE CURE (what makes this replay green — `src/client/console/frameOwnedRecords.ts`):
 *  · FRAME IDENTITY — the section's flow records are stamped with the frame that made them (the stack's own epoch);
 *    while a record of another frame stands the mounted instance is that frame's PICTURE (it plays its leave out) and
 *    the frame in the stack gets a FRESH section, whose set-up reads a Parliament at rest;
 *  · THE GATE'S DOOR IS A LEVEL — answered when its conditions hold, never only on the gate's own change;
 *  · A STATUS WITH NO BEAT IS NAMED — the arbiter reads the whole bar: a status with nothing behind it is «not
 *    accepting» at its grace, said once (`[invariant] status-without-beat`), and the ladder acts (the last case).
 *
 * THE TABLES. `nationalist-movement` is the rally's table; the quest is set on the live game exactly as `generate.ts`
 * sets it for `parliament-chairman-quest-by-play` (`questCompletedByTheRally`). `minority-representation` is the WALK's
 * table as the fixture stands: «Minority Representation» (TR04) walks the Career in a Parliament the hand hosts, and
 * the TR of its step closes the chairman's quest (the fixture's own B5).
 *
 * THE ROADS. `plate` is game 632's, press for press; `wheel` (RT, ▼) is the other door into the same workspace, from
 * the same instant; `plate-late` is THE CONTROL — the same table, presses and door, taken once the hosted section has
 * left the screen (green before the cure too, which is what said the reds were the class and not the table).
 *
 * THE PROPERTY (what a fix must establish — never a mechanism): whichever door the player takes into the Parliament
 * while the chairman's gate stands, THE GATE IS ANSWERED THERE, BY THE PAGE — the chairmanship plays and the bar ends
 * on a verb — a frame that says `browse` never stands over a stage that says «beat», and nothing is filed.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle} from './consoleBottle';
import {bottleServer, nodeRequire} from './bottleNode';
import type {BottleTable} from './server/bottleServerHost';

type El = {textContent: string | null, classList: {contains(c: string): boolean}, getAttribute(name: string): string | null};
type PageDocument = {querySelector(q: string): El | null, querySelectorAll(q: string): ArrayLike<El> & Iterable<El>};
const pageDocument = (): PageDocument => (globalThis as unknown as {window: {document: PageDocument}}).window.document;

/** The engine's objects, as far as the arrangement touches them (the server side is a module graph of its own — `bottleNode.ts`). */
type ServerSeat = {id: string};
type ServerParliament = {
  chairman: string | undefined,
  agenda: Map<string, number>,
  quest: {definition: {goal: {kind: string, tag?: string}, count: number}, source: string, generation: number, progress: Map<string, number>} | undefined,
  announceAccessChanges(game: ServerGame): void,
};
type ServerGame = {generation: number, players: Array<ServerSeat>, parliament: ServerParliament | undefined};

async function liveParliament(table: BottleTable): Promise<{game: ServerGame, parliament: ServerParliament}> {
  const loader = (nodeRequire()('./src/server/database/GameLoader.ts') as {GameLoader: {getInstance(): {getGame(id: string): Promise<ServerGame | undefined>}}}).GameLoader.getInstance();
  const game = await loader.getGame(table.gameId);
  const parliament = game?.parliament;
  if (game === undefined || parliament === undefined) {
    throw new Error('the table has no Parliament');
  }
  return {game, parliament};
}

/**
 * THE TABLE OF GAME 632, cut to its one fact: the play of «Nationalist Movement» (a Mars tag; its outcome is the rally
 * the hand hosts) is the play that COMPLETES the chairman's quest — «play 2 Mars tags» at 1 / 2, the office the other
 * seat's, the marker one step below the track's first reward (`parliament-chairman-quest-by-play`'s own arrangement).
 * …and the access the fixture's two delegates gave is ANNOUNCED here, as the vote that placed them would have: left to
 * the first answered input (`Parliament.announceAccessChanges` runs after each), the play itself would carry «gains the
 * Reds' effect» — a card of the feed no game shows at this moment, standing 1.5 s in front of the gate's plate.
 */
async function questCompletedByTheRally(table: BottleTable): Promise<void> {
  const {game, parliament} = await liveParliament(table);
  const [viewer, other] = game.players;
  parliament.chairman = other.id;
  parliament.agenda.set(viewer.id, 1);
  parliament.quest = {
    definition: {goal: {kind: 'tag', tag: 'mars'}, count: 2},
    source: 'starter', generation: game.generation, progress: new Map([[viewer.id, 1]]),
  };
  parliament.announceAccessChanges(game);
}

/** THE WALK's table stands as its fixture arranged it (the quest «raise your TR 3 steps» at 2 / 3); only the feed is cleared, as above. */
async function questCompletedByTheWalk(table: BottleTable): Promise<void> {
  const {game, parliament} = await liveParliament(table);
  parliament.announceAccessChanges(game);
}

type Road = {
  /** Whose outcome the hand hosts: TR31's rally (game 632), or TR04's walk of the Career (the sibling road). */
  outcome: 'rally' | 'walk',
  door: 'plate' | 'wheel' | 'plate-late',
};

const TABLES: Readonly<Record<Road['outcome'], {fixture: string, card: string, arrange(table: BottleTable): Promise<void>}>> = {
  rally: {fixture: 'nationalist-movement', card: 'Nationalist Movement', arrange: questCompletedByTheRally},
  walk: {fixture: 'minority-representation', card: 'Minority Representation', arrange: questCompletedByTheWalk},
};

/** The stages whose bar is a status and whose pad is absorbed — what a frame that reads `browse` may never stand over. */
const BEAT_STAGES: ReadonlySet<string> = new Set(['rally', 'walk', 'landed', 'access', 'submitting']);

describe('THE PARLIAMENT THAT ACCEPTS THE PAD AND CANNOT BE ANSWERED — game 632 of CI run 46144276012, replayed in the bottle', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let bottle: ConsoleBottle | undefined;

  afterEach(async () => {
    await bottle?.dispose();
    bottle = undefined;
  });

  /** Every Parliament section in the document (the picture of a frame that left may stand beside nothing else — one instance). */
  const sections = (): Array<El> => [...pageDocument().querySelectorAll('.con-parl')];
  const sectionWords = (): string => {
    const all = sections();
    return all.length === 0 ? 'no section' : all.map((el) =>
      `stage ${el.getAttribute('data-stage')}${el.getAttribute('data-rally-beat') !== null ? ` (rally ${el.getAttribute('data-rally-beat')})` : ''}` +
      `${el.getAttribute('data-walk-beat') !== null ? ` (walk ${el.getAttribute('data-walk-beat')})` : ''}` +
      `${el.getAttribute('data-quest-beat') !== null ? ` (quest ${el.getAttribute('data-quest-beat')})` : ''}` +
      `${el.getAttribute('data-parl-leaving') !== null ? ' · LEAVING' : ''}${el.classList.contains('con-parl--embedded') ? ' · hosted' : ''}${el.classList.contains('con-parl--warm') ? ' · warm' : ''}`).join(' ‖ ');
  };

  const ROADS: ReadonlyArray<Road> = [
    {outcome: 'rally', door: 'plate'},
    {outcome: 'rally', door: 'wheel'},
    {outcome: 'rally', door: 'plate-late'},
    {outcome: 'walk', door: 'wheel'},
    {outcome: 'walk', door: 'plate'},
  ];

  for (const road of ROADS) {
    const {outcome, door} = road;
    // (The WALK's plate is its table's CONTROL in the bottle: jsdom lays nothing out, the walk's TR bonus cannot fly and
    //  stays owed until the hosted section's teardown flushes it — the plate waits for that hold and is offered once
    //  the section has left. Measured with frame identity switched off: this road green, the walk's wheel red.)
    const doorName = door === 'plate' ? (outcome === 'rally' ? 'A on the board\'s «Open the Parliament» as the hand leaves — the walk\'s own press' :
      'A on the board\'s «Open the Parliament» when the board offers it (the walk table\'s control)') :
      door === 'wheel' ? 'the quick wheel (RT, ▼) as the hand leaves' : 'A on «Open the Parliament» once the hosted section has left (the control)';
    const play = outcome === 'rally' ? 'a play whose outcome — a RALLY — the hand hosts' : 'a play whose outcome — a WALK of the Career — the hand hosts';
    it(`${play} completes the chairman's quest, and the Parliament is entered by ${doorName}: the gate is answered there — never an overview on «Performing…» with nothing in flight`, async () => {
      const spec = TABLES[outcome];
      const table = await bottleServer().bootFixture(spec.fixture);
      await spec.arrange(table);
      bottle = await bootBottle(table);
      const live = bottle;
      const server = bottleServer();
      await live.advance(4_000);

      // ── what stands, in the walk's own words: `<frames>|<question>|<bar>` + the section's stage ──
      const stands = (): string => {
        const truth = server.seatTruth(live.seatId);
        return `{${live.frames().join('>') || '-'}|${truth.waitingFor ?? 'nothing'}#${truth.promptId ?? ''}|${live.bar()}} · ${sectionWords()}`;
      };
      const played = live.clock.now();
      const trail: Array<string> = [];
      const press = async (key: BottleKey, why: string): Promise<string> => {
        const before = stands();
        const echo = await live.press(key);
        trail.push(`+${live.clock.now() - played}:${key} [${why}] ${before} → ${echo}`);
        return echo;
      };
      const told = (): string => `\n   the road:\n     ${trail.join('\n     ')}\n   stands: ${stands()}`;

      // ── THE ROAD IN: RT, A — the hand; the cursor onto the card; A — its composer; A — the play ──
      await live.press('Period');
      await live.advance(250);
      await live.press('Enter');
      await live.advance(800);
      expect(live.frames(), 'the hand is open').to.deep.equal(['hand:browse']);
      const cursor = (): string | undefined => [...pageDocument().querySelectorAll('.con-hand__slot')]
        .find((el) => el.classList.contains('con-hand__slot--selected'))?.getAttribute('data-zoom-slot') ?? undefined;
      for (let i = 0; i < 6 && cursor() !== spec.card; i++) {
        await live.press('ArrowRight');
        await live.advance(300);
      }
      expect(cursor(), 'the cursor stands on the card').to.equal(spec.card);
      // (The album takes A once it has LANDED from the dock — its own word, the transit class; a card that is the
      //  cursor's first stop is reached before that.)
      const landed = await live.until(() => {
        const hand = pageDocument().querySelector('.con-hand');
        return hand !== null && !hand.classList.contains('con-hand--transit');
      }, 8_000, 100);
      expect(landed, 'the album has landed').to.equal(true);
      await live.advance(300);
      const albumBar = live.bar();
      await live.press('Enter');
      await live.advance(900);
      const composed = await live.until(() => live.frames().join('>') === 'hand:configure' && /Play card/.test(live.bar()), 6_000, 100);
      expect(composed, `the play's composer stands — frames ${live.frames().join('>') || '-'} · bar «${live.bar()}» (the album's bar was «${albumBar}»)`).to.equal(true);
      const before = server.seatTruth(live.seatId).promptId;

      trail.length = 0;
      await press('Enter', 'A — the play');
      const gate = server.seatTruth(live.seatId);
      expect(gate.waitingFor, 'the play completed the quest: the server asks the gate with the play\'s own answer').to.equal('option');
      expect(gate.promptId, 'a new question').to.not.equal(before);
      if (outcome === 'rally') {
        // ── THE WALK, press for press, on the walk's own clock (ms after the play's A: 376 · 1522 · 1795 · 2876) ──
        await live.advance(376);
        expect(live.frames(), 'the play executes').to.deep.equal(['hand:executing']);
        await press('ArrowLeft', 'the walk\'s ← while the play executes');
        await live.advance(1_146);
        expect(live.frames(), 'the outcome is told by a Parliament the hand hosts').to.deep.equal(['hand:committed', 'parliament:executing']);
        await press('ArrowLeft', 'the walk\'s ← under the rally');
        await live.advance(273);
        await press('ArrowDown', 'the walk\'s ↓');
        await live.advance(1_081);
        await press('ArrowRight', 'the walk\'s →');
        expect(live.frames(), 'the rally still plays').to.deep.equal(['hand:committed', 'parliament:executing']);
      } else {
        // ── the Career's walk has no field clock: it is waited for by its own frames ──
        const hosted = await live.until(() => live.frames().join('>') === 'hand:committed>parliament:executing', 8_000, 50);
        expect(hosted, `the outcome is told by a Parliament the hand hosts${told()}`).to.equal(true);
        trail.push(`+${live.clock.now() - played}: the walk plays — ${stands()}`);
      }
      expect(server.seatTruth(live.seatId).promptId, 'no press of the road answered the gate').to.equal(gate.promptId);

      // ── THE DOOR, taken the moment the screen offers it ──
      let atDoor = '';
      if (door === 'plate' || door === 'plate-late') {
        // (The pilot's «way back» rule, and any player's thumb: the board's card reads «A Open the Parliament».)
        const offered = await live.until(() => live.frames().length === 0 && /Open the Parliament/.test(live.bar()), 40_000, 10);
        expect(offered, `the hand left and the board offers the gate's door${told()}`).to.equal(true);
        if (door === 'plate-late') {
          // THE CONTROL: a thumb one second slower — the section the hand hosted has finished its leave.
          await live.advance(1_000);
          expect(pageDocument().querySelector('.con-parl'), `the hosted section is gone${told()}`).to.equal(null);
          expect(live.bar(), 'the door still stands').to.match(/Open the Parliament/);
        }
        atDoor = sectionWords();
        expect(await press('Enter', 'A on «Open the Parliament»'), 'the press is taken').to.equal('consumed');
      } else {
        const left = await live.until(() => live.frames().length === 0, 40_000, 10);
        expect(left, `the hand left${told()}`).to.equal(true);
        atDoor = sectionWords();
        expect(await press('Period', 'RT — the quick wheel'), 'the wheel opens').to.equal('consumed');
        expect(await press('ArrowDown', '▼ — «Parliament»'), 'the wheel\'s pick is taken').to.equal('consumed');
      }
      if (door !== 'plate-late' && !(outcome === 'walk' && door === 'plate')) {
        // THE REPLAY STAYS ON THE CLASS: the door was taken INSIDE the leave of the section that told the outcome —
        // the instance still mounted, the stage its frame left on it still standing. (A road that stops landing there
        // is a road this replay no longer walks; the walk's PLATE is offered when its feed allows — it is walked
        // wherever it lands, and says where it landed.)
        expect(atDoor, `the door is taken inside the hosted section's leave${told()}`).to.match(new RegExp(`stage ${outcome} .*LEAVING`));
      }
      trail.push(`+${live.clock.now() - played}: the door was taken with — ${atDoor}`);

      // ── THE CLASS'S SIGNATURE NEVER STANDS: a frame that says `browse` over a stage that says «beat» ──
      // (The picture of the frame that left is not a participant: it is `LEAVING`, and it is gone in its own time.)
      const lies: Array<string> = [];
      let sawChairmanship = false;
      const look = (): void => {
        const frames = live.frames();
        const top = frames[frames.length - 1];
        for (const el of sections()) {
          if (el.getAttribute('data-parl-leaving') !== null) {
            continue;
          }
          const stage = el.getAttribute('data-stage') ?? '';
          if (top === 'parliament:browse' && BEAT_STAGES.has(stage) && lies.length < 4) {
            lies.push(`+${live.clock.now() - played}: ${top} over stage ${stage} — bar «${live.bar()}»`);
          }
          sawChairmanship ||= el.getAttribute('data-quest-beat') !== null || stage === 'quest';
        }
      };
      await live.until(() => {
        look();
        return false;
      }, 600, 20);
      trail.push(`+${live.clock.now() - played}: 0.6 s after the door — ${stands()}`);
      expect(live.frames().map((frame) => frame.split(':')[0]), `the Parliament stands${told()}`).to.deep.equal(['parliament']);

      // ── THE PROPERTY: the gate is answered where the player was brought, by the page ──
      // (The chairmanship opens on the gate, sends its confirm under the reading beat and plays the office and the
      //  Agenda step: two seconds from the press when the door is taken a moment later. Thirty are given.)
      const answered = await live.until(() => {
        look();
        return server.seatTruth(live.seatId).promptId !== gate.promptId;
      }, 30_000, 50);
      trail.push(`+${live.clock.now() - played}: ${answered ? 'the gate is answered' : '30 s after the door'} — ${stands()}`);
      if (!answered) {
        // THE CLASS STANDS — what the player then finds, for the record of the red (game 632: B ×120, 2 854 presses):
        // B three times, A once, and the arbiter's every grace given over them (10 s unserved · 5 s after three presses).
        for (const key of ['Escape', 'Escape', 'Escape', 'Enter'] as const) {
          await press(key, key === 'Escape' ? 'B — to leave' : 'A — to press on');
          await live.advance(600);
        }
        await live.advance(15_000);
        trail.push(`+${live.clock.now() - played}: B ×3, A, and 15 s more — ${stands()}`);
      }
      const seen = live.liveness();
      const offeredNow = live.offered().map((o) => `${o.key} «${o.label}»`);
      const nets = (): Array<string> => live.lines().filter((line) => /\[(liveness|wait-graph|workspace-stall|workspace-conclusion|console-foreground-watchdog|screen-shadow|flow|invariant)\]/.test(line));
      expect(answered,
        `THE SERVER STILL ASKS THE GATE (${gate.waitingFor}#${gate.promptId}) ${Math.round((live.clock.now() - played) / 1000)} s after the play — the player walked into the Parliament to answer it and ` +
        `the screen offers ${offeredNow.length === 0 ? 'NO ENABLED VERB' : offeredNow.join(' · ')}; nothing is on the wire (${live.wire.inFlight()}), ` +
        `holds [${live.ready().holds.join(', ')}]; the arbiter's last look: accepting ${seen.beat?.accepting ?? '?'} · in flight [${(seen.beat?.inFlight ?? []).join(', ')}] · ` +
        `quiet ${seen.beat?.quietS ?? '?'} s; the bottle's judgement: ${seen.why.length === 0 ? 'nothing to say' : seen.why.join(' | ')}; ` +
        `defects filed: [${seen.defects.map((d) => d.cls).join(', ')}]; lines of the nets: ${nets().length}${told()}`,
      ).to.equal(true);
      expect(lies, `a frame that reads «browse» never stands over a stage that reads «beat»${told()}`).to.deep.equal([]);
      expect(sawChairmanship, `the gate was answered BY THE PAGE: the chairmanship played on the section the player was brought to${told()}`).to.equal(true);

      // …the chairmanship plays to its end and the bar ends on a verb.
      const closed = await live.until(() => live.offered().some((o) => o.key === 'Enter'), 30_000, 250);
      expect(closed, `the flow ends on a verb the player can press${told()}`).to.equal(true);
      // Past the arbiter's grace: whatever would have judged the screen has.
      await live.advance(15_000);
      expect(live.liveness().why, `the player can act, and nothing was filed${told()}`).to.deep.equal([]);
      // …and neither half of the class's own word was ever said: no status left without its beat, no stall named.
      expect(live.lines().filter((line) => /\[invariant\] status-without-beat|\[liveness\] stall/.test(line)),
        `no status was ever left without its beat${told()}`).to.deep.equal([]);
    });
  }

  /*
   * THE SELF-ANNOUNCING HALF — the class's state, PUT THERE BY HAND (the roads above no longer lead to it): a section
   * whose stage reads a status under a frame that reads `browse`, the server asking this seat, nothing in flight. It is
   * what stood for four generations of game 632 without a line. Now: the arbiter's grace, then the statement itself
   * («[invariant] status-without-beat:parliament», once), the arbiter's own line with the holder's word, and its
   * ladder — which brings the screen back to a place where the question can be answered. Never a rebuild of the page.
   */
  it('a status with NO BEAT behind it is named at the arbiter\'s grace — once — and the ladder brings the screen back (the class\'s state, put there by hand)', async () => {
    const table = await bottleServer().bootFixture('nationalist-movement');
    await questCompletedByTheRally(table);
    bottle = await bootBottle(table);
    const live = bottle;
    const server = bottleServer();
    await live.advance(4_000);
    expect(server.seatTruth(live.seatId).waitingFor, 'the server asks this seat (the free turn\'s menu)').to.not.equal(undefined);

    // The Parliament from the wheel: an overview at rest, the pad and the bar the player's.
    await live.press('Period');
    await live.advance(250);
    await live.press('ArrowDown');
    await live.advance(1_500);
    expect(live.frames()).to.deep.equal(['parliament:browse']);
    expect(live.offered().length, `the overview offers verbs — «${live.bar()}»`).to.be.greaterThan(0);
    const at = live.clock.now();

    // THE FORBIDDEN STATE: the stage a finished rally leaves, under THIS frame (stamped its own — nothing unmounts it).
    live.pageModules.consoleParliamentFlow.parliamentFlow.stage = 'rally';
    await live.advance(50);
    expect(live.bar(), 'the bar is the status of a beat nobody plays').to.match(/Performing/);
    expect(live.offered(), 'no enabled verb').to.deep.equal([]);
    expect(await live.press('Escape'), 'B is taken — and answered with nothing').to.equal('consumed');
    expect(live.frames(), 'the frame still says browse').to.deep.equal(['parliament:browse']);

    const lines = (tag: string): Array<string> => live.lines().filter((line) => line.includes(tag));
    // INSIDE THE GRACE nothing is said and the heartbeat still accepts: a status between two beats is a pause.
    await live.advance(8_000);
    expect(lines('[invariant] status-without-beat'), 'not before the arbiter\'s own grace').to.deep.equal([]);
    expect(lines('[liveness] stall')).to.deep.equal([]);

    // PAST IT: the statement, once; the arbiter's line with what stood; the ladder.
    const named = await live.until(() => lines('[liveness] stall').length > 0, 8_000, 250);
    expect(named, `the arbiter named the stall — lines: ${live.lines().slice(-6).join(' ‖ ')}`).to.equal(true);
    const said = lines('[invariant] status-without-beat');
    expect(said.length, `said once: ${said.join(' ‖ ')}`).to.equal(1);
    expect(said[0]).to.match(/status-without-beat:parliament — the server asks .* nothing is in flight, and the bar offers no enabled verb \(confirm\(off\)\) — top: parliament:browse/);
    const stall = lines('[liveness] stall')[0];
    expect(stall, 'unserved — the player cannot act').to.match(/\[liveness\] stall \(unserved\)/);
    expect(stall, 'the holder is the bar\'s own word').to.match(/holder: status;/);
    expect(live.clock.now() - at, 'at the arbiter\'s grace — ten seconds, not thirty-five minutes').to.be.lessThan(14_000);

    // …AND THE SCREEN COMES BACK: the ladder acts, and the player is offered a verb again — with no page rebuilt.
    const back = await live.until(() => live.offered().length > 0, 40_000, 250);
    expect(back, `a verb is offered again — frames ${live.frames().join('>') || '-'} · bar «${live.bar()}» · lines: ${live.lines().slice(-6).join(' ‖ ')}`).to.equal(true);
    expect(live.rebuildsAsked(), 'the ladder cured it — the last line was not needed').to.equal(0);
    await live.advance(3_000);
    expect(lines('[invariant] status-without-beat').length, 'one spell, one line').to.equal(1);
    expect(lines('[liveness] recovered').length, 'the stall\'s end is evidence too').to.be.greaterThan(0);
  });
});
