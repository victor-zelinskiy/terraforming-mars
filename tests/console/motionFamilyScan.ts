/**
 * THE MOTION FAMILY SCAN — one reader of «which curve and which clock does this stylesheet move by» (2026-12-03).
 *
 * The product moves by ONE family: the easing tokens (`@con-ease-standard` · `-enter` · `-exit` · `-settle`, the
 * cursor's `var(--con-cursor-ease)`, any other token a sheet declares once and names) and durations on the ONE motion
 * scale (`calc(<base>ms * var(--motion-scale, 1))` — the player's speed setting and reduced motion reach them). What
 * stands outside the family is counted here, per stylesheet, in three classes:
 *
 *   offFamilyEase  a curve nobody named: the keywords `ease` · `ease-in` · `ease-out` · `ease-in-out`, or a
 *                  `cubic-bezier(…)` written in place — forty hand-tuned curves are forty motions of forty products;
 *   implicitEase   a `transition` / `animation` layer with a duration and NO timing function: the browser's default
 *                  `ease` — a curve nobody chose;
 *   rawDuration    a duration the motion scale does not reach (a bare `180ms` / `.2s`): the player's speed setting and
 *                  the e2e's `?motion=` pass it by. `0s` and the 1 ms «at once» are not durations.
 *
 * `linear` and `steps(…)` are in the family: a progress, a crossfade of pure opacity and a discrete frame are honest
 * uses of them. A LESS variable (`@x`), a `var(--x)` and a mixin call are tokens — what they hold is counted where it
 * is declared, once.
 *
 * Usage:
 *   tsx tests/console/motionFamilyScan.ts            — print the totals and the heaviest sheets (dry run)
 *   tsx tests/console/motionFamilyScan.ts --write    — regenerate `motionFamilyBaseline.json`
 *   tsx tests/console/motionFamilyScan.ts --hits <sheet.less>   — every line of one stylesheet that stands outside
 */
import * as fs from 'fs';
import * as path from 'path';

export const STYLES_DIR = path.resolve(__dirname, '..', '..', 'src', 'styles');
export const MOTION_FAMILY_BASELINE = path.resolve(__dirname, 'motionFamilyBaseline.json');

export const MOTION_FAMILY_KEYS = ['offFamilyEase', 'implicitEase', 'rawDuration'] as const;
export type MotionFamilyKey = typeof MOTION_FAMILY_KEYS[number];
export type MotionFamilyCounts = Partial<Record<MotionFamilyKey, number>>;
export type MotionFamilyBaseline = {
  /** Every stylesheet. */
  totals: MotionFamilyCounts,
  /** The LIVE sheets alone (the console and the shared layer) — the number the waves bring to zero. */
  live: MotionFamilyCounts,
  /** The desktop-only sheets that carry debt: FROZEN — they are deleted with their code, never migrated. */
  frozen: Array<string>,
  files: Record<string, MotionFamilyCounts>,
};

/**
 * THE DESKTOP-ONLY STYLESHEETS (`docs/DESKTOP_DEPRECATION_AUDIT.md` § 4 «Desktop-only (frozen)»): the desktop UI is
 * being deleted in waves, and a frozen sheet's debt leaves with its code — the ratchet holds it (no growth), the waves
 * that bring the family to zero do not touch it. A sheet that is gone drops out of the baseline by itself.
 */
export const FROZEN_DESKTOP_SHEETS: ReadonlySet<string> = new Set([
  'player_home.less', 'right_sidebar.less', 'players_overview.less', 'player_status_chip.less', 'other_player.less', 'hand_cards.less',
  'played_cards.less', 'actions_overlay.less', 'effects_overlay.less', 'victory_points.less', 'vp_progress.less', 'colonies_overlay.less',
  'additional_resources.less', 'initial_draft.less', 'start_game_flow.less', 'drawn_cards.less', 'reveal_viewer.less',
  'card_action_buttons.less', 'card_selection.less', 'log.less', 'card_help.less', 'cards_filter.less', 'colonies_filter.less',
  'corporations_filter.less', 'create_game_form.less', 'main_menu.less', 'start_screen.less', 'load_game_form.less', 'game_home.less',
  'games-overview.less', 'card_list.less', 'help.less', 'preferences.less', 'popup.less',
]);
export type MotionFamilyHit = {key: MotionFamilyKey, line: number, text: string};

/** Comments blanked (newlines kept — a hit names its line). */
export function stripStyleComments(source: string): string {
  const blank = (match: string) => match.replace(/[^\n]/g, ' ');
  return source.replace(/\/\*[\s\S]*?\*\//g, blank).replace(/(^|[^:])\/\/.*$/gm, (match, lead: string) => lead + blank(match.slice(lead.length)));
}

/** Split on top-level commas (never inside parentheses) — the layers of a `transition` / `animation`. */
export function splitLayers(value: string): Array<string> {
  const out: Array<string> = [];
  let depth = 0;
  let cur = '';
  for (const ch of value) {
    if (ch === '(') {
      depth++;
    } else if (ch === ')') {
      depth--;
    }
    if (ch === ',' && depth === 0) {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim() !== '') {
    out.push(cur);
  }
  return out.map((l) => l.trim());
}

const DECLARATION = /(?:^|[;{\s])((?:transition|animation)(?:-(?:duration|timing-function|delay))?)\+?_?\s*:\s*([^;{}]+)[;}]/g;
const OFF_FAMILY_KEYWORD = /(?<![\w@.-])(ease-in-out|ease-in|ease-out|ease)(?![\w-])/g;
const RAW_BEZIER = /cubic-bezier\(/g;
const FAMILY_TIMING = /(?<![\w@.-])(linear|step-start|step-end)(?![\w-])|steps\(|cubic-bezier\(|(?<![\w@.-])(?:ease-in-out|ease-in|ease-out|ease)(?![\w-])/;
const TIME = /(?<![\w.@-])(\d*\.?\d+)(ms|s)(?![\w-])/g;
/** A token that may hold a timing function or a duration: a LESS variable, a custom property, a mixin / function call. */
const TOKEN = /@[\w-]+|var\(--[\w-]+/;

/** A layer with the parts the motion scale already carries taken out (`calc(180ms * var(--motion-scale, 1))`). */
function withoutScaled(layer: string): string {
  let out = '';
  let i = 0;
  while (i < layer.length) {
    const at = layer.indexOf('calc(', i);
    if (at < 0) {
      out += layer.slice(i);
      break;
    }
    let depth = 0;
    let end = at;
    for (let j = at; j < layer.length; j++) {
      if (layer[j] === '(') {
        depth++;
      } else if (layer[j] === ')') {
        depth--;
        if (depth === 0) {
          end = j;
          break;
        }
      }
    }
    const call = layer.slice(at, end + 1);
    out += layer.slice(i, at) + (/--motion-scale|--con-motion/.test(call) ? ' SCALED ' : call);
    i = end + 1;
  }
  return out;
}

/** `var(--x, <fallback>)` → `var(--x)`, innermost first, until none is left. */
function withoutFallbacks(layer: string): string {
  let out = layer;
  for (let i = 0; i < 6; i++) {
    const next = out.replace(/var\(\s*(--[\w-]+)\s*,[^()]*(?:\([^()]*\)[^()]*)*\)/g, 'var($1)');
    if (next === out) {
      break;
    }
    out = next;
  }
  return out;
}

/** Every hit of a stylesheet's text, with its line. */
export function scanMotionFamily(source: string): Array<MotionFamilyHit> {
  const text = stripStyleComments(source);
  const hits: Array<MotionFamilyHit> = [];
  const lineOf = (index: number) => text.slice(0, index).split('\n').length;
  for (const m of text.matchAll(DECLARATION)) {
    const prop = m[1];
    const value = m[2];
    if (/^\s*(none|inherit|initial|unset)\s*$/.test(value)) {
      continue;
    }
    const line = lineOf((m.index ?? 0) + m[0].indexOf(prop));
    const shorthand = prop === 'transition' || prop === 'animation';
    for (const written of splitLayers(value)) {
      const show = `${prop}: ${written}`.replace(/\s+/g, ' ').slice(0, 140);
      // A token with a FALLBACK is the token (`var(--con-cursor-ease, ease)` moves by the cursor's curve — the fallback
      // is what a page without the token would do, and no page of the product is one).
      const layer = withoutFallbacks(written);
      if (prop !== 'transition-duration' && prop !== 'animation-duration' && prop !== 'transition-delay' && prop !== 'animation-delay') {
        const off = (layer.match(OFF_FAMILY_KEYWORD)?.length ?? 0) + (layer.match(RAW_BEZIER)?.length ?? 0);
        for (let k = 0; k < off; k++) {
          hits.push({key: 'offFamilyEase', line, text: show});
        }
      }
      const unscaled = withoutScaled(layer);
      const times = Array.from(unscaled.matchAll(TIME)).map((t) => (t[2] === 'ms' ? Number(t[1]) : Number(t[1]) * 1000));
      const hasScaled = unscaled.includes(' SCALED ');
      if (prop !== 'transition-timing-function' && prop !== 'animation-timing-function') {
        for (const ms of times) {
          if (ms > 1) {
            hits.push({key: 'rawDuration', line, text: show});
          }
        }
      }
      // A shorthand layer that runs (it names a time, scaled or not, or a token that may be one) and names no timing
      // function moves by the browser's default.
      if (shorthand && (times.some((ms) => ms > 1) || hasScaled) && !FAMILY_TIMING.test(layer) && !TOKEN.test(unscaled.replace(/var\(--motion-scale[^)]*\)/g, ''))) {
        hits.push({key: 'implicitEase', line, text: show});
      }
    }
  }
  return hits;
}

export function countMotionFamily(source: string): MotionFamilyCounts {
  const counts: MotionFamilyCounts = {};
  for (const hit of scanMotionFamily(source)) {
    counts[hit.key] = (counts[hit.key] ?? 0) + 1;
  }
  return counts;
}

/** Every stylesheet of the product, by its file name. */
export function scanStyles(dir = STYLES_DIR): Map<string, MotionFamilyCounts> {
  const out = new Map<string, MotionFamilyCounts>();
  for (const name of fs.readdirSync(dir).filter((f) => f.endsWith('.less')).sort()) {
    const counts = countMotionFamily(fs.readFileSync(path.join(dir, name), 'utf8'));
    if (MOTION_FAMILY_KEYS.some((k) => (counts[k] ?? 0) > 0)) {
      out.set(name, counts);
    }
  }
  return out;
}

export function baselineOf(scan: ReadonlyMap<string, MotionFamilyCounts>): MotionFamilyBaseline {
  const totals: MotionFamilyCounts = {};
  const live: MotionFamilyCounts = {};
  const frozen: Array<string> = [];
  const files: Record<string, MotionFamilyCounts> = {};
  for (const [name, counts] of scan) {
    files[name] = counts;
    const isFrozen = FROZEN_DESKTOP_SHEETS.has(name);
    if (isFrozen) {
      frozen.push(name);
    }
    for (const k of MOTION_FAMILY_KEYS) {
      totals[k] = (totals[k] ?? 0) + (counts[k] ?? 0);
      if (!isFrozen) {
        live[k] = (live[k] ?? 0) + (counts[k] ?? 0);
      }
    }
  }
  return {totals, live, frozen: frozen.sort(), files};
}

if (require.main === module) {
  const baseline = baselineOf(scanStyles());
  const sheet = process.argv.includes('--hits') ? process.argv[process.argv.indexOf('--hits') + 1] : undefined;
  if (sheet !== undefined) {
    for (const hit of scanMotionFamily(fs.readFileSync(path.join(STYLES_DIR, sheet), 'utf8'))) {
      console.log(`${String(hit.line).padStart(6)}  ${hit.key.padEnd(14)} ${hit.text}`);
    }
  } else if (process.argv.includes('--write')) {
    fs.writeFileSync(MOTION_FAMILY_BASELINE, JSON.stringify({
      '//': 'Per-stylesheet counts of motion OUTSIDE the one family (tests/console/motionFamilyScan.ts). Counts may only FALL. `live` is what the waves bring to zero; the `frozen` sheets are desktop-only and leave with their code. Regenerate with: tsx tests/console/motionFamilyScan.ts --write',
      ...baseline,
    }, null, 2) + '\n');
    console.log(`wrote ${path.relative(process.cwd(), MOTION_FAMILY_BASELINE)} — live: ${JSON.stringify(baseline.live)} · all: ${JSON.stringify(baseline.totals)}`);
  } else {
    console.log(`live: ${JSON.stringify(baseline.live)} · all: ${JSON.stringify(baseline.totals)} over ${Object.keys(baseline.files).length} stylesheets (${baseline.frozen.length} frozen)`);
    const weight = (c: MotionFamilyCounts) => MOTION_FAMILY_KEYS.reduce((a, k) => a + (c[k] ?? 0), 0);
    for (const [name, counts] of Object.entries(baseline.files).sort((a, b) => weight(b[1]) - weight(a[1])).slice(0, 25)) {
      console.log(`${String(weight(counts)).padStart(5)}  ${name}${FROZEN_DESKTOP_SHEETS.has(name) ? ' (frozen)' : ''}  ${JSON.stringify(counts)}`);
    }
  }
}
