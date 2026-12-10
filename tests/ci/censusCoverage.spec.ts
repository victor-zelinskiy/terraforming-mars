import {expect} from 'chai';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

/**
 * THE COVERAGE MAP OF THE SCREEN CENSUS (scripts/ci/censusCoverage.mjs) — which component of the console a screen at
 * rest ever drew, on which frame. Every look of the census names the BEM blocks it saw drawn (`ScreenSeen.blocks`); a
 * component is known by the block of its template's root. Played here on a census written by hand.
 */
describe('the census\'s coverage map', () => {
  type Row = {file: string, block?: string, rest: Array<string>, moving: Array<string>, specs: number};
  type Map = {files: number, screens: number, blind: number, frames: Array<string>, components: Array<Row>};
  const run = (screens: Array<Record<string, unknown>>, only: string): {map: Map, out: string} => {
    const dir = mkdtempSync(join(tmpdir(), 'census-coverage-'));
    writeFileSync(join(dir, 'a-census.json'), JSON.stringify({file: 'console-info-dossier.spec.ts', screens}));
    writeFileSync(join(dir, 'not-a-census.json'), '{ broken');
    const json = join(dir, 'map.json');
    const out = execFileSync(process.execPath, ['scripts/ci/censusCoverage.mjs', dir, '--only', only, '--unseen', '--json', json], {encoding: 'utf8'});
    return {map: JSON.parse(readFileSync(json, 'utf8')) as Map, out};
  };
  const row = (map: Map, file: string): Row => {
    const r = map.components.find((c) => c.file === file);
    expect(r, file).not.to.equal(undefined);
    return r!;
  };

  it('a component is known by its template\'s root block, and seen on the frames a screen AT REST drew it', () => {
    const {map} = run([
      {key: '1280×800 | ws |  | ИНФОРМАЦИЯ', moving: false, blocks: ['con-dacts', 'con-root']},
      {key: '3840×2160 | ws |  | ИНФОРМАЦИЯ', moving: true, blocks: ['con-dacts']},
      {key: '1920×1080 | ws |  | ИНФОРМАЦИЯ', moving: false},
    ], 'console/info/');
    expect(map.frames).to.deep.equal(['deck', '720', '1080', '4k']);
    expect([map.files, map.screens, map.blind], 'a broken file is no census; a screen with no blocks is said').to.deep.equal([1, 3, 1]);
    const actions = row(map, 'console/info/ConsoleDossierActions.vue');
    expect(actions.block).to.equal('con-dacts');
    expect(actions.rest, 'at rest on the Deck').to.deep.equal(['deck']);
    expect(actions.moving, 'only moving on the couch: never counted as reached').to.deep.equal(['4k']);
    expect(actions.specs).to.equal(1);
    expect(map.components.every((c) => c.file.startsWith('console/info/')), 'the inventory under the prefix only').to.equal(true);
  });

  it('a DECLARED motion layer is reached where a screen drew it moving; a declared veil is exempt — and a surface is not', () => {
    type Exempt = Row & {reached: Array<string>, exempt?: string};
    const {map} = run([
      {key: '3840×2160 | ws |  | ', moving: true, blocks: ['con-transfer', 'con-dacts']},
    ], 'console/');
    const rowOf = (file: string): Exempt => row(map, file) as Exempt;
    const transfer = rowOf('console/resourceTransfer/ConsoleResourceTransferLayer.vue');
    expect([transfer.exempt, transfer.reached], 'the transfer\'s tokens: a flight layer, drawn moving on the couch').to.deep.equal(['motion', ['4k']]);
    const veil = rowOf('console/ConsoleLoadingScreen.vue');
    expect([veil.exempt, veil.reached.length], 'the boot veil: the census sleeps under it').to.deep.equal(['veil', 4]);
    const plate = rowOf('console/info/ConsoleDossierActions.vue');
    expect([plate.exempt, plate.reached], 'a plate drawn only moving is NOT reached — it should rest').to.deep.equal([undefined, []]);
  });

  it('a component no screen drew stands in the list of the unseen, by its directory', () => {
    const {map, out} = run([{key: '1280×800 | ws |  | ИНФОРМАЦИЯ', moving: false, blocks: ['con-dacts']}], 'console/info/');
    const unseen = map.components.filter((c) => c.block !== undefined && c.rest.length === 0);
    expect(unseen.length, 'the info directory holds more than the actions plate').to.be.greaterThan(0);
    expect(out).to.contain('console/info/');
    expect(out).to.contain('NEVER reached');
    expect(out, 'the plate drawn on the Deck is not on the other three').to.match(/ConsoleDossierActions\.vue\s+\.con-dacts\s+not on 720 · 1080 · 4k/);
  });
});
