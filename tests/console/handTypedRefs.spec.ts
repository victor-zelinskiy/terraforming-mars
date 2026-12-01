import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A HAND-TYPED REF NAMES ONLY WHAT ITS CHILD EXPOSES.
 *
 * `useTemplateRef<ExposedOf<typeof Child>>('x')` is checked: `vue-tsc` knows what the child exposes. A type written by
 * hand, `useTemplateRef<{overflowing?: boolean}>('scroll')`, is believed. A member the child never exposed reads
 * `undefined`, and an optional one makes that look like an answer. The card viewer's rules asked their scroll area
 * «do you overflow?» this way from 2026-09-30. The area has never exposed it, and the rules of a card browsed to from
 * one that overflowed were never stepped denser (`consoleCardRulesFit.spec`).
 *
 * So every such ref is followed: the ref → the tag that carries it → the child's file → its `defineExpose`. A ref this
 * reading can't follow is red too: an unread one proves nothing.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const CLIENT = path.join(ROOT, 'src', 'client');

const withoutComments = (source: string): string => source
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/(^|[^:])\/\/[^\n]*/g, '$1');

function walk(dir: string, out: Array<string> = []): Array<string> {
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, out);
    } else if (entry.name.endsWith('.vue')) {
      out.push(full);
    }
  }
  return out;
}

const rel = (file: string): string => path.relative(ROOT, file).replace(/\\/g, '/');

/** What stands between the bracket at `at` and its pair (an arrow's `=>` closes nothing). */
function between(source: string, at: number, open: string, close: string): string {
  let depth = 0;
  for (let i = at; i < source.length; i++) {
    const arrow = source[i] === '>' && source[i - 1] === '=';
    if (source[i] === open) {
      depth++;
    } else if (source[i] === close && !arrow && --depth === 0) {
      return source.slice(at + 1, i);
    }
  }
  return '';
}

/** The parts of a list at its top level, whatever brackets stand inside them. */
function partsOf(list: string, separators: string): Array<string> {
  const out: Array<string> = [''];
  let depth = 0;
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if ('{[(<'.includes(c)) {
      depth++;
    } else if ('}])'.includes(c) || (c === '>' && list[i - 1] !== '=')) {
      depth--;
    }
    if (depth === 0 && separators.includes(c)) {
      out.push('');
    } else {
      out[out.length - 1] += c;
    }
  }
  return out.map((part) => part.trim()).filter((part) => part !== '');
}

/** The members a type literal names (`{a?: X, b(): Y} & {c: Z}`). */
function membersOf(type: string): Array<string> {
  const names = new Set<string>();
  for (const literal of partsOf(type, '&')) {
    if (literal.startsWith('{')) {
      for (const member of partsOf(between(literal, 0, '{', '}'), ',;\n')) {
        const name = /^(?:readonly\s+)?([\w$]+)\??\s*[:(<]/.exec(member)?.[1];
        if (name !== undefined) {
          names.add(name);
        }
      }
    }
  }
  return [...names];
}

/** What a component exposes; `undefined` — by something this reading can't name (a spread, a variable). */
function exposedBy(source: string): Set<string> | undefined {
  const code = withoutComments(source);
  const names = new Set<string>();
  for (const call of code.matchAll(/defineExpose\(\s*/g)) {
    const at = call.index + call[0].length;
    if (code[at] !== '{') {
      return undefined;
    }
    for (const entry of partsOf(between(code, at, '{', '}'), ',')) {
      const name = /^(?:get\s+|set\s+|async\s+)?([\w$]+)/.exec(entry)?.[1];
      if (name === undefined) {
        return undefined;
      }
      names.add(name);
    }
  }
  return names;
}

const resolved = (from: string, spec: string): string =>
  spec.startsWith('@/') ? path.join(ROOT, 'src', spec.slice(2)) : path.resolve(path.dirname(from), spec);
const lazyImport = (tag: string): RegExp => new RegExp(`const\\s+${tag}\\b[^=]*=\\s*lazyComponent\\([\\s\\S]*?import\\(\\s*['"]([^'"]+)['"]`);

/** The file of the component behind `tag`: a default import, a lazy one of this script, or one a module exports. */
function fileOfTag(file: string, script: string, tag: string): string | undefined {
  const own = new RegExp(`import\\s+${tag}\\s*(?:,\\s*\\{[^}]*\\})?\\s*from\\s+['"]([^'"]+)['"]`).exec(script) ?? lazyImport(tag).exec(script);
  if (own !== null) {
    return resolved(file, own[1]);
  }
  const named = new RegExp(`import\\s*\\{[^}]*\\b${tag}\\b[^}]*\\}\\s*from\\s+['"]([^'"]+)['"]`).exec(script);
  const moduleFile = named === null ? undefined : `${resolved(file, named[1])}.ts`;
  if (moduleFile === undefined || !fs.existsSync(moduleFile)) {
    return undefined;
  }
  const lazy = lazyImport(tag).exec(withoutComments(fs.readFileSync(moduleFile, 'utf8')));
  return lazy === null ? undefined : resolved(moduleFile, lazy[1]);
}

type Reading = {refs: number, missing: Array<string>, unread: Array<string>};

/** Every hand-typed ref of one component, followed to its child (`read` — a file's text). */
function readComponent(file: string, source: string, read: (file: string) => string | undefined): Reading {
  const out: Reading = {refs: 0, missing: [], unread: []};
  const script = withoutComments(/<script\b[^>]*>([\s\S]*?)<\/script>/.exec(source)?.[1] ?? '');
  const template = source.slice(0, Math.max(0, source.indexOf('<script'))).replace(/<!--[\s\S]*?-->/g, '');
  for (const use of script.matchAll(/useTemplateRef<(?=\s*\{)/g)) {
    out.refs++;
    const type = between(script, use.index + use[0].length - 1, '<', '>');
    const name = /^>\(\s*['"]([\w$]+)['"]/.exec(script.slice(use.index + use[0].length + type.length))?.[1] ?? '?';
    const tags = [...template.matchAll(/<([A-Za-z][\w-]*)\b((?:"[^"]*"|'[^']*'|[^>"'])*)>/g)]
      .filter((tag) => new RegExp(`\\sref="${name.replace('$', '\\$')}"`).test(tag[2]))
      .map((tag) => tag[1]);
    const at = `${rel(file)} «${name}»`;
    if (tags.length === 0) {
      out.unread.push(`${at}: no tag carries this ref`);
    }
    for (const tag of new Set(tags)) {
      const child = fileOfTag(file, script, tag);
      const text = child === undefined ? undefined : read(child);
      const exposed = text === undefined ? undefined : exposedBy(text);
      if (exposed === undefined) {
        out.unread.push(`${at} on <${tag}>: ${child === undefined ? 'its file was not found' : 'what it exposes can\'t be read'}`);
      } else {
        out.missing.push(...membersOf(type).filter((member) => !exposed.has(member)).map((member) => `${at} on <${tag}> reads «${member}»`));
      }
    }
  }
  return out;
}

describe('a hand-typed ref names only what its child exposes', () => {
  it('every one of them, over the whole client', () => {
    const read = (file: string): string | undefined => fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : undefined;
    const all = walk(CLIENT).map((file) => readComponent(file, read(file) ?? '', read));
    expect(all.reduce((n, one) => n + one.refs, 0), 'hand-typed refs are found (they may fall: `ExposedOf` is the better form)')
      .to.be.greaterThan(20);
    expect(all.flatMap((one) => one.unread), 'a ref nobody could follow').to.deep.eq([]);
    expect(all.flatMap((one) => one.missing), 'a member the child never exposed: always `undefined`. Expose it, or type ' +
      'the ref `ExposedOf<typeof Child>` and let the type checker say').to.deep.eq([]);
  }).timeout(20_000); // (It reads the whole client: a bound for a hang, not for a machine.)

  describe('reads what it claims to read', () => {
    const PARENT = path.join(CLIENT, 'components', 'Parent.vue');
    const child = (expose: string): string => `<template><div /></template>\n<script setup vapor lang="ts">\n${expose}\n</script>\n`;
    const parent = (type: string, over: {imports?: string, tag?: string} = {}): string =>
      `<template>\n  <div>${over.tag ?? '<Child class="a > b" ref="child" />'}</div>\n</template>\n<script setup vapor lang="ts">\n` +
      `${over.imports ?? 'import Child from \'./Child.vue\';'}\nconst child = useTemplateRef<${type}>('child');\n</script>\n`;
    const look = (source: string, childSource: string | undefined): Reading => readComponent(PARENT, source, () => childSource);

    it('a member that is not exposed is named, in each form a type is written', () => {
      const exposes = child('defineExpose({open, close: () => shut(), rootEl: root});');
      expect(look(parent('{open(): void, gone?: boolean}'), exposes).missing)
        .to.deep.eq(['src/client/components/Parent.vue «child» on <Child> reads «gone»']);
      expect(look(parent('{open?: (at: {x: number, y: number}) => void} & {rootEl?: HTMLElement | null, flag: boolean}'), exposes).missing)
        .to.have.length(1);
      expect(look(parent('{\n  open(): void\n  lost: Array<{id: string}>\n}'), exposes).missing).to.have.length(1);
      expect(look(parent('{open(): void, close?: () => void, rootEl?: HTMLElement}'), exposes)).to.deep.eq({refs: 1, missing: [], unread: []});
    });

    it('a child that exposes nothing answers nothing; a comment exposes nothing', () => {
      expect(look(parent('{open?: () => void}'), child('')).missing).to.have.length(1);
      expect(look(parent('{open?: () => void}'), child('// defineExpose({open});')).missing).to.have.length(1);
    });

    it('what can\'t be followed is said: no tag, no file, a spread', () => {
      expect(look(parent('{open(): void}', {tag: '<Child />'}), child('defineExpose({open});')).unread).to.have.length(1);
      expect(look(parent('{open(): void}', {imports: ''}), child('defineExpose({open});')).unread).to.have.length(1);
      expect(look(parent('{open(): void}'), child('defineExpose({...verbs});')).unread).to.have.length(1);
      expect(look(parent('{open(): void}'), child('defineExpose(verbs);')).unread).to.have.length(1);
    });

    it('a default import beside named ones and a lazy component are followed; a checked ref is not its business', () => {
      const exposes = child('defineExpose({open});');
      for (const imports of ['import Child, {ChildFacts} from \'./Child.vue\';',
        'const Child = lazyComponent(() => import(/* webpackChunkName: "x" */ \'./Child.vue\'));']) {
        expect(look(parent('{gone(): void}', {imports}), exposes).missing, imports).to.have.length(1);
      }
      expect(look(parent('ExposedOf<typeof Child>'), child('')).refs).to.eq(0);
    });
  });
});
