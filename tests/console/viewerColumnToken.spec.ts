import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/**
 * THE VIEWER'S COLUMN TAKES THE WIDTH THE VIEWER RESERVES — `--con-rules-w`, declared where the viewer's fit reads it.
 *
 * The fullscreen viewer centres the card and reserves both gutters from `--con-rules-w`. Its panels take the same token
 * through the cascade, inside the dialog. The fit read it on the HTML element, so the Deck's 24rem on `.con-root` was
 * one it never saw: it reserved 21rem, and the panel ran off the right edge of a 1280 px screen, with the RB badge of
 * its tabs cut in half. It reads the token on the DIALOG now (`cardZoomFitGutters.spec`).
 *
 * So a rule that declares the token names the html level, or the viewer's dialog itself (a scene's own width: the
 * Parliament's). Never a node inside the dialog, which the fit can't see, and never the console's root: the menu's
 * viewer does not stand in it. The real geometry is judged in a browser by `console-action-focus.spec` (the open
 * dossier stands inside the screen).
 */
const STYLES = path.resolve(__dirname, '..', '..', 'src', 'styles');

/** Every declaration of the token, with the selectors of the blocks it stands in, the outermost first. */
function declarations(source: string): Array<{line: number, scopes: Array<string>}> {
  // Comments go first (a brace or the token itself in prose is no rule), and their line breaks stay: lines are named.
  const text = source
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|\s)\/\/[^\n]*/g, (m) => m.replace(/[^\n]/g, ' '));
  const out: Array<{line: number, scopes: Array<string>}> = [];
  const scopes: Array<string> = [];
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '{') {
      scopes.push(text.slice(from, i).trim().replace(/\s+/g, ' '));
      from = i + 1;
    } else if (c === '}' || c === ';') {
      if (/^\s*--con-rules-w\s*:/.test(text.slice(from, i))) {
        out.push({line: text.slice(0, i).split('\n').length, scopes: [...scopes]});
      }
      if (c === '}') {
        scopes.pop();
      }
      from = i + 1;
    }
  }
  return out;
}

/** The html element (with classes of its own), or the viewer's dialog under it: the two places the fit's read covers. */
const HTML = '(?:html|:root)(?:[.:[][^\\s>+~]*)*';
const SEEN = new RegExp(`^${HTML}(?:\\s+dialog\\.con-zoom(?:\\.[\\w-]+)*)?$`);

function misplaced(source: string): Array<string> {
  return declarations(source)
    .filter((d) => !d.scopes.filter((s) => !s.startsWith('@')).join(' ').split(',').every((one) => SEEN.test(one.trim())))
    .map((d) => `${d.line}: ${d.scopes.join(' { ')}`);
}

describe('the viewer\'s column takes the width the viewer reserves', () => {
  it('the token is declared on the html level or on the viewer\'s dialog', () => {
    const wrong: Array<string> = [];
    let count = 0;
    for (const name of fs.readdirSync(STYLES).filter((n) => n.endsWith('.less'))) {
      const source = fs.readFileSync(path.join(STYLES, name), 'utf8');
      count += declarations(source).length;
      wrong.push(...misplaced(source).map((w) => `${name}:${w}`));
    }
    expect(count, 'the base width, the TV\'s, the Deck\'s and the Parliament\'s two are found').to.be.at.least(5);
    expect(wrong, 'a width the viewer\'s fit does not read').to.deep.eq([]);
  });

  it('reads what it claims to read', () => {
    expect(misplaced('html.con-profile-handheld .con-root { --con-rules-w: 24rem; }')).to.have.length(1);
    expect(misplaced('html.con-profile-handheld dialog.con-zoom .con-zoom-sidecol { --con-rules-w: 21rem; }'), 'inside the dialog')
      .to.have.length(1);
    expect(misplaced('html.con-profile-handheld dialog.con-zoom { .con-zoom-sidecol { --con-rules-w: 21rem; } }'), 'inside it, nested')
      .to.have.length(1);
    expect(misplaced('html.console-native { .con-root { --con-rules-w: 1rem } }'), 'nested, without a semicolon')
      .to.have.length(1);
    expect(misplaced('html.a, .b { --con-rules-w: 1rem; }'), 'one of a list').to.have.length(1);
    expect(misplaced('html.console-native { --con-rules-w: 21rem; }')).to.deep.eq([]);
    expect(misplaced('html.con-profile-handheld dialog.con-zoom.con-zoom--party { --con-rules-w: 21rem; }'), 'the dialog').to.deep.eq([]);
    expect(misplaced('html.con-profile-handheld { dialog.con-zoom { --con-rules-w: 23rem; } }'), 'the dialog, nested').to.deep.eq([]);
    expect(misplaced('@media (min-width: 1px) { html.con-profile-tv { --con-rules-w: 26rem; } }')).to.deep.eq([]);
    expect(misplaced('/* .con-root { --con-rules-w: 1rem; } */ .x { width: var(--con-rules-w, 20rem); }'),
      'a comment and a use').to.deep.eq([]);
  });
});
