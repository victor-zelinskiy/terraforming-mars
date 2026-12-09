import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A CLONE LANDS WHERE ITS CARD WILL REST — the static guard (`src/client/console/cardFlight/cloneFlights.ts`).
 *
 * A clone flight's destination is often measured while its surface is still ARRIVING. The draft's inspect row was read
 * one frame after its stage mounted — the stage 44 px low and at 0.992 of its size — and a raw
 * `getBoundingClientRect()` aimed every clone at a place its card was only passing through: the clone stood 48 px
 * under its card at 4K, and the hand-over stepped it there in one frame (the Steam Machine's frames, 2026-12-05). The
 * law is an old one (`.claude/rules/animations.md` § Landing rects are RESTING rects) and so is its tool
 * (`landingRect.restingRectOf`); the clone flights' four clients simply did not use it.
 *
 * What a browser shows is pinned by the draft's own e2e contract (`console-draft-workspace.spec.ts` — the box the
 * clone last stood in against the box of the card that takes its place). This guard is the cheap net for EVERY client:
 * a destination handed to `flyCardClones` is built by the shared resting measure, never from a raw rect of a place.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const read = (...parts: Array<string>): string => fs.readFileSync(path.join(ROOT, 'src', 'client', ...parts), 'utf8').replace(/\r\n/g, '\n');

/** Every module that flies clones. A new client is found by the scan below and must be listed here. */
const CLIENTS: ReadonlyArray<ReadonlyArray<string>> = [
  ['components', 'console', 'draft', 'ConsoleDraftWorkspace.vue'],
  ['components', 'console', 'campaign', 'ConsoleCampaignMap.vue'],
  ['components', 'console', 'campaign', 'ConsoleCarryoverPicker.vue'],
  ['components', 'console', 'ConsoleStartScene.vue'],
];

/** The function a `flyCardClones({` call stands in: from the last top-level `function ` before it to the call. */
const leadIn = (source: string, callAt: number): string => source.slice(source.lastIndexOf('\nfunction ', callAt), callAt);
const RESTING = /\b(?:landingRectOf|measureCardLandingRects|whenLandingMeasurable)\(/;
/** A destination built from a raw rect: `to.set(…)` or `to = …` fed by `getBoundingClientRect()` on the same statement. */
const RAW_DESTINATION = /\bto(?:\.set\([^;]*|\s*=[^;]*)getBoundingClientRect\(\)|const dest = [^;]*getBoundingClientRect\(\)/;

describe('a clone lands where its card will rest', () => {
  const flights = read('console', 'cardFlight', 'cloneFlights.ts');

  it('the shared measure reads a destination through `restingRectOf`', () => {
    const at = flights.indexOf('export function landingRectOf(');
    expect(at, 'landingRectOf').to.be.greaterThan(-1);
    expect(flights.slice(at, flights.indexOf('\n}\n', at))).to.contain('restingRectOf(el)');
    expect(flights).to.contain('export function measureCardLandingRects(');
    // …and a SOURCE stays raw: it is where the card is now.
    const raw = flights.indexOf('export function measureCardRects(');
    expect(flights.slice(raw, flights.indexOf('\n}\n', raw))).to.contain('getBoundingClientRect()');
  });

  it('the list of clients is whole: every module that calls `flyCardClones(` is one of them', () => {
    const walk = (dir: string): Array<string> => fs.readdirSync(dir, {withFileTypes: true}).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? walk(full) : /\.(?:vue|ts)$/.test(entry.name) ? [full] : [];
    });
    const found = walk(path.join(ROOT, 'src', 'client'))
      .filter((file) => /\bflyCardClones\(\{/.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(path.join(ROOT, 'src', 'client'), file).replace(/\\/g, '/'))
      .sort();
    expect(found).to.deep.equal(CLIENTS.map((parts) => parts.join('/')).sort());
  });

  for (const parts of CLIENTS) {
    it(`${parts[parts.length - 1]}: every flight's destination is a resting rect`, () => {
      const source = read(...parts);
      const calls = [...source.matchAll(/\bflyCardClones\(\{/g)].map((m) => m.index ?? -1);
      expect(calls.length, 'the client still flies clones').to.be.greaterThan(0);
      for (const at of calls) {
        const lead = leadIn(source, at);
        // The draft's wrapper takes its rects as arguments: its callers are the functions that measure.
        const measuredHere = RESTING.test(lead) || /\bfunction flyClones\(/.test(lead);
        expect(measuredHere, `the destination before the call at ${at} is measured at rest`).to.eq(true);
        expect(RAW_DESTINATION.test(lead), `no destination of the call at ${at} is a raw rect`).to.eq(false);
      }
    });
  }

  it('the draft\'s two flights (onto the row, back to the shelf) measure where the cards will rest', () => {
    const draft = read('components', 'console', 'draft', 'ConsoleDraftWorkspace.vue');
    const bodyOf = (name: string): string => {
      const at = draft.indexOf(`\nfunction ${name}(`);
      return draft.slice(at, draft.indexOf('\n}\n', at));
    };
    // ONTO THE ROW: its stage has just mounted and still stands in its entrance's start pose — the measure is ASKED
    // WHEN IT CAN BE ANSWERED, by a wait of the surface's own flow (a raw or an early measure aims at the start pose).
    expect(bodyOf('enterInspect'), 'enterInspect waits for a measurable row').to.match(
      /whenLandingMeasurable\(flow, names, \(n\) => inspectCardEl\(n\), \(to\) => \{/);
    // BACK TO THE SHELF: the shelf stands — measured at rest, at once.
    expect(bodyOf('leaveInspect'), 'leaveInspect measures its destination at rest').to.match(/const to = measureCardLandingRects\(/);
    for (const name of ['enterInspect', 'leaveInspect']) {
      expect(bodyOf(name), `${name} keeps its SOURCE raw`).to.match(/const from = measureRects\(/);
    }
  });

  it('THE ANSWER IS THIS FLIGHT\'S OR NOBODY\'S: the row\'s flight is numbered, and an answer for a flight already ended starts nothing', () => {
    // The landing's answer has a ceiling on the wall (2 s); the flight's bound is on the motion scale (1.3 s at ×0.5).
    // An answer that outlived its flight flew clones over real cards with the pad live — and took the layer of a
    // second flight away at its own end.
    const draft = read('components', 'console', 'draft', 'ConsoleDraftWorkspace.vue');
    const bodyOf = (name: string): string => {
      const at = draft.indexOf(`\nfunction ${name}(`);
      return draft.slice(at, draft.indexOf('\n}\n', at));
    };
    const enter = bodyOf('enterInspect');
    expect(enter, 'the flight is begun under a number').to.match(/const flight = beginInspectFlight\(\(\) => \{\s*shelfDeparted\.value = \[\.\.\.names\];\s*\}\);/);
    const answer = enter.slice(enter.indexOf('whenLandingMeasurable('));
    expect(answer, 'the answer\'s FIRST statement asks whose it is').to.match(
      /^whenLandingMeasurable\(flow, names, \(n\) => inspectCardEl\(n\), \(to\) => \{\s*(?:\/\/[^\n]*\s*)*if \(flight !== inspectFlight\) \{\s*return;\s*\}/);
    expect(bodyOf('beginInspectFlight'), 'a new flight takes a new number, and its bound lets the shelf go before it ends').to.match(
      /const flight = \+\+inspectFlightsBegun;\s*inspectFlight = flight;[\s\S]*stranded\(\);\s*finishInspectFlight\(\);[\s\S]*return flight;/);
    expect(bodyOf('finishInspectFlight'), 'an ended flight is nobody\'s').to.match(/inspectFlight = 0;/);
    // THE ROOT: the flight's bound is a «never happened» ceiling — never scaled DOWN — and it outlasts the landing's
    // own wait at every motion setting (scaled, it was 1.3 s at ×0.5 against the landing's 2 s).
    expect(bodyOf('beginInspectFlight'), 'the bound is a ceiling').to.match(
      /cancelInspectFlight = flow\.after\(motionCeilingMs\(INSPECT_FLIGHT_MAX_MS\), 'the inspect flight\\'s bound', \(\) => \{/);
    const flightMax = Number(/const INSPECT_FLIGHT_MAX_MS = (\d+);/.exec(draft)?.[1]);
    const landingMax = Number(/export const LANDING_ENTRANCE_CEILING_MS = (\d+);/.exec(flights)?.[1]);
    expect(flightMax, 'the flight\'s ceiling is read').to.be.greaterThan(0);
    expect(flightMax, `the flight (${flightMax} ms) outlasts its landing's wait (${landingMax} ms)`).to.be.greaterThan(landingMax);
    // …and EVERY wait inside it (#381): the measure, the travel of a full rack (four cards, the engine's 460 ms and
    // its 96 ms stagger) and the hand-over's wait for its place to stand — an inner ceiling speaks before the flight's.
    const standMax = Number(/export const PLACE_STANDS_CEILING_MS = (\d+);/.exec(flights)?.[1]);
    expect(standMax, 'the hand-over\'s ceiling is read').to.be.greaterThan(0);
    const travel = 460 + 3 * 96;
    expect(flightMax, `the flight (${flightMax} ms) outlasts measure + travel + hand-over (${landingMax} + ${travel} + ${standMax} ms)`)
      .to.be.greaterThan(landingMax + travel + standMax);
    expect(flights, 'the travel the sum assumes').to.match(/consoleMotionMs\(opts\.travelMs \?\? 460\)[\s\S]*consoleMotionMs\(opts\.staggerMs \?\? 96\)/);
    expect('cancelInspectFlight = flow.after(consoleMotionMs(2600), \'the inspect flight\\\'s bound\', () => finishInspectFlight());', 'CONTROL — the bound as it stood')
      .to.not.match(/flow\.after\(motionCeilingMs\(INSPECT_FLIGHT_MAX_MS\)/);
    // CONTROL — the answer as it stood (no question asked) is told apart.
    expect('whenLandingMeasurable(flow, names, (n) => inspectCardEl(n), (to) => {\n        if (to === undefined) {').to.not.match(
      /^whenLandingMeasurable\(flow, names, \(n\) => inspectCardEl\(n\), \(to\) => \{\s*(?:\/\/[^\n]*\s*)*if \(flight !== inspectFlight\) \{/);
  });

  it('the shared tool waits ON THE KERNEL only while a place awaits its entrance, under a ceiling, and then measures at rest', () => {
    const at = flights.indexOf('export function whenLandingMeasurable(');
    expect(at, 'whenLandingMeasurable').to.be.greaterThan(-1);
    const body = flights.slice(at, flights.indexOf('\n}\n', at));
    expect(body).to.match(/owner\.wait\(polled\('[^']+', \(\) => !names\.some\(\(n\) => entrancePending\(elOf\(n\)\)\), LANDING_ENTRANCE_POLL_MS\), \{/);
    expect(body).to.contain('bound: {ms: LANDING_ENTRANCE_CEILING_MS}');
    expect(body).to.contain('then(measureCardLandingRects(names, elOf));');
    // The wait settles on every way it ends but one: met, bound, refused (`cycle`) — measured as the place stands;
    // CANCELLED alone is silent (the owner is the surface's own scope: its end is the component going).
    expect(body).to.match(/if \(result\.status !== 'cancelled'\) \{/);
    // No clock of its own.
    expect(body).to.not.match(/setTimeout|requestAnimationFrame|new Promise/);
  });

  it('A CLONE HANDS OVER TO A PLACE THAT STANDS: the draft names the place of both its flights, and the engine waits for it (#381)', () => {
    // The flight runs on GSAP's clock, the row's stage enters on the compositor's: on CI's 4K frames the inspect card
    // was revealed 8.1 px low under its clone, its stage still in the last sixth of its entrance. The behaviour is
    // pinned by `tests/client/console/cloneHandOverStands.spec.ts`; this is the wiring.
    const draft = read('components', 'console', 'draft', 'ConsoleDraftWorkspace.vue');
    const bodyOf = (name: string): string => {
      const at = draft.indexOf(`\nfunction ${name}(`);
      return draft.slice(at, draft.indexOf('\n}\n', at));
    };
    expect(bodyOf('flyClones'), 'the wrapper hands the engine the place and the surface\'s own scope').to.match(/place: \{owner: flow, elOf: placeEl\},/);
    expect(bodyOf('enterInspect'), 'onto the row: the row\'s card is the place').to.match(/flyClones\(names, from, to, \(n\) => inspectCardEl\(n\), \{/);
    expect(bodyOf('leaveInspect'), 'back to the shelf: the shelf\'s card is the place').to.match(/flyClones\(names, from, to, \(n\) => shelfCardEl\(n\), \{/);
    const engine = flights.slice(flights.indexOf('export function flyCardClones('));
    expect(engine, 'a named place: every touchdown asks whether it stands').to.match(/whenPlaceStands\(handOvers, opts\.place\?\.elOf\(name\), handOver\);/);
    expect(engine, 'the flight owns its waits, and its dispose takes them back').to.match(/dispose: \(\) => \{\s*handOvers\?\.end\(/);
    const tool = flights.slice(flights.indexOf('export function whenPlaceStands('), flights.indexOf('export type CloneFlightOptions'));
    expect(tool, 'the motions the place is still in, waited out on the kernel under a ceiling').to.match(/liveMotionsOf\(el\)[\s\S]*owner\.wait\(motion\([\s\S]*bound: \{ms: motionCeilingMs\(PLACE_STANDS_CEILING_MS\)\}/);
    expect(tool, 'no clock of its own').to.not.match(/setTimeout|requestAnimationFrame|new Promise/);
  });

  it('CONTROL — the measures as they stood are told apart', () => {
    expect(RAW_DESTINATION.test('    const r = album.faceEl(name)?.getBoundingClientRect();\n    to.set(name, r);'), 'two statements: not caught by the one-statement form').to.eq(false);
    expect(RAW_DESTINATION.test('  const dest = card?.getBoundingClientRect();')).to.eq(true);
    expect(RESTING.test('      const to = measureRects(names, (n) => inspectCardEl(n));')).to.eq(false);
    expect(RESTING.test('    const r = landingRectOf(album.faceEl(name));')).to.eq(true);
  });
});
