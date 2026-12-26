import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {shellCode} from './shellSource';

/*
 * A CITY ON A COLONY TILE — THE WIRING (Turmoil Redux TR22 Nova City;
 * docs/TURMOIL_REDUX_NOVA_CITY.md). The scene's controller is unit-tested
 * (tests/client/console/colonyCity.spec.ts) and the whole journey is an e2e
 * (tests/e2e/console-nova-city.spec.ts); what neither can pin cheaply is WHERE
 * the pieces are plugged into the shell, the transport and the section — the
 * places a later refactor silently unplugs. Source guards, the server runner.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const read = (...parts: Array<string>) => fs.readFileSync(path.join(ROOT, ...parts), 'utf8').replace(/\r\n/g, '\n');
/** Code only: block and line comments dropped (a comment may quote what the guard forbids). */
const code = (raw: string) => raw.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
/** The body of a method / computed `name(...) {` — up to the next member at the same indent. */
function memberOf(source: string, name: string): string {
  const start = source.search(new RegExp(`\\n {4}(?:async )?${name}\\([^)]*\\)[^\\n]*\\{\\n`));
  expect(start, `the shell still has «${name}»`).to.be.greaterThan(-1);
  const rest = source.slice(start + 1);
  const end = rest.search(/\n {4}},\n/);
  return rest.slice(0, end === -1 ? undefined : end);
}

describe('a city on a colony tile — the wiring', () => {
  // The shell's code wherever it lives — the SFC and its controllers, in the monolith's dialect (`shellSource.ts`).
  const shell = shellCode();
  const transport = code(read('src', 'client', 'console', 'transport', 'gameTransport.ts'));
  const section = code(read('src', 'client', 'components', 'console', 'ConsoleColoniesSection.vue'));
  const app = code(read('src', 'client', 'components', 'App.vue'));

  describe('the door — one model, one confirm', () => {
    it('the resolver hands the server\'s `tileSite` marker to the grid from the live AND the staged prompt (one model for both doors)', () => {
      // (The question's own pick, `colonyAsked`; `colonyPick` is that very one behind its gate — #253.)
      const resolver = memberOf(shell, 'colonyAsked');
      expect(resolver).to.include('model.tileSite !== undefined ? {tileSite: model.tileSite} : {}');
      expect(memberOf(shell, 'colonyPick'), 'what may be shown is the pick of the question').to.include('return this.colonyAsked;');
      expect(shell.split('{tileSite: model.tileSite}').length - 1, 'one resolver').to.equal(1);
      // …read off `colonyModel`, which is the live prompt or the staged store's — never a second resolver.
      expect(resolver).to.include('const model = this.colonyModel;');
    });

    it('the landing is ARMED in exactly two places — the staged commit and the live confirm — and nowhere before A', () => {
      const arms = shell.split('\n').filter((line) => /\barmColonyCity\(/.test(line));
      expect(arms, 'two call sites').to.have.length(2);
      expect(memberOf(shell, 'commitStagedColony')).to.match(/staged\.prompt\.tileSite[\s\S]*armColonyCity\(/);
      expect(memberOf(shell, 'onColonyPickConfirm')).to.match(/pick\.tileSite !== undefined[\s\S]*armColonyCity\(/);
    });

    it('the staged door outranks the live branch: a staged `city` pick commits the play\'s ONE tail, never a bare colony answer', () => {
      const confirm = memberOf(shell, 'onColonyPickConfirm');
      expect(confirm.indexOf('pick.staged === true'), 'the staged branch').to.be.greaterThan(-1);
      expect(confirm.indexOf('pick.staged === true')).to.be.lessThan(confirm.indexOf('pick.tileSite !== undefined'));
    });

    it('the live confirm pins the stage and crosses the commit boundary before it submits', () => {
      const confirm = memberOf(shell, 'onColonyPickConfirm');
      const branch = confirm.slice(confirm.indexOf('pick.tileSite !== undefined'), confirm.indexOf('pick.trackMoves !== undefined'));
      for (const step of ['commitLiveStage()', 'armColonyCity(', 'this.submit(colonyResponse(']) {
        expect(branch, step).to.include(step);
      }
      expect(memberOf(shell, 'commitLiveStage'), 'one door past the boundary, with its road back').to.include('crossStageBoundary()').and.to.include('liveStageArm.raise()');
      for (const step of ['holdFocusStage()', 'markColonyFocusCommitting()', 'setWorkspaceFramePhase(\'colonies\', \'committed\')']) {
        expect(memberOf(shell, 'crossStageBoundary'), step).to.include(step);
      }
      expect(branch.indexOf('armColonyCity('), 'armed BEFORE the POST').to.be.lessThan(branch.indexOf('this.submit('));
    });
  });

  describe('the verbs — by intent', () => {
    it('the `city` stage: A confirms («Play card» on the staged door, the server\'s verb on a live one) · X inspects · L3 the source · B back', () => {
      const commands = memberOf(shell, 'commands');
      const at = commands.indexOf('intent === \'city\'');
      expect(at, 'the bar knows the act').to.be.greaterThan(-1);
      const branch = commands.slice(at, commands.indexOf('intent !== \'trade\'', at));
      expect(branch).to.include('staged ? \'Play card\' : (this.colonyPick?.labelKey ?? \'Select\')');
      expect(branch).to.match(/control: 'secondary', label: 'Inspect'/);
      expect(branch).to.match(/colonyEmbedHasSource \? \[\{control: 'stickL' as GlyphControl, label: 'Source'\}\]/);
      expect(branch).to.match(/control: 'back', label: 'Back'/);
    });

    it('while the piece is in the air or the stage folds home the bar is a STATUS and A only presses the scene through', () => {
      // (2026-10-05: the bar used to go blank here; it now speaks the colony acts' ONE status grammar —
      // «Выполняется…» on the stage past the press, «Выполнено» while the grid stands as the receipt.)
      const commands = memberOf(shell, 'commands');
      expect(commands, 'no silent bar').to.not.match(/if \(isColonyCityInputLocked\(\)\) \{\s*return \[\];/);
      expect(memberOf(shell, 'colonyActAnswered')).to.include('case \'city\': return colonyCityAnswered();');
      expect(commands).to.match(/if \(this\.colonyActAnswered\) \{\s*return \[\{control: 'confirm', label: 'Performing…', enabled: false\}\];/);
      expect(commands).to.match(/if \(consoleColoniesUi\.receipt\) \{\s*return \[\{control: 'confirm', label: 'Completed', enabled: false\}\];/);
      // The INPUT stays the scene's.
      expect(shell).to.match(/if \(isColonyCityInputLocked\(\)\) \{\s*(?:notePadRung\('cinematic'\);\s*)?if \(intent\.kind === 'press' && action === 'primary'\) \{\s*hurryColonyCity\(\);\s*\}\s*return true;\s*\}/);
    });
  });

  describe('the gate — the commit is held to the contact', () => {
    it('the transport verifies the armed landing and awaits the scene with its own named hold, between the roster\'s gate and the build\'s', () => {
      const roster = transport.indexOf('detectColonyRosterChange(currentView(), newView)');
      const city = transport.indexOf('detectColonyCity(currentView(), newView)');
      const build = transport.indexOf('detectColonyBuild(currentView(), newView)');
      expect(roster).to.be.greaterThan(-1);
      expect(city, 'after the roster').to.be.greaterThan(roster);
      expect(build, 'before the build').to.be.greaterThan(city);
      const gate = transport.slice(city, build);
      // A gate is a bounded child of the submit (architecture v2, lifecycle 4): its named hold is the child's life.
      expect(gate).to.match(/await gate\(submit, 'colonyCity', \(\) => runColonyCity\(colonyCityEvent\)\)/);
      expect(transport, 'the hold is a transport hold like every cinematic gate').to.match(/h\.colonyRoster \|\| h\.colonyCity/);
    });

    it('a refused answer drops the hold and the arm (the abort battery)', () => {
      // The transport lowers its own hold and runs ONE pass over the unwinds the modules declare (architecture v2 —
      // `transport/pressUnwind.ts`); the city declares its own, beside its arm.
      const battery = transport.slice(transport.indexOf('function abortAllConsoleTransactions(press: UnlandedPress): void {'));
      expect(battery.slice(0, battery.indexOf('\n}\n'))).to.match(/lowerTransportHolds\(\);[\s\S]*unwindUnlandedPress\(press\);/);
      const director = read('src', 'client', 'console', 'colonyCity', 'consoleColonyCity.ts');
      expect(director).to.match(/^const pressArm = onPressUnlanded\('colony-city', disarmColonyCity, \d+\);$/m);
      // …and the arm is the press's own (#255): raised where the player's city is armed, never by another seat's landing.
      expect(director.slice(director.indexOf('export function armColonyCity('), director.indexOf('export function detectColonyCity('))).to.include('pressArm.raise();');
      expect(director.split('pressArm.raise').length - 1, 'raised there and nowhere else').to.equal(1);
    });

    it('a watcher\'s landing is seeded in BOTH apply blocks — the transport\'s and the poll / WS frame\'s', () => {
      expect(transport).to.include('seedColonyCityHolds(currentView(), newView);');
      expect(app).to.include('seedColonyCityHolds(prevView as PlayerViewModel | undefined, model as PlayerViewModel);');
    });
  });

  describe('the three outcomes of the staged door, and HOME', () => {
    it('RE-ASKED drops the arm; LANDED goes home; PARKED clears with the step', () => {
      const settle = memberOf(shell, 'settleStagedColony');
      expect(settle).to.match(/if \(reAsked\) \{[\s\S]*disarmColonyCity\(\);[\s\S]*return;\s*\}/);
      expect(settle).to.match(/if \(colonyCityState\.receipt !== undefined\) \{\s*void this\.landColonyCity\(\);\s*return;\s*\}/);
      expect(memberOf(shell, 'endStagedColony')).to.include('clearColonyCity();');
    });

    it('HOME waits for the scene, folds the stage into its tile, reads the receipt, then ends the staged play — or hands the screen on', () => {
      const home = memberOf(shell, 'landColonyCity');
      const order = ['setColonyCityHoming(true)', 'landingEnd(clearColonyCity)', 'colonyCitySceneDone()', 'section.retargetFocusHome(receipt.colony)', 'closeColonyFocus()',
        'await dwell(COLONY_ROSTER_LANDING_MS + ROSTER_READ_MS)', 'end();', 'this.endStagedColony()', 'this.settleColonyFollowUp(true)'];
      let from = 0;
      for (const step of order) {
        const at = home.indexOf(step, from);
        expect(at, `«${step}» in order`).to.be.greaterThan(-1);
        from = at;
      }
      expect(home, 'entered once').to.match(/if \(colonyCityState\.homing\) \{\s*return;\s*\}/);
    });

    it('a live door\'s landing goes home from the follow-up\'s end, and the colonies frame lives through the scene and the homing beat', () => {
      expect(memberOf(shell, 'settleColonyFollowUp')).to.match(/if \(colonyCityState\.receipt !== undefined\) \{\s*void this\.landColonyCity\(\);\s*return;\s*\}/);
      expect(memberOf(shell, 'colonyFollowUpLive')).to.include('colonyCityPending() || colonyCityState.homing');
    });
  });

  describe('the grid as a receipt — ONE reading for every flow that folds its stage home', () => {
    it('`receiptOn` is the roster\'s receipt OR the city\'s OR a card-built colony\'s (TR25) — the roster\'s own reading is untouched', () => {
      // (The section is `<script setup>`: a computed is a `const`, read as `x.value`.)
      expect(section).to.match(/const receiptOn = computed\(\(\): boolean => \{\s*return rosterReceiptOn\.value \|\| cityReceiptOn\.value \|\| buildReceiptOn\.value;\s*\}\);/);
      expect(section).to.match(/const rosterReceiptOn = computed\(\(\): boolean => \{/);
      expect(section).to.include(':data-colony-roster-receipt="rosterReceiptOn ? \'\' : undefined"');
      expect(section).to.include(':data-colony-city-receipt="cityReceiptOn ? \'\' : undefined"');
    });

    it('nothing folds the stage under the piece: the section\'s own completion yields to an answered city', () => {
      expect(section).to.match(/if \(cityAnswered\.value\) \{\s*return;\s*\}/);
    });
  });

  describe('the layer', () => {
    it('is mounted by the SHELL beside the build layer — never inside a teleported surface', () => {
      expect(shell).to.match(/<ConsoleColonyBuildLayer \/>\s*<ConsoleColonyCityLayer \/>/);
    });
  });
});
