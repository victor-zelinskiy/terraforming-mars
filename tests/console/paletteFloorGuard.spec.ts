import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A PALETTE'S TILE KEEPS ITS FLOOR ON EVERY PROFILE.
 *
 * The tiles of a palette are no narrower than their widest reading (`--vchoice-need`, measured by the group —
 * `ConsoleVariantChoice` § `fitPalette`). The couch's own rule for the tile out-ranks the base one, and it set a bare
 * `min-width: 4.6rem`: the floor never reached a tile on TV, and «277 → 278» stood cut on the 4K alone while every
 * other frame was whole (the stand's probe, 2026-12-09). Every rule of the sheet that sets the palette tile's
 * `min-width` carries the floor.
 */
const SHEET = path.resolve(__dirname, '..', '..', 'src', 'styles', 'console_variant_choice.less');

/** Every `min-width` a rule of the palette's tile sets, with its rule's head — by name. */
function tileFloors(source: string): Array<{head: string, value: string}> {
  const sheet = source.replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');
  const out: Array<{head: string, value: string}> = [];
  const rule = /([^{};]+)\{([^{}]*)\}/g;
  for (let m = rule.exec(sheet); m !== null; m = rule.exec(sheet)) {
    const head = m[1].trim().replace(/\s+/g, ' ');
    if (!/(\.con-vchoice--palette \.con-vchoice__opt|&--palette &__opt)$/.test(head)) {
      continue;
    }
    const value = /(?:^|[;\s])min-width:\s*([^;]+);/.exec(m[2]);
    if (value !== null) {
      out.push({head, value: value[1].trim()});
    }
  }
  return out;
}

describe('a palette\'s tile floor', () => {
  const source = fs.readFileSync(SHEET, 'utf8');

  it('every rule that sets the palette tile\'s min-width carries the measured floor', () => {
    const floors = tileFloors(source);
    expect(floors.length, 'the base rule and the couch\'s are read').to.be.at.least(2);
    expect(floors.filter((f) => !f.value.includes('var(--vchoice-need')), JSON.stringify(floors)).to.deep.equal([]);
  });

  it('CONTROL — the judge names the couch\'s rule with a bare length', () => {
    const cut = source.replace(
      'html.con-profile-tv .con-vchoice--palette .con-vchoice__opt { min-width: max(4.6rem, var(--vchoice-need, 0px));',
      'html.con-profile-tv .con-vchoice--palette .con-vchoice__opt { min-width: 4.6rem;');
    expect(cut, 'the sheet still writes the couch\'s floor').to.not.equal(source);
    expect(tileFloors(cut).filter((f) => !f.value.includes('var(--vchoice-need')).map((f) => f.head))
      .to.deep.equal(['html.con-profile-tv .con-vchoice--palette .con-vchoice__opt']);
  });
});
