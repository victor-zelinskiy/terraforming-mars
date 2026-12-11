/**
 * @console-shared LIVE — WHAT A «NOW → THEN» READING PROMISES, AS A FIGURE THAT CAN BE CHECKED.
 *
 * A dozen surfaces print a forecast about the viewer's own pools — the action chip, the Hydronetwork's «Вы получите», a
 * payment lane, a trade's total, a placement's dossier row, a draft's wallet. Each names the pool the way the applied view
 * knows it — `stock/plants` · `production/plants` · `tr` · `global/oxygen` — with its two figures, and prints them on the
 * element that draws them (`promiseAttrs`: `data-chip-pool` / `-now` / `-then`). The display-truth witness of the e2e
 * census holds both to the server's word: «now» is the applied value, «then» is what the answer brings.
 *
 * Undefined wherever the reading is not about one pool of the viewer's: a card's resources, a victory-point reading, a
 * target chosen later, another player's row. Pure; spec'd in `tests/console/actionEffectReading.spec.ts`.
 */
export type PoolPromise = {pool: string, now: number, then: number};

/** The viewer's stock rows — named with no word it is the stock, with `production` the production. */
const STOCK_ICONS: ReadonlySet<string> = new Set(['megacredits', 'steel', 'titanium', 'plants', 'energy', 'heat']);
const GLOBAL_ICONS: Readonly<Record<string, string>> = {temperature: 'temperature', oxygen: 'oxygen', venus: 'venus', oceans: 'oceans', ocean: 'oceans'};

export function poolPromise(icon: string | undefined, now: number | undefined, then: number | undefined, production = false): PoolPromise | undefined {
  if (icon === undefined || now === undefined || then === undefined) {
    return undefined;
  }
  if (STOCK_ICONS.has(icon)) {
    return {pool: `${production ? 'production' : 'stock'}/${icon}`, now, then};
  }
  if (production) {
    return undefined;
  }
  if (icon === 'tr') {
    return {pool: 'tr', now, then};
  }
  const global = GLOBAL_ICONS[icon];
  return global === undefined ? undefined : {pool: `global/${global}`, now, then};
}

/** The attributes of the element that draws the reading — none of them for a reading that promises nothing. */
export function promiseAttrs(promise: PoolPromise | undefined): Record<string, string | number> {
  return promise === undefined ? {} : {'data-chip-pool': promise.pool, 'data-chip-now': promise.now, 'data-chip-then': promise.then};
}
