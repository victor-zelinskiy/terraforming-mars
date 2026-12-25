import {expect} from 'chai';
import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';

/**
 * A STAGE THAT HOLDS THE FORECAST'S LAYER IN HALF OF ITSELF says so in the sheet: there a rule beside its formula has a hundred pixels, and the
 * tile keeps the formula alone. The colony's stage said it; the liner's, a stage of the same half, did not, and «Зелёные платят 2 M€ за каждый
 * полученный шаг РТ» stood twelve lines high in 123 px (the suite's 4K stands, 2026-12-25). A stage that mounts the layer is either named
 * in that rule or here, as one that gives it the whole width.
 */
const WHOLE_WIDTH: ReadonlyArray<string> = ['ConsoleActionConfirm', 'ConsoleHydroSection', 'ConsoleStartScene', 'ConsoleStdProjectsScreen'];
const DIR = 'src/client/components/console';

describe('the forecast\'s layer on a stage', () => {
  const hosts = readdirSync(DIR).filter((file) => file.endsWith('.vue'))
    .filter((file) => readFileSync(join(DIR, file), 'utf8').includes('<ConsoleForecastLayer')).map((file) => file.replace('.vue', ''));
  const rule = /\n {4}((?:\.con-[a-z]+ &(?:, )?)+) \{\s*\n\s*\.con-efx__desc-slot \{ display: none; \}/.exec(readFileSync('src/styles/console.less', 'utf8').replace(/\r\n/g, '\n'))?.[1] ?? '';
  const named = [...rule.matchAll(/\.(con-[a-z]+) &/g)].map((m) => m[1]);

  it('every stage that mounts it is named: half of itself, or its whole width', () => {
    expect(named).to.deep.equal(['con-colfocus', 'con-fleetdock']);
    const halves = hosts.filter((host) => !WHOLE_WIDTH.includes(host));
    expect(halves).to.have.members(['ConsoleColonyFocusStage', 'ConsoleFleetDockStage']);
    for (const host of halves) {
      const root = /class="(con-[a-z]+)/.exec(readFileSync(join(DIR, `${host}.vue`), 'utf8'))?.[1];
      expect(named, `${host} (${root})`).to.include(root);
    }
  });

  it('…and no name outlives its stage', () => {
    expect(WHOLE_WIDTH.filter((host) => !hosts.includes(host))).to.deep.equal([]);
  });
});
