import {expect} from 'chai';
import * as path from 'path';
import {execFileSync} from 'child_process';

/*
 * A PROFILE-SCOPED RULE THAT NAMES ITS ELEMENT WITH A SECOND `&` NEVER APPLIES (TR46, PL-198).
 *
 * Inside `html.con-profile-tv { .con-composer { … } }` the parent selector `&` is the WHOLE path
 * `html.con-profile-tv .con-composer`, so `&--play &__playcard` compiles to
 * `html.con-profile-tv .con-composer--play html.con-profile-tv .con-composer__playcard` — an `html` inside an `html`,
 * a selector no document can match. Nothing fails: the browser drops it silently and the screen keeps whatever the
 * previous rule said. PL-198 (the play composer's hero on the couch) shipped that way — the hero stayed at the
 * dialog's size while the stylesheet claimed ×1.42, and the e2e geometry probe was what caught it. Name the element by
 * its CLASS (`&--play .con-composer__playcard`), or nest it (`&--play { .con-composer__playcard { … } }`).
 *
 * The guard compiles the console's stylesheet entry with the SAME `lessc` `make:css` runs (a child process —
 * in-process `less` sees the test setup's browser globals and waits on an XHR) and lists every selector with two
 * `html` roots. Eight were dead when the guard was written; the list is EMPTY since 2026-12-12 — the packed rules panel and
 * the effects' stage were made live on the couch, five were stale and are gone. It stays empty: a new one fails.
 */
const KNOWN_DEAD: ReadonlySet<string> = new Set([]);

/** Every selector of the compiled stylesheet that roots at `html` twice. */
function deadSelectors(css: string): Set<string> {
  const out = new Set<string>();
  const prelude = /([^{}]+)\{/g;
  const code = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let m: RegExpExecArray | null;
  while ((m = prelude.exec(code)) !== null) {
    for (const raw of m[1].split(',')) {
      const selector = raw.trim().replace(/\s+/g, ' ');
      if ((selector.match(/(^|\s)html(?=[.[:\s]|$)/g) ?? []).length >= 2) {
        out.add(selector);
      }
    }
  }
  return out;
}

describe('lessDeadSelectorGuard', () => {
  it('no compiled selector roots at `html` twice (a second `&` inside a profile block)', () => {
    const css = execFileSync(process.execPath, [path.resolve('node_modules/less/bin/lessc'), path.resolve('src/styles/common.less')], {encoding: 'utf8', maxBuffer: 1 << 26});
    const dead = deadSelectors(css);
    const fresh = [...dead].filter((s) => !KNOWN_DEAD.has(s));
    const gone = [...KNOWN_DEAD].filter((s) => !dead.has(s));
    expect(fresh, 'name the element by its CLASS (`&--mod .block__elem`), never a second `&`').to.deep.eq([]);
    expect(gone, 'a known dead selector is gone — delete its row from KNOWN_DEAD').to.deep.eq([]);
  }).timeout(60_000);
});
