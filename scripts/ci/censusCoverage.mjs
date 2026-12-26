#!/usr/bin/env node
/**
 * THE COVERAGE MAP OF THE SCREEN CENSUS — which component of the client a pass ever STOOD on, on which frame.
 *
 * The census audits every screen a pass stands on (`tests/e2e/screenCensus.ts`); a screen no pass reaches is a screen no
 * audit asks — a field defect there is found by a player, never by a pass. Every look of the census names the BEM
 * blocks it saw drawn (`ScreenSeen.blocks`); a component is known by the block of its template's root (the first
 * element of its template that wears a static class). This map crosses the two: for every component, the frames on
 * which a screen AT REST drew its root — and the components no screen drew at all. THE FRAMES: `tv` — the 4K MODE, the
 * tv layout profile on ANY viewport (the couch's 3840×2160 and the field's 1920×1080 page lay out one logical space;
 * the product's priority until production, the owner 2026-12-10); then the other profiles by viewport — the Deck
 * 1280×800, 1280×720, a 1080p desktop (in quiet support: reported, never a worklist).
 *
 * A READING, NEVER A VERDICT: it fails nothing. Run it on the census of a whole-suite pass.
 *
 * AND BY STATE (`--states`): a component is stood on long before every state of it is — the notice of an empty list, the
 * row of a refused card, the plate of a price nobody can pay. Every look names the elements and modifiers it drew first
 * (`ScreenSeen.states`); the inventory is what the component's own file writes (`con-x__y`, `con-x--z`, and the family
 * `con-x--` its script completes). A state no 4K screen at rest drew is a state no audit asked and nobody's eye saw.
 *
 * usage: node scripts/ci/censusCoverage.mjs <census dir>… [--json <out.json>] [--unseen] [--states] [--only <dir prefix>] [--frame <id>]
 *   --states   the states' map on one frame (`--frame`, `tv` by default); with `--unseen` every state no pass stood on
 *   --played   with `--states --unseen`: what the bottle's own games drew (`TM_BOTTLE_STATES`, tests/client/bottle/statesDrawn.ts) — a state
 *              no screen showed is marked with the table that draws it, or `nowhere`: no road leads to it that a game has walked
 *   --unseen   list every component no screen drew at rest on some frame, by directory
 *   --frame    judge the unseen list on this frame alone (`tv` — the 4K mode)
 *   --only     the inventory under this prefix of src/client/components (e.g. `console/`)
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const HERE = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(HERE), '../..');
const COMPONENTS = path.join(ROOT, 'src', 'client', 'components');
/** The declared exceptions (`kind`: motion · veil · headless · unreachable, each with its reason). */
const EXEMPTIONS = path.join(ROOT, 'tests', 'e2e', 'coverageExemptions.json');

/** The declared exceptions, by block. */
export function exemptions(file = EXEMPTIONS) {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).blocks ?? {} : {};
}

/** The declared kind of a state no screen at rest can draw (`states` — by its ending), or undefined. */
export function declaredState(state, file = EXEMPTIONS) {
  const rows = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).states ?? [] : [];
  return rows.find((row) => new RegExp(row.match).test(state))?.kind;
}

/** The frames of a screen that is not the tv profile, by viewport. */
export const FRAMES = {'1280×800': 'deck', '1280×720': '720', '1920×1080': '1080'};
/** Every frame of the map, the 4K mode first. */
export const FRAME_IDS = ['tv', 'deck', '720', '1080'];

/**
 * The frame of one screen: `tv` when the tv profile drew it (`profile`, said by the census since the 4K focus — and a
 * 3840×2160 screen of an older census, which only the tv profile lays out), else the viewport's frame.
 */
export function frameOf(screen) {
  const viewport = String(screen.key ?? '').split(' | ')[0];
  if (screen.profile === 'tv' || (screen.profile === undefined && viewport === '3840×2160')) {
    return 'tv';
  }
  return FRAMES[viewport] ?? 'other';
}

/** A class up to its first `__` / `--`. */
export function blockOf(cls) {
  return cls.split(/__|--/)[0];
}

/**
 * The root block of a component's template — the block of the first static class its template wears (a root that is a
 * transition or a teleport wears none: its first child does). `undefined`: the template wears no static class.
 */
export function rootBlockOf(source) {
  const open = source.indexOf('<template');
  if (open < 0) {
    return undefined;
  }
  const body = source.slice(source.indexOf('>', open) + 1).replace(/<!--[\s\S]*?-->/g, '');
  const tag = /<[A-Za-z][\w-]*\b((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
  for (let m = tag.exec(body); m !== null; m = tag.exec(body)) {
    const cls = /(?:^|\s)class="([^"]*)"/.exec(m[1]);
    const first = cls?.[1].trim().split(/\s+/).find((c) => /^[a-z][a-z0-9-]*(?:__[a-z0-9-]+)?(?:--[a-z0-9-]+)?$/.test(c));
    if (first !== undefined) {
      return blockOf(first);
    }
  }
  return undefined;
}

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, {withFileTypes: true})) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      walk(p, out);
    } else if (e.name.endsWith('.vue')) {
      out.push(p);
    }
  }
  return out;
}

/** Every component under `src/client/components`: its path and its root block. */
export function inventory() {
  return walk(COMPONENTS)
    .map((file) => ({file: path.relative(COMPONENTS, file).split(path.sep).join('/'), block: rootBlockOf(fs.readFileSync(file, 'utf8'))}));
}

/** A class that names a state of a block: an element, a modifier — or a family the script completes (`con-x--`). */
const STATE = /(?<![\w-])[a-z][a-z0-9]*(?:-[a-z0-9]+)*(?:__[a-z0-9]+(?:-[a-z0-9]+)*)?(?:--(?:[a-z0-9]+(?:-[a-z0-9]+)*)?)?(?![\w-])/g;

/**
 * The states a component's own file writes: the whole classes, and the FAMILIES (`con-x--` + a value, `con-x__y--${…}`)
 * — a family is stood on where any class of it was. Comments say nothing; a `data-…` attribute and a file's path are no class.
 */
export function statesOf(source) {
  const body = source.replace(/<!--[\s\S]*?-->/g, ' ').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|\s)\/\/[^\n]*/g, ' ');
  const out = new Set();
  for (const match of body.matchAll(STATE)) {
    const cls = match[0];
    if (/__|--/.test(cls) && /^(?:con|cm|cleg|ccard|pcard|ev|caanno)-?/.test(cls) && !cls.startsWith('--')) {
      // (`'con-eg--n' + density`, `con-reveal__strip--n${n}`: the script completes the NAME — a family by its beginning, and no class of its own.)
      const completed = !cls.endsWith('--') && /^(?:\$\{|['"`]\s*\+)/.test(body.slice(match.index + cls.length, match.index + cls.length + 12));
      out.add(completed ? `${cls}*` : cls);
    }
  }
  // (A whole class that a family of the same file covers is the family's own value: it is counted by itself.)
  return [...out].sort();
}

/** Is `drawn` this state — itself, or one of the family it begins? */
const isOf = (state, drawn) => (state.endsWith('--') ? drawn.startsWith(state) : state.endsWith('*') ? drawn.length > state.length - 1 && drawn.startsWith(state.slice(0, -1)) : drawn === state);
const family = (state) => state.endsWith('--') || state.endsWith('*');

/** What the census saw: for every block, the frames on which a screen drew it at rest, and while moving. */
export function seenBlocks(dirs) {
  const seen = new Map();
  let files = 0;
  let screens = 0;
  let blind = 0;
  /** Every state drawn: class → the frames it stood on at rest, and while moving. */
  const states = new Map();
  let told = 0;
  for (const dir of dirs) {
    for (const name of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
      let census;
      try {
        census = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
      } catch {
        continue;
      }
      files++;
      for (const s of census.screens ?? []) {
        screens++;
        if (!Array.isArray(s.blocks)) {
          blind++; // (a census before the blocks were said — it counts, and says nothing of coverage)
          continue;
        }
        const frame = frameOf(s);
        const how = s.moving === true ? 'moving' : 'rest';
        told += Array.isArray(s.states) ? 1 : 0;
        for (const c of s.states ?? []) {
          const at = states.get(c) ?? {rest: new Set(), moving: new Set()};
          at[how].add(frame);
          states.set(c, at);
        }
        for (const b of s.blocks) {
          const at = seen.get(b) ?? {rest: new Set(), moving: new Set(), specs: new Set()};
          at[how].add(frame);
          at.specs.add(census.file ?? name);
          seen.set(b, at);
        }
      }
    }
  }
  return {seen, files, screens, blind, states, told};
}

/** What the bottle's games drew: a state → the first table that did (`tests/client/bottle/statesDrawn.ts`). */
function playedStates(dir) {
  const out = new Map();
  for (const name of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    for (const [state, table] of Object.entries(JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')).states ?? {})) {
      if (!out.has(state)) {
        out.set(state, table);
      }
    }
  }
  return out;
}

/** THE STATES' MAP — for every component, which of its states a screen at rest drew on `frame`. */
function statesMap({states, told, files, frame, only, unseen, json, played}) {
  const roads = played === undefined ? undefined : playedStates(played);
  const road = (state) => (family(state) ? [...roads].find(([c]) => isOf(state, c))?.[1] : roads.get(state)) ?? 'nowhere';
  const declared = exemptions();
  const drew = (state, how) => (family(state) ?
    [...states].some(([c, at]) => isOf(state, c) && at[how].has(frame)) : states.get(state)?.[how].has(frame) === true);
  const rows = inventory().filter((c) => c.file.startsWith(only)).map((c) => {
    const all = statesOf(fs.readFileSync(path.join(COMPONENTS, c.file), 'utf8'));
    const rest = all.filter((s) => drew(s, 'rest'));
    const moving = all.filter((s) => !rest.includes(s) && drew(s, 'moving'));
    const exempt = c.block === undefined ? undefined : declared[c.block]?.kind;
    const unseenStates = all.filter((s) => !rest.includes(s) && !moving.includes(s));
    const never = unseenStates.filter((s) => declaredState(s) === undefined);
    return {...c, ...(exempt === undefined ? {} : {exempt}), states: all.length, rest: rest.length, moving, declared: unseenStates.length - never.length, never};
  }).filter((r) => r.states > 0);
  const asked = rows.filter((r) => r.exempt === undefined);
  const sum = (list, read) => list.reduce((n, r) => n + read(r), 0);
  const total = sum(asked, (r) => r.states);
  console.log(`${files} census file(s) · ${told} look(s) that named states${told === 0 ? ' — a census before the states\' map says nothing here' : ''}`);
  console.log(`THE STATES on ${frame}: ${sum(asked, (r) => r.rest)} of ${total} stood on at rest (${Math.round(100 * sum(asked, (r) => r.rest) / Math.max(1, total))} %) · ` +
    `${sum(asked, (r) => r.moving.length)} only moving · ${sum(asked, (r) => r.never.length)} never · ${sum(asked, (r) => r.declared)} declared (a beat, a surface put aside, a mirror) · ${asked.length} component(s), ${rows.length - asked.length} declared exempt`);
  if (unseen) {
    for (const r of asked.filter((x) => x.never.length > 0).sort((a, b) => b.never.length - a.never.length || a.file.localeCompare(b.file))) {
      console.log(`\n${r.file} — ${r.never.length} of ${r.states} never`);
      for (const s of r.never) {
        console.log(`  .${s}${s.endsWith('--') ? '*' : ''}${roads === undefined ? '' : ` ← ${road(s)}`}`);
      }
    }
  }
  if (roads !== undefined) {
    const never = asked.flatMap((r) => r.never);
    console.log(`\nTHE GAMES OF THE BOTTLE drew ${never.filter((s) => road(s) !== 'nowhere').length} of the ${never.length} never seen; ${never.filter((s) => road(s) === 'nowhere').length} nowhere`);
  }
  if (json !== undefined) {
    fs.writeFileSync(json, JSON.stringify({files, told, frame, components: rows}, null, 1));
  }
}

function main(argv) {
  const dirs = [];
  let json;
  let unseen = false;
  let byState = false;
  let played;
  let only = '';
  let frame;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--frame') {
      frame = argv[++i];
    } else if (argv[i] === '--json') {
      json = argv[++i];
    } else if (argv[i] === '--unseen') {
      unseen = true;
    } else if (argv[i] === '--states') {
      byState = true;
    } else if (argv[i] === '--played') {
      played = argv[++i];
    } else if (argv[i] === '--only') {
      only = argv[++i];
    } else {
      dirs.push(argv[i]);
    }
  }
  if (dirs.length === 0) {
    console.error('usage: node scripts/ci/censusCoverage.mjs <census dir>… [--json <out.json>] [--unseen] [--states] [--played <dir>] [--only <dir prefix>] [--frame <id>]');
    process.exit(2);
  }
  if (frame !== undefined && !FRAME_IDS.includes(frame)) {
    console.error(`--frame: one of ${FRAME_IDS.join(' · ')}`);
    process.exit(2);
  }
  const {seen, files, screens, blind, states, told} = seenBlocks(dirs);
  if (byState) {
    statesMap({states, told, files, frame: frame ?? 'tv', only, unseen, json, played});
    return;
  }
  const frames = FRAME_IDS;
  // (A root block worn by more than one component is seen for all of them at once: said beside each — `shared`.)
  const all = inventory();
  const wearers = new Map();
  for (const c of all) {
    if (c.block !== undefined) {
      wearers.set(c.block, (wearers.get(c.block) ?? 0) + 1);
    }
  }
  const declared = exemptions();
  const rows = all.filter((c) => c.file.startsWith(only)).map((c) => {
    const at = c.block === undefined ? undefined : seen.get(c.block);
    const rest = frames.filter((f) => at?.rest.has(f) === true);
    const moving = frames.filter((f) => at?.moving.has(f) === true && at?.rest.has(f) !== true);
    const exempt = c.block === undefined ? undefined : declared[c.block]?.kind;
    // REACHED: at rest — or, for a declared motion layer, drawn moving; a veil / a headless binder / an unreachable component
    // on every frame.
    const reached = exempt === 'veil' || exempt === 'headless' || exempt === 'unreachable' ? [...frames] : frames.filter((f) => rest.includes(f) || (exempt === 'motion' && moving.includes(f)));
    return {
      ...c, rest, moving, reached, ...(exempt === undefined ? {} : {exempt}),
      specs: at === undefined ? 0 : at.specs.size, shared: c.block === undefined ? 0 : (wearers.get(c.block) ?? 1) - 1,
    };
  });
  const known = rows.filter((r) => r.block !== undefined);
  const count = (pred) => known.filter(pred).length;
  console.log(`${files} census file(s) · ${screens} screen(s)${blind > 0 ? ` (${blind} without blocks — a census before the map)` : ''}`);
  console.log(`${rows.length} component(s)${only === '' ? '' : ` under ${only}`} · ${known.length} with a root block (${rows.length - known.length} wear no static class)`);
  for (const f of frames) {
    console.log(`  at rest on ${f.padEnd(4)}: ${String(count((r) => r.rest.includes(f))).padStart(4)} (${Math.round(100 * count((r) => r.rest.includes(f)) / Math.max(1, known.length))} %)`);
  }
  console.log(`  at rest on all four: ${count((r) => r.rest.length === frames.length)} · on none: ${count((r) => r.rest.length === 0)} (of which seen only moving: ${count((r) => r.rest.length === 0 && r.moving.length > 0)})`);
  console.log(`  REACHED (at rest, or a declared motion layer drawn moving, or declared exempt — tests/e2e/coverageExemptions.json):`);
  for (const f of frames) {
    console.log(`    on ${f.padEnd(4)}: ${String(count((r) => r.reached.includes(f))).padStart(4)} (${Math.round(100 * count((r) => r.reached.includes(f)) / Math.max(1, known.length))} %)`);
  }
  console.log(`    on all four: ${count((r) => r.reached.length === frames.length)} of ${known.length} (${Math.round(100 * count((r) => r.reached.length === frames.length) / Math.max(1, known.length))} %) · on none: ${count((r) => r.reached.length === 0)}`);
  console.log(`  ${count((r) => r.shared > 0)} share their root block with another component (seen together)`);
  if (frame !== undefined) {
    console.log(`  THE FRAME ${frame}: ${count((r) => r.reached.includes(frame))} of ${known.length} reached — ${count((r) => !r.reached.includes(frame))} to go`);
  }
  if (unseen) {
    const byDir = new Map();
    for (const r of known.filter((x) => (frame === undefined ? x.reached.length < frames.length : !x.reached.includes(frame)))) {
      const d = path.posix.dirname(r.file);
      byDir.set(d, [...(byDir.get(d) ?? []), r]);
    }
    for (const [d, list] of [...byDir].sort((a, b) => a[0].localeCompare(b[0]))) {
      console.log(`\n${d}/`);
      for (const r of list.sort((a, b) => a.reached.length - b.reached.length || a.file.localeCompare(b.file))) {
        const missing = frames.filter((f) => !r.reached.includes(f));
        console.log(`  ${path.posix.basename(r.file).padEnd(44)} .${r.block.padEnd(28)} ${r.reached.length === 0 ? 'NEVER reached' : `not on ${missing.join(' · ')}`}${r.moving.length > 0 ? ` (moving: ${r.moving.join(' · ')})` : ''}${r.shared > 0 ? ` [block shared with ${r.shared}]` : ''}`);
      }
    }
  }
  if (json !== undefined) {
    fs.writeFileSync(json, JSON.stringify({files, screens, blind, frames, components: rows}, null, 1));
  }
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === HERE) {
  main(process.argv.slice(2));
}
