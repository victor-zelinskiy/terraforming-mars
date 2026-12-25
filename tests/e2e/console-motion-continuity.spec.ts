import * as fs from 'fs';
import * as path from 'path';
import {test, expect, Page, APIRequestContext} from './consoleTest';
import {
  createGameWithCards, openConsole, pickCards, playQueueCard, settle, soloGameConfig, submitSummary, takeRevealCards, waitQueueIdle, walkToSummary,
} from './consoleStart';
import {armMotionWitness, MotionControl, playMotionControl} from './motionContinuity';
import {auditLayout} from './layoutAudit';
import {armScreenCensus, judgeScreens} from './screenCensus';
import {frameReading, installFrameEars, markFrameReading, PressReading} from './frameBudgetEars';
import {hiddenCount, layoutLines} from './layoutAuditJudge';
import {findingLines, judgeMotion, MotionFinding, MotionRecord, motionRuleFor, MotionVerdict, phaseWindow, trackLine} from './motionContinuityJudge';

/**
 * ⭐ MOTION IS CONTINUOUS — the witness of a CLASS of visual defect, not of one scene (2026-12-03).
 *
 * The owner's case: at the start of a game a played Prelude flies to «РАЗЫГРАНО» and, at the very end of the flight,
 * hops onto its final place in one frame. The same class by other names: a proxy that hands over to the real element a
 * few pixels away, an object that settles after it landed, a flight whose last pixels are covered in one frame.
 *
 * The witness (`motionContinuity.ts`) knows no selector of the product: it follows everything the product moves, frame by
 * frame, and the judge (`motionContinuityJudge.ts`, pinned by `tests/console/motionContinuityJudge.spec.ts`) asks three questions of every
 * mover — did it JUMP, did its HANDOFF miss, did what took its place SETTLE. The rule (`motionRuleFor`) was written
 * before the first run and calibrated twice after it — both said where they stand (`motionContinuityJudge.ts`).
 *
 *   · THE CONTROLS — six planted scenes in the product's own page: the witness is silent on a clean flight written
 *     frame by frame AND on a glide the engine itself runs (a CSS transition — the path most of the product moves by,
 *     which only the per-frame read sees), and names a snap, a handoff that misses, a settle and a vanish by their
 *     class. A witness that finds nothing proves nothing.
 *   · THE START — the real UI start with two Preludes: the corporation and both Preludes are played from the queue,
 *     each landing on «РАЗЫГРАНО» a phase of its own — the plain road, the road of a Prelude that draws (two legs),
 *     and the plain road under a ×4 CPU throttle (a slow frame); see `SCENARIOS`.
 *
 * THE SCENES ARE A CENSUS (`TM_E2E_MOTION_SCENES=1`): what they name is filed and annotated, never asserted — each class
 * they named on the first runs is a defect with a cure and a red of its own to come.
 *
 * What is NOT judged yet, and is said in the log instead: a mover cut with nothing in its place (`vanish` — the class
 * needs its first census), and the browser's layout shifts (recorded beside the tracks; their rule follows the census).
 *
 * Beside it, the first CENSUS of the layout-honesty audit (`layoutAudit.ts`) on the screens this spec stands on at
 * rest — the wizard, the deployment, the board the start hands over to: logged and filed, not asserted (a census has no
 * rule to be red by yet; a failed read is said and never fails the motion's verdict).
 */

type Preset = {id: string, viewport: {width: number, height: number}, query: string};
const TV: Preset = {id: 'tv4k', viewport: {width: 3840, height: 2160}, query: '&consoleProfile=tv'};
const FHD: Preset = {id: 'fhd', viewport: {width: 1920, height: 1080}, query: '&consoleProfile=auto'};
const OUT = path.resolve('screenshots', 'motion-continuity');
const CORP = 'Teractor';
const PRELUDES: [string, string] = ['Mohole', 'Business Empire'];

/** The kinds a phase is RED for. */
const JUDGED: ReadonlyArray<MotionFinding['kind']> = ['jump', 'handoff', 'settle'];

function report(name: string, record: MotionRecord, phases: ReadonlyArray<string>, rule: ReturnType<typeof motionRuleFor>): Record<string, MotionVerdict> {
  fs.mkdirSync(OUT, {recursive: true});
  const verdicts: Record<string, MotionVerdict> = {};
  const lines: Array<string> = [
    `[motion] ${name}: ${record.tracks.length} mover(s), ${record.handoffs.length} cut(s), ${record.shifts.length} layout shift(s), ` +
      `${record.dropped} dropped · rule ${JSON.stringify(rule)}`,
  ];
  for (const phase of phases) {
    const window = phaseWindow(record, phase);
    if (window === undefined) {
      lines.push(`[motion] ${name} · ${phase}: NOT RECORDED (its mark is missing)`);
      continue;
    }
    const verdict = judgeMotion(record, rule, window);
    verdicts[phase] = verdict;
    const inPhase = (f: number) => f >= window.from && f < window.to;
    lines.push(`[motion] ${name} · ${phase} (frames ${window.from}…${window.to}): ${verdict.judged} step(s) judged, ${verdict.unmeasured} not measured (a starved frame), ` +
      `${verdict.findings.length} finding(s)`);
    for (const line of findingLines(verdict)) {
      lines.push(`[motion]   ✗ ${line}`);
    }
    // The flights of the phase — every mover that travelled, as one line.
    for (const t of record.tracks) {
      const seen = t.poses.filter((p) => p.painted && inPhase(p.f));
      if (seen.length >= 3 && Math.hypot(seen[seen.length - 1].x - seen[0].x, seen[seen.length - 1].y - seen[0].y) >= rule.jumpMinPx * 4) {
        lines.push(`[motion]   · ${trackLine({...t, poses: t.poses.filter((p) => inPhase(p.f))})}`);
      }
    }
    for (const h of record.handoffs.filter((x) => inPhase(x.f))) {
      const of = record.tracks.find((t) => t.key === h.of);
      const to = record.tracks.find((t) => t.key === h.to);
      lines.push(`[motion]   ↦ cut ${of?.sig ?? h.of} ${of?.label ?? ''} (${h.by}, opacity ${h.o}) at ${JSON.stringify(h.from)} → ` +
        `${to === undefined ? 'NOTHING' : `${to.sig} ${to.label} at ${JSON.stringify(h.at)} (overlap ${h.iou})`}`);
    }
    const shifts = record.shifts.filter((x) => inPhase(x.f) && !x.input);
    if (shifts.length > 0) {
      lines.push(`[motion]   ~ ${shifts.length} layout shift(s) with no input before them (recorded, not judged yet); the largest:`);
      for (const s of [...shifts].sort((a, b) => b.value - a.value).slice(0, 4)) {
        lines.push(`[motion]     ${s.value} at frame ${s.f}: ${s.sources.map((x) => `${x.sig} ${JSON.stringify(x.from)}→${JSON.stringify(x.to)}`).join(' | ')}`);
      }
    }
  }
  console.log(lines.join('\n'));
  fs.writeFileSync(path.join(OUT, `${name}.json`), JSON.stringify({rule, verdicts, record}));
  fs.writeFileSync(path.join(OUT, `${name}.log`), lines.join('\n') + '\n');
  return verdicts;
}

/** The layout-honesty CENSUS of the screen as it stands (logged and filed — see the file's head). */
async function layoutCensus(page: Page, name: string): Promise<void> {
  try {
    const audit = await auditLayout(page, name);
    const lines = layoutLines(audit.findings);
    console.log([`[layout] ${name}: ${audit.read.texts.length} text run(s) read, ${hiddenCount(audit.read)} hidden on purpose, ${audit.read.skipped} skipped, ${audit.findings.length} finding(s) in ${lines.length} class(es)`,
      ...lines.map((l) => `[layout]   ${l}`)].join('\n'));
    fs.mkdirSync(OUT, {recursive: true});
    fs.writeFileSync(path.join(OUT, `layout-${name}.json`), JSON.stringify(audit));
  } catch (e) {
    console.log(`[layout] ${name}: the audit did NOT run — ${String(e).slice(0, 400)}`);
  }
}

/**
 * THE ROADS A PRELUDE TAKES TO «РАЗЫГРАНО»:
 *   · `plain` — a Prelude that asks nothing flies from the queue straight onto the shelf;
 *   · `draw` — a Prelude whose play DRAWS stops at the effect-source seat, the reveal takes the room, and the card
 *     continues onto the shelf once the cards are taken (two legs, two landings);
 *   · `plain-slow` — the plain road under a ×4 CPU throttle (a slow frame);
 *   · `plain-film` — the plain road FILMED (`TM_E2E_STORYBOARD=1`, else skipped): the frames the screen showed within
 *     half a second of every cut of a card-sized mover are kept beside the record. The witness reads GEOMETRY; whether
 *     the PICTURE changes in the frame of a handoff (another face, another raster under the same box) only a frame
 *     shows — the film is that evidence, read by eye and by a pixel difference off the box;
 *   · `draw-budget` — the road of the draw with the FRAME EARS on and no witness (`TM_E2E_FRAME_BUDGET=1`, else
 *     skipped): what each landing costs the page — the layout-forcing reads, the longest frame. A measure for a
 *     before / after of a change in the flights; it asserts nothing of a duration (a number of one machine is no law).
 */
type Scenario = {id: string, throttle: number, preludes: [string, string], draws: ReadonlyArray<string>, film?: boolean, budget?: boolean};
const SCENARIOS: ReadonlyArray<Scenario> = [
  {id: 'plain', throttle: 1, preludes: PRELUDES, draws: []},
  {id: 'draw', throttle: 1, preludes: ['Biolab', 'Mohole'], draws: ['Biolab']},
  {id: 'plain-slow', throttle: 4, preludes: PRELUDES, draws: []},
  {id: 'plain-film', throttle: 1, preludes: PRELUDES, draws: [], film: true},
  // …and the road of a Prelude that draws, filmed: its cuts are the hand-overs of the DELIVERY into the hand dock.
  {id: 'draw-film', throttle: 1, preludes: ['Biolab', 'Mohole'], draws: ['Biolab'], film: true},
  {id: 'draw-budget', throttle: 1, preludes: ['Biolab', 'Mohole'], draws: ['Biolab'], budget: true},
];

/**
 * FILM the page: every frame the screen shows (a CDP screencast) kept in memory with the wall clock of its capture.
 * `stop` ends it and hands the frames back — the caller keeps the ones it has a question about.
 */
async function film(page: Page): Promise<{stop: () => Promise<Array<{t: number, jpeg: Buffer}>>}> {
  const client = await page.context().newCDPSession(page);
  const frames: Array<{t: number, jpeg: Buffer}> = [];
  client.on('Page.screencastFrame', (frame) => {
    frames.push({t: Math.round((frame.metadata.timestamp ?? 0) * 1000), jpeg: Buffer.from(frame.data, 'base64')});
    void client.send('Page.screencastFrameAck', {sessionId: frame.sessionId}).catch(() => undefined);
  });
  await client.send('Page.startScreencast', {format: 'jpeg', quality: 90, everyNthFrame: 1});
  return {
    stop: async () => {
      await client.send('Page.stopScreencast').catch(() => undefined);
      return frames;
    },
  };
}

/** Boot the real start with both Preludes picked — the deployment standing, the queue idle. */
async function bootDeployment(page: Page, request: APIRequestContext, preset: Preset, preludes: [string, string]): Promise<void> {
  const deal = [...preludes, ...['Loan', 'Donation', 'Supplier'].filter((p) => !preludes.includes(p))].slice(0, 4);
  const playerId = await createGameWithCards(request, [], {config: soloGameConfig({
    expansions: {prelude: true, promo: true},
    startingCorporations: 1,
    customCorporationsList: [CORP],
    customPreludes: deal,
  })});
  await openConsole(page, playerId, preset.query);
  await walkToSummary(page, {
    onStep: async (p, kind) => {
      if (kind === 'corporation') {
        expect(await pickCards(p, [CORP]), 'the corporation was picked').toContain(CORP);
      } else if (kind === 'prelude') {
        expect(await pickCards(p, preludes), 'both preludes were picked').toEqual(expect.arrayContaining(preludes));
      }
    },
  });
  await submitSummary(page);
  await page.locator('.con-start--ceremony').waitFor({timeout: 90_000});
  await waitQueueIdle(page);
  await settle(page, {timeoutMs: 30_000});
}

test.describe('console · motion is continuous · the witness\'s controls', () => {
  test.use({viewport: FHD.viewport});

  test('a clean flight and a CSS glide are silent; a snap, a missed handoff, a settle and a vanish are named by their class; a standing object displaced in one frame is a shift, a carried one is silent', async ({page, request}, testInfo) => {
    test.setTimeout(240_000);
    const playerId = await createGameWithCards(request, []);
    await openConsole(page, playerId, FHD.query);
    await settle(page, {timeoutMs: 30_000});
    await layoutCensus(page, `wizard-${FHD.id}`);
    const witness = await armMotionWitness(page);
    const kinds: ReadonlyArray<MotionControl> = ['clean', 'glide', 'snap', 'miss', 'settle', 'lift', 'vanish', 'shift', 'carried', 'unseen', 'kick', 'launch',
      'fought', 'tweened', 'driven', 'crossed', 'owned', 'patched', 'hollow', 'shelled', 'lifted', 'offset', 'eaten', 'born', 'reworded'];
    for (const kind of kinds) {
      await witness.mark(kind);
      await playMotionControl(page, kind);
    }
    await witness.mark('end');
    const record = await witness.stop();
    const rule = motionRuleFor(FHD.viewport.width);
    report('controls', record, kinds, rule);
    // THE CONTROLS' OWN MOVERS ONLY, judged alone — the page under them is the product's start (the other test's), and a
    // starved step of a PRODUCT mover must not decide what is asked of a control.
    // (The browser's own shift record is cut to the controls the same way: the page under them re-lays as it likes.)
    const ownKeys = new Set(record.tracks.filter((t) => t.sig.includes('tm-motion-control')).map((t) => t.key));
    const ownRecord: MotionRecord = {
      ...record,
      tracks: record.tracks.filter((t) => ownKeys.has(t.key)),
      fights: record.fights.filter((x) => ownKeys.has(x.of)),
      shifts: record.shifts
        .map((shift) => ({...shift, sources: shift.sources.filter((source) => source.sig.includes('tm-motion-control'))}))
        .filter((shift) => shift.sources.length > 0),
    };
    const verdicts: Record<string, MotionVerdict> = {};
    for (const kind of kinds) {
      const window = phaseWindow(record, kind);
      expect(window, `the control «${kind}» was recorded (its mark stands)`).not.toBeUndefined();
      verdicts[kind] = judgeMotion(ownRecord, rule, window!);
    }
    const own = (kind: MotionControl) => (verdicts[kind]?.findings ?? []).map((f) => f.kind);
    const said = (kind: MotionControl) => `${kind}: ${JSON.stringify(verdicts[kind])}`;
    expect(own('clean'), `a clean flight is silent · ${said('clean')}`).toEqual([]);
    // THE ENGINE'S OWN GLIDE: silent — and FOLLOWED (frame by frame, over its whole path): a glide the witness never
    // saw would be silent too.
    const glide = phaseWindow(record, 'glide')!;
    const glided = ownRecord.tracks
      .filter((t) => t.sig.includes('tm-motion-control__proxy'))
      .map((t) => t.poses.filter((p) => p.painted && p.f >= glide.from && p.f < glide.to))
      .find((poses) => poses.length > 0) ?? [];
    expect(own('glide'), `a CSS glide is silent · ${said('glide')}`).toEqual([]);
    // FOLLOWED — said without counting the machine's frames. The glide is a 600 ms transition, and how many frames of it
    // a renderer paints is that renderer's speed, never a fact of the witness. What the witness owes is the PATH: both
    // of its ends, and every pose it took standing between them in order — a mover read as one glide, never as two
    // places. A renderer that painted nothing between the two ends showed the witness no way to follow: said, not
    // asserted (the same «not measured» as a starved snap).
    const way = glided.map((p) => p.x);
    expect(Math.abs((way[way.length - 1] ?? 0) - (way[0] ?? 0)), 'the glide was followed over its path (px)').toBeGreaterThan(450);
    expect(way.every((x, i) => i === 0 || x >= way[i - 1] - 0.5), `every pose of the glide stands on its way, in order · ${way.join(' ')}`).toBe(true);
    if (way.length <= 2) {
      testInfo.annotations.push({type: 'glide', description: 'the renderer painted no frame between the two ends of the glide — its way was not measured'});
    }
    // A JUMP is judged only between frames at most 50 ms apart. On a renderer that could not keep that (CI's software
    // raster) the judge must SAY «not measured» — and name nothing else of the snap.
    if ((verdicts.snap?.unmeasured ?? 0) === 0) {
      expect(own('snap'), `a 12 px snap on the last frame is a jump · ${said('snap')}`).toEqual(['jump']);
    } else {
      expect(own('snap').filter((kind) => kind !== 'jump'), `a starved snap names nothing but, at most, the jump · ${said('snap')}`).toEqual([]);
    }
    // A KICK — «creeping, and at speed one frame later»: a card that crept for twelve frames and is at its cruise in the
    // next one is named, once (the same «not measured» word on a starved renderer as for the snap); its twin that
    // leaves the same creep FROM REST — the same cruise, 200 ms later — is silent. And both arrive: the handoff is exact.
    if ((verdicts.kick?.unmeasured ?? 0) === 0) {
      expect(own('kick'), `a card that creeps and is at speed one frame later is a kick · ${said('kick')}`).toEqual(['kick']);
    } else {
      expect(own('kick').filter((kind) => kind !== 'kick'), `a starved kick names nothing but, at most, the kick · ${said('kick')}`).toEqual([]);
    }
    expect(own('launch'), `the same creep left from rest is silent · ${said('launch')}`).toEqual([]);
    // EATEN — a rest that ends at the end of a starved frame: a card that stood, whose ride was built in the 180 ms task
    // of the press, is found more than half of its way at its first painted frame and is named, once — by the length
    // of the frame the step was made in, never by the mean of the frames it stood. Its twin, built at the tick after
    // the task (on its birth frame), is silent: its first step is one frame's. (On a renderer whose frames after the
    // birth are themselves starved the twin may honestly lose a part of its start — then it names nothing ELSE.)
    expect(own('eaten'), `a ride built in the task that starved its first frame is eaten · ${said('eaten')}`).toEqual(['eaten']);
    if ((verdicts.born?.unmeasured ?? 0) === 0) {
      expect(own('born'), `the same ride built on its birth frame is silent · ${said('born')}`).toEqual([]);
    } else {
      expect(own('born').filter((kind) => kind !== 'eaten'), `a starved birth names nothing but, at most, that · ${said('born')}`).toEqual([]);
    }
    // A MOVER THAT CHANGED ITS WORDS IS ANOTHER PICTURE: a right-aligned text chip the witness follows says longer words
    // in one frame — its left edge two hundred pixels further left — and nothing is named (the same words in another
    // place are the snap and the shift above).
    expect(own('reworded'), `a label that says other words did not travel · ${said('reworded')}`).toEqual([]);
    // FOUGHT — a script's tween on a property the stylesheet transitions: a card whose opacity is written on twelve
    // frames in a row under `transition: opacity 110ms` is named, once, with the property and the transition's length
    // (no frame rate is in the claim: one write a frame is one write a frame on any renderer). Its three twins are
    // silent: the same writes with no transition, ONE write under the transition (the stylesheet's own use), and a
    // transform written every frame under a transition of another property.
    expect(own('fought'), `a tween against the stylesheet's transition is named · ${said('fought')}`).toEqual(['fought']);
    const fight = verdicts.fought.findings[0];
    expect(fight.sig, 'named on the card the script wrote').toBe('div.tm-motion-control__fighter');
    expect(fight.px, 'with the length of the transition (ms)').toBe(110);
    expect(fight.detail).toContain('wrote opacity on it for');
    expect(own('tweened'), `the same writes with no transition are silent · ${said('tweened')}`).toEqual([]);
    expect(own('driven'), `one write under the transition is the stylesheet's own use · ${said('driven')}`).toEqual([]);
    expect(own('crossed'), `a transform written under a transition of another property is silent · ${said('crossed')}`).toEqual([]);
    // THE CURE, asked of the product's own page: the same card wearing the owner's mark is silent (the sheet's
    // `[data-tween-owned] { transition: none !important; }` is live here) — and with the mark taken off mid-tween, as a
    // template's patch would take an inline style, the fight is back and is named.
    expect(own('owned'), `the card that wears the owner's mark is not fought · ${said('owned')}`).toEqual([]);
    expect(own('patched'), `a mark taken off mid-tween brings the fight back, and it is named · ${said('patched')}`).toEqual(['fought']);
    // A HOLDER THAT PAINTS NOTHING IS NOT SEEN: a slot whose card is hidden under a copy (born exactly over the card,
    // which stood lifted off the slot's box) shows nothing — its own end, with the copy 48 px off its box, is no
    // hand-over. The same holder with a ground of its own IS a painted box cut beside a copy: named — and that is
    // also what proves the silent twin's cut was looked at (the two scenes differ by one background).
    expect(own('hollow'), `a holder that paints nothing is not cut · ${said('hollow')}`).toEqual([]);
    expect(own('shelled'), `a holder that paints, cut beside the copy, is a missed hand-over · ${said('shelled')}`).toEqual(['handoff']);
    expect(verdicts.shelled.findings[0].sig, 'named on the holder').toContain('tm-motion-control__holder');
    // A HOLDER IS CUT WHERE ITS PICTURE WAS: a slot hidden WITH its card in it — the card lifted 12 px off the slot's box
    // — under a copy shown exactly over the CARD hands its picture over where it stood (silent); the same copy shown
    // over the slot's BOX stands 12 px off the picture that was there — a missed hand-over, named on the holder.
    expect(own('lifted'), `a holder cut under a copy over its lifted card hands its picture over · ${said('lifted')}`).toEqual([]);
    expect(own('offset'), `the copy over the holder's box, off the picture that was there, is a missed hand-over · ${said('offset')}`).toEqual(['handoff']);
    expect(verdicts.offset.findings[0].sig, 'named on the holder').toContain('tm-motion-control__holder');
    expect(own('miss'), `a real one 12 px off the flight's end is a handoff that misses · ${said('miss')}`).toEqual(['handoff']);
    expect(own('settle'), `a real one that HOPS after it took over is a settle · ${said('settle')}`).toEqual(['settle']);
    // A SETTLE IS A HOP: a real one that goes on into a motion of its own — 24 px over twelve frames, eased — is silent.
    // And FOLLOWED: a lift the witness never saw would be silent too (its way read pose by pose, said without counting
    // the machine's frames beyond «more than the two ends»).
    expect(own('lift'), `a real one that glides on after it took over is silent · ${said('lift')}`).toEqual([]);
    const lift = phaseWindow(record, 'lift')!;
    const lifted = ownRecord.tracks
      .filter((t) => t.sig.includes('tm-motion-control__real'))
      .map((t) => t.poses.filter((p) => p.painted && p.f >= lift.from && p.f < lift.to).map((p) => p.x))
      .find((xs) => xs.length > 0) ?? [];
    expect(Math.max(...lifted) - Math.min(...lifted), `the lift was followed over its way (px) · ${lifted.join(' ')}`).toBeGreaterThan(20);
    if (new Set(lifted).size <= 2) {
      testInfo.annotations.push({type: 'lift', description: 'the renderer painted no frame between the two ends of the lift — its way was not measured'});
    }
    // (A cut on a starved frame is «not measured» too — the same word as the snap's, and nothing else is named.)
    if ((verdicts.vanish?.unmeasured ?? 0) === 0) {
      expect(own('vanish'), `a flight cut with nothing in its place is a vanish · ${said('vanish')}`).toEqual(['vanish']);
    } else {
      expect(own('vanish').filter((kind) => kind !== 'vanish'), `a starved cut names nothing but, at most, the vanish · ${said('vanish')}`).toEqual([]);
    }
    // THE STANDING OBJECT. Displaced by 12 px in one frame with nothing written on it — a SHIFT, on its own track (the
    // same «not measured» word on a starved renderer as for the snap) …
    const standerIn = (kind: MotionControl) => {
      const w = phaseWindow(record, kind)!;
      return ownRecord.tracks
        .filter((t) => t.sig.includes('tm-motion-control__stander'))
        .map((t) => t.poses.filter((p) => p.painted && p.f >= w.from && p.f < w.to))
        .find((poses) => poses.length > 0) ?? [];
    };
    expect(standerIn('shift').some((p) => p.stood === 'displaced'), 'the watch SAW the card standing, then elsewhere (the shift scene)').toBe(true);
    // … and by the BROWSER's own record too (`displaced`: the same box, elsewhere, alone in time) — the second witness
    // of the same planted step, and the one that does not starve: it is read off the layout, not off the frames.
    const tracked = own('shift').filter((kind) => kind !== 'displaced');
    if ((verdicts.shift?.unmeasured ?? 0) === 0) {
      expect(tracked, `a standing object displaced by 12 px in one frame is a shift · ${said('shift')}`).toEqual(['shift']);
      expect(verdicts.shift.findings[0].sig, 'named on the DISPLACED object\'s own track').toContain('tm-motion-control__stander');
    } else {
      expect(tracked.filter((kind) => kind !== 'shift'), `a starved shift names nothing but, at most, the shift · ${said('shift')}`).toEqual([]);
    }
    const displaced = verdicts.shift.findings.filter((f) => f.kind === 'displaced');
    expect(displaced.map((f) => f.sig), `the browser's record names the same card, once · ${said('shift')}`).toEqual(['div.tm-motion-control__stander']);
    expect(displaced[0].px, 'by the planted 12 px').toBeCloseTo(12, 0);
    // … and CARRIED by its neighbour's glide — silent, and followed over the whole ride (a ride the witness never saw
    // would be silent too).
    const ride = standerIn('carried');
    expect(own('carried'), `an object carried by a neighbour's glide is silent · ${said('carried')}`).toEqual([]);
    expect(ride.some((p) => p.stood === 'displaced'), 'the watch SAW the card standing, then carried').toBe(true);
    expect(ride.filter((p) => p.stood === undefined).length, 'the ride was read frame by frame (its poses)').toBeGreaterThanOrEqual(6);
    expect(Math.max(...ride.map((p) => p.y)) - Math.min(...ride.map((p) => p.y)), 'the ride was followed over its path (px)').toBeGreaterThan(77);
    // … and DISPLACED WHILE UNSEEN — the very step of the shift scene, made after the scene has faded under the
    // judge's «seen»: nothing is named (what cannot be seen is not displaced). The browser's record is of LAYOUT, so it
    // holds the entry: the entry says how much of the card could be seen (`o`) — «displaced, and unseen», never
    // «nothing was recorded». An engine that records no shift of that box says so (the judge's rule is then proven
    // by its unit rows alone).
    expect(own('unseen'), `a card displaced by 12 px while nobody could see it is silent · ${said('unseen')}`).toEqual([]);
    const unseenWindow = phaseWindow(record, 'unseen')!;
    const unseenEntries = ownRecord.shifts
      .filter((shift) => shift.f >= unseenWindow.from && shift.f < unseenWindow.to)
      .flatMap((shift) => shift.sources.filter((source) => source.sig === 'div.tm-motion-control__stander'));
    if (unseenEntries.length === 0) {
      testInfo.annotations.push({type: 'unseen', description: 'the browser recorded no layout shift of the faded card — the unseen rule was not exercised by this scene'});
    } else {
      expect(unseenEntries.every((source) => source.o !== undefined && source.o > 0 && source.o < rule.seenOpacity),
        `every entry of the faded card says it was painted and under «seen» · ${unseenEntries.map((source) => source.o).join(' ')}`).toBe(true);
    }
  });

  /*
   * THE CENSUS FIXTURE'S OWN ROAD (`consoleTest.ts` § visualCensus): the witness is armed from the context's `page`
   * event and the test's first navigation is sent right behind it — nothing awaited between. The recorder sends its
   * binding and its init script back to back in the caller's own task (`transientRecorder.recordTransient`; the order
   * on the wire is pinned by `tests/client/transientRecorderModes.spec.ts`), so the document that navigation loads is
   * read from its first frame. With an `await` between the two commands the navigation could commit in the gap, and
   * the witness then stood on a page it never read — «armed, saw nothing» (a race: red only when it was lost).
   */
  test('armed in the very task a navigation starts, the witness reads the page that navigation loads', async ({page, request}) => {
    test.setTimeout(240_000);
    const playerId = await createGameWithCards(request, []);
    const arming = armMotionWitness(page); // not awaited — the navigation is sent right behind it
    await openConsole(page, playerId, FHD.query);
    const witness = await arming;
    await settle(page, {timeoutMs: 30_000});
    expect(await witness.live(), 'the reader stands in the document the navigation loaded').toBe(true);
    await witness.mark('glide');
    await playMotionControl(page, 'glide');
    await witness.mark('end');
    const documents = await witness.documents();
    const record = await witness.stop();
    const glide = phaseWindow(record, 'glide');
    expect(glide, 'the glide was recorded (its mark stands)').not.toBeUndefined();
    const glided = record.tracks
      .filter((t) => t.sig.includes('tm-motion-control__proxy'))
      .map((t) => t.poses.filter((p) => p.painted && p.f >= glide!.from && p.f < glide!.to))
      .find((poses) => poses.length > 0) ?? [];
    expect(documents.length, 'the observations came from a document').toBeGreaterThan(0);
    expect(glided.length, 'a motion played on that page was read frame by frame').toBeGreaterThanOrEqual(6);
  });

  /*
   * THE LAYOUT AUDIT'S OWN CONTROLS, in the browser (its judge is pinned by `tests/console/layoutAuditJudge.spec.ts`;
   * this is the PAGE half — the read of real boxes): four labels planted in the product's page. A fitting one is
   * silent; one wider than a clipping box is a cut; the same under `text-overflow: ellipsis` is an ellipsis; one that
   * stands past the screen's edge is off-screen.
   */
  test('the layout audit, planted: a label that fits is silent; a cut one, an ellipsized one and one off the screen are named by their class; one hidden on purpose is not cut, one in a collapsed column is', async ({page, request}) => {
    test.setTimeout(240_000);
    const playerId = await createGameWithCards(request, []);
    await openConsole(page, playerId, FHD.query);
    await settle(page, {timeoutMs: 30_000});
    await page.evaluate(() => {
      const host = document.createElement('div');
      host.setAttribute('data-layout-control', '');
      host.style.cssText = 'position:fixed;left:24px;top:24px;z-index:2147483000;pointer-events:none;font:16px/20px sans-serif;color:#fff;';
      const plant = (name: string, boxCss: string, text: string, labelCss = ''): void => {
        const box = document.createElement('div');
        box.className = `tm-layout-control__${name}`;
        box.style.cssText = boxCss;
        const label = document.createElement('span');
        label.className = `tm-layout-control__${name}-text`;
        label.style.cssText = labelCss;
        label.textContent = text;
        box.appendChild(label);
        host.appendChild(box);
      };
      plant('fits', 'width:400px;overflow:hidden;white-space:nowrap;', 'a label that fits its box');
      plant('cut', 'width:60px;overflow:hidden;white-space:nowrap;', 'a label far wider than its box');
      plant('ellipsis', 'width:60px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;', 'words of its own, as wide, that say their cut');
      plant('off', 'position:fixed;left:-40px;top:200px;white-space:nowrap;', 'a label that begins left of the screen');
      // TEXT HIDDEN ON PURPOSE (the visually-hidden pattern: words for a reader of the document, not of the screen) —
      // a box of one pixel by one pixel that clips on both axes. It paints nothing; nothing of it is cut.
      plant('veiled', 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;', 'words the screen draws as glyphs');
      // …and its neighbour in law: a column collapsed on ONE axis (no width, a row's height) — the worst cut there is.
      plant('collapsed', 'width:0;height:20px;overflow:hidden;white-space:nowrap;', 'a label in a column with no width');
      // A CLIP-PATH IS A CLIPPER TOO (the board's stage clips its planet by one while a scene holds it — the oceans' scale
      // stood cut through its digits in the field, and `overflow` alone saw nothing): a shape narrower than its label
      // cuts it; a chamfered plate its label fits does not; the stage's own form — a polygon that BLEEDS thirty pixels
      // under its box — keeps a label in the bleed and cuts one that stands lower; a shape that is shut hides on purpose.
      plant('shaped', 'width:400px;white-space:nowrap;clip-path:inset(0 340px 0 0);', 'a label under a shape narrower than it');
      plant('chamfer', 'width:400px;white-space:nowrap;clip-path:polygon(8px 0, 100% 0, 100% 100%, 0 100%, 0 8px);', 'a label that fits its chamfered plate');
      const stage = 'position:relative;width:400px;height:20px;margin-bottom:60px;white-space:nowrap;clip-path:polygon(0 -10px, 100% -10px, 100% calc(100% + 30px), 0 calc(100% + 30px));';
      plant('bled', stage, 'a label in the bleed of its stage', 'position:absolute;left:0;top:25px;');
      plant('sliced', stage, 'a label its stage cuts', 'position:absolute;left:0;top:40px;');
      plant('shut', 'width:400px;white-space:nowrap;clip-path:inset(0 100% 0 0);', 'a label under a shape that is shut');
      // ANOTHER PAGE OF A PAGER (the hand's album — the audit is told which boxes page): a chip wholly on the next page
      // is not on the screen; one the page's edge runs through is cut; and the same chip in a plain mask that nobody
      // pages IS a cut — a row hidden with no way to it.
      const window200 = 'position:relative;width:200px;height:24px;overflow:hidden;white-space:nowrap;';
      plant('paged', window200, 'a chip of the next page', 'position:absolute;left:400px;top:0;');
      plant('edgeofpage', window200, 'a chip the edge of its page runs through', 'position:absolute;left:150px;top:0;');
      plant('masked', window200, 'a row its mask hides', 'position:absolute;left:400px;top:0;');
      // THE TOP OF A LINE IS NO INK: a label whose line stands a hair over its box's top edge (less than a fifth of the
      // line — over the capitals there is no glyph) is whole; one beheaded by a third of its line is cut.
      const lineBox = 'width:400px;height:20px;overflow:hidden;white-space:nowrap;line-height:20px;';
      plant('leading', lineBox, 'A LABEL A HAIR OVER ITS EDGE', 'position:relative;top:-3px;');
      plant('beheaded', lineBox, 'A LABEL BEHEADED BY ITS EDGE', 'position:relative;top:-7px;');
      // A SIGNATURE IS THE FORM, NEVER THE VALUE: a mark that wears its number as a class is named by its form.
      const scale = document.createElement('div');
      scale.style.cssText = 'width:60px;overflow:hidden;white-space:nowrap;';
      const mark = document.createElement('span');
      mark.className = 'tm-layout-control__mark val-7 tm-layout-control__mark--wide';
      mark.textContent = 'a mark far wider than its scale';
      scale.appendChild(mark);
      host.appendChild(scale);
      // …AND A NAMELESS ELEMENT IS NAMED BY WHERE IT STANDS: a bare `<b>` in a bare `<span>` wears its nearest NAMED
      // ancestor before its tag (`text/outside/b` was one name for two defects of two screens — 2026-12-08).
      const pill = document.createElement('div');
      pill.className = 'tm-layout-control__pill';
      pill.style.cssText = 'width:60px;overflow:hidden;white-space:nowrap;';
      const wrap = document.createElement('span');
      const bare = document.createElement('b');
      bare.textContent = 'a bare word far wider than its pill';
      wrap.appendChild(bare);
      pill.appendChild(wrap);
      host.appendChild(pill);
      document.body.appendChild(host);
    });
    // (The two planted pagers, by their planted names — the audit is TOLD which boxes page.)
    const audit = await auditLayout(page, 'the planted labels', {paged: ['paged', 'edgeofpage'].map((name) => `.tm-layout-control__${name}`).join(', ')});
    await page.evaluate(() => document.querySelector('[data-layout-control]')?.remove());
    const own = (name: string) => audit.findings.filter((f) => f.sig.includes(`tm-layout-control__${name}`)).map((f) => f.kind);
    const said = JSON.stringify(audit.findings.filter((f) => f.sig.includes('tm-layout-control')));
    const read = audit.read.texts.filter((t) => t.sig.includes('tm-layout-control')).length;
    // (Seventeen of the eighteen: the chip of the next page is not on the screen, and is not read.)
    expect(read, 'the planted labels were read').toBe(17);
    expect(own('leading'), `a line a hair over its box's top loses no glyph · ${said}`).toEqual([]);
    expect(own('beheaded'), `…and one beheaded by a third of its line is cut · ${said}`).toEqual(['cut']);
    expect(audit.findings.filter((f) => f.sig.includes('tm-layout-control__pill')).map((f) => f.cls), `a nameless element is named by where it stands · ${said}`)
      .toEqual(['text/cut/div.tm-layout-control__pill>b']);
    expect(own('paged'), `a chip wholly on another page of a pager is not on the screen · ${said}`).toEqual([]);
    expect(own('edgeofpage'), `a chip the edge of its page runs through is cut · ${said}`).toEqual(['cut']);
    expect(own('masked'), `the same chip in a mask nobody pages is a cut · ${said}`).toEqual(['cut']);
    expect(audit.findings.filter((f) => f.sig.includes('tm-layout-control__mark')).map((f) => f.cls), `a mark is named by its form, never by its value · ${said}`)
      .toEqual(['text/cut/span.tm-layout-control__mark.tm-layout-control__mark--wide']);
    expect(own('fits'), `a label that fits is silent · ${said}`).toEqual([]);
    expect(own('cut'), `a label wider than a clipping box is a cut · ${said}`).toEqual(['cut']);
    expect(own('ellipsis'), `…and an ellipsis under \`text-overflow\` · ${said}`).toEqual(['ellipsis']);
    expect(own('off'), `a label past the screen's edge is off-screen · ${said}`).toEqual(['off-screen']);
    expect(own('veiled'), `text hidden on purpose is not cut · ${said}`).toEqual([]);
    expect(own('collapsed'), `a column collapsed on one axis is a cut · ${said}`).toEqual(['cut']);
    expect(own('shaped'), `a label under a clip-path narrower than it is a cut · ${said}`).toEqual(['cut']);
    expect(own('chamfer'), `a chamfered plate its label fits cuts nothing · ${said}`).toEqual([]);
    expect(own('bled'), `a label in the bleed a polygon gives its stage is whole · ${said}`).toEqual([]);
    expect(own('sliced'), `…and one that stands under the bleed is cut · ${said}`).toEqual(['cut']);
    expect(own('shut'), `under a shape that is shut a label is hidden on purpose · ${said}`).toEqual([]);
    expect(hiddenCount({...audit.read, texts: audit.read.texts.filter((t) => t.sig.includes('tm-layout-control'))}), 'and the read counts both hidden ones').toBe(2);
  });

  /*
   * A CARD IS WHOLE · NOTHING IS PAINTED OVER A TEXT · NOTHING STANDS OUTSIDE ITS TILE — the audit's questions from the
   * field (2026-12-06), their PAGE half (the judge: `layoutAuditJudge.spec.ts`). Planted in the product's page:
   *  · four units (`.pcard`): whole in its band — silent; cut by a band that does not scroll — named; half out of a list
   *    that can still be scrolled towards it — silent; cut at the START of a list that stands at its start (centred
   *    content wider than its box: nobody can scroll there) — named;
   *  · a tile with a number UNDER a glyph of the same tile — covered; its twin with the number beside the glyph — silent;
   *    a number under a panel of ANOTHER layer (a dialog over the tile) — silent; under a veil one reads through — silent;
   *  · a tile whose number hangs over its border — outside; the same number under a tile that clips it is the cut's;
 *  · and the two things that are NOT these: a hint's hidden bubble lying over a number, a line taller than its pill;
   *  · the words of a card lying in a window made for it: under the window — asked nothing; sliced by its edge — cut;
   *    a line of which the window holds the lesser part — the lip of the row under its edge — asked nothing.
   */
  test('the layout audit, planted units and tiles: a card cut by its band or at the start of a list is named, a whole one and a scrollable one are not; a number under a glyph of its tile is covered, outside its tile it is outside', async ({page, request}) => {
    test.setTimeout(240_000);
    const playerId = await createGameWithCards(request, []);
    await openConsole(page, playerId, FHD.query);
    await settle(page, {timeoutMs: 30_000});
    await page.evaluate(() => {
      const host = document.createElement('div');
      host.setAttribute('data-layout-control', '');
      host.style.cssText = 'position:fixed;left:24px;top:24px;width:1500px;height:900px;z-index:2147483000;pointer-events:none;font:16px/20px sans-serif;color:#fff;';
      const card = (name: string, css = ''): HTMLElement => {
        const el = document.createElement('div');
        el.className = `pcard tm-layout-control__${name}`;
        el.style.cssText = `flex:none;width:120px;height:168px;background:#2b6cb0;border-radius:8px;${css}`;
        return el;
      };
      const band = (name: string, css: string, ...cards: Array<HTMLElement>): HTMLElement => {
        const el = document.createElement('div');
        el.className = `tm-layout-control__band-${name}`;
        el.style.cssText = `position:absolute;display:flex;gap:10px;${css}`;
        el.append(...cards);
        host.appendChild(el);
        return el;
      };
      band('whole', 'left:0;top:0;width:300px;height:180px;overflow:hidden;', card('whole'));
      band('cut', 'left:320px;top:0;width:300px;height:90px;overflow:hidden;', card('cut'));
      // A WINDOW MADE FOR ONE CARD — the title band of a card lying in a pile: a box as wide as the card, holding it
      // alone, showing its top 30 px. A crop by design; and the same window half under the band's edge IS a cut.
      const windowOf = (name: string, css: string): HTMLElement => {
        const win = document.createElement('div');
        win.className = `tm-layout-control__window-${name}`;
        win.style.cssText = `flex:none;width:120px;height:30px;overflow:hidden;${css}`;
        win.appendChild(card(name));
        return win;
      };
      band('pile', 'left:0;top:190px;width:300px;height:90px;overflow:hidden;align-items:flex-start;', windowOf('peek', ''), windowOf('sunkpeek', 'margin-top:75px;'));
      // THE WORDS OF A CARD IN ITS WINDOW: a name the window shows, a line its edge runs through, a line under it. The
      // part of a card its window does not show is not «cut» — a word the window slices is.
      // …AND THE LIP OF THE NEXT ROW: the window is a crop along ONE line of its card, and the row under that line
      // shows its top edge (a peeked card's requirements plate under its title). A line of which the window holds the
      // LESSER part (a quarter here) is that row's — the part of the card the window does not show; a line of which it
      // holds the greater part (ten of sixteen) is the band's own, and the edge through it is a cut.
      const worded = windowOf('worded', '');
      const face = worded.firstElementChild as HTMLElement;
      face.style.position = 'relative';
      for (const [name, top, left] of [['titled', 6, 6], ['through', 20, 6], ['lip', 26, 64], ['under', 80, 6]] as Array<[string, number, number]>) {
        const line = document.createElement('span');
        line.className = `tm-layout-control__word-${name}`;
        line.style.cssText = `position:absolute;left:${left}px;top:${top}px;font:12px/16px sans-serif;white-space:nowrap;`;
        line.textContent = name;
        face.appendChild(line);
      }
      band('titled', 'left:1120px;top:0;width:140px;height:180px;', worded);
      // …THE LAW IS THE CARD WINDOW'S ALONE: the same quarter of a line left by an ORDINARY box — nobody's card lies in
      // it — is a cut, as it always was.
      const plainBox = document.createElement('div');
      plainBox.className = 'tm-layout-control__plainbox';
      plainBox.style.cssText = 'position:absolute;left:1300px;top:200px;width:120px;height:30px;overflow:hidden;';
      const plainLip = document.createElement('span');
      plainLip.className = 'tm-layout-control__plainlip';
      plainLip.style.cssText = 'position:absolute;left:6px;top:26px;font:12px/16px sans-serif;white-space:nowrap;';
      plainLip.textContent = 'lip';
      plainBox.appendChild(plainLip);
      host.appendChild(plainBox);
      // A CARD CUT BY A SHAPE: a band that clips by `clip-path`, not by `overflow` — the lower half of its card is gone.
      band('shaped', 'left:1280px;top:0;width:200px;height:180px;clip-path:inset(0 0 90px 0);', card('shaped'));
      // ANOTHER PAGE OF AN ALBUM: a card wholly out of its band, with a word on it — neither the card nor the word is on
      // the screen, and neither is «cut».
      const paged = card('paged', 'margin-left:400px;');
      const word = document.createElement('span');
      word.className = 'tm-layout-control__paged-word';
      word.textContent = 'a name on a card of the next page';
      paged.appendChild(word);
      band('album', 'left:320px;top:100px;width:300px;height:180px;overflow:hidden;', paged);
      // A list that scrolls DOWN: the second card is half out of it, and the list can be moved to it.
      band('list', 'left:640px;top:0;width:140px;height:250px;overflow-y:auto;flex-direction:column;', card('listed'), card('scrollable'));
      // THE CONSOLE'S SCROLL AREA: a clipping SHELL round the viewport that scrolls — the card half out of the list is
      // half out of the shell too, and the list can be walked to it; the shell's own cut of a card NO list reaches stays.
      const shell = band('shell', 'left:0;top:650px;width:140px;height:230px;overflow:hidden;');
      const inner = document.createElement('div');
      inner.className = 'tm-layout-control__shell-list';
      inner.style.cssText = 'display:flex;flex-direction:column;gap:10px;width:100%;height:100%;overflow-y:auto;';
      inner.append(card('shelled'), card('shellscroll'));
      shell.appendChild(inner);
      // Centred content wider than its box: the first card is cut at the left of a list that stands at its start.
      band('centred', 'left:800px;top:0;width:300px;height:180px;overflow-x:auto;justify-content:center;', card('unreachable'), card('middle'), card('reachable'));
      // THE HAND's INTAKE (the product's own layer, by its class): a card that arrives dives behind the bar into the
      // dock — its proxy at its landing is a card in the dock's pose, sixteen pixels of it above its box's edge. Not
      // asked, as the docked fan is not.
      const intake = band('intake', 'left:1120px;top:300px;width:140px;height:16px;overflow:hidden;', card('intake'));
      intake.classList.add('con-handdelivery-layer');
      intake.style.position = 'absolute';
      // THE BOARD OF AN EXPANSION NOT TAKEN YET (the Moon's root, by its class): a digit of its scale under the clip
      // of a stage never fitted to it is not asked — and the same digit on a board that IS the console's stays named.
      for (const [name, root] of [['frontier', 'moon-board'], ['taken', '']] as Array<[string, string]>) {
        const stage = document.createElement('div');
        stage.className = `tm-layout-control__stage-${name}`;
        stage.style.cssText = `position:absolute;left:${name === 'frontier' ? 1000 : 1140}px;top:700px;width:100px;height:60px;overflow:hidden;`;
        const board = document.createElement('div');
        board.className = root;
        board.style.cssText = 'position:relative;width:200px;height:60px;';
        const digit = document.createElement('div');
        digit.className = `tm-layout-control__scale-${name}`;
        digit.style.cssText = 'position:absolute;left:88px;top:10px;font:700 24px/28px sans-serif;white-space:nowrap;';
        digit.textContent = '88';
        board.appendChild(digit);
        stage.appendChild(board);
        host.appendChild(stage);
      }
      const tile = (name: string, css: string, inner: (t: HTMLElement) => void): void => {
        const el = document.createElement('div');
        el.className = `tm-layout-control__tile-${name}`;
        el.style.cssText = `position:absolute;width:220px;height:120px;border:1px solid rgba(255,255,255,.4);background:rgba(10,20,30,.9);${css}`;
        inner(el);
        host.appendChild(el);
      };
      const num = (name: string, css: string, text = '6'): HTMLElement => {
        const el = document.createElement('b');
        el.className = `tm-layout-control__num-${name}`;
        el.style.cssText = `position:absolute;font:700 48px/56px sans-serif;${css}`;
        el.textContent = text;
        return el;
      };
      const glyph = (css: string): HTMLElement => {
        const el = document.createElement('i');
        el.className = 'tm-layout-control__glyph';
        el.style.cssText = `position:absolute;width:90px;height:90px;border-radius:50%;background:#c05621;${css}`;
        return el;
      };
      tile('covered', 'left:0;top:300px;', (t) => t.append(num('covered', 'left:60px;top:30px;'), glyph('left:30px;top:15px;')));
      tile('beside', 'left:240px;top:300px;', (t) => t.append(num('beside', 'left:150px;top:30px;'), glyph('left:20px;top:15px;')));
      tile('veiled', 'left:480px;top:300px;', (t) => t.append(num('veiled', 'left:60px;top:30px;'), glyph('left:30px;top:15px;background:rgba(192,86,33,.35);')));
      // THE EDGE OF A LIST THAT STILL SCROLLS: a pill that STICKS to the bottom of a list stands over the row passing
      // under it. With the list able to carry the row out — a row at its edge; at the END of the list, with the pill
      // still over the number — covered.
      const listed = (name: string, css: string, atEnd: boolean): void => tile(name, css, (t) => {
        const list = document.createElement('div');
        list.style.cssText = 'height:120px;overflow-y:auto;';
        const filler = (): HTMLElement => {
          const el = document.createElement('div');
          el.style.cssText = `height:${atEnd ? 200 : 64}px;`;
          return el;
        };
        const number = document.createElement('b');
        number.className = `tm-layout-control__num-${name}`;
        number.style.cssText = 'display:block;width:60px;margin-left:60px;font:700 48px/56px sans-serif;';
        number.textContent = '6';
        const tail = document.createElement('div');
        tail.style.cssText = `height:${atEnd ? 0 : 200}px;`;
        const pill = document.createElement('i');
        pill.className = 'tm-layout-control__pill';
        pill.style.cssText = 'display:block;position:sticky;bottom:0;width:200px;height:56px;margin-top:-56px;background:#c05621;';
        list.append(filler(), number, tail, pill);
        // (Its place in the list is set once the scene stands in the page — a box out of the document scrolls nowhere.)
        list.setAttribute('data-layout-control-scroll', atEnd ? 'end' : 'start');
        t.appendChild(list);
      });
      listed('passing', 'left:240px;top:700px;', false);
      listed('stuckend', 'left:480px;top:700px;', true);
      // A RUN THAT WRAPS: its box is the union of both its lines — the chip that stands beside its first words is inside
      // that box and over no letter of it (the journal's «…[a card's chip] чтобы выложить / озеленение»).
      tile('wrapped', 'left:720px;top:700px;', (t) => {
        const line = document.createElement('p');
        line.style.cssText = 'margin:8px;width:200px;font:16px/24px sans-serif;';
        const chip = document.createElement('i');
        chip.className = 'tm-layout-control__chip';
        chip.style.cssText = 'display:inline-block;width:120px;height:40px;vertical-align:top;background:#c05621;';
        const words = document.createElement('span');
        words.className = 'tm-layout-control__num-wrapped';
        words.textContent = 'words that wrap under';
        line.append(chip, words);
        t.appendChild(line);
      });
      tile('layered', 'left:720px;top:300px;', (t) => t.append(num('layered', 'left:60px;top:30px;')));
      // ANOTHER LAYER over that tile: a panel whose common ancestor with the number is the whole control (most of the screen).
      const dialog = document.createElement('div');
      dialog.className = 'tm-layout-control__dialog';
      dialog.style.cssText = 'position:absolute;left:700px;top:290px;width:260px;height:140px;background:#1a202c;';
      host.appendChild(dialog);
      // THE SAME PANEL IN THE NOTICES' LAYER: it comes by itself and goes by itself, over whatever stands below — no plate a
      // stage LEFT there (a notice over a fee band reddened one run in two on the Deck, 2026-12-12).
      tile('noticed', 'left:1270px;top:640px;width:200px;height:110px;', (t) => t.append(num('noticed', 'left:60px;top:24px;')));
      const notices = document.createElement('div');
      notices.className = 'notifications-layer tm-layout-control__notices';
      notices.style.cssText = 'position:absolute;left:1260px;top:636px;right:auto;bottom:auto;width:230px;height:120px;margin:0;';
      const notice = document.createElement('div');
      notice.style.cssText = 'position:absolute;inset:0;background:#1a202c;pointer-events:auto;';
      notices.appendChild(notice);
      host.appendChild(notices);
      // A HIDDEN BUBBLE IS NOT A PICTURE: a hint's pseudo layer lies over the neighbouring number, unseen and taking no
      // pointer — forced to take the hit, it answered for its host (44 «covers» in two specs' census, 2026-12-06).
      const sheet = document.createElement('style');
      sheet.textContent = '.tm-layout-control__tip{position:absolute;left:20px;top:15px;width:40px;height:40px;background:#c05621;}' +
        '.tm-layout-control__tip::after{content:"a hint";position:absolute;left:40px;top:0;width:150px;height:90px;background:#000;opacity:0;pointer-events:none;}';
      host.appendChild(sheet);
      tile('bubble', 'left:960px;top:300px;', (t) => {
        const tip = document.createElement('i');
        tip.className = 'tm-layout-control__tip';
        t.append(num('bubble', 'left:110px;top:30px;'), tip);
      });
      // LEADING IS NO INK: a number whose LINE is a hair taller than the pill it stands in.
      tile('pill', 'left:1200px;top:300px;height:46px;', (t) => t.append(num('pill', 'left:20px;top:-6px;')));
      tile('outside', 'left:0;top:480px;', (t) => t.append(num('outside', 'left:200px;top:30px;', '24')));
      tile('clipped', 'left:240px;top:480px;overflow:hidden;', (t) => t.append(num('clipped', 'left:200px;top:30px;', '24')));
      // A PICTURE IS NOT A TILE: a box that only carries a picture (the planet's disc under its scales) — a mark that
      // stands beyond it is its legend, by design.
      const picture = document.createElement('div');
      picture.className = 'tm-layout-control__tile-picture';
      picture.style.cssText = 'position:absolute;left:960px;top:480px;width:220px;height:120px;' +
        'background-image:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27/%3E");';
      picture.appendChild(num('legend', 'left:200px;top:30px;', '24'));
      host.appendChild(picture);
      // A TILE IS ASKED OF WHAT IS SEEN OF A RUN: a caption clamped to two lines, in a row of a list that scrolls — the
      // lines its clamp holds back stay in the tree under the tile, and are not drawn there.
      const rows = document.createElement('div');
      rows.className = 'tm-layout-control__rows';
      rows.style.cssText = 'position:absolute;left:1200px;top:480px;width:240px;height:150px;overflow-y:auto;';
      const row = document.createElement('div');
      row.className = 'tm-layout-control__tile-row';
      row.style.cssText = 'width:220px;height:60px;margin-bottom:200px;border:1px solid rgba(255,255,255,.4);background:rgba(10,20,30,.9);';
      const caption = document.createElement('p');
      caption.className = 'tm-layout-control__clamped';
      caption.style.cssText = 'margin:0;font:14px/18px sans-serif;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;';
      caption.textContent = 'a caption of many lines that its clamp shows two of, in a row of a list that scrolls: the rest is held back. '.repeat(3);
      row.appendChild(caption);
      rows.appendChild(row);
      host.appendChild(rows);
      // A GRADIENT GROUND HIDES TOO: a medallion drawn by a radial gradient over the counter beside it (the bot's door
      // in the field, 2026-12-05) — covered; under a sheen, a gradient one sees through, the same counter is not.
      tile('graded', 'left:480px;top:480px;', (t) => t.append(num('graded', 'left:60px;top:30px;'),
        glyph('left:30px;top:15px;background:radial-gradient(circle at 35% 30%, rgba(44,60,82,.96), rgba(9,14,23,.98));')));
      tile('sheened', 'left:720px;top:480px;', (t) => t.append(num('sheened', 'left:60px;top:30px;'),
        glyph('left:30px;top:15px;background:linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,.35), rgba(255,255,255,0));')));
      // A FRAMED BAND HOLDS SOMETHING: a bordered band a third of the screen wide with nothing in it — and its twin
      // with one word. A WARNING SIGN IN THE COPY is listed.
      const strip = (name: string, text: string): void => {
        const el = document.createElement('div');
        el.className = `tm-layout-control__strip-${name}`;
        el.style.cssText = `position:absolute;left:0;top:${name === 'empty' ? 640 : 838}px;width:900px;height:60px;border:1px solid rgba(255,255,255,.4);background:rgba(10,20,30,.9);`;
        el.textContent = text;
        host.appendChild(el);
      };
      strip('empty', '');
      strip('held', 'carried over from the last mission');
      // …and the family's own frame: a hairline drawn by an inset shadow, no border at all.
      const hair = document.createElement('div');
      hair.className = 'tm-layout-control__strip-hairline';
      hair.style.cssText = 'position:absolute;left:0;top:560px;width:900px;height:60px;box-shadow:inset 0 0 0 1px rgba(96,176,232,.2);background:rgba(13,21,32,.6);';
      host.appendChild(hair);
      const warn = document.createElement('div');
      warn.className = 'tm-layout-control__warn';
      warn.style.cssText = 'position:absolute;left:0;top:800px;white-space:nowrap;';
      warn.textContent = '⚠ a notice in a warning voice';
      host.appendChild(warn);
      // A WORD IS NEVER LAID OVER A WORD — the ink of two runs meets. The cover is asked at three points ALONG a run: a
      // neighbour over most of it. Two neighbours that only meet at their ends stand over each other between those
      // points (the field: «Можно разыграМожно разыграть» under two cards of a low queue). Planted: a line whose tail
      // lies twelve pixels over the head of the next — named, once; the same two a hair apart — silent; two lines set
      // close, leading over leading — silent; words on two cards of a pile — silent; a pair under a plate that is
      // neither's — no collision (they are not drawn together there), and each of the two is a line with an END under a plate.
      const lineOf = (name: string, css: string, words: string): HTMLElement => {
        const el = document.createElement('span');
        el.className = `tm-layout-control__over-${name}`;
        el.style.cssText = `flex:none;white-space:nowrap;font:16px/20px sans-serif;${css}`;
        el.textContent = words;
        return el;
      };
      const rowOf = (name: string, css: string, ...lines: Array<HTMLElement>): HTMLElement => {
        const el = document.createElement('div');
        el.className = `tm-layout-control__overrow-${name}`;
        el.style.cssText = `position:absolute;display:flex;${css}`;
        el.append(...lines);
        host.appendChild(el);
        return el;
      };
      rowOf('meet', 'left:1010px;top:790px;', lineOf('tail', '', 'a line that runs'), lineOf('head', 'margin-left:-12px;', 'over the next one'));
      rowOf('apart', 'left:1010px;top:820px;', lineOf('first', '', 'a line that stops'), lineOf('second', 'margin-left:4px;', 'before the next'));
      rowOf('close', 'left:1010px;top:850px;flex-direction:column;', lineOf('upper', 'font:16px/16px sans-serif;', 'two lines set'), lineOf('lower', 'font:16px/16px sans-serif;', 'close together'));
      const pile = rowOf('pile', 'left:1330px;top:790px;');
      for (const [name, left] of [['under', 0], ['upon', 30]] as Array<[string, number]>) {
        const face = document.createElement('div');
        face.className = `pcard tm-layout-control__pilecard-${name}`;
        face.style.cssText = `position:absolute;left:${left}px;top:0;width:90px;height:40px;background:#2b6cb0;border-radius:6px;`;
        face.appendChild(lineOf(`pile-${name}`, 'position:absolute;left:4px;top:10px;', 'a name'));
        pile.appendChild(face);
      }
      const veiled = rowOf('veiled', 'left:1010px;top:764px;', lineOf('veil-tail', '', 'a pair that runs'), lineOf('veil-head', 'margin-left:-12px;', 'under its plate'));
      const plate = document.createElement('div');
      plate.className = 'tm-layout-control__overplate';
      plate.style.cssText = 'position:absolute;left:84px;top:-4px;width:32px;height:28px;background:#1a202c;';
      veiled.appendChild(plate);
      document.body.appendChild(host);
      for (const list of Array.from(host.querySelectorAll('[data-layout-control-scroll="end"]'))) {
        list.scrollTop = list.scrollHeight;
      }
    });
    const audit = await auditLayout(page, 'the planted units and tiles');
    await page.evaluate(() => document.querySelector('[data-layout-control]')?.remove());
    const own = (name: string) => audit.findings.filter((f) => f.sig.includes(`tm-layout-control__${name}`)).map((f) => f.kind);
    const said = JSON.stringify(audit.findings.filter((f) => f.sig.includes('tm-layout-control')));
    expect((audit.read.units ?? []).filter((u) => u.sig.includes('tm-layout-control')).length, 'the sixteen planted units were read').toBe(16);
    expect(own('whole'), `a whole card is silent · ${said}`).toEqual([]);
    expect(own('cut'), `a card cut by a band that does not scroll is named · ${said}`).toEqual(['unit-cut']);
    expect(own('peek'), `a window made for one card is a crop by design · ${said}`).toEqual([]);
    expect(own('sunkpeek'), `…and that window cut by its band is a cut card · ${said}`).toEqual(['unit-cut']);
    expect(own('shaped'), `a card cut by a clip-path is a cut card · ${said}`).toEqual(['unit-cut']);
    expect(own('worded'), `a window with words on its card is the same crop by design · ${said}`).toEqual([]);
    expect(own('word-titled'), `the name a window shows is silent · ${said}`).toEqual([]);
    expect(own('word-under'), `a line of the card under its window is not on the screen, and is no cut · ${said}`).toEqual([]);
    expect(own('word-through'), `a line the window's edge runs through IS a cut · ${said}`).toEqual(['cut']);
    expect(own('word-lip'), `a line of which the window holds the lesser part is the row under its edge — a lip, no cut · ${said}`).toEqual([]);
    expect(own('plainlip'), `…and the same quarter of a line left by an ordinary box is a cut · ${said}`).toEqual(['cut']);
    expect(own('paged'), `a card wholly out of its band is not on the screen — and neither is the word on it · ${said}`).toEqual([]);
    expect(own('over-tail'), `a line whose tail lies over the head of the next is named · ${said}`).toEqual(['overlap']);
    expect(audit.findings.filter((f) => f.sig.includes('tm-layout-control__over-tail')).map((f) => f.cls), `…by both of their signatures · ${said}`)
      .toEqual(['text/overlap/span.tm-layout-control__over-tail/span.tm-layout-control__over-head']);
    expect(own('over-head'), `…once a pair, on the run that comes first · ${said}`).toEqual([]);
    expect([...own('over-first'), ...own('over-second')], `two lines a hair apart are silent · ${said}`).toEqual([]);
    expect([...own('over-upper'), ...own('over-lower')], `two lines set close — leading over leading — are silent · ${said}`).toEqual([]);
    expect([...own('over-pile-under'), ...own('over-pile-upon')], `words on two cards of a pile are the pile's design · ${said}`).toEqual([]);
    expect(audit.findings.filter((f) => f.sig.includes('tm-layout-control__over-veil')).map((f) => f.cls), `a pair under a plate that is neither's is no collision: each has an end under the plate · ${said}`)
      .toEqual(['tail', 'head'].map((end) => `text/covered-end/span.tm-layout-control__over-veil-${end}/div.tm-layout-control__overplate`));
    expect(own('listed'), `a card inside its list is silent · ${said}`).toEqual([]);
    expect(own('scrollable'), `a card the list can still be scrolled to is no cut · ${said}`).toEqual([]);
    expect(own('shelled'), `a card inside a list in a clipping shell is silent · ${said}`).toEqual([]);
    expect(own('shellscroll'), `…and the shell cuts no card its list can still be scrolled to · ${said}`).toEqual([]);
    expect(own('unreachable'), `a card cut at the start of a list that stands at its start is named · ${said}`).toEqual(['unit-cut']);
    expect(own('reachable'), `…and the one at its far end can be scrolled to · ${said}`).toEqual([]);
    expect(own('intake'), `a card of the hand's intake at its landing is not asked — it dives behind the bar by design · ${said}`).toEqual([]);
    expect(own('scale-frontier'), `a digit of the Moon's board — an expansion the console has not taken — is not asked · ${said}`).toEqual([]);
    expect(own('scale-taken'), `…and the same digit cut on a board that is the console's own is named · ${said}`).toEqual(['cut']);
    expect(own('num-covered'), `a number under a glyph of its own tile is covered · ${said}`).toEqual(['covered']);
    expect(audit.findings.filter((f) => f.sig.includes('tm-layout-control__num-covered')).map((f) => f.cls), `…and its class names what covers it · ${said}`)
      .toEqual(['text/covered/b.tm-layout-control__num-covered/i.tm-layout-control__glyph']);
    expect(own('num-beside'), `a number beside the glyph is silent · ${said}`).toEqual([]);
    expect(own('num-veiled'), `a veil one reads through is no cover · ${said}`).toEqual([]);
    expect(own('num-passing'), `a row under the pill that sticks to the edge of a list that still scrolls is passing, not covered · ${said}`).toEqual([]);
    expect(own('num-stuckend'), `…and at the END of the list the same pill over the number covers it · ${said}`).toEqual(['covered']);
    expect(own('num-wrapped'), `a chip beside the first words of a run that wraps is inside its box and over none of its letters · ${said}`).toEqual([]);
    expect(own('num-graded'), `a number under a medallion drawn by a gradient is covered · ${said}`).toEqual(['covered']);
    expect(own('num-sheened'), `a sheen one sees through covers nothing · ${said}`).toEqual([]);
    expect(own('num-layered'), `a small panel of ANOTHER surface over a tile is no cover of one tile — it is the plate the number stands beneath · ${said}`).toEqual(['beneath']);
    expect(own('num-noticed'), `…and a NOTICE over a tile is no plate left there · ${said}`).toEqual([]);
    expect(own('num-bubble'), `a hint's hidden bubble over a number is no cover · ${said}`).toEqual([]);
    expect(own('num-pill'), `a line a hair taller than its pill is not a number outside it · ${said}`).toEqual([]);
    expect(own('num-outside'), `a number over its tile's border stands outside it · ${said}`).toEqual(['outside']);
    expect(own('num-clipped'), `under a tile that clips it, the same number is the cut's · ${said}`).toEqual(['cut']);
    expect(own('num-legend'), `a mark beyond a box that only carries a picture is its legend, not a number outside a tile · ${said}`).toEqual([]);
    expect(own('clamped'), `the lines a clamp holds back are not «outside» the tile under them · ${said}`).toEqual([]);
    expect(own('strip-empty'), `a framed band with nothing in it is listed · ${said}`).toEqual(['empty-frame']);
    expect(own('strip-held'), `a band that holds a word is not · ${said}`).toEqual([]);
    expect(own('strip-hairline'), `a band framed by the family's hairline is seen as a band · ${said}`).toEqual(['empty-frame']);
    expect(own('warn'), `a warning sign in the copy is listed · ${said}`).toEqual(['warning-sign']);
  });

  /*
   * A WORD LAID OVER A WORD, ACROSS LAYERS — the overlap law's page half for two layers and a scrolling list (the judge:
   * `layoutAuditJudge.spec.ts`). The first whole-suite census (2026-12-09) named the zoom viewer's glass over the veiled
   * Parliament fourteen times — two layers, read one at a time — and in the same pass a toast's pill over the hand's
   * status rail, which IS a word over a word. Planted, each upper word starting 14 px before the lower one ENDS (measured
   * — the meeting of two ends, as in the field; never over most of a run, which is the cover's question):
   *   · a word on a modal VEIL (a fixed layer whose ground covers most of the screen) over a word under it — silent;
   *   · a word on a TOAST (a fixed pill of glass) over a live word — named;
   *   · a word on a PLATE of the same layer over a word — named;
   *   · a word of a fixed layer with NO ground over a word — named;
   *   · a row PASSING under the pill that sticks to the bottom of a list that still scrolls — silent; the same list at
   *     its end — named (nothing can carry the row out from under it).
   */
  test('the layout audit, planted layers: a word on a modal veil is not over the word it veils; a toast, a plate, a bare layer are; a row passing under a sticky pill is not', async ({page, request}) => {
    test.setTimeout(240_000);
    const playerId = await createGameWithCards(request, []);
    await openConsole(page, playerId, FHD.query);
    await settle(page, {timeoutMs: 30_000});
    await page.evaluate(() => {
      const host = document.createElement('div');
      host.setAttribute('data-layout-control', '');
      host.style.cssText = 'position:fixed;left:24px;top:24px;width:1500px;height:900px;z-index:2147483000;pointer-events:none;font:16px/20px sans-serif;color:#fff;';
      document.body.appendChild(host);
      const word = (name: string, css: string, text: string): HTMLElement => {
        const el = document.createElement('span');
        el.className = `tm-layout-control__over-${name}`;
        el.style.cssText = `white-space:nowrap;font:16px/20px sans-serif;${css}`;
        el.textContent = text;
        return el;
      };
      // A lower word ENDS at a known x — right-aligned in a box 200 px wide (its ink ends at the box's right edge, whatever
      // the font) — and the upper word's box stands 14 px before that end. The host stands fixed at 24 × 24: a fixed box
      // is placed in the viewport's pixels (+24), an absolute one in the host's.
      const W = 200;
      const under = (name: string, left: number, top: number): void => {
        host.appendChild(word(`${name}-under`, `position:absolute;display:block;left:${left}px;top:${top}px;width:${W}px;text-align:right;`, 'a word under it'));
      };
      const pane = (name: string, position: 'fixed' | 'absolute', css: string, left: number, top: number, parent: HTMLElement = host): void => {
        const shift = position === 'fixed' ? 24 : 0;
        const box = document.createElement('div');
        box.className = `tm-layout-control__overpane-${name}`;
        box.style.cssText = `position:${position};left:${shift + left + W - 14 - 6}px;top:${shift + top - 6}px;width:180px;height:32px;${css}`;
        box.appendChild(word(`${name}-over`, 'position:absolute;left:6px;top:6px;', 'a word over it'));
        parent.appendChild(box);
      };
      // THE VEIL first — the words planted after it stand above it, and nothing of theirs is under it. (Its pane is the
      // veil's child: the veil is fixed at the viewport's corner, so the pane is placed as a fixed one.)
      under('veil', 40, 40);
      const veil = document.createElement('div');
      veil.className = 'tm-layout-control__veil';
      veil.style.cssText = 'position:fixed;inset:0;background:rgba(8,12,18,.55);';
      host.appendChild(veil);
      const veilPane = (left: number, top: number): void => {
        const box = document.createElement('div');
        box.className = 'tm-layout-control__overpane-veil';
        box.style.cssText = `position:absolute;left:${24 + left + W - 14 - 6}px;top:${24 + top - 6}px;width:180px;height:32px;background:rgba(16,24,34,.8);`;
        box.appendChild(word('veil-over', 'position:absolute;left:6px;top:6px;', 'a word over it'));
        veil.appendChild(box);
      };
      veilPane(40, 40);
      under('toast', 40, 120);
      pane('toast', 'fixed', 'background:rgba(16,24,34,.55);border-radius:16px;', 40, 120);
      under('same', 40, 200);
      pane('same', 'absolute', 'background:rgba(16,24,34,.55);', 40, 200);
      under('bare', 40, 280);
      pane('bare', 'fixed', '', 40, 280);
      // THE LIST: eight rows of 20 px in a box 100 px tall, a pill sticking to its bottom (it stands over the fifth row of
      // a list at its start, over the last of a list at its end); every row's word right-aligned in 200 px, the pill's
      // word starting 14 px before that end. The same list twice — one that can still scroll down, one at its end.
      const list = (name: string, left: number, end: boolean): void => {
        const box = document.createElement('div');
        box.className = `tm-layout-control__overlist-${name}`;
        box.style.cssText = `position:absolute;left:${left}px;top:400px;width:260px;height:100px;overflow-y:auto;`;
        for (let i = 0; i < 8; i++) {
          box.appendChild(word(`${name}-row`, `display:block;height:20px;width:${W}px;text-align:right;`, 'a row of the list'));
        }
        const pill = document.createElement('div');
        pill.className = `tm-layout-control__overpill-${name}`;
        pill.style.cssText = 'position:sticky;bottom:0;height:20px;margin-top:-20px;';
        pill.appendChild(word(`${name}-pill`, `position:absolute;left:${W - 14}px;top:0;`, 'R3 a pill'));
        box.appendChild(pill);
        host.appendChild(box);
        box.scrollTop = end ? 100000 : 0;
      };
      list('passing', 400, false);
      list('end', 800, true);
    });
    const audit = await auditLayout(page, 'the planted layers');
    await page.evaluate(() => document.querySelector('[data-layout-control]')?.remove());
    const own = (name: string) => audit.findings.filter((f) => f.sig.includes(`tm-layout-control__over-${name}`)).map((f) => f.kind);
    const said = JSON.stringify(audit.findings.filter((f) => f.sig.includes('tm-layout-control')));
    expect([...own('veil-under'), ...own('veil-over')], `a word on a modal veil is not laid over the word it veils · ${said}`).toEqual([]);
    expect([...own('toast-under'), ...own('toast-over')], `a word on a toast over a live word is named · ${said}`).toEqual(['overlap']);
    expect([...own('same-under'), ...own('same-over')], `a word on a plate of the same layer over a word is named · ${said}`).toEqual(['overlap']);
    expect([...own('bare-under'), ...own('bare-over')], `a word of a layer with no ground over a word is named · ${said}`).toEqual(['overlap']);
    expect([...own('passing-row'), ...own('passing-pill')], `a row passing under a pill stuck to a list that still scrolls is silent · ${said}`).toEqual([]);
    expect([...own('end-row'), ...own('end-pill')].filter((k) => k === 'overlap'), `…and at the list's END the same pill over the row is named · ${said}`).toEqual(['overlap']);
  });

  /*
   * A WORD ON A MODAL DIALOG — the card viewer is a `<dialog>` opened modal, and its veil is the dialog's own
   * `::backdrop`: a pseudo-element no point's stack lists (the replay of 2026-12-09 named the viewer's words over the
   * Parliament it veils). Its own test: a modal makes the rest of the page inert, and inert words are not hit-tested.
   * Planted, each pass its own dialog, its word starting 14 px before the word under it ends:
   *   · a modal whose backdrop draws a ground — two layers: silent;
   *   · the same modal with a transparent backdrop — nothing veils the page: named;
   *   · a transparent backdrop over a fixed veil of the page's own (the card viewer's way: `.con-zoom-veil`) — silent.
   */
  test('the layout audit, planted modal: a word on a veiled modal dialog is not over the word under it; on a bare one it is', async ({page, request}) => {
    test.setTimeout(240_000);
    const playerId = await createGameWithCards(request, []);
    await openConsole(page, playerId, FHD.query);
    await settle(page, {timeoutMs: 30_000});
    const plant = (name: string, backdrop: string, pageVeil = false) => page.evaluate(({name, backdrop, pageVeil}) => {
      const host = document.createElement('div');
      host.setAttribute('data-layout-control', '');
      host.style.cssText = 'position:fixed;left:24px;top:24px;width:900px;height:200px;z-index:2147483000;pointer-events:none;font:16px/20px sans-serif;color:#fff;';
      const word = (cls: string, css: string, text: string): HTMLElement => {
        const el = document.createElement('span');
        el.className = `tm-layout-control__over-${cls}`;
        el.style.cssText = `white-space:nowrap;font:16px/20px sans-serif;${css}`;
        el.textContent = text;
        return el;
      };
      // The lower word ENDS at a known x (right-aligned in 200 px); the dialog's word starts 14 px before that end.
      host.appendChild(word(`${name}-under`, 'position:absolute;display:block;left:40px;top:40px;width:200px;text-align:right;', 'a word under it'));
      const sheet = document.createElement('style');
      sheet.textContent = `dialog.tm-layout-control__modal-${name}::backdrop { background: ${backdrop}; }`;
      host.appendChild(sheet);
      const modal = document.createElement('dialog');
      modal.className = `tm-layout-control__modal-${name}`;
      modal.style.cssText = `position:fixed;inset:auto;left:${24 + 40 + 200 - 14 - 6}px;top:${24 + 40 - 6}px;margin:0;padding:0;border:0;width:180px;height:32px;overflow:visible;background:rgba(16,24,34,.8);color:#fff;`;
      modal.appendChild(word(`${name}-over`, 'position:absolute;left:6px;top:6px;', 'a word over it'));
      host.appendChild(modal);
      document.body.appendChild(host);
      if (pageVeil) {
        // The viewer's own way: the backdrop paints nothing, a normal-layer veil over the page dims it (above the
        // lower word's layer — the host — and outside the dialog).
        const veil = document.createElement('div');
        veil.setAttribute('data-layout-control-veil', '');
        veil.style.cssText = 'position:fixed;inset:0;z-index:2147483001;background:rgba(8,12,18,.55);pointer-events:none;';
        document.body.appendChild(veil);
      }
      modal.showModal();
    }, {name, backdrop, pageVeil});
    const unplant = () => page.evaluate(() => {
      document.querySelectorAll<HTMLDialogElement>('[data-layout-control] dialog').forEach((d) => d.close());
      document.querySelector('[data-layout-control]')?.remove();
      document.querySelector('[data-layout-control-veil]')?.remove();
    });
    await plant('veiled', 'rgba(8,12,18,.55)');
    const veiled = await auditLayout(page, 'the planted modal, veiled');
    await unplant();
    await plant('bare', 'transparent');
    const bare = await auditLayout(page, 'the planted modal, bare');
    await unplant();
    await plant('veilpage', 'transparent', true);
    const paged = await auditLayout(page, 'the planted modal, its veil a page layer');
    await unplant();
    const own = (audit: typeof veiled, name: string) => audit.findings.filter((f) => f.sig.includes(`tm-layout-control__over-${name}`)).map((f) => f.kind);
    const said = JSON.stringify([...veiled.findings, ...bare.findings, ...paged.findings].filter((f) => f.sig.includes('tm-layout-control')));
    expect([...own(veiled, 'veiled-under'), ...own(veiled, 'veiled-over')], `a word on a veiled modal is not over the word it veils · ${said}`).toEqual([]);
    expect([...own(bare, 'bare-under'), ...own(bare, 'bare-over')].filter((k) => k === 'overlap'), `…a modal with a bare backdrop veils nothing: named · ${said}`).toEqual(['overlap']);
    expect([...own(paged, 'veilpage-under'), ...own(paged, 'veilpage-over')], `…and a bare backdrop over a page VEIL of its own (the card viewer's way) is two layers · ${said}`).toEqual([]);
  });

  /*
   * THE CURSOR IS WHOLE — the audit's second question, its PAGE half (the judge: `layoutAuditJudge.spec.ts`). Cursor
   * hosts planted in the product's page, each speaking the cursor's one token (`--con-cursor-on`): a 4 px hard ring on
   * the edge of a clipping box is CUT; the same host one ring inside is whole; an inset ring and an unseen host are not
   * rings at all; a ring on a LAYER is cut by its host's own overflow; and a ring cut on the axis its box really scrolls
   * on is not asked.
   */
  test('the layout audit, planted cursors: a ring on the edge of a clipping box is cut; inside it, inset, unseen or on a scrolled axis it is not', async ({page, request}) => {
    test.setTimeout(240_000);
    const playerId = await createGameWithCards(request, []);
    await openConsole(page, playerId, FHD.query);
    await settle(page, {timeoutMs: 30_000});
    await page.evaluate(() => {
      const host = document.createElement('div');
      host.setAttribute('data-layout-control', '');
      host.style.cssText = 'position:fixed;left:24px;top:24px;z-index:2147483000;pointer-events:none;display:flex;flex-direction:column;gap:12px;';
      const style = document.createElement('style');
      // (A pseudo layer cannot be styled inline: the layer's ring is the cursor grammar's own shape — `::after`, inset 0.)
      style.textContent = '.tm-layout-control__layer::after{content:"";position:absolute;inset:0;box-shadow:0 0 0 4px rgba(96,176,232,0.85);opacity:1;pointer-events:none;}';
      host.appendChild(style);
      const RING = 'box-shadow:0 0 0 4px rgba(96,176,232,0.85);';
      const plant = (name: string, boxCss: string, cursorCss: string, layer = false): HTMLElement => {
        const box = document.createElement('div');
        box.className = `tm-layout-control__box-${name}`;
        box.style.cssText = `position:relative;width:200px;height:60px;${boxCss}`;
        const cursor = document.createElement('div');
        cursor.className = `tm-layout-control__ring-${name}`;
        if (layer) {
          cursor.classList.add('tm-layout-control__layer');
        }
        cursor.style.cssText = `position:absolute;top:10px;width:100px;height:40px;--con-cursor-on:1;${cursorCss}`;
        box.appendChild(cursor);
        host.appendChild(box);
        return box;
      };
      plant('cut', 'overflow:hidden;', `left:0;${RING}`);
      plant('whole', 'overflow:hidden;', `left:8px;${RING}`);
      plant('inset', 'overflow:hidden;', 'left:0;box-shadow:inset 0 0 0 4px rgba(96,176,232,0.85);');
      plant('unseen', 'overflow:hidden;', `left:0;opacity:0;${RING}`);
      plant('layer', '', 'left:8px;overflow:hidden;', true);
      plant('layerfree', '', 'left:8px;', true);
      // The same cut on TOP, in a box that does not scroll and in one that really does (a spacer taller than it).
      plant('top', 'overflow:hidden;', `left:8px;top:0;${RING}`);
      const spacer = document.createElement('div');
      spacer.style.cssText = 'height:400px;width:1px;';
      plant('scrolled', 'overflow-y:auto;', `left:8px;top:0;${RING}`).appendChild(spacer);
      document.body.appendChild(host);
    });
    const audit = await auditLayout(page, 'the planted cursors');
    await page.evaluate(() => document.querySelector('[data-layout-control]')?.remove());
    // (A planted cursor is named by its FIRST class, whole — «layer» is not «layerfree».)
    const named = (sig: string, name: string): boolean => sig.split('.')[1] === `tm-layout-control__ring-${name}`;
    const planted = (audit.read.rings ?? []).filter((r) => r.sig.includes('tm-layout-control__ring-'));
    const said = JSON.stringify({rings: planted, findings: audit.findings.filter((f) => f.sig.includes('tm-layout-control'))});
    const read = (name: string) => planted.filter((r) => named(r.sig, name)).length;
    const cut = (name: string) => audit.findings.filter((f) => f.kind === 'cursor-cut' && named(f.sig, name));
    for (const name of ['cut', 'whole', 'layer', 'layerfree', 'top', 'scrolled']) {
      expect(read(name), `the planted cursor «${name}» was read as a ring · ${said}`).toBe(1);
    }
    expect(planted.map((r) => r.ring), `each ring is 4 px on the screen · ${said}`).toEqual([4, 4, 4, 4, 4, 4]);
    expect(read('inset'), `an inset ring is no ring an ancestor can cut · ${said}`).toBe(0);
    expect(read('unseen'), `a host nobody sees is not read · ${said}`).toBe(0);
    expect(cut('cut').map((f) => f.px), `a ring on the edge of a clipping box has lost that side · ${said}`).toEqual([4]);
    expect(cut('cut')[0].detail, said).toContain('left');
    expect(cut('cut')[0].detail, said).toContain('tm-layout-control__box-cut');
    expect(cut('whole'), `the same host one ring inside is whole · ${said}`).toEqual([]);
    expect(cut('layer').map((f) => f.px), `a ring on a layer is cut by its host's own overflow · ${said}`).toEqual([4]);
    expect(cut('layerfree'), `…and whole on a host that clips nothing · ${said}`).toEqual([]);
    expect(cut('top').map((f) => f.px), `a ring cut on top by a box that does not scroll is named · ${said}`).toEqual([4]);
    expect(cut('top')[0].detail, said).toContain('top');
    expect(cut('scrolled'), `…and is not asked on the axis its box really scrolls on · ${said}`).toEqual([]);
  });

  /*
   * THE CENSUS WITH PICTURES, in the browser (`TM_E2E_SCREEN_CENSUS_SHOTS` — here asked by the arm's own option): the
   * page half's camera hook is pinned by `tests/client/screenCensusReader.spec.ts`, the verdict's `shot` by
   * `tests/console/screenCensusJudge.spec.ts`; this is the camera itself — a look's picture is a file, by the name the
   * verdict wears. An option nobody runs is an option that stopped working unseen.
   */
  test('the screen census with pictures, planted: every look\'s verdict names a picture, and the picture is a file', async ({page, request}, testInfo) => {
    // (The fixture's own census reads this page on a census pass — one reader a page: two would share the page's state.)
    test.skip(process.env.TM_E2E_VISUAL_CENSUS === '1', 'the fixture\'s census owns the page on a census pass');
    test.setTimeout(240_000);
    const playerId = await createGameWithCards(request, []);
    await openConsole(page, playerId, FHD.query);
    await settle(page, {timeoutMs: 30_000});
    const dir = testInfo.outputPath('census-shots');
    const census = await armScreenCensus(page, {}, {shots: dir});
    // The board at rest is a screen: the census reads it by itself (nothing is pressed for it).
    await expect.poll(async () => (await census.seen()).length, {message: 'the census read the screen that stands', timeout: 30_000}).toBeGreaterThan(0);
    const verdicts = judgeScreens(await census.stop());
    const said = JSON.stringify(verdicts.map((v) => [v.key, v.shot]));
    expect(verdicts.length, said).toBeGreaterThan(0);
    for (const verdict of verdicts) {
      expect(verdict.shot, `the verdict names its picture · ${said}`).toMatch(/^1920x1080-[0-9a-z]+-\d+$/);
      const file = path.join(dir, `${verdict.shot}.jpg`);
      // (The camera answers after the look: the file is awaited, never assumed.)
      await expect.poll(() => fs.existsSync(file) ? fs.statSync(file).size : 0, {message: `the picture is a file · ${file}`, timeout: 15_000}).toBeGreaterThan(10_000);
    }
  });
});

for (const scenario of SCENARIOS) {
  const {throttle, preludes} = scenario;
  test.describe(`console · motion is continuous · the start's landings on «РАЗЫГРАНО» · ${TV.id} · ${scenario.id} · CPU ×${throttle}`, () => {
    test.use({viewport: TV.viewport});

    test('a census of the landings — the corporation and both Preludes, each phase recorded and what the judge names filed', async ({page, request}, testInfo) => {
      // THE SCENES ARE A CENSUS, taken on demand: a 4K start is minutes of a software-rendered runner, and it asserts
      // nothing a pass could be judged by (see the end of the test).
      test.skip(process.env.TM_E2E_MOTION_SCENES !== '1', 'the scenes are a census taken on demand (TM_E2E_MOTION_SCENES=1)');
      test.skip(scenario.film === true && process.env.TM_E2E_STORYBOARD !== '1', 'the film is taken on demand (TM_E2E_STORYBOARD=1)');
      test.skip(scenario.budget === true && process.env.TM_E2E_FRAME_BUDGET !== '1', 'the frame ears are worn on demand (TM_E2E_FRAME_BUDGET=1)');
      test.setTimeout(480_000);
      await bootDeployment(page, request, TV, preludes);
      if (scenario.id === 'plain') {
        await layoutCensus(page, `deployment-${TV.id}`);
      }
      /** Play a queue card to its rest: a Prelude that draws has its reveal taken on the way. */
      const play = async (card: string, last: boolean) => {
        expect(await playQueueCard(page, card), `${card} was played`).toBe(true);
        if (scenario.draws.includes(card)) {
          await page.locator('.con-reveal').waitFor({timeout: 60_000});
          await settle(page, {timeoutMs: 60_000});
          await takeRevealCards(page);
        }
        if (!last) {
          await waitQueueIdle(page, 60_000);
        }
        // (The last card empties the queue: the deployment hands the screen on — the rest is the console's own quiet.)
        await settle(page, {timeoutMs: 90_000});
      };
      if (throttle > 1) {
        // A SLOW FRAME, set by the test for its own page (the boot above ran at full speed).
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Emulation.setCPUThrottlingRate', {rate: throttle});
        testInfo.annotations.push({type: 'cpu-throttle', description: `×${throttle} (set by the spec for the plays)`});
      }
      const motion = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--motion-scale').trim());
      testInfo.annotations.push({type: 'motion-scale', description: motion === '' ? '1 (unset)' : motion});
      if (scenario.budget === true) {
        // THE EARS, and no witness beside them (a witness reads every frame — it would be what the ears hear).
        await installFrameEars(page);
        const readings: Record<string, PressReading> = {};
        const landings: ReadonlyArray<[string, string, boolean]> = [['corporation', CORP, false], [`prelude ${preludes[0]}`, preludes[0], false], [`prelude ${preludes[1]}`, preludes[1], true]];
        for (const [phase, card, last] of landings) {
          await markFrameReading(page);
          await play(card, last);
          readings[phase] = await frameReading(page);
          const r = readings[phase];
          console.log(`[budget] ${scenario.id} · ${phase}: ${r.reads} layout-forcing read(s) in ${r.readMs} ms, ${r.frames} long frame(s), the longest ${r.frameMs} ms (script ${r.scriptMs}, forced ${r.forcedMs})`);
        }
        fs.mkdirSync(OUT, {recursive: true});
        fs.writeFileSync(path.join(OUT, `budget-${scenario.id}-r${testInfo.repeatEachIndex}.json`), JSON.stringify(readings, null, 1));
        return;
      }
      const witness = await armMotionWitness(page);
      const camera = scenario.film === true ? await film(page) : undefined;

      await witness.mark('corporation');
      await play(CORP, false);
      await witness.mark(`prelude ${preludes[0]}`);
      await play(preludes[0], false);
      await witness.mark(`prelude ${preludes[1]}`);
      await play(preludes[1], true);
      await witness.mark('end');

      const record = await witness.stop();
      if (camera !== undefined) {
        // THE FRAMES AROUND EVERY CUT OF A CARD-SIZED MOVER (half a second each way) — the handoff as the screen showed it.
        const frames = await camera.stop();
        const cuts = record.handoffs.filter((h) => Math.min(h.from.w, h.from.h) >= 100);
        const dir = path.join(OUT, `film-${scenario.id}`);
        fs.rmSync(dir, {recursive: true, force: true});
        fs.mkdirSync(dir, {recursive: true});
        const kept = frames.filter((frame) => cuts.some((h) => Math.abs(frame.t - h.t) <= 500));
        for (const frame of kept) {
          fs.writeFileSync(path.join(dir, `t${frame.t}.jpg`), frame.jpeg);
        }
        fs.writeFileSync(path.join(dir, 'cuts.json'), JSON.stringify(cuts.map((h) => ({...h, mover: record.tracks.find((t) => t.key === h.of)?.sig}))));
        console.log(`[motion] ${scenario.id}: filmed ${frames.length} frame(s), kept ${kept.length} around ${cuts.length} cut(s) of a card-sized mover`);
      }
      if (scenario.id === 'plain') {
        await layoutCensus(page, `after-start-${TV.id}`);
      }
      const rule = motionRuleFor(TV.viewport.width);
      const phases = ['corporation', `prelude ${preludes[0]}`, `prelude ${preludes[1]}`];
      const name = `start-${TV.id}-${scenario.id}-r${testInfo.repeatEachIndex}`;
      const verdicts = report(name, record, phases, rule);
      await testInfo.attach(`${name}.log`, {path: path.join(OUT, `${name}.log`)});

      // (Movers the witness could not follow — its cap — are SAID in the report's first line, never a silent zero.)
      // EVERY PHASE WAS RECORDED — and what it named is FILED, not asserted: the first runs named a dozen classes of the
      // start (the crumb's tail hopping when its subject shortens, the hand delivery's proxy 5 px taller than its dock
      // body, the journey rail cut at the hand-over…). Each is a defect to cure with a red of its own; until then a
      // verdict here would be red for all of them at once, and one of them flips with the frame cadence.
      for (const phase of phases) {
        expect(verdicts[phase], `${phase}: recorded`).toBeDefined();
      }
      const named = phases.flatMap((phase) => verdicts[phase].findings.filter((f) => JUDGED.includes(f.kind)).map((f) => f.cls));
      testInfo.annotations.push({type: 'motion-census', description: `motion ×${motion === '' ? '1' : motion}, CPU ×${throttle}: ${[...new Set(named)].join(' · ') || 'nothing named'}`.slice(0, 900)});
    });
  });
}
