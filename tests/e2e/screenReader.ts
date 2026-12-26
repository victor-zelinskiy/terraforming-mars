import type {LayoutRead} from './layoutAuditJudge';

/**
 * THE PAGE HALF OF THE SCREEN CENSUS (`screenCensus.ts` arms it and judges what it read) — the look the census takes of
 * the page once a frame. It imports nothing of the runner: the client suite plays it on a document whose clock and pad
 * are scripted (`tests/client/screenCensusReader.spec.ts`).
 */
export type ScreenSeen = {
  /** What stood on the screen: `<viewport> | <surfaces> | <scene> | <crumb>`. */
  key: string,
  /** The census's own frame count at the read. */
  f: number,
  /** Read while something still moved (a scene that never rests) — its runs in flight are not at their place. */
  moving: boolean,
  /** The SECOND look of a screen read while moving (`confirmMs` after the first): what both looks name is HELD. */
  confirm?: boolean,
  /** The PICTURE of this look, by its name — only on a pass that asked for pictures (`TM_E2E_SCREEN_CENSUS_SHOTS`). */
  shot?: string,
  /**
   * WHAT THE LOOK SAW, BY COMPONENT — the BEM blocks (a class up to its first `__` / `--`) of every element drawn at the
   * read, sorted. The coverage map reads them (`scripts/census-coverage.mjs`: which component a pass ever stood on, on
   * which frame) — a screen no pass reaches is a screen no audit asks.
   */
  blocks?: Array<string>,
  /**
   * …AND BY STATE — the elements and the modifiers (`con-dact__name`, `con-dact--ready`) drawn at this look and at no earlier
   * look of this document under the profile (at rest, and moving, told apart): a component is stood on long before every
   * state of it is, and a state no pass reaches is looked at by nobody. The states' map reads them
   * (`scripts/ci/censusCoverage.mjs --states`).
   */
  states?: Array<string>,
  /**
   * THE LAYOUT PROFILE that drew the screen (`html.con-profile-<name>` — `consoleLayoutProfile.ts`): `tv` is the 4K mode
   * on ANY viewport (the field's 1920×1080 page and the couch's 3840×2160 lay out one logical space). Said on a first look.
   */
  profile?: string,
  /**
   * A FLIGHT LOOK (`flights` of the config): no screen was read — a declared motion layer was DRAWN on this frame, for
   * the first time in this document under this profile. `blocks` names it; `read` is empty (a flight is not audited
   * here: the motion witness is its audit). The coverage map counts it as the layer drawn moving.
   */
  flight?: boolean,
  read: LayoutRead,
};
export type ScreenCensusConfig = {
  /** Frames with no live mover before a screen is «at rest». */
  restFrames: number,
  /** A key that stood this long (ms) without ever resting is read as it is. */
  standMs: number,
  /** …and a key that wears a SCENE (a scene holds the screen for a beat, never for a rest) — this long. */
  sceneStandMs: number,
  /** A screen read while moving is looked at once more, this long (ms) after — if it still stands. */
  confirmMs: number,
  /** Keys read per document — past it the census says nothing more. */
  maxScreens: number,
  /** Runs of text per read. */
  max: number,
  units: string,
  unitsNotAsked: string,
  /**
   * The blocks of the DECLARED motion layers (`coverageExemptions.json`, kind `motion`). A flight is over long before a
   * moving screen's stand (`standMs`): the screen looks never met the armed effect's flight or the colony city's landing
   * on any frame, and the coverage map listed them as never drawn. Each frame asks whether one is drawn — the first
   * time per profile it is, a FLIGHT LOOK says so.
   */
  flights?: ReadonlyArray<string>,
};

/** The page's look — self-contained (it is serialized). `null`: nothing new to say. */
export function screenReader(args: ScreenCensusConfig): ScreenSeen | null {
  type State = {key: string, sinceT: number, still: number, read: Record<string, number>, restRead: Record<string, boolean>, n: number, max: number, frame: number, ft: number, pressed: boolean, hooked: boolean, pad: string, owedKey: string, owedAt: number, flown: Record<string, boolean>, stood: Record<string, boolean>, asked: '' | 'm' | 'r'};
  const w = window as unknown as {
    __tmScreens?: State,
    __tmMotion?: {live?: {size: number}},
    __tmLayoutRead?: (a: {max: number, units: string, unitsNotAsked: string}) => LayoutRead,
    __tmCensusShot?: (name: string) => unknown,
  };
  const now = Number(document.timeline?.currentTime ?? performance.now());
  const s = (w.__tmScreens ??= {key: '', sinceT: now, still: 0, read: {}, restRead: {}, n: 0, max: args.maxScreens, frame: 0, ft: -1, pressed: false, hooked: false, pad: '', owedKey: '', owedAt: 0, flown: {}, stood: {}, asked: ''});
  // A SCREEN AFTER A PRESS IS ANOTHER STATE OF IT (a notice that surfaces under the button that was pressed wears the
  // same crumb): a key already read is read again once the page rests after a press — three times at most.
  const pressed = (): void => {
    s.pressed = true;
    s.still = 0; // (a press begins a new rest, and a new stand: the read waits for the page to answer it)
    s.asked = '';
    s.sinceT = Number(document.timeline?.currentTime ?? performance.now());
  };
  if (!s.hooked) {
    s.hooked = true;
    window.addEventListener('keydown', pressed, {capture: true, passive: true});
  }
  if (now === s.ft) {
    return null; // one look a frame
  }
  s.ft = now;
  s.frame++;
  s.max = args.maxScreens;
  // A PAD's PRESS IS A PRESS TOO — and it is no event: the page POLLS its pad (the pilot's pad hands,
  // `tests/testing/padHands.ts`). The census hears it by the hardware's own word that its state moved — the pad's
  // TIMESTAMP — and it NEVER reads a button: a read of a button's state is what lets the pilot's press go, and a look
  // that took it would take the press away from the product.
  let stamp = '';
  for (const pad of typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : []) {
    if (pad !== null && pad !== undefined && typeof pad.timestamp === 'number') {
      stamp += `${pad.index}:${pad.timestamp};`;
    }
  }
  if (stamp !== s.pad) {
    s.pad = stamp;
    pressed();
  }
  if (w.__tmLayoutRead === undefined || document.querySelector('.boot-loader, .con-load') !== null) {
    return null;
  }
  // (A block is DRAWN when its element is: `checkVisibility` — no box, `visibility: hidden`, a `content-visibility` skip
  // are not drawn. A document with no layout to ask — the client suite's — counts every element.)
  const drawn = (el: Element): boolean => {
    const ask = (el as Element & {checkVisibility?: (o: Record<string, boolean>) => boolean}).checkVisibility;
    return typeof ask !== 'function' || ask.call(el, {visibilityProperty: true, checkVisibilityCSS: true});
  };
  const profileNow = Array.from(document.documentElement.classList).find((c) => c.startsWith('con-profile-'))?.slice('con-profile-'.length);
  // A FLIGHT IS REACHED WHERE A FRAME DREW IT: a declared motion layer drawn for the first time (per profile) is said
  // at once — a look of its own, no screen read, never counted against the screens' bound.
  for (const block of args.flights ?? []) {
    const mark = `${block}|${profileNow ?? ''}`;
    if (s.flown[mark] === true) {
      continue;
    }
    // (The layer's ROOT wears its block — the coverage map knows a component by it: one class query a frame, never a
    // substring scan of the page.)
    if (!Array.from(document.body.getElementsByClassName(block)).some(drawn)) {
      continue;
    }
    s.flown[mark] = true;
    return {
      key: `${window.innerWidth}×${window.innerHeight} | flight |  | `, f: s.frame, moving: true, flight: true, blocks: [block],
      ...(profileNow !== undefined ? {profile: profileNow} : {}),
      read: {viewport: [window.innerWidth, window.innerHeight], page: [0, 0], texts: [], skipped: 0},
    };
  }
  if (s.n >= args.maxScreens) {
    return null;
  }
  // WHAT STANDS ON THE SCREEN — never what it shows: a key that followed the content would be a new screen every frame.
  const root = document.querySelector('.con-root');
  const surfaces = Array.from(document.querySelectorAll('[data-motion-surface]'))
    .map((el) => el.getAttribute('data-motion-surface') ?? '').filter((v) => v !== '').sort().join('+');
  const scene = root === null ? '' : Array.from(root.classList).filter((c) => /--(?:terraformed|finale|endgame|generation|scene|planet-focus|board-peek)/.test(c)).sort().join('+');
  const stage = Array.from(document.querySelectorAll('[data-terraformed-phase], [data-sitting-stage]'))
    .map((el) => el.getAttribute('data-terraformed-phase') ?? el.getAttribute('data-sitting-stage') ?? '').join('+');
  // (THE CAMERA of a scene is part of what stands: the board's planet focus entering, HELD, leaving — a scene's held
  // frame is a screen of its own, never a point of the flight into it.)
  const camera = Array.from(document.querySelector('.con-board')?.classList ?? []).filter((c) => /--pfocus/.test(c)).map((c) => c.replace(/^.*--/, '')).sort().join('+');
  const crumb = (document.querySelector('.con-wshead')?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
  // (THE PANE A SURFACE SHOWS is part of what stands — a tab of the endgame overview is a screen of its own, never the
  // same screen re-read: a surface with panes says which one stands on its `data-screen-pane`.)
  const pane = Array.from(document.querySelectorAll('[data-screen-pane]')).map((el) => el.getAttribute('data-screen-pane') ?? '').filter((v) => v !== '').join('+');
  const held = [scene, stage, camera].filter((v) => v !== '').join(' ');
  const key = `${window.innerWidth}×${window.innerHeight} | ${surfaces} | ${held} | ${crumb}${pane === '' ? '' : ` · ${pane}`}`;
  // (A block is DRAWN when its element is — `drawn`. The page's own flags on `<html>` / `<body>` — the profile, the mode —
  // are no component: only what stands INSIDE the body.)
  const drawnNow = (moving: boolean): {blocks: Array<string>, states: Array<string>} => {
    const out = new Set<string>();
    const states = new Set<string>();
    for (const el of Array.from(document.body.querySelectorAll('[class]'))) {
      if (!drawn(el)) {
        continue;
      }
      for (const c of Array.from(el.classList)) {
        const block = c.split(/__|--/)[0];
        if (/^[a-z][a-z0-9-]*[a-z0-9]$/.test(block)) {
          out.add(block);
          // (Said once a document: a suite's census names a state where it is first met, never on every screen after it.)
          const mark = `${profileNow ?? ''}|${moving ? 'm' : ''}|${c}`;
          if (c.length > block.length && s.stood[mark] !== true) {
            s.stood[mark] = true;
            states.add(c);
          }
        }
      }
    }
    return {blocks: Array.from(out).sort(), states: Array.from(states).sort()};
  };
  /** Does the page draw a state of the console no look of this document stood on? (Asked of what the looks have not named yet.) */
  const drawsNew = (moving: boolean): boolean => Array.from(document.body.querySelectorAll('[class]')).some((el) =>
    Array.from(el.classList).some((c) => /^(?:con|cm|cleg|ccard)[a-z0-9-]*(?:__|--)/.test(c) && s.stood[`${profileNow ?? ''}|${moving ? 'm' : ''}|${c}`] !== true) && drawn(el));
  const look = (moving: boolean, confirm: boolean): ScreenSeen => {
    s.n++;
    const read = w.__tmLayoutRead!({max: args.max, units: args.units, unitsNotAsked: args.unitsNotAsked});
    // «WALK IT AGAIN, WITH PICTURES»: a pass that asked for them planted a camera (`screenCensus.ts`); the look names
    // its picture and asks for it AFTER its read — a camera that fails, or is slow, costs the look nothing.
    let shot: string | undefined;
    if (typeof w.__tmCensusShot === 'function') {
      shot = `${window.innerWidth}x${window.innerHeight}-${Date.now().toString(36)}-${s.n}`;
      try {
        void w.__tmCensusShot(shot);
      } catch {
        shot = undefined;
      }
    }
    // (A second look is its first look's: what was drawn is said once.)
    return {key, f: s.frame, moving, ...(confirm ? {confirm} : {...drawnNow(moving), ...(profileNow !== undefined ? {profile: profileNow} : {})}), ...(shot !== undefined ? {shot} : {}), read};
  };
  if (key !== s.key) {
    s.key = key;
    s.sinceT = now;
    s.still = 0;
    s.asked = '';
    s.owedKey = ''; // (the screen a second look was owed to is gone: its first look stays unconfirmed, and is said so)
    return null;
  }
  // THE SECOND LOOK of a screen read while moving: what a motion carries across an edge is elsewhere by now, what the
  // screen HOLDS cut is where it was. (Owed to this key alone — a key that changed took the debt with it.)
  if (s.owedKey === key) {
    if (now < s.owedAt) {
      return null;
    }
    s.owedKey = '';
    return look(true, true);
  }
  const reads = s.read[key] ?? 0;
  s.still = (w.__tmMotion?.live?.size ?? 0) > 0 ? 0 : s.still + 1;
  s.asked = s.asked === 'r' && s.still === 0 ? '' : s.asked;
  const rested = s.still >= args.restFrames;
  // (A KEY READ ONLY WHILE MOVING IS READ ONCE MORE AT REST. A scene's key is read a beat into it; a browse that stands
  // under a scene's class — the endgame overview under `con-root--endgame` — was read at that beat, while its pane still
  // slid, and never again: no surface of it was ever asked at rest, 2026-12-10.)
  if (reads >= 3 || (reads > 0 && !s.pressed && (s.restRead[key] === true || !rested))) {
    // (…BUT A STATE NOBODY STOOD ON IS WORTH A LOOK, WHATEVER THE KEY'S COUNT. Every screen before a game wore one key — the menu,
    // the creator's four decks, the maps, the lobby have no crumb: three reads were spent on the way in, and the map showcase was
    // walked on the couch's frame by its own spec with the census blind beside it, 2026-12-25. Asked once a rest, and once of a page that stands and never rests.)
    // (…AND ONCE IN THIRTY FRAMES OF A REST THAT GOES ON: a state may come BY ITSELF and without a motion — an answer of the server, a tab turned by a
    // click. The refusal of a campaign stood 1.5 s in the place of its waiting line, at rest, and nobody looked, 2026-12-26.)
    const standing = rested ? 'r' : now - s.sinceT >= (held === '' ? args.standMs : args.sceneStandMs) ? 'm' : '';
    if (standing === '' || (s.asked === standing && (standing !== 'r' || s.still % 30 !== 0))) {
      return null;
    }
    s.asked = standing;
    if (!drawsNew(!rested)) {
      return null;
    }
  }
  // (A SCENE HOLDS THE SCREEN FOR A BEAT, NOT FOR A REST: its title, its burst and its camera never stop for twelve
  // frames, and the whole of it is over before an ordinary screen's stand — the oceans' scale stood cut through its
  // digits for the scene's whole length in the field, 2026-12-05, on a screen the census never read.)
  if (!rested && now - s.sinceT < (held === '' ? args.standMs : args.sceneStandMs)) {
    return null;
  }
  s.read[key] = reads + 1;
  s.pressed = false;
  if (rested) {
    s.restRead[key] = true;
  }
  if (!rested) {
    s.owedKey = key;
    s.owedAt = now + args.confirmMs;
  }
  return look(!rested, false);
}

/**
 * DOES THE CENSUS STILL OWE THIS SCREEN A LOOK AT REST — self-contained too (`screenCensus.ts` · `letTheCensusLook` asks it before a
 * scenario presses on). Owed: a state of the console that is drawn and that no look of this document has stood on. `moving` — something
 * still moves, the look cannot come yet; `resting` — it is coming; '' — nothing owed. `waive` ends the wait for what is owed now: a state
 * that never rests holds a scenario once, never at every press.
 */
export function censusOwes({waive}: {waive: boolean}): '' | 'moving' | 'resting' {
  type State = {n: number, max: number, stood: Record<string, boolean>, waived?: Record<string, boolean>};
  const w = window as unknown as {__tmScreens?: State, __tmMotion?: {live?: {size: number}}, __tmLayoutRead?: unknown};
  const s = w.__tmScreens;
  if (s === undefined || w.__tmLayoutRead === undefined || s.n >= s.max || document.querySelector('.boot-loader, .con-load') !== null) {
    return '';
  }
  const profile = Array.from(document.documentElement.classList).find((c) => c.startsWith('con-profile-'))?.slice('con-profile-'.length) ?? '';
  const waived = (s.waived ??= {});
  let owed = false;
  for (const el of Array.from(document.body.querySelectorAll('[class]'))) {
    const fresh = Array.from(el.classList).filter((c) => /^(?:con|cm|cleg|ccard)[a-z0-9-]*(?:__|--)/.test(c) && s.stood[`${profile}||${c}`] !== true && waived[c] !== true);
    if (fresh.length === 0) {
      continue;
    }
    const ask = (el as Element & {checkVisibility?: (o: Record<string, boolean>) => boolean}).checkVisibility;
    if (typeof ask === 'function' && !ask.call(el, {visibilityProperty: true, checkVisibilityCSS: true})) {
      continue;
    }
    if (!waive) {
      owed = true;
      break;
    }
    fresh.forEach((c) => {
      waived[c] = true;
    });
  }
  return !owed ? '' : (w.__tmMotion?.live?.size ?? 0) > 0 ? 'moving' : 'resting';
}
