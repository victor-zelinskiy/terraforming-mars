import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {barIsStatusOnly, StatusBarFacts, statusWithoutBeat} from '@/client/console/supervisor/statusWithoutBeat';

/*
 * THE BAR OF A STANDING SCREEN IS NEVER EMPTY — the static guard (`shell/commandBarController.ts` § `BEAT_STATUS`).
 *
 * A beat the pad cannot answer is SAID by one status cell in A's own place. The other half of the law is the one this
 * guard exists for: by the stall judge's own statement (`supervisor/statusWithoutBeat` — «the server asks this seat,
 * nothing is in flight, the bar offers no enabled verb») a status with nothing behind it IS a stall, while an EMPTY bar
 * is outside the judge. So a branch may trade its blank for the status ONLY while something the judge counts stands
 * for the beat's whole length — here, an animation hold registered on the very predicate the branch reads.
 *
 * What a browser shows is pinned by `console-bar-beat-status.spec.ts` (recorded from before the press). This guard is
 * the cheap net: the status is one disabled A; every flag of a converted branch is its module's hold; the branches
 * still blank are a closed list that may only shrink — and a branch leaves it with its backing written here.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const read = (...parts: Array<string>): string => fs.readFileSync(path.join(ROOT, 'src', ...parts), 'utf8').replace(/\r\n/g, '\n');

const bar = read('client', 'console', 'shell', 'commandBarController.ts');
/** The `commands` chain: from its declaration to the end of its computed. */
const chain = ((): string => {
  const at = bar.indexOf('  const commands = computed((): Array<ConsoleCommand> => {');
  expect(at, 'the commands chain').to.be.greaterThan(-1);
  return bar.slice(at, bar.indexOf('\n  });', at));
})();

/** The condition of the `if` that encloses the statement at `at` (the nearest `if (…) {` line above it). */
function conditionAbove(text: string, at: number): string {
  const lines = text.slice(0, at).split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    const m = /^\s*if \((.*)\) \{$/.exec(lines[i]);
    if (m !== null) {
      return m[1];
    }
  }
  return '';
}

const conditionsOf = (statement: string): Array<string> =>
  [...chain.matchAll(new RegExp(statement.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'))].map((m) => conditionAbove(chain, m.index ?? 0));

/** The body of a top-level function or of a `const x = computed(() => {…})`, from its head line to its closing line. */
function bodyOf(text: string, head: string, close: string): string {
  const at = text.indexOf(head);
  expect(at, `«${head}»`).to.be.greaterThan(-1);
  return text.slice(at, text.indexOf(close, at));
}

describe('the bar of a standing screen is never empty — a beat is said, and only where it is counted', () => {
  it('the status is ONE cell: A, disabled, «Performing…» — and the word is translated', () => {
    const m = /const BEAT_STATUS: ReadonlyArray<ConsoleCommand> = \[\{control: '(\w+)', label: '([^']+)', enabled: (\w+)\}\];/.exec(bar);
    expect(m, 'BEAT_STATUS').to.not.equal(null);
    expect([m![1], m![2], m![3]]).to.deep.equal(['confirm', 'Performing…', 'false']);
    const ru = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'locales', 'ru', 'console.json'), 'utf8')) as Record<string, unknown>;
    const flat = JSON.stringify(ru);
    expect(flat, 'the RU word').to.contain('"Performing…":"Выполняется…"');
  });

  it('every branch that says the beat hands out a COPY of the one status (never a cell of its own)', () => {
    expect(conditionsOf('return [...BEAT_STATUS];')).to.deep.equal([
      'isTradeFleetActive() || isColonyTradeInputLocked() || isHydroMarkerActive() || isBoardCardBonusActive() || isPatentSaleActive() || shell.tilePlacementHolds || isDeckDrawActive()',
      'terraformedSceneUp()',
      'shell.playedHeroHolds && shell.placementStagedBar === undefined',
      'govScaleFocusState.holding || govScaleFocusState.closing',
    ]);
  });

  describe('each flag of a converted branch is a hold on the same predicate', () => {
    const SAME_FUNCTION: ReadonlyArray<{flag: string, hold: string, module: ReadonlyArray<string>}> = [
      {flag: 'isTradeFleetActive', hold: 'trade-fleet', module: ['client', 'console', 'colonyFleet', 'consoleTradeFleet.ts']},
      {flag: 'isHydroMarkerActive', hold: 'hydro-marker', module: ['client', 'console', 'hydroMarker', 'consoleHydroMarker.ts']},
      {flag: 'isBoardCardBonusActive', hold: 'board-card-bonus', module: ['client', 'console', 'boardCardBonus', 'consoleBoardCardBonus.ts']},
      {flag: 'isDeckDrawActive', hold: 'deck-draw', module: ['client', 'console', 'deckDraw', 'consoleDeckDraw.ts']},
      {flag: 'terraformedSceneUp', hold: 'terraformed-scene', module: ['client', 'console', 'terraformedScene', 'terraformedScene.ts']},
    ];
    for (const pair of SAME_FUNCTION) {
      it(`${pair.flag}() IS the supplier of the hold «${pair.hold}»`, () => {
        expect(read(...pair.module)).to.contain(`registerAnimationHoldSupplier('${pair.hold}', ${pair.flag}, {`);
      });
    }

    it('the tile-placement hero: the shell\'s flag is the reactive twin of the hold\'s predicate, expression for expression', () => {
      const module = read('client', 'console', 'tilePlacement', 'consoleTilePlacement.ts');
      expect(module).to.contain('registerAnimationHoldSupplier(\'tile-placement\', tilePlacementHolding, {');
      const returns = (body: string): string => (/\n\s*return ([^;]+);/.exec(body) ?? ['', ''])[1];
      const hold = returns(bodyOf(module, 'export function tilePlacementHolding(): boolean {', '\n}\n'));
      const flag = returns(bodyOf(read('client', 'console', 'shell', 'placementController.ts'), 'const tilePlacementHolds = computed((): boolean => {', '\n  });'));
      expect(hold).to.contain('tilePlacementState.active');
      expect(flag, 'the twin').to.equal(hold);
    });

    it('the played hero: the shell\'s flag is the hold\'s own function', () => {
      expect(read('client', 'console', 'played', 'consolePlayedHero.ts')).to.contain('registerAnimationHoldSupplier(\'played-hero\', playedHeroHolding, {');
      const flag = bodyOf(read('client', 'console', 'shell', 'playedController.ts'), 'const playedHeroHolds = computed((): boolean => {', '\n  });');
      expect(flag).to.match(/\{\n\s*return playedHeroHolding\(\);$/);
    });

    it('the scale focus: the hold is exactly `closing || holding`', () => {
      expect(read('client', 'console', 'consoleGovScaleFocus.ts'))
        .to.contain('registerAnimationHoldSupplier(\'gov-scale-focus\', () => govScaleFocusState.closing || govScaleFocusState.holding, {');
    });

    it('the patent sale: `active` is the run\'s life, and it stands outside the hold\'s phases for no longer than one call', () => {
      const sale = read('client', 'console', 'patentSale', 'consolePatentSale.ts');
      expect(sale).to.contain('registerAnimationHoldSupplier(\'patent-sale\', patentSaleHolding, {');
      expect(bodyOf(sale, 'export function isPatentSaleActive(): boolean {', '\n}\n')).to.contain('return patentSaleState.active;');
      expect(bodyOf(sale, 'export function patentSaleHolding(): boolean {', '\n}\n')).to.contain('return patentSaleState.active && p !== \'idle\' && p !== \'failed\';');
      // `active` is written by the run's flag alone…
      expect([...sale.matchAll(/patentSaleState\.active = /g)].length, 'one writer of `active`').to.equal(1);
      expect(sale).to.match(/flag: \(up\) => \{\n\s*patentSaleState\.active = up;/);
      // …the run begins INTO a holding phase, and every phase outside the hold is written in a function that ends the run.
      expect(bodyOf(sale, 'export function armPatentSale(', '\n}\n')).to.match(/run\.begin\(\);[^\n]*\n(?:[^\n]*\n){0,3}\s*patentSaleState\.phase = 'gathering';/);
      const outside = [...sale.matchAll(/\n {2}patentSaleState\.phase = '(?:idle|failed)';/g)];
      expect(outside.length, 'the writes of a phase outside the hold').to.be.greaterThan(0);
      // (The judge looks on TIMERS: a gap inside one synchronous call is atomic to it; one that crosses a task —
      // an await of a frame or a timer — is a status standing over nothing. So: NO AWAIT, no timer, no tick stands
      // between a write of idle / failed and the `run.end()` that lowers `active`.)
      for (const m of outside) {
        const at = m.index ?? 0;
        const end = sale.indexOf('\n}\n', at);
        const rest = sale.slice(at, end);
        expect(rest, `the function writing «${m[0].trim()}» ends the run`).to.contain('run.end(');
        expect(rest.slice(0, rest.indexOf('run.end(')), `nothing crosses a task between «${m[0].trim()}» and the end of the run`)
          .to.not.match(/\bawait\b|nextTick|setTimeout|requestAnimationFrame|\.then\(/);
      }
    });

    it('the colony trade lock: every term is a hold, or a wait the kernel\'s table counts', () => {
      const trade = read('client', 'console', 'colonyTrade', 'consoleColonyTrade.ts');
      const lock = bodyOf(trade, 'export function isColonyTradeInputLocked(): boolean {', '\n}\n');
      const holding = bodyOf(trade, 'function colonyTradeHolding(): boolean {', '\n}\n');
      expect(trade).to.contain('registerAnimationHoldSupplier(\'colony-trade\', colonyTradeHolding, {');
      // The trade's own beats: every phase and card scene the lock names, the hold names (it names MORE — any scene).
      for (const phase of [...lock.matchAll(/colonyTradeState\.phase === '(\w+)'/g)].map((m) => m[1])) {
        expect(holding, `the hold stands in the phase «${phase}»`).to.contain(`colonyTradeState.phase === '${phase}'`);
      }
      expect([...lock.matchAll(/colonyTradeState\.cardScene === '(\w+)'/g)].map((m) => m[1])).to.not.include('idle');
      expect(holding).to.contain('colonyTradeState.cardScene !== \'idle\'');
      // A law's wave over the tracks.
      expect(lock).to.contain('if (colonyTrackWaveState.active) {');
      expect(trade).to.contain('registerAnimationHoldSupplier(\'colony-track-wave\', () => colonyTrackWaveState.active, {');
      // The registered locks are a CLOSED list: a new lock comes with what the judge counts under it.
      const walk = (dir: string): Array<string> => fs.readdirSync(dir, {withFileTypes: true}).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        return entry.isDirectory() ? walk(full) : /\.(?:vue|ts)$/.test(entry.name) ? [full] : [];
      });
      const locks = walk(path.join(ROOT, 'src', 'client'))
        .flatMap((file) => [...fs.readFileSync(file, 'utf8').matchAll(/^registerColonyInputLock\((\w+)\);/gm)].map((m) => m[1]));
      expect(locks).to.deep.equal(['colonyTrackRaiseLocksInput']);
      // …the raise: «owed» never outlives the call that seeds it; «live» is its run — a wait of the kernel's table
      // (the standing wave's end), then the wave itself, which is the hold above.
      const raise = read('client', 'console', 'colonyTrade', 'colonyTrackRaise.ts');
      expect(bodyOf(raise, 'export function colonyTrackRaiseLocksInput(): boolean {', '\n}\n')).to.contain('return colonyTrackRaiseLive();');
      const play = bodyOf(raise, 'export async function playOwedColonyTrackRaise(): Promise<boolean> {', '\n}\n');
      expect(play).to.match(/raiseRun\.begin\(raise\.key\);\n\s*try \{\n\s*await waitWaveIdle\(\);/);
      expect(play).to.contain('await requestColonyTrackWave(');
      expect(raise).to.contain('await untilCeiling({id: \'colony-track:wave-idle\'');
      // THE HOLD RISES IN THE TASK THAT SETTLES THE WAIT — no frame or timer between the flights row ending and the
      // hold starting (a status standing over nothing for one task is what the judge may act on):
      //  · the wait is the ONE await of `waitWaveIdle`, and its row ends in the promise\'s own continuation;
      expect([...bodyOf(raise, 'async function waitWaveIdle(): Promise<void> {', '\n}\n').matchAll(/\bawait\b/g)].length).to.equal(1);
      const wait = read('client', 'console', 'waitGraph', 'ceilingWait.ts');
      expect(bodyOf(wait, 'export function untilCeiling(', '\n}\n')).to.match(/\.then\(\(result\) => \{\n\s*if \(result\.status === 'met'\) \{\n\s*w\.met\(\);\n\s*return true;/);
      //  · between that await and the wave\'s request stands no other await;
      const between = play.slice(play.indexOf('await waitWaveIdle();') + 'await waitWaveIdle();'.length, play.indexOf('await requestColonyTrackWave('));
      expect(between).to.not.match(/\bawait\b|nextTick|setTimeout|requestAnimationFrame/);
      //  · the request raises the wave\'s flag in its own synchronous body — and that flag IS the hold\'s predicate;
      const request = bodyOf(trade, 'export function requestColonyTrackWave(', '\n}\n');
      expect(request).to.contain('waveFlow.begin(');
      expect(request.slice(0, request.indexOf('waveFlow.begin('))).to.not.match(/\bawait\b|nextTick|setTimeout|requestAnimationFrame|\.then\(/);
      expect(trade).to.match(/const waveFlow = createFlowRun\('colony-track-wave', \{\n[^\n]*\n\s*flag: \(up\) => \{\n\s*colonyTrackWaveState\.active = up;/);
      //  · and the way out is the same: the raise\'s run ends in the continuation of the wave\'s own promise.
      expect(play.slice(play.indexOf('await requestColonyTrackWave('))).to.match(/\} finally \{[\s\S]*?\n {4}\}\n {4}raiseRun\.end\(\);/);
    });
  });

  it('THE BRANCHES STILL BLANK are a closed list — it may only shrink, and a branch leaves it with its backing above', () => {
    // (Each lacks something the judge counts for its whole beat: the zone awaited is not the arbiter's «awaiting»;
    // a series' visit and the sheets' beats are counted only as the top frame's phase.)
    expect(conditionsOf('return [];')).to.deep.equal([
      'workspaceStackAwaitsZone() !== undefined',
      'shell.seriesHeld !== undefined',
      '!acceptsInput(workspaceFramePhase(\'standard-projects\') ?? \'browse\')',
      '!maFocusAcceptsInput()',
    ]);
    // …and the panels whose bar is empty while they publish nothing (idle or not mounted — not a beat).
    expect([...chain.matchAll(/return \[\.\.\.\(panelCommands\('(\w+)'\) \?\? \[\]\)\];/g)].map((m) => m[1]))
      .to.deep.equal(['externalDraw', 'endgame', 'deckPick', 'effectDecision']);
  });

  describe('THE JUDGE IS LIVE ON THIS STATUS — the planted control', () => {
    /** The bar as the supervisor samples it, made from the product's own constant. */
    const status = [...bar.matchAll(/const BEAT_STATUS[^\n]*\{control: '(\w+)', label: '[^']+', enabled: (true|false)\}/g)]
      .map((m) => ({control: m[1], enabled: m[2] === 'true'}));
    const NOTHING_COUNTED: StatusBarFacts = {
      asked: true, bar: status, beat: false, inFlight: [], holds: false, submitInFlight: false, flights: '', leaving: false,
      stackOffStage: false, padOwnedElsewhere: false,
    };

    it('the status with NOTHING behind it is a stall by the judge\'s statement', () => {
      expect(status).to.deep.equal([{control: 'confirm', enabled: false}]);
      expect(barIsStatusOnly(status)).to.equal(true);
      expect(statusWithoutBeat(NOTHING_COUNTED)).to.equal(true);
    });

    it('…with the branch\'s own hold standing it is a beat — and a wait of the kernel\'s table counts as well', () => {
      expect(statusWithoutBeat({...NOTHING_COUNTED, holds: true})).to.equal(false);
      expect(statusWithoutBeat({...NOTHING_COUNTED, flights: 'colony-track:wave-idle'})).to.equal(false);
    });

    it('CONTROL — the blank it replaced was never judged: which is why a conversion needs the backing', () => {
      expect(statusWithoutBeat({...NOTHING_COUNTED, bar: []})).to.equal(false);
    });
  });
});
