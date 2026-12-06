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
  read: LayoutRead,
};
export type ScreenCensusConfig = {
  /** Frames with no live mover before a screen is «at rest». */
  restFrames: number,
  /** A key that stood this long (ms) without ever resting is read as it is. */
  standMs: number,
  /** Keys read per document — past it the census says nothing more. */
  maxScreens: number,
  /** Runs of text per read. */
  max: number,
  units: string,
  unitsNotAsked: string,
};

/** The page's look — self-contained (it is serialized). `null`: nothing new to say. */
export function screenReader(args: ScreenCensusConfig): ScreenSeen | null {
  type State = {key: string, sinceT: number, still: number, read: Record<string, number>, n: number, frame: number, ft: number, pressed: boolean, hooked: boolean, pad: string};
  const w = window as unknown as {
    __tmScreens?: State,
    __tmMotion?: {live?: {size: number}},
    __tmLayoutRead?: (a: {max: number, units: string, unitsNotAsked: string}) => LayoutRead,
  };
  const now = Number(document.timeline?.currentTime ?? performance.now());
  const s = (w.__tmScreens ??= {key: '', sinceT: now, still: 0, read: {}, n: 0, frame: 0, ft: -1, pressed: false, hooked: false, pad: ''});
  // A SCREEN AFTER A PRESS IS ANOTHER STATE OF IT (a notice that surfaces under the button that was pressed wears the
  // same crumb): a key already read is read again once the page rests after a press — three times at most.
  const pressed = (): void => {
    s.pressed = true;
    s.still = 0; // (a press begins a new rest, and a new stand: the read waits for the page to answer it)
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
  if (w.__tmLayoutRead === undefined || s.n >= args.maxScreens || document.querySelector('.boot-loader, .con-load') !== null) {
    return null;
  }
  // WHAT STANDS ON THE SCREEN — never what it shows: a key that followed the content would be a new screen every frame.
  const root = document.querySelector('.con-root');
  const surfaces = Array.from(document.querySelectorAll('[data-motion-surface]'))
    .map((el) => el.getAttribute('data-motion-surface') ?? '').filter((v) => v !== '').sort().join('+');
  const scene = root === null ? '' : Array.from(root.classList).filter((c) => /--(?:terraformed|finale|endgame|generation|scene|planet-focus|board-peek)/.test(c)).sort().join('+');
  const stage = Array.from(document.querySelectorAll('[data-terraformed-phase], [data-sitting-stage]'))
    .map((el) => el.getAttribute('data-terraformed-phase') ?? el.getAttribute('data-sitting-stage') ?? '').join('+');
  const crumb = (document.querySelector('.con-wshead')?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const key = `${window.innerWidth}×${window.innerHeight} | ${surfaces} | ${[scene, stage].filter((v) => v !== '').join(' ')} | ${crumb}`;
  if (key !== s.key) {
    s.key = key;
    s.sinceT = now;
    s.still = 0;
    return null;
  }
  const reads = s.read[key] ?? 0;
  if (reads >= 3 || (reads > 0 && !s.pressed)) {
    return null;
  }
  s.still = (w.__tmMotion?.live?.size ?? 0) > 0 ? 0 : s.still + 1;
  const rested = s.still >= args.restFrames;
  if (!rested && now - s.sinceT < args.standMs) {
    return null;
  }
  s.read[key] = reads + 1;
  s.pressed = false;
  s.n++;
  return {key, f: s.frame, moving: !rested, read: w.__tmLayoutRead({max: args.max, units: args.units, unitsNotAsked: args.unitsNotAsked})};
}
