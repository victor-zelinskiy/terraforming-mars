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

import {bayCommandOverflow, bayCommandSplit} from '@/client/console/consoleHandDock';
import {GlyphControl} from '@/client/gamepad/glyphSets';
import type {TaskPromise} from '@/client/console/supervisor/screenPromise';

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
  /**
   * WHAT THIS VERB PROMISES of the server's live question (`supervisor/screenPromise.ts`): set only where the label
   * names an ACT tied to an input of the question («Place a greenery» → a cell). The bar paints it beside the verb
   * (`data-promise` / `data-promise-verb`), and the supervisor holds every enabled promise to the question it stands
   * over — a verb that promises what the server does not ask is said once (`[invariant] screen-promise:…`).
   */
  promise?: TaskPromise,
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
  /** This command and the NEXT one are two halves of one gesture («LB −1 · RB +1», the pages' LB · RB): the dock never stands between. */
  pairedWithNext?: boolean,
  /** One of the face buttons (`COMMAND_SPINE`) — the verbs that stand together at the edge. */
  spine?: boolean,
};

export type CommandRunPlan = {
  /** Indices (into the input run) that RENDER, in original order. */
  kept: ReadonlyArray<number>,
  /** Indices dropped to fit the zones (original order). */
  dropped: ReadonlyArray<number>,
  /** How many of `kept` render in the LEFT zone (bayCommandSplit). */
  splitIndex: number,
};

/** The least drop priority a command may have to leave the bar for the SPLIT alone (② of `planCommandRun`): the hints. */
export const SPLIT_DROP_FLOOR = 3;

/**
 * Fit a command run into the bay bar's two zones. Greedy: while the total
 * exceeds the two zones together — and then, for the HINTS, while no split
 * stands whole in EACH zone (`bayCommandOverflow`) — drop the highest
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
  const keptSet = new Set<number>(entries.map((_, i) => i));
  /** The next command to leave: the highest drop priority, then the widest, then the latest — never a keep (`-1`: none). */
  const victimFrom = (floor: number): number => {
    let victim = -1;
    for (const i of keptSet) {
      const e = entries[i];
      if (e.keep || e.dropPriority < floor) {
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
    return victim;
  };
  // ① THE RUN FITS THE TWO ZONES TOGETHER: any droppable leaves, by its priority.
  const budget = Math.max(0, zoneLeftRem) + Math.max(0, zoneRightRem);
  const total = () => {
    let sum = 0;
    for (const i of keptSet) {
      sum += entries[i].width;
    }
    return sum;
  };
  while (total() > budget) {
    const victim = victimFrom(-Infinity);
    if (victim === -1) {
      break; // only keeps left — render them all, CSS clips as last resort
    }
    keptSet.delete(victim);
  }
  // ② …AND STANDS WHOLE IN EACH ZONE: commands are indivisible, so a run whose total fits the pair may have no split
  // that fits each (`bayCommandOverflow`) — the zone left over shrank every label of its own under an ellipsis (the
  // couch's 4K draw stage: «Навигац… · Источн… · Сброшенные карт…»). What leaves for THAT is a HINT only — the d-pad
  // first, then a stick, a view key (`SPLIT_DROP_FLOOR`): a verb of the surface (X, a bumper, a trigger) stays in the bar, cut at worst,
  // never gone — a commit missing from the bar is a screen the player cannot finish (the bottle's pilot, reading the
  // bar for X «Confirm trade», met none on a narrow page).
  const overflow = () => bayCommandOverflow(entries.map((e, i) => (keptSet.has(i) ? e.width : -1)).filter((w) => w >= 0),
    Math.max(0, zoneLeftRem), Math.max(0, zoneRightRem));
  while (overflow() > 1e-6) {
    const victim = victimFrom(SPLIT_DROP_FLOOR);
    if (victim === -1) {
      break;
    }
    keptSet.delete(victim);
  }
  const kept = entries.map((_, i) => i).filter((i) => keptSet.has(i));
  const dropped = entries.map((_, i) => i).filter((i) => !keptSet.has(i));
  const split = bayCommandSplit(kept.map((i) => entries[i].width), zoneLeftRem, zoneRightRem);
  return {kept, dropped, splitIndex: wholePairSplit(entries, kept, split, zoneLeftRem, zoneRightRem)};
}

/**
 * TWO HALVES OF ONE GESTURE STAND TOGETHER. The split is read off widths alone, and where it fell between «LB −1» and «RB +1» the
 * hand dock stood between the two — one at the bar's left, the other past the middle (the couch's 4K, «Потратить тепло»). The pair
 * goes whole to the zone that has the room: the right one — where the verbs are — first, else the left one, else it stays as cut.
 */
function wholePairSplit(
  entries: ReadonlyArray<CommandFitEntry>, kept: ReadonlyArray<number>, split: number, zoneLeftRem: number, zoneRightRem: number,
): number {
  if (split <= 0 || split >= kept.length) {
    return split;
  }
  const before = kept[split - 1];
  if (entries[before].pairedWithNext !== true || kept[split] !== before + 1) {
    return split;
  }
  const width = (from: number, to: number) => kept.slice(from, to).reduce((sum, i) => sum + entries[i].width, 0);
  if (width(split - 1, kept.length) <= zoneRightRem) {
    return split - 1;
  }
  return width(0, split + 1) <= zoneLeftRem ? split + 1 : split;
}

/**
 * A RESERVE IS ROOM THE BAR HAS — NEVER ROOM A COMMAND PAYS FOR. A cell may keep more room than its word needs now (the
 * widest word its screen has shown — `labelReserve`), and the fit must count that room or the cell is clipped. But
 * the reserve is a COMFORT: when the run fits without it and not with it, the reserve is given up — the cell is as
 * wide as its word, as it always was — and no command is dropped for it. (The start's tender exchange, 2026-12-03:
 * with A reserving the wizard's widest word, the page's own commit «RT Заменить отмеченные» was dropped from the bar —
 * `console-campaign-tenders`, the full e2e of the change.)
 *
 * …AND NEVER ROOM A VERB CROSSES THE DOCK FOR. Nothing was dropped and the bar was still wrong: the start's tender pages
 * stood «X Осмотреть · B Назад» at the far left and A alone in the middle, for the room of a sentence another page had
 * shown. A reserve that carries a face button over to the left zone, where its words alone would not, is given up too.
 *
 * `reserved` and `bare` are the same run measured with and without the reserves. `reserve` says which was drawn.
 */
export function planCommandRunWithReserve(
  reserved: ReadonlyArray<CommandFitEntry>,
  bare: ReadonlyArray<CommandFitEntry>,
  zoneLeftRem: number,
  zoneRightRem: number,
): CommandRunPlan & {reserve: boolean} {
  const withReserve = planCommandRun(reserved, zoneLeftRem, zoneRightRem);
  const without = planCommandRun(bare, zoneLeftRem, zoneRightRem);
  const spineOnTheLeft = (plan: CommandRunPlan) => plan.kept.slice(0, plan.splitIndex).filter((i) => reserved[i].spine === true).length;
  if (withReserve.dropped.length === 0) {
    return spineOnTheLeft(withReserve) > spineOnTheLeft(without) ? {...without, reserve: false} : {...withReserve, reserve: true};
  }
  return without.dropped.length < withReserve.dropped.length ? {...without, reserve: false} : {...withReserve, reserve: true};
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
  case 'dpad':
  case 'dpadH':
  case 'dpadU':
  case 'dpadD':
  case 'dpadL':
  case 'dpadR':
    // THE D-PAD GOES FIRST: the cursor on the screen already says it. A stick or a view key names a door nothing else
    // names — the widest-first tie let «R3 Сброшенные карты» go from the couch's draw stage while «◄► Навигация» stood.
    return 4;
  default:
    return 3; // view / stick hints — visible or global affordances
  }
}

/**
 * THE SPINE STANDS — the bar's ORDER is the verbs', never the run's.
 *
 * The bar packs its run from the right edge, and a run composed «A · X · hints · B» put the one cell the thumb looks
 * for — A — at the far end of everything that comes and goes: a hint that joined moved it, a run that outgrew the
 * right zone carried it across the bay (a census of one ordinary evening on the Steam Machine, 2026-12-03: the glyph
 * of A moved 16 times in 40 changes of the bar, up to 1 671 px at 1080p and 3 314 px at 4K, fifteen of them inside
 * ONE screen). The face buttons are the legend's spine: they stand at the edge in ONE order — Y · X · B · A — and every
 * other hint stands to their LEFT, in the order the surface gave it — a surface's own commit on another glyph
 * (`priority: 0`) the nearest to them. What does not fit the right zone flows to the left zone from the HEAD of the
 * run: hints, never a verb.
 *
 * A IS THE LAST CELL — AT THE VERY EDGE. It is the control the thumb presses most, so its place may depend on nothing:
 * its cell ends where the zone ends, whatever stands beside it. B stands beside A and depends on A's cell alone (whose
 * word is reserved — `labelReserve`). With B at the edge («… A · B», the first build of this law) A's place depended
 * on B being THERE: the sitting's results card offers no B, its payout step does, and A moved by B's cell between the
 * two (`console-parliament-payout-details` — «A stands in the SAME place», red on three presets).
 *
 * Pure and stable: commands of one class keep the order they were given in.
 */
export const COMMAND_SPINE: ReadonlyArray<string> = ['inspect', 'secondary', 'back', 'confirm'];

export function spineOrder<T extends {control: string, priority?: number}>(commands: ReadonlyArray<T>): Array<T> {
  const place = (c: T): number => COMMAND_SPINE.indexOf(c.control);
  // A SURFACE'S OWN COMMIT ON ANOTHER GLYPH (`priority: 0` — never dropped, `commandKeeps`) is a verb by its role: it
  // stands next to the face buttons, the LAST of the others to cross the bay. At the head of the run it would have been
  // the first.
  const hints = commands.filter((c) => place(c) < 0 && c.priority !== 0);
  const commits = commands.filter((c) => place(c) < 0 && c.priority === 0);
  const verbs = commands
    .map((c, i) => ({c, i}))
    .filter(({c}) => place(c) >= 0)
    .sort((a, b) => place(a.c) - place(b.c) || a.i - b.i)
    .map(({c}) => c);
  return [...hints, ...commits, ...verbs];
}

/**
 * A's CELL KEEPS ITS WIDEST WORD WHILE A SCREEN LASTS. A's label is the one that changes length under the thumb
 * («Взять» is half of «Начать партию»), and in a run packed from the right a cell's glyph stands at its LEFT edge: the
 * glyph moved by its own words. So the cell reserves the widest label its screen has shown so far — a reserve that
 * only grows while the screen (the bar's `context`) lasts and is given back when the screen changes.
 *
 * A SENTENCE IS NO WORD TO RESERVE (`mostPx`): the restructuring's «Take X instead of Y» is thirty rem long and is said
 * on one page of a screen that lasts the whole opening. Its own cell is as wide as it is; the ones after it are not.
 */
export type LabelReserve = {context: string, px: number};

export function labelReserve(held: LabelReserve | undefined, context: string, labelPx: number | undefined, mostPx = Infinity): LabelReserve {
  const px = labelPx === undefined || !isFinite(labelPx) || labelPx > mostPx ? 0 : Math.max(0, labelPx);
  if (held === undefined || held.context !== context) {
    return {context, px};
  }
  return px > held.px ? {context, px} : held;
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
