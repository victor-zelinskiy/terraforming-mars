/*
 * ONE WALK OF THE CENSUS OF THE FAULTS (`faultCensus.bottle.ts` has the property): a question of the atlas in the bottle, the pilot's own
 * hands on it, and the answer's request broken once on the wire.
 */
import {bootBottle, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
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
  {says: /transport\/server-silent|did not answer the submit for 60s/, of: ['silent', 'lost']},
  {says: /caught by the submit: SyntaxError/, of: ['malformed']},
];
const expected = (finding: string, fault: WireFault | undefined): boolean =>
  EXPECTED.some((row) => row.says.test(finding) && (row.of === undefined || (fault !== undefined && row.of.includes(fault))));

export type FaultWalk = {n: number, kind: string, seed: number, step: number, fault: WireFault | undefined, end: string, taken: boolean, findings: Array<string>, presses: number, log: string,
  /** The pilot's own hands could not answer it, fault or no fault. */
  hands?: boolean};

type AtlasPlace = {kind: string, seed: number, step: number, seat: string};

/** The pilot answers `page`'s question, the answer's request breaks by `fault`, and the pilot answers again: what the page said meanwhile. */
async function walkOnce(n: number, page: AtlasPlace, fault: WireFault | undefined): Promise<FaultWalk> {
  const giveBackRandom = bottleServer().seedProcessRandom(monkeyRng(`faults:${page.seed}:${page.step}`)());
  const findings: Array<string> = [];
  const row: FaultWalk = {n, kind: page.kind, seed: page.seed, step: page.step, fault, end: 'harness', taken: false, findings, presses: 0, log: ''};
  let live: ConsoleBottle | undefined;
  try {
    const table = bottleServer().bootQuestion(page.seed, page.step);
    const seat = table.seats.findIndex((one) => one.id === page.seat);
    live = await bootBottle(table, {seat, query: 'coverage=1', layout: 'synthetic'});
    const bottle = live;
    const server = bottleServer();
    await bottle.advance(4_000);
    const asked = server.seatTruth(page.seat).promptId;
    if (fault !== undefined) {
      bottle.wire.faultNext((method, url) => method === 'POST' && url.startsWith('/player/input'), fault);
    }
    let waited = false;
    /** The server went past the question, and the page stands where the server does. */
    const caughtUp = (): boolean => {
      const truth = server.seatTruth(page.seat);
      return truth.promptId !== asked && bottle.view()?.waitingFor?.promptId === truth.promptId;
    };
    const played: AutopilotResult = await autopilotGame(bottle, table.seats, `faults:${page.seed}:${page.step}:${fault}`, {
      maxPresses: 240,
      // (One question, answered twice: twice a game's own patience, and a little.)
      questionBudget: 110,
      done: () => (fault === undefined || bottle.wire.faulted.length > 0) && caughtUp(),
      afterPress: async () => {
        if (!waited && (fault === 'silent' || fault === 'lost' || fault === 'late') && bottle.wire.faulted.length > 0) {
          waited = true;
          await bottle.advance(fault === 'late' ? LATE_MS + 2_000 : SILENCE_MS);
        }
      },
    });
    row.end = played.end;
    row.taken = bottle.wire.faulted.length > 0;
    row.presses = played.presses;
    row.log = played.log.join(' ').slice(-1_500);
    await bottle.advance(9_000);
    // (…or the answer was the game's last: it is over, and its finale was walked.)
    if (row.taken && played.end !== 'done' && played.end !== 'finished') {
      findings.push(`walk/${played.end}: ${played.stuckWhy ?? `frames ${bottle.frames().join('>') || 'none'} · bar «${bottle.bar().replace(/\s+/g, ' ').slice(0, 140)}»`}`);
    }
    // (The door answers what the hands could not: before the fault it is the pilot's gap, after it the screen's.)
    played.doors.forEach((door) => findings.push(`${row.taken ? 'door' : 'unreached/door'}: ${door.slice(0, 240)}`));
    played.findings.forEach((finding) => findings.push(`${finding.cls}: ${finding.text.slice(0, 200)}`));
    bottle.liveness().defects.filter((defect) => !defect.text.includes(INJECTED)).forEach((defect) => findings.push(`${defect.cls}: ${defect.text.slice(0, 900)}`));
    if (bottle.rebuildsAsked() > 0) {
      findings.push(`rebuilt ×${bottle.rebuildsAsked()}`);
    }
    bottle.truth().lies.forEach((lie) => findings.push(`truth/${lie.instrument}: ${lie.shown} / ${lie.applied} — ${lie.where.slice(0, 120)}`));
    Object.entries(bottle.coverage()?.shadows ?? {}).filter(([cls]) => !cls.startsWith('looked/') && !cls.startsWith('workspace/subject-moved'))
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
 * (`hands/…` — two cards of four on one toggle), never the screen's.
 */
export async function faultWalk(n: number, page: AtlasPlace, fault: WireFault): Promise<FaultWalk> {
  const row = await walkOnce(n, page, fault);
  if (row.findings.some((finding) => finding.startsWith('door:'))) {
    const control = await walkOnce(n, page, undefined);
    if (control.findings.some((finding) => /^(?:unreached\/)?door:/.test(finding))) {
      row.hands = true;
      row.findings.splice(0, row.findings.length, ...row.findings.filter((finding) => !finding.startsWith('door:')));
    }
  }
  return row;
}
