// `node scripts/console-scale-once.mjs [--json <file>] [--css <file>] [--template <file>]` — A WORD IS SCALED ONCE.
//
// The console's chrome is sized in REM, and on the TV profile the root's font size carries the UI scale
// (`--con-ui-scale` = min(vw / 1920, vh / 1080): 2 on a 4K panel). Content authored in PX — card faces, benefit glyphs,
// effect chips — is integrated by `zoom: … var(--con-ui-scale)` on its slot. A WORD SIZED IN REM INSIDE SUCH A SLOT IS
// SCALED TWICE: once by its rem, once by the slot's zoom — on a 4K panel it is drawn at twice the size it has on every
// other display (the colonies' rail: «КОСМИЧЕСКИЕ ГОРОДА» across the line, over values half its height).
//
// The scale differs from 1 on the TV profile alone, so the class is invisible on a desk and on the handheld — and a
// screenshot of ONE screen says nothing about the next slot. This tool reads the construction instead:
//
//   · the SHEET, compiled (`src/styles/common.less` through the project's own `less`): which elements are zoomed by the
//     scale, which divide it back out (`zoom: calc(1 / var(--con-ui-scale, 1))`), and what sizes every word — a rem / a
//     `--con-t-*` token (carries the scale), a px (does not), or nothing of its own (inherits);
//   · every component's TEMPLATE (`@vue/compiler-dom`): for each element that prints text inside a slot zoomed by the
//     scale, the nearest rule that sizes it. A rem → `rem`: scaled twice. No rule up to the slot → `inherited`: the
//     size comes from outside the slot, where it is rem-born — scaled twice as well.
//
// Selectors are matched structurally (a rule's last compound against the element, its earlier classes against the
// ancestors) — the profile's own rules (`html.con-profile-tv …`) win, the other profiles' rules are not read. What it
// cannot see: a component's ROOT rendered inside another component's zoomed slot (the two live in two templates).
//
// `--json <file>`      the pairs, for the guard (`tests/console/scaleOnceGuard.spec.ts`).
// `--css <file>`       read this compiled sheet instead of compiling the project's.
// `--template <file>`  read this one template (a bare template's markup) instead of the client's components.
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';

const require = createRequire(process.cwd() + '/package.json');
const {parse: parseTemplate} = require('@vue/compiler-dom');

const ROOT = process.cwd();
const args = process.argv.slice(2);
const argOf = (name) => {
  const at = args.indexOf(name);
  return at < 0 ? undefined : args[at + 1];
};

// ── THE SHEET ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Every `.vue` of the client. */
function componentFiles() {
  const out = [];
  const list = (dir) => {
    for (const e of fs.readdirSync(dir, {withFileTypes: true})) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        list(p);
      } else if (e.name.endsWith('.vue')) {
        out.push(p);
      }
    }
  };
  list(path.join(ROOT, 'src', 'client'));
  return out;
}

/** The bundle, plus the `<style>` blocks the components carry themselves (a few are px-authored there). */
async function compiledSheet() {
  const given = argOf('--css');
  if (given !== undefined) {
    return fs.readFileSync(given, 'utf8');
  }
  const less = require('less');
  const entry = path.join(ROOT, 'src', 'styles', 'common.less');
  const parts = [(await less.render(fs.readFileSync(entry, 'utf8'), {filename: entry})).css];
  for (const file of componentFiles()) {
    const source = fs.readFileSync(file, 'utf8');
    for (const m of source.matchAll(/\n<style([^>]*)>([\s\S]*?)\n<\/style>/g)) {
      parts.push(/lang="less"/.test(m[1]) ? (await less.render(m[2], {filename: file})).css : m[2]);
    }
  }
  return parts.join('\n');
}

const OTHER_PROFILE = /con-profile-(?:handheld|standard|large)/;
const TV_PROFILE = /con-profile-tv/;

/** A selector list split at its top-level commas (a comma inside `:is(a, b)` is not one). */
function splitTop(list) {
  const out = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < list.length; i++) {
    const ch = list[i];
    depth += ch === '(' ? 1 : ch === ')' ? -1 : 0;
    if (ch === ',' && depth === 0) {
      out.push(list.slice(from, i));
      from = i + 1;
    }
  }
  out.push(list.slice(from));
  return out;
}

/** A selector with every functional pseudo-class cut out (balanced), each cut reported as `[name, argument]`. */
function cutFunctional(selector) {
  const cuts = [];
  let out = '';
  let i = 0;
  while (i < selector.length) {
    const m = /^:(not|has|is|where)\(/.exec(selector.slice(i, i + 8));
    if (m === null) {
      out += selector[i++];
      continue;
    }
    let depth = 1;
    let at = i + m[0].length;
    while (depth > 0 && at < selector.length) {
      const ch = selector[at++];
      depth += ch === '(' ? 1 : ch === ')' ? -1 : 0;
    }
    cuts.push({name: m[1], arg: selector.slice(i + m[0].length, at - 1), at: out.length});
    i = at;
  }
  return {bare: out, cuts};
}

/**
 * One selector → its subject (the last compound), the classes of the compounds before it (the page's own excluded) and
 * what the subject must / must not HOLD as a direct child (`:has(> .x)` · `:not(:has(> .x))` — how a slot tells «I hold
 * a word» from «I hold a picture»).
 */
function readSelector(selector) {
  const {bare, cuts} = cutFunctional(selector.trim());
  if (bare === '' || /[\s>+~]$/.test(bare)) {
    // The subject IS a functional pseudo-class (`.card > :is(.card-container, .pcard)`): each alternative is a subject.
    const last = cuts[cuts.length - 1];
    if (last !== undefined && (last.name === 'is' || last.name === 'where') && last.at === bare.length) {
      return splitTop(last.arg).flatMap((alternative) => readSelector(bare + alternative.trim()));
    }
    return [];
  }
  const compounds = bare.split(/\s*[>+~]\s*|\s+/).filter((c) => c !== '');
  const lastRaw = compounds.pop() ?? '';
  if (/::?(?:before|after|placeholder|marker|selection)/.test(lastRaw)) {
    return []; // a pseudo-element is not the element's own text
  }
  const last = lastRaw.replace(/:[\w-]+(?:\([^)]*\))?/g, '');
  const classes = [...last.matchAll(/\.([A-Za-z0-9_-]+)/g)].map((m) => m[1]);
  const tag = /^[a-zA-Z][\w-]*/.exec(last)?.[0]?.toLowerCase();
  if (classes.length === 0 && tag === undefined) {
    return [];
  }
  const context = [];
  for (const compound of compounds) {
    if (/^(?:html|body|:root)\b/.test(compound)) {
      continue;
    }
    for (const m of compound.matchAll(/\.([A-Za-z0-9_-]+)/g)) {
      context.push(m[1]);
    }
  }
  // Only the cuts that stood on the SUBJECT (after the last combinator of the bare selector) speak of its children.
  const subjectFrom = bare.length - lastRaw.length;
  const holds = [];
  const holdsNot = [];
  for (const cut of cuts.filter((c) => c.at >= subjectFrom)) {
    const direct = (arg) => /^>\s*\.([A-Za-z0-9_-]+)\s*$/.exec(arg.trim())?.[1];
    if (cut.name === 'has' && direct(cut.arg) !== undefined) {
      holds.push(direct(cut.arg));
    }
    const inner = /^:has\(([\s\S]*)\)$/.exec(cut.arg.trim());
    if (cut.name === 'not' && inner !== null && direct(inner[1]) !== undefined) {
      holdsNot.push(direct(inner[1]));
    }
  }
  return [{tag, classes, context, holds, holdsNot}];
}

/** A selector's weight in the cascade, near enough: its classes, attributes and pseudo-classes over its tags. */
function weightOf(selector) {
  const classes = (selector.match(/\.[A-Za-z0-9_-]+|\[[^\]]*\]|:(?!not\(|is\(|where\(|has\(|:)[\w-]+/g) ?? []).length;
  const tags = selector.trim().split(/\s*[>+~]\s*|\s+/).filter((c) => /^[a-zA-Z]/.test(c)).length;
  return classes * 100 + tags;
}

/** `rem` — carries the scale · `px` — does not · `inherit` — relative to what stands above. */
function fontKind(value) {
  if (/var\(--con-t-|\d\s*rem\b|\drem\b|--con-ui-scale/.test(value)) {
    return 'rem';
  }
  if (/\dpx\b|\dpt\b/.test(value)) {
    return 'px';
  }
  return 'inherit';
}
/**
 * THE TOKENS THAT CARRY THE SCALE: the scale itself, and every custom property the sheet reads with a fallback made of
 * it — `var(--con-start-qzoom, calc(0.52 * var(--con-ui-scale, 1)))` says the queue's zoom is a product of the scale, so
 * `zoom: calc(1 / var(--con-start-qzoom))` on the pill under a queue card gives the scale back.
 */
const carriers = new Set(['--con-ui-scale']);
function readCarriers(css) {
  for (const m of css.matchAll(/var\((--[\w-]+),\s*calc\([^;{}]*?--con-ui-scale/g)) {
    carriers.add(m[1]);
  }
}
/** `multiply` — zoomed by the scale · `divide` — gives the scale back · undefined — not the scale's business. */
function zoomKind(value) {
  const hits = [...carriers].map((token) => value.indexOf(token)).filter((i) => i >= 0);
  const at = hits.length === 0 ? -1 : Math.min(...hits);
  if (at < 0) {
    return undefined;
  }
  // The scale under a division sign — `calc(1 / var(--con-ui-scale, 1))`, `calc(1.15 / var(--con-ui-scale, 1))`, or one
  // over a token that itself carries the scale (`calc(1 / var(--con-start-qzoom, calc(0.62 * var(--con-ui-scale, 1))))`).
  return /\/\s*var\(/.test(value.slice(0, at)) ? 'divide' : 'multiply';
}

function readSheet(css) {
  readCarriers(css);
  const rules = [];
  let order = 0;
  const walk = (text) => {
    let i = 0;
    while (i < text.length) {
      const open = text.indexOf('{', i);
      if (open < 0) {
        break;
      }
      const head = text.slice(i, open).trim();
      let depth = 1;
      let at = open + 1;
      while (depth > 0 && at < text.length) {
        const ch = text[at++];
        depth += ch === '{' ? 1 : ch === '}' ? -1 : 0;
      }
      const body = text.slice(open + 1, at - 1);
      if (head.startsWith('@')) {
        if (/^@(?:media|container|supports|layer)/.test(head)) {
          walk(body);
        }
      } else {
        // (The LAST declaration of a body is the one that stands — a mixin's size, then the rule's own.)
        const zoom = [...body.matchAll(/(?:^|;)\s*zoom:\s*([^;]+)/g)].pop()?.[1]?.trim();
        // (`font:` is a size too: `font: inherit` hands the question up, `font: 700 12px/1 …` answers it.)
        const font = [...body.matchAll(/(?:^|;)\s*font(-size)?:\s*([^;]+)/g)].map((m) => {
          const value = m[2].trim();
          return m[1] !== undefined ? value : /^inherit\b/.test(value) ? 'inherit' : (/(?:^|\s)((?:\d*\.)?\d+(?:px|pt|rem|em|%))(?:\/|\s|$)/.exec(value)?.[1] ?? 'inherit');
        }).pop();
        if (zoom !== undefined || font !== undefined) {
          for (const selector of splitTop(head)) {
            if (OTHER_PROFILE.test(selector)) {
              continue;
            }
            for (const read of readSelector(selector)) {
              rules.push({...read, tv: TV_PROFILE.test(selector), weight: weightOf(selector), order: order++, zoom, font});
            }
          }
        }
      }
      i = at;
    }
  };
  walk(css.replace(/\/\*[\s\S]*?\*\//g, ''));
  // Indexed by the subject's last class (or its tag, for a rule with no class).
  const byKey = new Map();
  for (const rule of rules) {
    const key = rule.classes.length > 0 ? `.${rule.classes[rule.classes.length - 1]}` : rule.tag;
    (byKey.get(key) ?? byKey.set(key, []).get(key)).push(rule);
  }
  return byKey;
}

// ── THE TEMPLATES ────────────────────────────────────────────────────────────────────────────────────────────────────

function classesOf(node) {
  const out = new Set();
  for (const p of node.props ?? []) {
    if (p.type === 6 && p.name === 'class' && p.value) {
      for (const c of p.value.content.split(/\s+/)) {
        if (c !== '') {
          out.add(c);
        }
      }
    }
    if (p.type === 7 && p.name === 'bind' && p.arg?.content === 'class' && p.exp) {
      for (const m of p.exp.content.matchAll(/'([A-Za-z0-9_-]+(?:\s+[A-Za-z0-9_-]+)*)'/g)) {
        for (const c of m[1].split(/\s+/)) {
          out.add(c);
        }
      }
    }
  }
  return out;
}
const printsText = (node) => (node.children ?? []).some((c) => (c.type === 2 && c.content.trim() !== '') || c.type === 5);

function readTemplates(sheet, sources) {
  const places = [];
  /** The rules of the sheet that match an element standing under `above` (the class sets of its ancestors). */
  const matching = (el, above) => {
    const out = [];
    const keys = [...el.classes].map((c) => `.${c}`);
    if (el.tag !== undefined) {
      keys.push(el.tag);
    }
    for (const key of keys) {
      for (const rule of sheet.get(key) ?? []) {
        if (rule.classes.some((c) => !el.classes.has(c))) {
          continue;
        }
        if (rule.classes.length === 0 && rule.tag !== el.tag) {
          continue;
        }
        if (rule.classes.length > 0 && rule.tag !== undefined && el.tag !== undefined && rule.tag !== el.tag) {
          continue;
        }
        if (rule.context.some((c) => !above.some((set) => set.has(c)))) {
          continue;
        }
        if (rule.holds.some((c) => !el.holds.has(c)) || rule.holdsNot.some((c) => el.holds.has(c))) {
          continue;
        }
        out.push(rule);
      }
    }
    return out;
  };
  /** The winning declaration, as the cascade picks it: the more specific selector, then the later one. (The TV's own
   *  rule — `html.con-profile-tv .x` — outweighs a bare `.x` by its own selector; a rule that names the slot
   *  — `.slot > .x` — outweighs both where it has more classes.) */
  const winning = (rules, prop) => {
    const candidates = rules.filter((r) => r[prop] !== undefined);
    return candidates.length === 0 ? undefined :
      candidates.reduce((a, b) => (b.weight > a.weight || (b.weight === a.weight && b.order > a.order) ? b : a))[prop];
  };

  const visit = (node, file, chain) => {
    if (node.type !== 1) {
      for (const child of node.children ?? []) {
        visit(child, file, chain);
      }
      return;
    }
    const component = node.tagType === 1;
    // What the element holds as a direct child — every branch of a `v-if` chain counts (a slot that MAY hold a word is
    // read as the slot of a word).
    const holds = new Set();
    for (const child of node.children ?? []) {
      if (child.type === 1) {
        for (const c of classesOf(child)) {
          holds.add(c);
        }
      }
    }
    const el = {tag: component || node.tagType === 3 ? undefined : node.tag.toLowerCase(), classes: classesOf(node), holds, line: node.loc.start.line};
    const above = chain.map((c) => c.classes);
    const rules = matching(el, above);
    const zoom = winning(rules, 'zoom');
    const font = winning(rules, 'font');
    // (A form control with no rule of its own is sized by the browser, in px — it inherits nothing.)
    const control = el.tag === 'button' || el.tag === 'input' || el.tag === 'select' || el.tag === 'textarea';
    const entry = {
      ...el, zoom: zoom === undefined ? undefined : zoomKind(zoom), zoomValue: zoom,
      font: font !== undefined ? fontKind(font) : control ? 'px' : undefined, fontValue: font ?? (control ? '(the browser\'s control size)' : undefined),
    };
    const next = node.tagType === 3 ? chain : [...chain, entry];

    if (!component && node.tagType !== 3 && printsText(node)) {
      // The slot the text stands in: the nearest element above (or itself) that multiplies, unless a division stands
      // between it and the text.
      let slotAt = -1;
      for (let i = next.length - 1; i >= 0; i--) {
        if (next[i].zoom === 'divide') {
          break;
        }
        if (next[i].zoom === 'multiply') {
          slotAt = i;
          break;
        }
      }
      if (slotAt >= 0) {
        // What sizes the text: the nearest rule from the element upwards. Inside the slot (the slot itself included) a
        // rem is `rem`; ABOVE the slot a rem is `inherited` — the size comes down already carrying the scale; with no
        // rule at all the size is the root's, which carries it too. A px anywhere on the way is a size that does not.
        let kind = 'inherited';
        let by = entry;
        for (let i = next.length - 1; i >= 0; i--) {
          if (next[i].font === 'rem' || next[i].font === 'px') {
            kind = next[i].font === 'px' ? 'px' : i >= slotAt ? 'rem' : 'inherited';
            by = next[i];
            break;
          }
        }
        if (kind !== 'px') {
          const slot = next[slotAt];
          const nameOf = (x) => {
            const sized = [...x.classes].filter((c) => (sheet.get(`.${c}`) ?? []).some((r) => r.font !== undefined || r.zoom !== undefined));
            return sized[0] ?? [...x.classes][0] ?? x.tag ?? '?';
          };
          places.push({
            slot: nameOf(slot), word: kind === 'rem' ? nameOf(by) : `${nameOf(entry)}`, kind,
            font: kind === 'rem' ? by.fontValue : by.fontValue === undefined ? '(the root\'s)' : `${by.fontValue} above the slot`, zoom: slot.zoomValue, file, line: el.line,
          });
        }
      }
    }
    for (const child of node.children ?? []) {
      visit(child, file, next);
    }
  };

  for (const {file, template} of sources) {
    let ast;
    try {
      ast = parseTemplate(template, {comments: false});
    } catch (error) {
      throw new Error(`${file}: the template does not parse — ${String(error).slice(0, 160)}`);
    }
    visit(ast, file, []);
  }
  return places;
}

function clientTemplates() {
  const given = argOf('--template');
  if (given !== undefined) {
    return [{file: path.basename(given), template: fs.readFileSync(given, 'utf8')}];
  }
  const out = [];
  for (const p of componentFiles()) {
    const m = /<template>([\s\S]*)<\/template>/.exec(fs.readFileSync(p, 'utf8'));
    if (m !== null) {
      out.push({file: path.relative(ROOT, p).replace(/\\/g, '/'), template: m[1]});
    }
  }
  return out;
}

// ── THE REPORT ───────────────────────────────────────────────────────────────────────────────────────────────────────

const sheet = readSheet(await compiledSheet());
const sources = clientTemplates();
const places = readTemplates(sheet, sources);
const pairs = new Map();
for (const p of places) {
  const key = `${p.slot} ⊃ ${p.word} (${p.kind})`;
  const pair = pairs.get(key) ?? {pair: key, slot: p.slot, word: p.word, kind: p.kind, font: p.font, zoom: p.zoom, places: []};
  pair.places.push(`${p.file}:${p.line}`);
  pairs.set(key, pair);
}
const sorted = [...pairs.values()].sort((a, b) => a.pair.localeCompare(b.pair));
const json = argOf('--json');
if (json !== undefined) {
  fs.mkdirSync(path.dirname(json), {recursive: true});
  fs.writeFileSync(json, JSON.stringify({templates: sources.length, rules: [...sheet.values()].reduce((n, r) => n + r.length, 0), pairs: sorted}, null, 1));
}
for (const p of sorted) {
  console.log(`${p.pair}  [${p.font}]  in a slot of zoom ${p.zoom}\n   ${p.places.join(' · ')}`);
}
console.log(`\n${sorted.length} pair(s) in ${places.length} place(s) — ${sources.length} template(s) read`);
