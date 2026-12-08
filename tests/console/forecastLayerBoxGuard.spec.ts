import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * THE «ЭФФЕКТЫ» LAYER OF A STAGE STANDS IN THE STAGE'S COLUMN — the static guard of the box its hosts give it (the
 * screen census on the couch's 4K, 2026-12-08: over the fleet dock's stage the explorer stood squeezed into 213 px of a
 * 700 px column — its dossier's «Почему» and «Когда» cut under its own edge, the column empty beneath;
 * `text/cut/span.con-efx__fq-label`, `…fq-text` to `aside.con-efx__detail`).
 *
 * The layer is `position: absolute; inset: 0`: it takes the box of its nearest POSITIONED ancestor. Both stages mount
 * it inside their configuration section. The colony's stage is right by itself — its configuration is positioned and
 * FILLS the column. The dock's configuration is as tall as its rows (it stands from the top of its column, so rows
 * arriving with the preview move nothing above them): there the box must be the column's — the configuration is not
 * positioned, the column is.
 *
 * What a browser shows is the contract's (`console-unmi-liner.spec.ts`: the layer takes its column's height, and the
 * audit finds nothing of the explorer cut).
 */
const ROOT = path.resolve(__dirname, '..', '..');
const read = (...parts: Array<string>): string => fs.readFileSync(path.join(ROOT, ...parts), 'utf8').replace(/\r\n/g, '\n');
const strip = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, '');
const sheet = strip(read('src', 'styles', 'console.less'));
const dock = strip(read('src', 'styles', 'console_fleet_dock.less'));

/** Why a host's layer would be as tall as its rows — an empty list is a layer that stands in the column. */
function squeezes(dockSheet: string): Array<string> {
  const out: Array<string> = [];
  const config = /\n\s{4}&__config \{([^}]*)\}/.exec(dockSheet)?.[1] ?? '';
  const main = /\n\s{4}&__main \{([^}]*)\}/.exec(dockSheet)?.[1] ?? '';
  if (/flex:\s*0 1 auto/.test(config) && !/position:\s*static/.test(config)) {
    out.push('the configuration is as tall as its rows AND is the layer\'s box');
  }
  if (!/position:\s*relative/.test(main)) {
    out.push('the column is not the layer\'s box');
  }
  return out;
}

describe('the «Эффекты» layer of a stage stands in the stage\'s column', () => {
  it('the premise: the layer fills the box of its positioned ancestor', () => {
    expect(sheet).to.match(/\.con-composer__fxlayer,\n\.con-fxlayer \{\s*position: absolute; inset: 0;/);
  });

  it('both stages mount the layer inside their configuration section', () => {
    for (const file of ['ConsoleColonyFocusStage.vue', 'ConsoleFleetDockStage.vue']) {
      const template = read('src', 'client', 'components', 'console', file);
      const at = template.indexOf('<section class="con-colfocus__config');
      expect(at, `${file}: the configuration section`).to.be.greaterThan(0);
      const section = template.slice(at, template.indexOf('</section>', at));
      expect(section, `${file}: the layer is mounted in it`).to.match(/<ConsoleForecastLayer ref="forecastLayer"/);
    }
  });

  it('the colony\'s stage: the configuration is positioned and fills its column', () => {
    const at = sheet.indexOf('\n.con-colfocus {');
    const config = /\n\s{4}&__config \{([^}]*)\}/.exec(sheet.slice(at))?.[1] ?? '';
    expect(config).to.match(/position:\s*relative;/);
    expect(config).to.match(/flex:\s*1 1 auto;/);
  });

  it('the dock\'s stage: the configuration is as tall as its rows — the layer\'s box is the column', () => {
    expect(squeezes(dock)).to.deep.equal([]);
  });

  it('CONTROL — the dock as it stood is told apart', () => {
    const stood = '\n    &__main { justify-content: flex-start; }\n    &__config { flex: 0 1 auto; }\n';
    expect(squeezes(stood)).to.deep.equal([
      'the configuration is as tall as its rows AND is the layer\'s box',
      'the column is not the layer\'s box',
    ]);
  });
});
