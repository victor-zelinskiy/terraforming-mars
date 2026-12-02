/*
 * THE SEAT CHIP'S INTAKE (T06 «ОБА КОНЦА ПОЛЁТА — ЖИВЫЕ», the owner's decision 6 = M1 «плашка-хвост», 2026-10-21).
 *
 * Another seat's gain off the field (a rival's city on a cell printing two steel, the data an adjacent city pays to a
 * rival's card) flew to a POINT 16 px under that seat's dot — into the air under the chip, a receiver with no body:
 * the players read it as «flew into nothing» or «flew into my rail and missed». The seat's chip is the rival's only
 * body on this screen, so it gets an INTAKE: a plaque hanging from the chip's lower edge, in the seat's tone, that
 * OPENS before the token is born (EXPECTING — a thin ring, the units it waits for, «…»), takes the token ON ITS NUMBER
 * (the delta-chip anchor law — the token lands on the ink that changes), TICKS on the touchdown (RECEIVED — «+2»),
 * stands for one read and folds back into the chip. One plaque per seat; one item per resource (several units of one
 * resource are one token with its sum — never a swarm); a later payout to the same seat extends the standing plaque.
 *
 * The module owns the STATE and the lifecycle on the animation clock (never a wall clock); `ConsoleStatusStrip`
 * renders it (absolute in the chip ribbon — the chip's width and the ribbon never move), the payout scenes call
 * `openSeatIntake` → fly to `seatIntakeEnd` → `acceptSeatIntake` on each touchdown.
 */
import {nextTick, reactive} from 'vue';
import {Color} from '@/common/Color';
import {motionCeilingMs, motionMs} from '@/client/components/motion/motionTokens';
import {flowClock} from '@/client/console/kernel/flowClock';
import {consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import {ResourceTransferSpec, TransferEnd} from '@/client/console/resourceTransfer/resourceTransferModel';
import {transferEndVerdict} from '@/client/console/resourceTransfer/transferEndVisible';
import {polled} from '@/client/console/kernel/flowScope';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {motionBeatGuarantee, motionNetGuarantee} from '@/client/console/session/sessionWaits';

/** What the intake reads of a token: its resource, its amount and whether it is PRODUCTION (the spec's channel). */
export type IntakeToken = Pick<ResourceTransferSpec, 'resource' | 'amount'> & Partial<Pick<ResourceTransferSpec, 'channel'>>;

/** A token of PRODUCTION (a printed production bonus a rival's cell paid — Arabia Terra's energy cove). */
function isProduction(token: Partial<Pick<ResourceTransferSpec, 'channel'>>): boolean {
  return token.channel === 'production';
}

export type SeatIntakeItem = {
  /** The resource key of the token (`steel`, `data`, `megacredits`, …) — the icon the plaque prints. */
  resource: string;
  /**
   * PRODUCTION of that resource, never its stock: an item of its own (energy and energy PRODUCTION are two counters),
   * printed in the game's production frame. Absent on a stock item.
   */
  production?: true;
  /** What the token(s) bring — the plaque's promise while it waits. */
  expected: number;
  /** What has touched down so far — the number it reads. */
  received: number;
};

export type SeatIntake = {
  seat: Color;
  items: Array<SeatIntakeItem>;
  /** `expecting` — a token is on its way (the thin ring); `received` — every unit has landed (the number reads). */
  phase: 'expecting' | 'received';
  /** Bumped on every change — the strip re-measures the chip under it. */
  seq: number;
};

/**
 * The longest the opening waits for the plaque to be PAINTED (its CSS entry — `.con-intake-enter-active`, 160 ms —
 * starts a frame after the mount) — then the tokens go anyway (on the chip). Re-read by the kernel on its clock,
 * counted from the ENTRY'S START (never from the mount — see `painted`).
 */
export const INTAKE_PAINT_WAIT_MS = 700;
/** The hard ceiling of that wait, from the mount — a plaque whose entry never starts (never motion-scaled down). */
export const INTAKE_PAINT_CEILING_MS = 3000;
/** The received plaque stands for one read (ms @ motion scale 1) — then folds back into the chip. */
export const INTAKE_READ_MS = 1200;
/**
 * A plaque whose tokens never came (an aborted stage, a degraded scene that told nobody) folds by itself — every hold
 * of this console is bounded and this is no hold: a plaque that waits forever would be a receiver announcing nothing.
 */
export const INTAKE_SAFETY_MS = 6000;

export const statusIntakeState = reactive({
  intakes: [] as Array<SeatIntake>,
});

/** The standing fold of each seat's plaque — its disarm (a guaranteed release on the motion clock). */
const folds = new Map<Color, () => void>();

/** PURE: the plaque's items with these specs merged in — one item per resource AND channel, the order of first arrival. */
export function mergeIntakeItems(items: ReadonlyArray<SeatIntakeItem>, specs: ReadonlyArray<IntakeToken>): Array<SeatIntakeItem> {
  const out = items.map((item) => ({...item}));
  for (const spec of specs) {
    if (spec.amount <= 0) {
      continue;
    }
    const item = out.find((i) => i.resource === spec.resource && (i.production === true) === isProduction(spec));
    if (item === undefined) {
      out.push({resource: spec.resource, expected: spec.amount, received: 0, ...(isProduction(spec) ? {production: true as const} : {})});
    } else {
      item.expected += spec.amount;
    }
  }
  return out;
}

/** PURE: every promised unit has landed. */
export function intakeSettled(intake: Pick<SeatIntake, 'items'>): boolean {
  return intake.items.every((item) => item.received >= item.expected);
}

/** The plaque's number as the item reads it: «…» while nothing has landed, «+N» from the first touchdown on. */
export function intakeItemText(item: SeatIntakeItem): string {
  return item.received > 0 ? `+${item.received}` : '…';
}

function intakeOf(seat: Color): SeatIntake | undefined {
  return statusIntakeState.intakes.find((i) => i.seat === seat);
}

function cancelFold(seat: Color): void {
  folds.get(seat)?.();
  folds.delete(seat);
}

/**
 * OPEN (or extend) the seat's plaque for these tokens — EXPECTING. Resolves once the plaque's numbers are PAINTED
 * (`painted` — the verdict re-read by the kernel, bounded on its clock), so the caller's run measures a painted receiver
 * and the token flies after the receiver announced itself. Never on the animation clock alone: GSAP's ticker stands
 * still with the compositor (a background window, a quiet screen) and a wait on it held a rival's payout forever.
 * Reduced motion opens nothing (the tokens are not flown there either) and resolves at once.
 */
export function openSeatIntake(seat: Color, specs: ReadonlyArray<IntakeToken>): Promise<void> {
  if (consoleReducedMotionActive()) {
    return Promise.resolve();
  }
  cancelFold(seat);
  folds.set(seat, motionNetGuarantee(motionCeilingMs(INTAKE_SAFETY_MS), 'a seat intake whose tokens never came', () => foldSeatIntake(seat)));
  const standing = intakeOf(seat);
  if (standing !== undefined) {
    standing.items = mergeIntakeItems(standing.items, specs);
    standing.phase = 'expecting';
    standing.seq++;
    return Promise.resolve();
  }
  statusIntakeState.intakes = [...statusIntakeState.intakes, {seat, items: mergeIntakeItems([], specs), phase: 'expecting', seq: 0}];
  return painted(seat, specs);
}

/**
 * The plaque's numbers are PAINTED (the one verdict of a visible end — its entry transition starts a frame after the
 * mount, so the motion clock alone cannot promise it) — re-read by the kernel, bounded by `INTAKE_PAINT_WAIT_MS`
 * COUNTED FROM THE ENTRY'S START (FLAKE ZERO · class N): counted from the mount, the bound ran out on a software
 * renderer while the plaque's entry was still pending on the compositor, and the token landed on the seat's chip with
 * the plaque appearing beside it a frame later. Past the bound the tokens go anyway and land on the chip itself;
 * `INTAKE_PAINT_CEILING_MS` bounds an entry that never starts.
 *
 * ROWS OF THE WAIT TABLE (the wall-poll worklist — `ceilingPollRatchet.spec`): it was a probe-tick loop on deadlines
 * of its own. Both facts are measures of the DOM and the compositor — no reactive edge announces them — so the kernel
 * re-reads them on the clock (`polled`, a frame): first the entry's START (bounded by the ceiling), then the paint
 * (bounded by the paint wait, inside what is left of the ceiling). Both bounds are the designed degradation, never a
 * lost signal: the tokens go anyway and land on the chip itself.
 */
async function painted(seat: Color, specs: ReadonlyArray<IntakeToken>): Promise<void> {
  await nextTick();
  const clock = flowClock();
  const started = clock.now();
  const ceilingMs = motionCeilingMs(INTAKE_PAINT_CEILING_MS);
  const ready = () => specs.every((spec) => spec.amount <= 0 || seatIntakeEnd(seat, spec.resource, isProduction(spec)) !== undefined);
  if (ready()) {
    return;
  }
  const owner = consoleSessionScope();
  const entry = await owner.wait(polled('the seat\'s plaque painted — or its entry started', () => ready() || intakeEntryStarted(seat), INTAKE_LOOK_MS),
    {bound: {ms: ceilingMs, quiet: 'an entry that never starts: the tokens land on the chip itself'}});
  if (entry.status !== 'met' || ready()) {
    return;
  }
  const left = Math.min(motionCeilingMs(INTAKE_PAINT_WAIT_MS), ceilingMs - (clock.now() - started));
  if (left <= 0) {
    return;
  }
  await owner.wait(polled('the seat\'s plaque numbers painted', ready, INTAKE_LOOK_MS),
    {bound: {ms: left, quiet: 'counted from the entry\'s start: past it the tokens land on the chip itself'}});
}

/** How often the plaque's paint is re-read (a frame). */
const INTAKE_LOOK_MS = 16;

/**
 * Has the seat's plaque STARTED its entry? Mounted, and its entry transition running (the compositor resolved its
 * start) — or no entry to wait for (reduced motion, an entry already over). Not mounted / still pending: not yet.
 */
function intakeEntryStarted(seat: Color): boolean {
  if (typeof document === 'undefined') {
    return true;
  }
  const plaque = document.querySelector<HTMLElement>(`[data-intake-seat="${seat}"]`);
  if (plaque === null) {
    return false;
  }
  if (!plaque.classList.contains('con-intake-enter-active') || typeof plaque.getAnimations !== 'function') {
    return true;
  }
  const entry = plaque.getAnimations();
  return entry.length > 0 && entry.every((a) => !a.pending);
}

/**
 * A TOKEN TOUCHED DOWN on the plaque (or was degraded — its units arrive all the same): the item ticks by its amount;
 * once every promised unit has landed the plaque reads RECEIVED and folds after one read.
 */
export function acceptSeatIntake(seat: Color, spec: IntakeToken): void {
  const intake = intakeOf(seat);
  if (intake === undefined) {
    return;
  }
  const item = intake.items.find((i) => i.resource === spec.resource && (i.production === true) === isProduction(spec));
  if (item !== undefined) {
    item.received = Math.min(item.expected, item.received + spec.amount);
  }
  intake.seq++;
  if (!intakeSettled(intake)) {
    return;
  }
  intake.phase = 'received';
  cancelFold(seat);
  folds.set(seat, motionBeatGuarantee(motionMs(INTAKE_READ_MS), 'the read of a received seat intake', () => foldSeatIntake(seat)));
}

/** Fold the seat's plaque back into its chip (the strip's leave transition plays it). */
export function foldSeatIntake(seat: Color): void {
  cancelFold(seat);
  statusIntakeState.intakes = statusIntakeState.intakes.filter((i) => i.seat !== seat);
}

/** Drop every plaque (a game switch, an abort of the remote stage). */
export function resetStatusIntakes(): void {
  for (const seat of [...folds.keys()]) {
    cancelFold(seat);
  }
  statusIntakeState.intakes = [];
}

/**
 * The plaque's NUMBER for a resource as an OBJECT end (the delta-chip anchor law — the token lands on the ink that
 * changes) — undefined while no plaque of that seat stands (the caller does not fly).
 */
export function seatIntakeEnd(seat: Color | undefined, resource: string, production = false): TransferEnd | undefined {
  if (typeof document === 'undefined' || seat === undefined) {
    return undefined;
  }
  const esc = typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(resource) : resource;
  // A resource's stock and its PRODUCTION are two items of the plaque — the token lands on the number of its own.
  const channel = production ? '[data-intake-production]' : ':not([data-intake-production])';
  const num = document.querySelector<HTMLElement>(`[data-intake-seat="${seat}"] [data-intake-resource="${esc}"]${channel} .con-status__intake-num`);
  // Only a PAINTED number is a landing (the visible-end verdict); a plaque still unfolding answers none — the caller's
  // run then lands on the chip itself, never on a receiver the player cannot see yet.
  return num !== null && transferEndVerdict(num).visible ? {el: num, fx: 0.5, fy: 0.5} : undefined;
}
