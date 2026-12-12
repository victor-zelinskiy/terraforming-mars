import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * THE BAR NAMES THE SURFACE WHOSE COMMANDS IT SHOWS (`commandBarController.ts`). The commands' ladder and the context's are two
 * lists of the same surfaces, and a surface added to the first alone takes the name of whatever section lies beneath it:
 * «КАРТА» stood in the corner of the heat price, the production loss, the planetary events and the draft's purchase (the 4K
 * pictures, 2026-12-12). So every surface that has a rung of commands to itself is asked by the context too.
 */
describe('the command bar: a surface with its own commands has its own name', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src/client/console/shell/commandBarController.ts'), 'utf8').replace(/\r\n/g, '\n');
  const between = (from: string, to: string): string => source.slice(source.indexOf(from), source.indexOf(to, source.indexOf(from)));
  const context = between('const commandContext = computed(', 'const commands = computed(');
  const commands = between('const commands = computed(', 'const activeTaskSummary = computed(');

  it('both ladders are found', () => {
    expect(context.length).to.be.greaterThan(2000);
    expect(commands.length).to.be.greaterThan(5000);
  });

  it('every composite surface of the commands\' ladder is asked by the context\'s', () => {
    // `if (shell.<surface>) { noteBarRung('<its rung>')` whose commands the surface publishes itself (`panelCommands`).
    const surfaces = [...commands.matchAll(/if \(shell\.(\w+)\) \{\n\s+noteBarRung\('(\w+)'\);(?:(?!\n {4}\}\n)[\s\S])*?panelCommands\(/g)].map((m) => ({flag: m[1], rung: m[2]}));
    expect(surfaces.map((s) => s.rung)).to.include.members(['spendHeat', 'venusBonus', 'ares']);
    expect(surfaces.filter((s) => !context.includes(`shell.${s.flag}`)).map((s) => s.rung)).to.deep.eq([]);
  });
});
