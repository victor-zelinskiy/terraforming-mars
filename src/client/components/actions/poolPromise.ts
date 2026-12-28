/**
 * @console-shared LIVE — WHAT A «NOW → THEN» READING PROMISES, AS A FIGURE THAT CAN BE CHECKED.
 *
 * A dozen surfaces print a forecast about the viewer's own pools — the action chip, the Hydronetwork's «Вы получите», a
 * payment lane, a trade's total, a placement's dossier row, a draft's wallet. Each names the pool the way the applied view
 * knows it — `stock/plants` · `production/plants` · `tr` · `global/oxygen` — with its two figures, and prints them on the
 * element that draws them (`promiseAttrs`: `data-chip-pool` / `-now` / `-then`). The display-truth witness of the e2e
 * census holds both to the server's word: «now» is the applied value, «then» is what the answer brings.
 *
 * A bare delta («сработает [M€] +4» — what a card of the viewer's answers with) promises its STEP (`data-chip-step`): the
 * witness adds it to the other readings of the same pool. A reading COUNTED ON from the price of the same press promises
 * its step and the figure it ends at (`data-chip-end`): one of the figures a screen shows must be the one the pool comes to.
 *
 * Undefined wherever the reading is not about one pool of the viewer's: a card's resources, a victory-point reading, a
 * target chosen later, another player's row. Pure; spec'd in `tests/console/actionEffectReading.spec.ts`.
 */
import type {OptionMetadata} from '@/common/models/PlayerInputModel';

export type PoolPromise = {pool: string, now: number, then: number} | {pool: string, step: number, end?: number};

/** The viewer's stock rows — named with no word it is the stock, with `production` the production. */
const STOCK_ICONS: ReadonlySet<string> = new Set(['megacredits', 'steel', 'titanium', 'plants', 'energy', 'heat']);
const GLOBAL_ICONS: Readonly<Record<string, string>> = {temperature: 'temperature', oxygen: 'oxygen', venus: 'venus', oceans: 'oceans', ocean: 'oceans'};

/** The pool an icon names, as the applied view names it (undefined — no pool of the viewer's). */
function poolOf(icon: string | undefined, production: boolean): string | undefined {
  if (icon === undefined) {
    return undefined;
  }
  if (STOCK_ICONS.has(icon)) {
    return `${production ? 'production' : 'stock'}/${icon}`;
  }
  if (production) {
    return undefined;
  }
  if (icon === 'tr') {
    return 'tr';
  }
  const global = GLOBAL_ICONS[icon];
  return global === undefined ? undefined : `global/${global}`;
}

export function poolPromise(icon: string | undefined, now: number | undefined, then: number | undefined, production = false): PoolPromise | undefined {
  const pool = poolOf(icon, production);
  return pool === undefined || now === undefined || then === undefined ? undefined : {pool, now, then};
}
/** A bare delta on a pool — signed. */
export function poolStep(icon: string | undefined, step: number, production = false, end?: number): PoolPromise | undefined {
  const pool = poolOf(icon, production);
  return pool === undefined ? undefined : {pool, step, ...(end === undefined ? {} : {end})};
}

/**
 * What an ANSWERED option brings the viewer, by its own words («Украсть 3 M€ у Bruno») — its chips speak of the target's side, so the sheet's
 * price stood as the whole of its promise: «останется 35» of a play that comes to 38 (Hired Raiders, 2026-12-28). An option with chips of its
 * own promises by them.
 */
export function optionPromise(option: OptionMetadata | undefined): PoolPromise | undefined {
  const brings = option?.kind === 'steal' || (option?.kind === 'resourceGain' && option.effects === undefined);
  return option?.amount === undefined || !brings ? undefined : poolStep(option.icon, option.amount);
}

/** The attributes of the element that draws the reading — none of them for a reading that promises nothing. */
export function promiseAttrs(promise: PoolPromise | undefined): Record<string, string | number> {
  if (promise === undefined) {
    return {};
  }
  return 'step' in promise ?
    {'data-chip-pool': promise.pool, 'data-chip-step': promise.step, ...(promise.end === undefined ? {} : {'data-chip-end': promise.end})} :
    {'data-chip-pool': promise.pool, 'data-chip-now': promise.now, 'data-chip-then': promise.then};
}
