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
 * usage: node scripts/ci/censusCoverage.mjs <census dir>… [--json <out.json>] [--unseen] [--only <dir prefix>] [--frame <id>]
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

/** What the census saw: for every block, the frames on which a screen drew it at rest, and while moving. */
export function seenBlocks(dirs) {
  const seen = new Map();
  let files = 0;
  let screens = 0;
  let blind = 0;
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
        for (const b of s.blocks) {
          const at = seen.get(b) ?? {rest: new Set(), moving: new Set(), specs: new Set()};
          at[how].add(frame);
          at.specs.add(census.file ?? name);
          seen.set(b, at);
        }
      }
    }
  }
  return {seen, files, screens, blind};
}

function main(argv) {
  const dirs = [];
  let json;
  let unseen = false;
  let only = '';
  let frame;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--frame') {
      frame = argv[++i];
    } else if (argv[i] === '--json') {
      json = argv[++i];
    } else if (argv[i] === '--unseen') {
      unseen = true;
    } else if (argv[i] === '--only') {
      only = argv[++i];
    } else {
      dirs.push(argv[i]);
    }
  }
  if (dirs.length === 0) {
    console.error('usage: node scripts/ci/censusCoverage.mjs <census dir>… [--json <out.json>] [--unseen] [--only <dir prefix>] [--frame <id>]');
    process.exit(2);
  }
  if (frame !== undefined && !FRAME_IDS.includes(frame)) {
    console.error(`--frame: one of ${FRAME_IDS.join(' · ')}`);
    process.exit(2);
  }
  const {seen, files, screens, blind} = seenBlocks(dirs);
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
