/*
 * THE PODIUM'S BRIGHTNESS, READ AS THE SCENE'S LIGHT — the pure reading behind the finale's K test
 * (`console-finale-flash-budget.spec.ts`, «≤ 3 brightness swings a second»). The spec measures the podium's mean luma
 * on every screencast frame; this module decides what of that series is the scene's light.
 *
 *  · An EMPTY frame is the pump's, never the scene's (`paintedFrames`): a black JPEG (darker than half the series'
 *    median) and a DEGENERATE one — a bitmap of a few pixels (8 × 5 on the Steam Machine's CI-like profile, ≈ 20 % of
 *    the frames), whose «podium» is a mean of a handful of pixels: most read dark and fell to the luma test, the odd one
 *    read as bright as the scene and stood in the series as a swing of its own. Dropped by its SIZE.
 *  · A frame the NEXT painted frame takes back is the RENDERER's, not the scene's light (`keptFrames`): every frame is
 *    read as the median of itself and its two neighbours, so a swing is a change of light two painted frames keep. What
 *    the storyboards behind push 9's red (densest 7 — eight such frames) showed on the box: the podium's five score
 *    numbers gone from ONE painted frame under load, while the DOM held every number through every write (~600 writes a
 *    count, 18 runs, not one empty) — a re-raster of the text that did not make its frame. It never happened on the
 *    box's GPU unloaded (16 runs), it happened in every run once the number painted into its seat's larger layer. A
 *    light the product makes is never one frame long (no luminous event under `CEREMONY_MS.minEvent`, 240 ms — the J
 *    test's law, on the DOM), and a one-frame blink of the DOM is a DOM witness's to catch (the numbers': the spec's).
 * A frame taken back is never silently gone: `keptFrames` names it (`spikes`); the spec writes it beside the bench and
 * attaches its JPEG with its neighbours.
 */

/** One screencast frame: its time (ms from the first), the podium's mean luma (0–255) and the decoded bitmap's width. */
export type LumaFrame = {t: number, luma: number, w?: number};

/** A frame the next painted frame took back: where it stood, and how far off what its neighbours kept. */
export type LumaSpike = {t: number, luma: number, by: number};

/** The densest second: the most `times` inside any window of `windowMs`. */
export function perSecond(times: ReadonlyArray<number>, windowMs = 1000): number {
  const sorted = [...times].sort((a, b) => a - b);
  let best = 0;
  let lo = 0;
  for (let hi = 0; hi < sorted.length; hi++) {
    while (sorted[hi] - sorted[lo] >= windowMs) {
      lo++;
    }
    best = Math.max(best, hi - lo + 1);
  }
  return best;
}

/**
 * The frames the pump PAINTED. An empty frame is the pump's, never the scene's: a degenerate bitmap (narrower than half
 * the record's widest — a few pixels), then a black one (darker than half the median of the rest).
 */
export function paintedFrames(raw: ReadonlyArray<LumaFrame>): {series: Array<LumaFrame>, empty: number} {
  const widest = Math.max(0, ...raw.map((f) => f.w ?? 0));
  const whole = raw.filter((f) => f.w === undefined || f.w * 2 >= widest);
  const median = [...whole.map((f) => f.luma)].sort((a, b) => a - b)[Math.floor(whole.length / 2)] ?? 0;
  const series = whole.filter((f) => f.luma > median * 0.5);
  return {series, empty: raw.length - series.length};
}

/** The smallest change a taken-back frame is NAMED for (the judge's finest threshold); a smaller one is read as kept, unnamed. */
export const SPIKE_NAMED_AT = 0.5;

/**
 * The light two painted frames KEEP: every inner frame read as the median of itself and its two neighbours (the first
 * and the last stand as they are). A frame moved by ≥ `SPIKE_NAMED_AT` was taken back by the next one — named.
 */
export function keptFrames(series: ReadonlyArray<LumaFrame>): {series: Array<LumaFrame>, spikes: Array<LumaSpike>} {
  const out: Array<LumaFrame> = [];
  const spikes: Array<LumaSpike> = [];
  series.forEach((f, i) => {
    if (i === 0 || i === series.length - 1) {
      out.push(f);
      return;
    }
    const kept = [series[i - 1].luma, f.luma, series[i + 1].luma].sort((a, b) => a - b)[1];
    if (Math.abs(kept - f.luma) >= SPIKE_NAMED_AT) {
      spikes.push({t: f.t, luma: f.luma, by: Math.round((f.luma - kept) * 100) / 100});
    }
    out.push({...f, luma: kept});
  });
  return {series: out, spikes};
}

/** The fast swings of a luma series: a zig-zag with threshold `threshold` whose leg took ≤ `withinMs`. */
export function fastSwings(series: ReadonlyArray<LumaFrame>, threshold: number, withinMs = 400): Array<number> {
  const out: Array<number> = [];
  if (series.length === 0) {
    return out;
  }
  let anchor = series[0];
  let dir = 0;
  let extreme = series[0];
  for (const f of series) {
    if (dir >= 0 && f.luma >= extreme.luma) {
      extreme = f;
    }
    if (dir <= 0 && f.luma <= extreme.luma) {
      extreme = f;
    }
    const swing = extreme.luma - anchor.luma;
    if (dir === 0 && Math.abs(f.luma - anchor.luma) >= threshold) {
      dir = f.luma > anchor.luma ? 1 : -1;
      extreme = f;
    } else if (dir !== 0 && Math.abs(f.luma - extreme.luma) >= threshold && Math.sign(f.luma - extreme.luma) === -dir) {
      if (Math.abs(swing) >= threshold && extreme.t - anchor.t <= withinMs) {
        out.push(extreme.t);
      }
      anchor = extreme;
      extreme = f;
      dir = -dir;
    }
  }
  return out;
}

/** The thresholds the bench prints; the judge reads `T1`. */
export const SWING_THRESHOLDS = [0.5, 1, 2] as const;

export type SwingTable = Record<string, {swings: number, perSec: number}>;

/** The swings of a series at every threshold. */
export function swingTable(series: ReadonlyArray<LumaFrame>): SwingTable {
  const table: SwingTable = {};
  for (const threshold of SWING_THRESHOLDS) {
    const swings = fastSwings(series, threshold);
    table[`T${threshold}`] = {swings: swings.length, perSec: perSecond(swings)};
  }
  return table;
}

/** The whole reading of one recorded scene: what the pump painted, what two frames kept, and the swings of THAT. */
export function readBrightness(raw: ReadonlyArray<LumaFrame>): {
  /** What the pump painted — the measured frames, the empty ones dropped (the bench's evidence). */
  painted: Array<LumaFrame>,
  /** What the next painted frame kept — the series the swings are read on. */
  kept: Array<LumaFrame>,
  empty: number,
  spikes: Array<LumaSpike>,
  table: SwingTable,
} {
  const painted = paintedFrames(raw);
  const kept = keptFrames(painted.series);
  return {painted: painted.series, kept: kept.series, empty: painted.empty, spikes: kept.spikes, table: swingTable(kept.series)};
}
