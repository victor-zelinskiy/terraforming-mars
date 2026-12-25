import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A HOST THAT OUTLIVES ITS LEAVE PUBLISHES ITS ZONE PER STAND OF ITS FRAME (FREEZE ZERO — #498, 2026-12-25).
 *
 * Both doors back from the board take the zone off the returning frame («the hosts are about to re-mount and must re-publish»).
 * A section the shell keeps as ONE instance through its leave (`<kind>Leaving`) does not re-mount when the player comes back
 * inside that leave: it must watch `workspaceFrameStand(kind)`, or the step it hosts has nowhere to stand — the sitting on
 * screen, no verb on the bar, B dead until a reload. The latches are READ off the shell, so a new one is asked by itself.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const read = (file: string): string => fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/\r\n/g, '\n');
const SHELL = read('src/client/components/console/ConsoleShell.vue');
/** The section of each latch the shell binds (`:leaving="…"`, or a `v-if="… || …Leaving"`). */
const HOSTS: Readonly<Record<string, {kind: string, file: string}>> = {
  parliamentLeaving: {kind: 'parliament', file: 'src/client/components/console/ConsoleParliamentSection.vue'},
  coloniesLeaving: {kind: 'colonies', file: 'src/client/components/console/ConsoleColoniesSection.vue'},
};

describe('a host that outlives its leave publishes its zone per stand', () => {
  const template = SHELL.slice(0, SHELL.indexOf('<script'));
  const latches = [...new Set([...template.matchAll(/\b(\w+Leaving)\b/g)].map((m) => m[1]))].sort();

  it('every leave latch of the shell is known here — a new one names its host', () => {
    expect(latches).to.deep.eq(Object.keys(HOSTS).sort());
  });

  for (const [latch, host] of Object.entries(HOSTS)) {
    it(`${latch} — «${host.kind}» watches the stand of its frame and publishes there`, () => {
      const source = read(host.file);
      expect(source, 'it publishes a zone').to.include(`setWorkspaceFrameSlot('${host.kind}'`);
      expect(new RegExp(`watch\\(\\(\\) => workspaceFrameStand\\('${host.kind}'\\)`).test(source), 'the watch').to.eq(true);
    });
  }
});
