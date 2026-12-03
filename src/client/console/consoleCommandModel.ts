/**
 * consoleCommandModel — the PURE fit model of the console command bar
 * (docs/CONSOLE_TV_PREMIUM_PLAN.md §3.2).
 *
 * The TV rule: a hint label is NEVER truncated. When a state's command run
 * does not fit the bar's two bay zones, whole low-priority commands are
 * DROPPED (they remain reachable — every dropped hint is an on-screen
 * affordance or a global control discoverable from the board home), and the
 * primary verbs (A / B) are never dropped. Ellipsis in the bar is a bug.
 *
 * Pure math (no Vue/DOM/i18n) — unit-tested under the server runner. The
 * bar feeds estimated label widths (consoleHandDock.commandWidthRem) and
 * its two zone budgets; this module decides WHICH commands render and how
 * they split around the hand-dock bay.
 */

import {bayCommandSplit} from '@/client/console/consoleHandDock';
import {GlyphControl} from '@/client/gamepad/glyphSets';

/**
 * ONE console command (a bar hint = the live meaning of a physical control).
 * Lives HERE (pure TS) so plain .ts modules (consolePanelUi, the *Ui
 * mirrors) can import the type — a named type import from a .vue file
 * breaks the mochapack test bundle (see the fork's Card.vue gotcha).
 * ConsoleCommandBar.vue re-exports it for the .vue importers.
 */
export type ConsoleCommand = {
  control: GlyphControl,
  /** A paired second glyph (LB+RB acting as ONE command, e.g. «Бонус»). */
  control2?: GlyphControl,
  /**
   * Render the pair as a SPREAD prev/next hint — `control ◀ label ▶ control2`
   * (glyph · left arrow · label · right arrow · glyph). Used for LB/RB
   * previous/next controls (hand tag filter, card paging) so the two glyphs
   * sit on the OUTER edges with the direction arrows framing the label.
   */
  spread?: boolean,
  /** English i18n key. */
  label: string,
  /**
   * Interpolation params for a `${0}`-parameterised label key — the bar
   * renders `translateTextWithParams(label, labelParams)`. Params arrive
   * ALREADY translated (they are display strings, not keys): the one
   * consumer so far is the Information summary's contextual «Открыть: …».
   */
  labelParams?: ReadonlyArray<string>,
  enabled?: boolean,
  /** Availability count (LB Достижения ②) — rendered as a badge chip. */
  badge?: number,
  /** The badge's register: `neutral` (white) when everything it counts would change nothing — never the mint «go». */
  badgeTone?: 'neutral',
  /** Something is claimable behind this command — the glyph+label glow. */
  highlight?: boolean,
  /**
   * IRREVERSIBLE press (the finale's armed «завершить партию»). Paints the
   * glyph + label red instead of the mint `highlight` treatment — mint reads
   * "claimable, go ahead", which is the one thing a destructive confirm must
   * not say. Wins over `highlight` when both are set.
   */
  tone?: 'danger',
  /**
   * The press is a HOLD, not a tap (`consoleHoldConfirm`). The bar draws the
   * shared progress ring around the glyph, so «удерживать» is something the
   * player SEES rather than a word they have to trust. One flag, one ring, one
   * timing — a surface must never grow its own hold affordance.
   */
  hold?: boolean,
  /**
   * TV fit model: when the run overflows the bay zones, WHOLE commands drop
   * instead of labels truncating. Higher drops first; omitted → derived
   * from the control class (defaultDropPriority). A/B never drop.
   */
  priority?: number,
};

/** The subset of ConsoleCommand the fit model needs (kept dependency-free). */
export type CommandFitEntry = {
  /** Estimated rendered width, rem (consoleHandDock.commandWidthRem). */
  width: number,
  /** Never drop (the A/B contract — a primary verb must always show). */
  keep: boolean,
  /**
   * Drop order among the droppable: HIGHER drops first. Callers derive it
   * from the control class (global/stick hints 3, bumper/trigger chords 2,
   * X-verbs 1) or pass an explicit per-command override.
   */
  dropPriority: number,
};

export type CommandRunPlan = {
  /** Indices (into the input run) that RENDER, in original order. */
  kept: ReadonlyArray<number>,
  /** Indices dropped to fit the zones (original order). */
  dropped: ReadonlyArray<number>,
  /** How many of `kept` render in the LEFT zone (bayCommandSplit). */
  splitIndex: number,
};

/**
 * Fit a command run into the bay bar's two zones. Greedy: while the total
 * estimated width exceeds the combined zone budget, drop the highest
 * `dropPriority` droppable (ties: the WIDEST first — frees the most room;
 * then the latest). `keep` entries never drop; if only keeps remain and
 * still overflow, everything kept renders (the CSS clip is the last-resort
 * guard — with ≤4 primary verbs this cannot happen on any real profile).
 */
export function planCommandRun(
  entries: ReadonlyArray<CommandFitEntry>,
  zoneLeftRem: number,
  zoneRightRem: number,
): CommandRunPlan {
  const budget = Math.max(0, zoneLeftRem) + Math.max(0, zoneRightRem);
  const keptSet = new Set<number>(entries.map((_, i) => i));
  const total = () => {
    let sum = 0;
    for (const i of keptSet) {
      sum += entries[i].width;
    }
    return sum;
  };
  while (total() > budget) {
    let victim = -1;
    for (const i of keptSet) {
      const e = entries[i];
      if (e.keep) {
        continue;
      }
      if (victim === -1) {
        victim = i;
        continue;
      }
      const v = entries[victim];
      if (e.dropPriority > v.dropPriority ||
        (e.dropPriority === v.dropPriority && (e.width > v.width || (e.width === v.width && i > victim)))) {
        victim = i;
      }
    }
    if (victim === -1) {
      break; // only keeps left — render them all, CSS clips as last resort
    }
    keptSet.delete(victim);
  }
  const kept = entries.map((_, i) => i).filter((i) => keptSet.has(i));
  const dropped = entries.map((_, i) => i).filter((i) => !keptSet.has(i));
  const splitIndex = bayCommandSplit(kept.map((i) => entries[i].width), zoneLeftRem, zoneRightRem);
  return {kept, dropped, splitIndex};
}

/**
 * NEVER DROPPED: A and B — and a command whose priority is ZERO, the surface's own COMMIT on another glyph (a multi
 * pick's RT «Сбросить», a deck pick's «Разыграть сейчас», a distribution's LB / RB, an explorer's «Закрыть»): a verb
 * with no other home. It used to drop LAST — but drop: on a narrow bar (CI's bottle, 2026-11-27: Pluto's «draw 1,
 * then discard 1» inside «Действия карт», the bar «A Выбрать / Снять · B Свернуть» and no RT at all) the pick
 * could not be committed from the screen it stood on. When only kept commands remain and they still overflow, the
 * CSS clip is the last resort (a clipped label beats a commit that is not there).
 */
export function commandKeeps(c: {control: string, priority?: number}): boolean {
  return c.control === 'confirm' || c.control === 'back' || c.priority === 0;
}

/**
 * Default drop priority by glyph control: the primary face verbs never
 * drop; X-verbs go last among the droppable; chords and global/stick
 * hints (re-discoverable from the board home / visible on-screen) go
 * first. An explicit per-command `priority` overrides this.
 */
export function defaultDropPriority(control: string): number {
  switch (control) {
  case 'confirm':
  case 'back':
    return 0; // callers also set keep=true for these
  case 'secondary':
    return 1;
  case 'bumperL':
  case 'bumperR':
  case 'triggerL':
  case 'triggerR':
    return 2;
  default:
    return 3; // view / stick / dpad hints — visible or global affordances
  }
}

/**
 * THE SPINE STANDS — the bar's ORDER is the verbs', never the run's.
 *
 * The bar packs its run from the right edge, and a run composed «A · X · hints · B» put the one cell the thumb looks
 * for — A — at the far end of everything that comes and goes: a hint that joined moved it, a run that outgrew the
 * right zone carried it across the bay (a census of one ordinary evening on the Steam Machine, 2026-12-03: the glyph
 * of A moved 16 times in 40 changes of the bar, up to 1 671 px at 1080p and 3 314 px at 4K, fifteen of them inside
 * ONE screen). The face buttons are the legend's spine: they stand at the edge in ONE order — Y · X · A · B, A beside
 * B (the pair the thumb looks for; B's label is the near-constant one, so A's place depends on nothing that changes) —
 * and every other hint stands to their LEFT — a surface's own commit on another glyph (`priority: 0`) the nearest to
 * them. What does not fit the right zone flows to the left zone from the HEAD of the run: hints, never a verb.
 *
 * THE OTHERS STAND IN THE ORDER OF THEIR CONTROLS, never of their arrival (`HINT_ORDER`): the legend reads as the pad
 * lies in the hands — what the left hand holds on the left (the d-pad, the left stick, LT, LB), the middle buttons,
 * then what the right hand holds (RB, RT, the right stick), the face buttons last. A hint that is not offered now has
 * a place all the same (a slot can stand empty and be found again — `rememberBar`), and two surfaces no longer
 * disagree about it (the board gave «RT · LT», the start's wizard «LT · RT»).
 *
 * Pure and stable: commands of one control keep the order they were given in.
 */
export const COMMAND_SPINE: ReadonlyArray<string> = ['inspect', 'secondary', 'confirm', 'back'];

/** The other controls, left → right: the pad as it lies in the hands. (A control this list does not know stands first.) */
export const HINT_ORDER: ReadonlyArray<string> = [
  'dpad', 'dpadH', 'dpadU', 'dpadD', 'dpadL', 'dpadR', 'stickMove', 'stickL', 'triggerL', 'bumperL',
  'view', 'menu',
  'bumperR', 'triggerR', 'stickR', 'stickScroll',
];

export function spineOrder<T extends {control: string, priority?: number}>(commands: ReadonlyArray<T>): Array<T> {
  const place = (c: T): number => COMMAND_SPINE.indexOf(c.control);
  const stable = (list: ReadonlyArray<T>, rank: (c: T) => number): Array<T> => list
    .map((c, i) => ({c, i}))
    .sort((a, b) => rank(a.c) - rank(b.c) || a.i - b.i)
    .map(({c}) => c);
  const hand = (c: T): number => HINT_ORDER.indexOf(c.control);
  // A SURFACE'S OWN COMMIT ON ANOTHER GLYPH (`priority: 0` — never dropped, `commandKeeps`) is a verb by its role: it
  // stands next to the face buttons, the LAST of the others to cross the bay. At the head of the run it would have been
  // the first.
  const hints = stable(commands.filter((c) => place(c) < 0 && c.priority !== 0), hand);
  const commits = stable(commands.filter((c) => place(c) < 0 && c.priority === 0), hand);
  const verbs = stable(commands.filter((c) => place(c) >= 0), place);
  return [...hints, ...commits, ...verbs];
}

/**
 * EVERY CONTROL KEEPS ITS SLOT WHILE ITS SCREEN LASTS — the bar's memory of one screen.
 *
 * A label is the part of a cell that changes length under the thumb («Взять» is half of «Начать партию»), and in a run
 * packed from the right a cell's glyph stands at its LEFT edge: a glyph moved by its own words, and by every cell to
 * its right that came, went or changed its word. So while a screen (the bar's `context`) lasts, every control the bar
 * has shown keeps a SLOT: its place in the one order of controls (`spineOrder`) and the widest label it has had. A
 * control that is not offered now leaves its slot standing EMPTY — the others stand where they stood, and it is found
 * again where it was. The memory only grows while the screen lasts and is given back when the screen changes.
 *
 * (Step (a) held this for A's label alone — the census of one evening then still moved A seven times inside its
 * screens: by B's words, by X, by a hint that learned a longer word.)
 */
export type BarSlot<C> = {
  /** The cell's identity (`commandKeys`). */
  key: string,
  /** The command the slot was last offered with — what an empty slot keeps the SHAPE of (its glyphs, its registers). */
  last: C,
  /** The widest label the slot has shown, px; 0 while no label has been measured. */
  labelPx: number,
};
export type BarMemory<C> = {context: string, slots: ReadonlyArray<BarSlot<C>>};

/**
 * What the bar remembers after it is shown `run` (in `spineOrder`, keyed by `commandKeys`) on the screen `context`.
 * Returns THE SAME memory when nothing was learned and every slot's command is the one it held (a reaction that
 * writes it then writes nothing).
 */
export function rememberBar<C extends {control: string, priority?: number}>(
  held: BarMemory<C> | undefined,
  context: string,
  run: ReadonlyArray<{key: string, command: C, labelPx: number | undefined}>,
): BarMemory<C> {
  const before = held !== undefined && held.context === context ? held.slots : [];
  const px = (n: number | undefined): number => (n === undefined || !isFinite(n) ? 0 : Math.max(0, n));
  const byKey = new Map(before.map((slot) => [slot.key, slot]));
  let learned = held === undefined || held.context !== context;
  for (const cell of run) {
    const slot = byKey.get(cell.key);
    const labelPx = Math.max(slot?.labelPx ?? 0, px(cell.labelPx));
    if (slot === undefined || slot.last !== cell.command || slot.labelPx !== labelPx) {
      byKey.set(cell.key, {key: cell.key, last: cell.command, labelPx});
      learned = true;
    }
  }
  if (!learned && held !== undefined) {
    return held;
  }
  // ONE ORDER: the slots stand as `spineOrder` puts their controls — a slot learned later takes ITS place among them.
  const order = new Map(spineOrder([...byKey.values()].map((slot) => ({...slot.last, slot}))).map((entry, i) => [entry.slot.key, i]));
  const slots = [...byKey.values()].sort((a, b) => (order.get(a.key) ?? 0) - (order.get(b.key) ?? 0));
  return {context, slots};
}

/** The identity of a bar's cell: its control(s), and which of the run's cells of that control it is — never its index
 *  in the run (a control that stays must be the SAME element wherever the run puts it). */
export function commandKeys(commands: ReadonlyArray<{control: string, control2?: string}>): Array<string> {
  const seen = new Map<string, number>();
  return commands.map((c) => {
    const base = c.control2 === undefined ? c.control : `${c.control}+${c.control2}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return n === 0 ? base : `${base}#${n}`;
  });
}
