/**
 * @console-shared LIVE — A GAIN STANDS ON WHAT THE PRICE LEFT.
 *
 * A composer shows two things at once: what the press costs (the payment panel's «80 → 65») and what it brings (a chip's
 * «now → then»). The server writes the chip over the stock as it is NOW — it cannot know which units the player has dialled —
 * so a card of 15 M€ that pays 5 read «80 → 85» beside «80 → 65», and the rail then said 70: shown one thing, paid another.
 * The composer knows the price it is about to send, so it counts every reading of its own pools from there: the price leaves
 * first, each chip over a pool the list has already moved goes on from where the one before it stopped.
 *
 * Such a reading is CHAINED: its «now» is not what the rail reads at this moment, and the display-truth promise of it is
 * its step (`chipPromiseOf`). Only the viewer's own STOCK rows are paid from; a PRODUCTION is nobody's price, but two moves
 * of one production in one press go on one from the other exactly alike (the Industrialists: «lower M€ production 1, raise
 * it 2» read «3 → 2» beside «3 → 5», and the production then stood at 4). A scale, a rating, a card's pool and another
 * player's are not moved here. Pure; spec'd in `tests/console/afterPrice.spec.ts`.
 */
import {ActionEffect} from '@/common/models/ActionPreviewModel';
import {PaymentSourceRow} from '@/client/console/paymentPlan';

/** Units of the viewer's stock a press pays, by the stock row's icon key. */
export type StockPrice = Readonly<Partial<Record<string, number>>>;

/** The payment panel's unit → the stock row it is taken from (a card's own pool is none: it is no row of the rail). */
const ROW_OF_UNIT: Readonly<Record<string, string>> = {
  megacredits: 'megacredits', steel: 'steel', titanium: 'titanium', plants: 'plants', energy: 'energy', heat: 'heat',
};
const STOCK_ROWS: ReadonlySet<string> = new Set(Object.values(ROW_OF_UNIT));

/** Is this icon one of the viewer's own stock rows — the pools a price is taken from. */
export function isStockRow(icon: string): boolean {
  return STOCK_ROWS.has(icon);
}

/** What the dialled payment takes from the stock. */
export function stockPriceOf(...payments: ReadonlyArray<ReadonlyArray<Pick<PaymentSourceRow, 'unit' | 'used'>>>): StockPrice {
  const price: Partial<Record<string, number>> = {};
  for (const row of payments.flat()) {
    const icon = ROW_OF_UNIT[row.unit];
    if (icon !== undefined && row.used > 0) {
      price[icon] = (price[icon] ?? 0) + row.used;
    }
  }
  return price;
}

/**
 * What a composed batch takes from the stock — every payment it carries, unit by unit, as the server will read it. A staged pick (the cell, the
 * colony, the resolution of a card not yet paid) knows its price as ONE sum in M€; a city of 21 M€ paid with one steel leaves 13 of 32, and
 * the board read «11 → 14» beside it.
 */
export function stockPriceOfBatch(batch: ReadonlyArray<unknown>): StockPrice {
  const price: Partial<Record<string, number>> = {};
  const walk = (item: unknown): void => {
    if (typeof item !== 'object' || item === null) {
      return;
    }
    for (const [key, value] of Object.entries(item)) {
      if (key !== 'payment' || typeof value !== 'object' || value === null) {
        walk(value);
        continue;
      }
      for (const [unit, used] of Object.entries(value)) {
        const icon = ROW_OF_UNIT[unit];
        if (icon !== undefined && typeof used === 'number' && used > 0) {
          price[icon] = (price[icon] ?? 0) + used;
        }
      }
    }
  };
  walk(batch);
  return price;
}

/** The price with the cost chips stated beside it (an action that spends energy, a trade's fee and its printed loss). */
export function priceWithCosts(price: StockPrice, costs: ReadonlyArray<{direction: 'cost' | 'gain', icon?: string, amount: number, production?: boolean, note?: string, host?: string}>): StockPrice {
  const out: Partial<Record<string, number>> = {...price};
  for (const e of costs) {
    if (e.direction === 'cost' && e.production !== true && e.note === undefined && e.host === undefined && e.icon !== undefined && STOCK_ROWS.has(e.icon)) {
      out[e.icon] = (out[e.icon] ?? 0) + e.amount;
    }
  }
  return out;
}

/**
 * The viewer's own row a chip reads: its stock (the one kind a price is taken from) or its production — and the least it may
 * stand at (only the production of M€ goes below nought, and the server's own floor is already in the chip's step).
 */
function rowOf(e: ActionEffect): {key: string, price: string | undefined, least: number} | undefined {
  if (!STOCK_ROWS.has(e.icon) || e.host !== undefined || e.ofTarget === true || (e.icons?.length ?? 0) > 1 ||
      e.diverted !== undefined || e.vetoed !== undefined || e.current === undefined || e.resulting === undefined) {
    return undefined;
  }
  if (e.note === undefined) {
    return {key: e.icon, price: e.icon, least: 0};
  }
  return e.note === 'production' ? {key: `${e.icon}/production`, price: undefined, least: e.icon === 'megacredits' ? -Infinity : 0} : undefined;
}

/** The chips of one press, each counted from what the price — and the chips before it — have left. */
export function effectsAfterPrice(effects: ReadonlyArray<ActionEffect>, price: StockPrice): ReadonlyArray<ActionEffect> {
  const live = new Map<string, number>();
  const moved = new Map<string, number>();
  let changed = false;
  const out = effects.map((e): ActionEffect => {
    const row = rowOf(e);
    if (row === undefined) {
      return e;
    }
    const current = e.current as number;
    const step = (e.resulting as number) - current;
    const first = live.get(row.key);
    if (first === undefined) {
      live.set(row.key, current);
    }
    // (A chip the server has already counted on from the one before it starts elsewhere — only the price is owed to it.)
    const before = first === undefined || current === first ? moved.get(row.key) ?? 0 : 0;
    const shift = before - (row.price === undefined ? 0 : price[row.price] ?? 0);
    moved.set(row.key, before + step);
    if (shift === 0) {
      return e;
    }
    changed = true;
    return {...e, current: Math.max(row.least, current + shift), resulting: Math.max(row.least, (e.resulting as number) + shift), chained: true};
  });
  return changed ? out : effects;
}

/** The chips of one more answer to the same press, counted on from the answers already given (`before` — theirs, in order). */
export function effectsAfterAnswers(effects: ReadonlyArray<ActionEffect>, before: ReadonlyArray<ActionEffect>): ReadonlyArray<ActionEffect> {
  return before.length === 0 ? effects : effectsAfterPrice([...before, ...effects], {}).slice(before.length);
}

/** What a step of this very press takes off the card that acts, when the player points at it. */
export type OwnTargetMove = {icon: string, amount: number, points?: {from: number, to: number}};

/**
 * A CARD THAT TAKES FROM ITSELF PUTS BACK WHAT IT TOOK («remove 1 animal from ANY card and add it here» pointed at Predators): the server writes the gain
 * over the count as it is now — it is the same for every other candidate — so «you will receive 2 → 3 · 2 → 3 VP» stood over a press that leaves the
 * card at 2. The unit leaves first, and the gain goes on from there: «1 → 2», and its points from what the loss has left of them.
 */
export function effectsAfterOwnTarget(effects: ReadonlyArray<ActionEffect>, taken: OwnTargetMove | undefined): ReadonlyArray<ActionEffect> {
  if (taken === undefined || !effects.some((e) => e.note === 'on this card' && e.icon === taken.icon && e.direction === 'gain')) {
    return effects;
  }
  return effects.map((e): ActionEffect => {
    if (e.direction !== 'gain' || e.current === undefined || e.resulting === undefined) {
      return e;
    }
    if (e.note === 'on this card' && e.icon === taken.icon) {
      return {...e, current: Math.max(0, e.current - taken.amount), resulting: Math.max(0, e.resulting - taken.amount), chained: true};
    }
    // (The points of the same count — counted again only where the gain brings back exactly what was taken: the card's two readings are then the
    //  loss's own, in reverse.)
    if (e.icon === 'vp' && e.host === undefined && taken.points !== undefined &&
        effects.some((own) => own.note === 'on this card' && own.icon === taken.icon && own.amount === taken.amount)) {
      const {note: _note, noteParams: _params, ...own} = e;
      const {from, to} = taken.points;
      return {...own, amount: from - to, current: to, resulting: from, chained: true};
    }
    return e;
  });
}

/** The stock a later question of the same press stands on (the Venus spread's «current → resulting»). */
export function stockAfterPrice(stock: Readonly<Partial<Record<string, number>>>, price: StockPrice): Partial<Record<string, number>> {
  return Object.fromEntries(Object.entries(stock).map(([key, value]) =>
    [key, value === undefined ? undefined : Math.max(0, value - (price[key] ?? 0))]));
}

/**
 * AN ACTION THAT PLAYS A CARD IS ONE BILL (RX36 Live Experiments): its own price and the composed card's leave in ONE press, so the
 * price line counts both. It stood at the law's alone — «40 → 34, then a card» over a commit that left 22 — and the card's «−12»
 * beside it: two readings, neither the truth. The note («then play a card…») goes with the choice it was waiting for. `payment` is
 * what the composed play really sends, unit by unit: a card paid with titanium takes titanium here too.
 */
export function withPlayedCard(costs: ReadonlyArray<ActionEffect>, payment: Readonly<Partial<Record<string, number>>> | undefined): ReadonlyArray<ActionEffect> {
  if (payment === undefined) {
    return costs;
  }
  const out: Array<ActionEffect> = [...costs];
  for (const [unit, icon] of Object.entries(ROW_OF_UNIT)) {
    const paid = payment[unit] ?? 0;
    if (paid <= 0) {
      continue;
    }
    const at = out.findIndex((e) => e.direction === 'cost' && e.icon === icon && e.note !== 'production' && e.host === undefined);
    if (at < 0) {
      out.push({direction: 'cost', icon, amount: paid});
      continue;
    }
    const {note: _note, noteParams: _params, ...own} = out[at];
    out[at] = {...own, amount: own.amount + paid, ...(own.resulting === undefined ? {} : {resulting: Math.max(0, own.resulting - paid)})};
  }
  return out;
}
