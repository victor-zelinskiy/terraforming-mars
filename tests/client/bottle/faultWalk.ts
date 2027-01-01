/*
 * ONE WALK OF THE CENSUS OF THE FAULTS (`faultCensus.bottle.ts` has the property): a question of the atlas in the bottle, the pilot's own
 * hands on it, and the answer's request broken once on the wire — or the player gone aside from it and back (`ASIDES`), with nothing broken.
 */
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle, START_FACES} from './consoleBottle';
import {bottleServer, nodeProcess} from './bottleNode';
import {monkeyRng} from './monkeyWalk';
import {autopilotGame, AutopilotResult} from './autopilot';
import {INJECTED, LATE_MS, WireFault} from './bottleNet';

/** A server gone silent is given up after a minute (`SUBMIT_NO_RESPONSE_MS`); nobody presses through it here. */
const SILENCE_MS = 61_000;

/**
 * WHAT IS THE BOTTLE'S OWN, OR THE FAULT'S: the board's glide has no layout to reach (the synthetic rects never move), a rect made of a hash may
 * lie past the viewport's edge — and a server that went silent, an answer that does not parse are said by the page because they happened.
 */
const EXPECTED: ReadonlyArray<{says: RegExp, of?: ReadonlyArray<WireFault>}> = [
  {says: /board-glide:at-target|board-geometry:stable|hold "board-fit"|off-screen by/},
  // (…and what waits for that board: a landing owed to it holds the scales' story, and the strip tells the scales with the story. The board never
  //  comes to rest on synthetic rects, so «12 / 11» of an ocean taken back stood for as long as the walk looked — #600, #601.)
  {says: /^truth\/strip\/(?:temperature|oxygen|oceans|venus): .*"tile-placement-remote/},
  {says: /transport\/server-silent|did not answer the submit for 60s/, of: ['silent', 'lost']},
  {says: /caught by the submit: SyntaxError/, of: ['malformed']},
];
const expected = (finding: string, fault: Way | undefined): boolean =>
  EXPECTED.some((row) => row.says.test(finding) && (row.of === undefined || (fault !== undefined && (row.of as ReadonlyArray<string>).includes(fault))));

/**
 * WHAT A PLAYER DOES BESIDE A QUESTION, before the answer: puts it aside and takes it back (at leisure, and in a flick), looks at the object, at
 * its source, into the journal, into the information; presses the answer twice — and `elsewhere`: the same seat answers it on another device,
 * `restart`: the server is restarted under it and comes back on its last save, with the page still open; `away`: this page was left open
 * and asleep, and the seat went on with the game on another device — it wakes `AWAY_MOVES` answers of the table later. `lid`: the machine
 * itself is put to sleep for hours, nothing happens at the table, and it wakes on the same question — and once more in the middle of the
 * scenes the answer began. `outage`: the network is gone for a while and comes back, in the same two places.
 * `fidget`: a player who presses whatever comes to hand, quicker than any scene, until the question is answered by accident or they sit still.
 * Each is made as the question's surface has opened, and once more over the answer half laid out (after the pilot's second press).
 */
export const ASIDES = ['fold', 'flick', 'look', 'glance', 'source', 'journal', 'info', 'twice', 'elsewhere', 'restart', 'away', 'lid', 'outage', 'fidget'] as const;
export type Aside = typeof ASIDES[number];
export type Way = WireFault | Aside;
const isAside = (way: Way | undefined): way is Aside => (ASIDES as ReadonlyArray<string>).includes(way ?? '');
/**
 * The way out, the pause (ms), the way back. `offers` — the bar has to offer the way out by this name: an Escape on a surface that does not fold,
 * and the A after it answers the question from where it stands, and the walk has walked nothing. With no name (the journal, the information:
 * open everywhere, on no bar) the bar has to CHANGE, or the way back is not pressed.
 */
const ASIDE_KEYS: Record<Exclude<Aside, 'elsewhere' | 'restart' | 'away' | 'lid' | 'outage' | 'fidget'>, {out: BottleKey, pause: number, back: BottleKey, offers?: RegExp}> = {
  fold: {out: 'Escape', pause: 1_600, back: 'Enter', offers: /Minimize/i},
  flick: {out: 'Escape', pause: 60, back: 'Enter', offers: /Minimize/i},
  look: {out: 'KeyX', pause: 1_400, back: 'Escape', offers: /./},
  glance: {out: 'KeyX', pause: 80, back: 'Escape', offers: /./},
  source: {out: 'KeyC', pause: 1_400, back: 'Escape', offers: /./},
  journal: {out: 'KeyR', pause: 1_400, back: 'Escape'},
  info: {out: 'KeyY', pause: 1_400, back: 'Escape'},
  twice: {out: 'Enter', pause: 40, back: 'Enter', offers: /./},
};

const LID_MS = 3 * 3_600_000;
/** The network is gone for so long: past the alert (eight seconds, `newsOutage.ts`) and the arbiter's whole ladder (fourteen). */
const OUTAGE_MS = 16_000;
/** What comes to hand (never the system's menu: its way out is another page), and how many of them. */
const FIDGET_KEYS: ReadonlyArray<BottleKey> = [
  'Enter', 'Enter', 'Escape', 'Escape', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'KeyX', 'KeyY', 'KeyC', 'KeyR', 'KeyQ', 'KeyE', 'Comma', 'Period',
];
const FIDGET_PRESSES = 45;
/** …the answers a table gives while the page sleeps: a couple of generations, by the way the seats play here. */
const AWAY_MOVES = 30;
/** …and how long a page that woke may take to stand where the server does (the scenes it owes the player play first). */
const CATCHES_UP_MS = 90_000;

export type FaultWalk = {n: number, kind: string, seed: number, step: number, fault: Way | undefined, end: string, taken: boolean, findings: Array<string>, presses: number, log: string,
  /** The pilot's own hands could not answer it, fault or no fault. */
  hands?: boolean};

type AtlasPlace = {kind: string, seed: number, step: number, seat: string};

/** The pilot answers `page`'s question, the answer's request breaks by `fault`, and the pilot answers again: what the page said meanwhile. */
async function walkOnce(n: number, page: AtlasPlace, fault: Way | undefined, stream = ''): Promise<FaultWalk> {
  const giveBackRandom = bottleServer().seedProcessRandom(monkeyRng(`faults:${page.seed}:${page.step}`)());
  const findings: Array<string> = [];
  const row: FaultWalk = {n, kind: page.kind, seed: page.seed, step: page.step, fault, end: 'harness', taken: false, findings, presses: 0, log: ''};
  let live: ConsoleBottle | undefined;
  try {
    if (fault === 'restart') {
      bottleServer().keepSaves();
    }
    const table = bottleServer().bootQuestion(page.seed, page.step);
    const seat = table.seats.findIndex((one) => one.id === page.seat);
    // (The start's faces stand on the screen, as in a browser: left to the layout's hash each was a coin, and Splice answering its own play waited for a face
    //  the coin had put past the edge — #568. A face that is not there at all is said as ever.)
    live = await bootBottle(table, {seat, query: 'coverage=1', layout: 'synthetic', onscreen: START_FACES});
    let bottle = live;
    const server = bottleServer();
    await bottle.advance(4_000);
    let asked = server.seatTruth(page.seat).promptId;
    if (fault !== undefined && !isAside(fault)) {
      bottle.wire.faultNext((method, url) => method === 'POST' && url.startsWith('/player/input'), fault);
    }
    let waited = false;
    let sleptInTheScene = false;
    /** The page was replaced under the pilot's hands: its walk is over, and what stands now is judged by itself. */
    let anotherPage = false;
    /** …with nobody to answer for `OUTAGE_MS`, and nothing pressed: whatever the page says of it by itself it takes back by itself. */
    const networkGone = async (): Promise<void> => {
      bottle.wire.storm = () => 'network';
      await bottle.advance(OUTAGE_MS);
      bottle.wire.storm = undefined;
      await bottle.advance(7_000);
    };
    /** The server went past the question, and the page stands where the server does. */
    const caughtUp = (): boolean => {
      const truth = server.seatTruth(page.seat);
      return truth.promptId !== asked && bottle.view()?.waitingFor?.promptId === truth.promptId;
    };
    /** The lid closed and opened hours later. A page that slept in the middle of a scene opens anew (`session/sessionSleep.ts`). */
    const sleepAndWake = async (): Promise<void> => {
      await bottle.sleep(LID_MS);
      await bottle.advance(2_000);
      if (bottle.navigationsAsked() > 0) {
        bottle = live = await bottle.reload();
        anotherPage = true;
      }
      await bottle.advance(6_000);
    };
    /** The player goes aside from the question, if it still stands. */
    let gone = 0;
    const fidgeted: Array<string> = [];
    const goAside = async (): Promise<void> => {
      if (!isAside(fault) || server.seatTruth(page.seat).promptId !== asked) {
        return;
      }
      if (fault === 'elsewhere') {
        gone++;
        await server.seatAnswersRandomly(page.seat, monkeyRng(`elsewhere:${page.seed}:${page.step}`)());
        await bottle.advance(6_000);
        return;
      }
      if (fault === 'restart') {
        gone++;
        server.restart(table.gameId);
        asked = server.seatTruth(page.seat).promptId;
        await bottle.advance(4_000);
        if (bottle.navigationsAsked() > 0) {
          // (The page opens anew on another run of the server: `transport/seatElsewhere.ts`.)
          bottle = live = await bottle.reload();
          await bottle.advance(6_000);
        }
        const truth = server.seatTruth(page.seat);
        const shown = bottle.view()?.waitingFor;
        if (shown?.promptId !== truth.promptId || shown?.type !== truth.waitingFor) {
          findings.push(`restart/not-followed: the server asks ${truth.waitingFor ?? 'nothing'}#${truth.promptId ?? '-'}, the page shows ${shown?.type ?? 'nothing'}#${shown?.promptId ?? '-'}`);
        }
        return;
      }
      if (fault === 'outage') {
        gone++;
        await networkGone();
        const shown = bottle.view()?.waitingFor?.promptId;
        if (server.seatTruth(page.seat).promptId === asked && shown !== asked) {
          findings.push(`outage/question-gone: the server asks #${asked}, the page the network came back to shows #${shown ?? '-'}`);
        }
        return;
      }
      if (fault === 'fidget') {
        const rng = monkeyRng(`fidget:${page.seed}:${page.step}:${gone++}`);
        for (let i = 0; i < FIDGET_PRESSES && server.seatTruth(page.seat).promptId === asked && bottle.navigationsAsked() === 0; i++) {
          const key = FIDGET_KEYS[Math.floor(rng() * FIDGET_KEYS.length)];
          await bottle.press(key);
          const pause = 40 + rng() * rng() * 1_400;
          fidgeted.push(`${key}+${Math.round(pause)}`);
          await bottle.advance(pause);
        }
        // (They sit still: whatever a net has to say of what they left, it says now.)
        await bottle.advance(12_000);
        if (bottle.navigationsAsked() > 0) {
          bottle = live = await bottle.reload();
          await bottle.advance(6_000);
        }
        return;
      }
      if (fault === 'lid') {
        gone++;
        await sleepAndWake();
        const shown = bottle.view()?.waitingFor?.promptId;
        if (server.seatTruth(page.seat).promptId === asked && shown !== asked) {
          findings.push(`lid/question-gone: the server asks #${asked}, the page that woke shows #${shown ?? '-'}`);
        }
        return;
      }
      if (fault === 'away') {
        gone++;
        const rng = monkeyRng(`away:${page.seed}:${page.step}`);
        for (let moves = 0, seats = true; moves < AWAY_MOVES && seats;) {
          seats = false;
          for (const {id} of table.seats) {
            if (server.seatTruth(id).waitingFor !== undefined && moves < AWAY_MOVES) {
              await server.seatAnswersRandomly(id, Math.floor(rng() * 2 ** 31));
              seats = true;
              moves++;
            }
          }
        }
        asked = server.seatTruth(page.seat).promptId;
        for (let ms = 0; ms < CATCHES_UP_MS && bottle.navigationsAsked() === 0 && bottle.view()?.waitingFor?.promptId !== server.seatTruth(page.seat).promptId; ms += 1_000) {
          await bottle.advance(1_000);
        }
        if (bottle.navigationsAsked() > 0) {
          // (The page opens anew when its seat went on elsewhere: `transport/seatElsewhere.ts`.)
          bottle = live = await bottle.reload();
          await bottle.advance(6_000);
        }
        const truth = server.seatTruth(page.seat);
        if (bottle.view()?.waitingFor?.promptId !== truth.promptId) {
          findings.push(`away/not-followed: the server asks ${truth.waitingFor ?? 'nothing'}#${truth.promptId ?? '-'} (${truth.phase}, generation ${truth.generation}), the page shows #${bottle.view()?.waitingFor?.promptId ?? '-'}`);
        }
        return;
      }
      const {out, pause, back, offers} = ASIDE_KEYS[fault];
      if (offers !== undefined && !bottle.offered().some((verb) => verb.key === out && offers.test(verb.label))) {
        return;
      }
      const before = bottle.bar();
      await bottle.press(out);
      await bottle.advance(pause);
      if (offers === undefined && bottle.bar() === before) {
        return;
      }
      gone++;
      await bottle.press(back);
      await bottle.advance(1_600);
    };
    if (isAside(fault)) {
      // (The plate of a decision is not its surface: opened first.)
      for (let i = 0; i < 3 && document.querySelector('.con-mandatory') !== null; i++) {
        await bottle.press('Enter');
        await bottle.advance(2_600);
      }
      await goAside();
    }
    anotherPage = false; // (…replaced before the pilot sat down: it plays on the new one)
    let presses = 0;
    const struck = (): boolean => isAside(fault) ? gone > 0 : fault === undefined || bottle.wire.faulted.length > 0;
    const played: AutopilotResult = await autopilotGame(bottle, table.seats, `faults:${page.seed}:${page.step}:${fault}${stream}`, {
      maxPresses: 240,
      // (One question, answered twice: twice a game's own patience, and a little.)
      questionBudget: 110,
      // (An aside nobody could make is no reason to play on: the question answered ends the walk, and it says «not reached».)
      done: () => anotherPage || ((struck() || isAside(fault)) && caughtUp()),
      afterPress: async () => {
        if (nodeProcess().env.TM_BOTTLE_FAULTS_LINES === '1') {
          const truth = server.seatTruth(page.seat);
          console.log(`        #${n} press ${presses + 1} · ${bottle.frames().join('>') || 'the board'} · «${bottle.bar().replace(/\s+/g, ' ').slice(0, 70)}» · holds ${bottle.ready().holds.join(' ') || 'none'} · asked ${truth.waitingFor ?? 'nothing'}#${truth.promptId ?? '-'} shown ${bottle.view()?.waitingFor?.type ?? 'nothing'}#${bottle.view()?.waitingFor?.promptId ?? '-'}`);
        }
        if (fault === 'outage' && !sleptInTheScene && server.seatTruth(page.seat).promptId !== asked) {
          sleptInTheScene = true;
          await networkGone();
          if (bottle.view()?.waitingFor?.promptId !== server.seatTruth(page.seat).promptId && !await bottle.until(caughtUp, CATCHES_UP_MS)) {
            findings.push(`outage/not-followed: the server asks #${server.seatTruth(page.seat).promptId ?? '-'}, the page shows #${bottle.view()?.waitingFor?.promptId ?? '-'}`);
          }
        }
        if (fault === 'lid' && !sleptInTheScene && server.seatTruth(page.seat).promptId !== asked) {
          sleptInTheScene = true;
          if (nodeProcess().env.TM_BOTTLE_FAULTS_LINES === '1') {
            console.log(`        #${n} THE LID over ${bottle.ready().holds.join(' ') || 'no hold'} · frames ${bottle.frames().join('>') || 'none'} · screen «${bottle.bar().slice(0, 80)}» · ${JSON.stringify(server.seatTruth(page.seat))}`);
          }
          await sleepAndWake();
        }
        if (++presses === 2 && fault !== 'elsewhere' && fault !== 'restart' && fault !== 'away' && fault !== 'fidget') {
          await goAside();
        }
        if (!waited && (fault === 'silent' || fault === 'lost' || fault === 'late') && bottle.wire.faulted.length > 0) {
          waited = true;
          await bottle.advance(fault === 'late' ? LATE_MS + 2_000 : SILENCE_MS);
        }
      },
    });
    if (anotherPage && !await bottle.until(() => bottle.view()?.waitingFor?.promptId === server.seatTruth(page.seat).promptId, 30_000, 500)) {
      findings.push(`${fault}/not-woken: the server asks #${server.seatTruth(page.seat).promptId ?? '-'}, the page that opened anew shows #${bottle.view()?.waitingFor?.promptId ?? '-'}`);
    }
    // (The pilot calls a page that left a walk cut short; here it was to leave, and the new one is judged below.)
    const leftToOpenAnew = (what: string): boolean => anotherPage && what.startsWith('bottle/page-left');
    if (nodeProcess().env.TM_BOTTLE_FAULTS_LINES === '1') {
      bottle.lines().forEach((line) => console.log(`        #${n} ${line.slice(0, 400)}`));
    }
    row.end = anotherPage && played.end === 'left' ? 'done' : played.end;
    row.taken = fault !== undefined && struck();
    row.presses = played.presses;
    row.log = `${fidgeted.length === 0 ? '' : `fidgeted ${fidgeted.join(' ')} · `}${played.log.join(' ')}`.slice(-3_000);
    await bottle.advance(9_000);
    // (…or the answer was the game's last: it is over, and its finale was walked.)
    if (row.taken && row.end !== 'done' && row.end !== 'finished') {
      findings.push(`walk/${played.end}: ${played.stuckWhy ?? `frames ${bottle.frames().join('>') || 'none'} · bar «${bottle.bar().replace(/\s+/g, ' ').slice(0, 140)}»`}`);
    }
    // (The door answers what the hands could not: before the fault it is the pilot's gap, after it the screen's.)
    played.doors.forEach((door) => findings.push(`${row.taken ? 'door' : 'unreached/door'}: ${door.slice(0, 240)}`));
    played.findings.filter((finding) => !leftToOpenAnew(finding.cls)).forEach((finding) => findings.push(`${finding.cls}: ${finding.text.slice(0, 200)}`));
    bottle.liveness().defects.filter((defect) => !defect.text.includes(INJECTED)).forEach((defect) => findings.push(`${defect.cls}: ${defect.text.slice(0, 900)}`));
    if (bottle.rebuildsAsked() > 0) {
      findings.push(`rebuilt ×${bottle.rebuildsAsked()}`);
    }
    bottle.truth().lies.forEach((lie) => findings.push(`truth/${lie.instrument}: ${lie.shown} / ${lie.applied} — ${lie.where.slice(0, 120)}${lie.by === undefined ? '' : ` · by ${lie.by}`}${lie.holds === undefined ? '' : ` · holds ${JSON.stringify(lie.holds)}`}${lie.story === undefined ? '' : ` · ${lie.story}`}`));
    Object.entries(bottle.coverage()?.shadows ?? {}).filter(([cls]) => !cls.startsWith('looked/'))
      .forEach(([cls, said]) => findings.push(`${cls}: ${said.first.slice(0, 200)}`));
    findings.splice(0, findings.length, ...findings.filter((finding) => !expected(finding, fault)));
  } catch (error) {
    findings.push(`harness: ${error instanceof Error ? `${error.message} ${(error.stack ?? '').split('\n').slice(1, 4).join(' ')}` : String(error)}`.slice(0, 600));
  } finally {
    await live?.dispose();
    await disposeLiveBottle();
    giveBackRandom();
    bottleServer().reset();
  }
  return row;
}

/**
 * …and a walk the DOOR had to answer is held against the same hands with no fault at all: what they cannot answer then is theirs to learn
 * (`hands/…` — two cards of four on one toggle), never the screen's. And one that the same hands answer on ANOTHER stream of presses was a
 * walk that lost its way (a hundred steps of a cursor over a hand that answers every one), not a screen that would not be answered.
 */
export async function faultWalk(n: number, page: AtlasPlace, fault: Way): Promise<FaultWalk> {
  const row = await walkOnce(n, page, fault);
  if (row.findings.some((finding) => finding.startsWith('door:'))) {
    const doors = (walk: FaultWalk): boolean => walk.findings.some((finding) => /^(?:unreached\/)?door:/.test(finding));
    if (!doors(await walkOnce(n, page, fault, ':again')) || doors(await walkOnce(n, page, undefined))) {
      row.hands = true;
      row.findings.splice(0, row.findings.length, ...row.findings.filter((finding) => !finding.startsWith('door:')));
    }
  }
  return row;
}
