import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {CURSOR_CLASS} from '@/client/console/supervisor/cursorWitness';

/*
 * THE CURSOR'S CLASSES ARE THE STYLES' (FREEZE ZERO, stage 9): a cursor stands where a rule calls `.con-cursor-on()`. The witness of a lost
 * cursor (`supervisor/cursorWitness.ts`) reads classes, so a surface that turns its cursor on by a class it does not know is a
 * surface it calls cursorless — the hand's album was, on `--selected`. Every such rule is read here, its nesting resolved.
 */
const STYLES = path.resolve(__dirname, '..', '..', 'src', 'styles');

/** The selectors a rule's nest stands for (`&` — the parent's own). */
function resolved(stack: ReadonlyArray<string>): Array<string> {
  return stack.filter((level) => !level.startsWith('@')).reduce<Array<string>>((parents, level) =>
    level.split(',').flatMap((part) => parents.map((parent) => (part.includes('&') ? part.trim().replaceAll('&', parent) : `${parent} ${part.trim()}`.trim()))), ['']);
}

/** Every selector of a sheet whose rule turns the cursor on. */
function cursorSelectors(less: string): Array<string> {
  const text = less.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
  const stack: Array<string> = [];
  const out: Array<string> = [];
  let word = '';
  for (const ch of text) {
    if (ch === '{') {
      stack.push(word.replace(/\s+/g, ' ').trim());
      word = '';
    } else if (ch === '}') {
      stack.pop();
      word = '';
    } else if (ch === ';') {
      if (/\.con-cursor-on\(\)/.test(word) && stack.length > 0) {
        out.push(...resolved(stack));
      }
      word = '';
    } else {
      word += ch;
    }
  }
  return out;
}

describe('the cursor\'s classes are the styles\' own', () => {
  const sites = fs.readdirSync(STYLES).filter((file) => file.endsWith('.less'))
    .flatMap((file) => cursorSelectors(fs.readFileSync(path.join(STYLES, file), 'utf8')).map((selector) => ({file, selector})));

  it('the rules are read: a cursor stands on dozens of selectors', () => {
    expect(sites.length).to.be.greaterThan(30);
    expect(cursorSelectors('.a { &__x { &--focused { .con-cursor-on(); } } .b & { .con-cursor-on(); } } // .con-cursor-on();')).to.deep.equal(['.a__x--focused', '.b .a']);
  });

  it('every one of them carries a class the witness reads', () => {
    const unknown = sites.filter(({selector}) => !(selector.match(/[\w-]+/g) ?? []).some((name) => CURSOR_CLASS.test(name)));
    // (A mixin's own body: its callers — the hand's slot, the album's — are the sites.)
    expect(unknown.filter(({selector}) => !selector.includes('.con-album-slot()')).map(({file, selector}) => `${file}: ${selector}`)).to.deep.equal([]);
  });
});
