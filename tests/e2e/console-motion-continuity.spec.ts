import * as fs from 'fs';
import * as path from 'path';
import {test, expect, Page, APIRequestContext} from './consoleTest';
import {
  createGameWithCards, openConsole, pickCards, playQueueCard, settle, soloGameConfig, submitSummary, takeRevealCards, waitQueueIdle, walkToSummary,
} from './consoleStart';
import {armMotionWitness, MotionControl, playMotionControl} from './motionContinuity';
import {auditLayout} from './layoutAudit';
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
      const plant = (name: string, boxCss: string, text: string): void => {
        const box = document.createElement('div');
        box.className = `tm-layout-control__${name}`;
        box.style.cssText = boxCss;
        const label = document.createElement('span');
        label.className = `tm-layout-control__${name}-text`;
        label.textContent = text;
        box.appendChild(label);
        host.appendChild(box);
      };
      plant('fits', 'width:400px;overflow:hidden;white-space:nowrap;', 'a label that fits its box');
      plant('cut', 'width:60px;overflow:hidden;white-space:nowrap;', 'a label far wider than its box');
      plant('ellipsis', 'width:60px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;', 'a label far wider than its box');
      plant('off', 'position:fixed;left:-40px;top:200px;white-space:nowrap;', 'a label that begins left of the screen');
      // TEXT HIDDEN ON PURPOSE (the visually-hidden pattern: words for a reader of the document, not of the screen) —
      // a box of one pixel by one pixel that clips on both axes. It paints nothing; nothing of it is cut.
      plant('veiled', 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;', 'words the screen draws as glyphs');
      // …and its neighbour in law: a column collapsed on ONE axis (no width, a row's height) — the worst cut there is.
      plant('collapsed', 'width:0;height:20px;overflow:hidden;white-space:nowrap;', 'a label in a column with no width');
      document.body.appendChild(host);
    });
    const audit = await auditLayout(page, 'the planted labels');
    await page.evaluate(() => document.querySelector('[data-layout-control]')?.remove());
    const own = (name: string) => audit.findings.filter((f) => f.sig.includes(`tm-layout-control__${name}`)).map((f) => f.kind);
    const said = JSON.stringify(audit.findings.filter((f) => f.sig.includes('tm-layout-control')));
    const read = audit.read.texts.filter((t) => t.sig.includes('tm-layout-control')).length;
    expect(read, 'the six planted labels were read').toBe(6);
    expect(own('fits'), `a label that fits is silent · ${said}`).toEqual([]);
    expect(own('cut'), `a label wider than a clipping box is a cut · ${said}`).toEqual(['cut']);
    expect(own('ellipsis'), `…and an ellipsis under \`text-overflow\` · ${said}`).toEqual(['ellipsis']);
    expect(own('off'), `a label past the screen's edge is off-screen · ${said}`).toEqual(['off-screen']);
    expect(own('veiled'), `text hidden on purpose is not cut · ${said}`).toEqual([]);
    expect(hiddenCount({...audit.read, texts: audit.read.texts.filter((t) => t.sig.includes('tm-layout-control'))}), 'and the read counts it').toBe(1);
    expect(own('collapsed'), `a column collapsed on one axis is a cut · ${said}`).toEqual(['cut']);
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
