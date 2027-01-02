import {expect} from 'chai';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {shellCode, shellFiles} from './shellSource';

/*
 * THE LAW OF THE FOLD — the source guard (T09 «ПОВЕРХНОСТЬ НЕ СКЛАДЫВАЕТСЯ ПОД СВОИМ ЖЕТОНОМ», ledger BY;
 * `docs/claude/console/resource-transfer.md` §2). The engine's behaviour is pinned in
 * `tests/client/console/transferSurfaceClear.spec.ts`; here, that every piece stands where the law needs it:
 *  · the run registers both ends of every token in its SYNCHRONOUS half (a host asks `surfaceClear` right after
 *    starting it), marks the birth left on the departure, and drops the token on every way out;
 *  · the fold sentinel speaks in every build when a token's surface left under it;
 *  · no host folds on a departure alone — every file that hears `onLeft` asks `surfaceClear` too;
 *  · the action commit's chain and the shell's fold go through it; the chain keeps no clock of its own.
 */
const read = (file: string) => fs.readFileSync(path.resolve(file), 'utf8');
const ENGINE = 'src/client/console/resourceTransfer/consoleResourceTransfer.ts';

function body(source: string, signature: string): string {
  const at = source.indexOf(signature);
  expect(at, `${signature} is in the source`).gte(0);
  return source.slice(at, source.indexOf('\n}\n', at));
}

describe('the law of the fold — source guard', () => {
  const engine = read(ENGINE);
  const run = body(engine, 'async function setOut(');

  it('the run registers both ends BEFORE its first await — a host asking right after the call sees its tokens', () => {
    const registered = run.indexOf('registerTransferEnds(');
    const firstAwait = run.indexOf('await ');
    expect(registered).gte(0);
    expect(registered, 'registered in the synchronous half of the call').lt(firstAwait);
  });

  it('the birth is let go on the departure (both kinds of flight), and the token on every way out', () => {
    expect(run).to.match(/handles\.launched\.then\(\(\) => markTransferEndLeft\(e\.id\)\)/);
    expect(run).to.match(/detached\.then\(\(\) => markTransferEndLeft\(e\.id\)\)/);
    expect(run, 'a stalled wave holds no surface').to.match(/'stalled', unpainted\);\s*\n\s*\/\/[^\n]*\n\s*dropTransferEnds\(e\.id\)/);
    expect(body(engine, 'function removeFlight('), 'a removed flight drops its ends').to.include('dropTransferEnds(id)');
    expect(body(engine, 'export function abortResourceTransfers('), 'an abort forgets them all').to.include('liveEnds.clear()');
  });

  it('the wave\'s net waits past every token\'s own guard — the outer one ends nothing an inner one still holds (token:tile-price at 4K, 2027-01-02)', () => {
    const budget = run.slice(run.indexOf('const waveBudget ='), run.indexOf('let safetyFired'));
    expect(budget, 'a token\'s guard, whole').to.include('+ FLIGHT_GUARD_MS +');
    const director = read('src/client/console/resourceTransfer/resourceTransferDirector.ts');
    expect(director).to.match(/FLIGHT_GUARD_MS = TOUCHDOWN_SLACK_MS \+ CATCH_UP_TOUCHDOWN_GRACE_MS/);
    expect(body(director, 'function guarded('), 'and the guard is made of the same two').to.match(/budgetMs \+ TOUCHDOWN_SLACK_MS[\s\S]*guarantee\(CATCH_UP_TOUCHDOWN_GRACE_MS/);
    expect(run, 'a page that painted nothing is waited for').to.match(/painted\.motionMs\(\) === 0 && painted\.starved\(\) !== undefined\) \{\s*disarmSafety = wave\.guarantee/);
  });

  it('the fold sentinel speaks in every build, on a refused birth and on a landing absorbed in the air', () => {
    const report = body(engine, 'function reportEnds(');
    expect(report).to.include('foldSentinel(e.id, \'birth\')');
    expect(report).to.include('foldSentinel(e.id, \'touchdown\')');
    const sentinel = body(engine, 'function foldSentinel(');
    expect(sentinel).to.include('[transfer] surface folded under its token');
    expect(sentinel, 'never gated on a dev build — the e2e serves a production bundle').not.to.include('NODE_ENV');
    expect(read('tests/e2e/consoleTest.ts'), 'the harness turns it red on every spec').to.include('[transfer] surface folded under its token');
  });

  it('no host folds on a departure alone: every client file that hears `onLeft` asks `surfaceClear` too', function() {
    // A walk of the whole client tree: its budget is the walk's, never mocha's 2 s for logic (tests.md § flake class ⑤ —
    // red on a laptop running both unit suites at once, 2026-11-12, with nothing wrong in the tree).
    // eslint-disable-next-line no-invalid-this
    this.timeout(20_000);
    const framework = new Set([
      ENGINE,
      'src/client/console/resourceTransfer/railReward.ts',
      'src/client/console/resourceTransfer/resourceTransferDirector.ts',
      // A told flight (`runToldTransfers`) hears the departure to say its telling began, and hands the caller's `onLeft` on: it
      // owns no surface — whoever folds one passed that `onLeft`, and is read here by its own line.
      'src/client/console/resourceTransfer/toldTransfers.ts',
      // The card-reaction director COMPOSES two `RailAnswerFlight`s (their `onLeft` chained) and folds no surface itself —
      // the host that takes the composed flight (the hero, the action rail) is the one that asks `surfaceClear`.
      'src/client/console/cardReaction/cardReactionDirector.ts',
      // The Parliament's two REACTOR answers (the Agenda step's charter, the ruling change's rating — card reaction
      // iteration 6) take a composed `RailAnswerFlight` and call its `onLeft` in a `finally` AFTER `runResourceTransfers`
      // has fully resolved (the tokens have landed): the call hands the reactor its own «let go», it folds no surface
      // on a departure — the host that owns the surface (the Parliament section) asks the law itself.
      'src/client/console/parliament/parliamentRewardBeat.ts',
      'src/client/console/parliament/rulingChangeDraw.ts',
      // The colony trade's CARD ANSWER (P90 Venus Trade Hub — `flyTradeAnswer`): the same composed `RailAnswerFlight`,
      // `onLeft` in a `finally` after the tokens landed; the trade's own conclusion gates on the wave, not on it.
      'src/client/console/colonyTrade/consoleColonyTrade.ts',
    ]);
    const offenders: Array<string> = [];
    // THE SHELL'S CODE IS ONE HOST (architecture v2): the SFC and the controllers taken out of it. The action commit's
    // wave is launched in one of them (`runCommitRewardWave` — its `onLeft`) and the fold that waits for it asks the
    // surface in another (`Promise.all([rail.foldable, waveLeft]).then(() => surfaceClear(…))`), as in one file before.
    const shellHost = new Set(shellFiles().map((file) => path.relative(process.cwd(), file).split(path.sep).join('/')));
    const shellText = shellCode({comments: true});
    expect(/\bonLeft\b/.test(shellText) && /\bsurfaceClear\b/.test(shellText), 'the shell hears `onLeft` and asks the surface').to.equal(true);
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
        const rel = path.posix.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(rel);
        } else if (/\.(ts|vue)$/.test(entry.name) && !framework.has(rel) && !shellHost.has(rel)) {
          const text = fs.readFileSync(rel, 'utf8');
          if (/\bonLeft\b/.test(text) && !/\bsurfaceClear\b/.test(text)) {
            offenders.push(rel);
          }
        }
      }
    };
    walk('src/client');
    expect(offenders, 'a file that folds on `onLeft` without asking the surface').deep.eq([]);
  });

  it('the action commit\'s chain folds through the law and keeps no clock of its own', () => {
    const rail = read('src/client/console/consoleActionCommitRail.ts');
    // The fold is a DEBT of its own (FREEZE ZERO, stage 3): the surface's clear answers it, as a wait of the debt, and
    // its answer is given by every way the debt ends.
    expect(rail).to.include('foldDebt.wait(settled(\'the surface clear of the chain\\\'s tokens\', surfaceClear(el))');
    expect(rail).to.include('foldDebt.defer(() => markFoldable())');
    expect(rail, 'no beat of the animation clock as a fold or a net').not.to.match(/gsap\.delayedCall|TRANSFER_BEAT_MS|TRANSFER_QUICK_ABSORB_MS/);
    expect(rail, 'a seeded half waits under a named hold whose ceiling is the registry\'s').to.include('\'action-commit-rail-owed\'');
  });

  it('the shell folds the workspace through the law, the claimed path settles after it, the commit resolves ONCE', () => {
    const shell = shellCode({comments: true});
    expect(shell).to.include('Promise.all([rail.foldable, waveLeft]).then(() => surfaceClear(surfaceEl))');
    expect(shell, 'the claim settles after the half\'s tokens are away — a bounded wait of the shell\'s own')
      .to.match(/claimedRail\.foldable\.then\(\(\) => surfaceClear\(claimedSurface\)\), 'motion'\),[\s\S]{0,240}?this\.reconcileWorkspaceOutcome\(\)/);
    expect(shell, 'H5b — the parked dismissal is the commit\'s owed fold from the moment it is parked')
      .to.match(/this\.commitFoldOwed = true;\s*\n\s*this\.pendingCommitDismiss = finishDismiss;/);
    // #290's residual: the plain wave is owed to the surface from the view that pays it (the rail module's seeder) and
    // handed to its tokens the moment the shell STARTS it — before anything of the fold asks the surface.
    expect(shell, 'the wave\'s debt is handed over right after its run starts (its tokens registered in the call)')
      .to.match(/const waveLeft = commitPlan !== undefined \? this\.runCommitRewardWave\(commitPlan\) : Promise\.resolve\(\);\s*\n(?:\s*\/\/[^\n]*\n)*\s*commitWaveStarted\(\);/);
  });

  it('a party\'s / a law\'s flow does not conclude on the ANSWER — it ends through the card composer\'s ACTION COMMIT', () => {
    // The Industrialists (parliament-actions / parliament-v2): the party composer's answer watcher (`gameAge`) once
    // concluded the flow a tick after the shell parked the commit's dismissal, and the reward wave was then born off a
    // `.pcard-prod` already gone. ONE FRAMEWORK (С5): a political action is the card composer's, so its ending is the
    // commit's own fold (the shell's `Promise.all([rail.foldable, waveLeft])` above) — no answer watcher of its own.
    const actions = read('src/client/components/console/ConsoleCardActions.vue');
    // The ONE answer watcher left is the party DISCARD's (the Reds): it pays the discard's payout off the plaque — the
    // wave held by the transport — and only then concludes, and only while that payout is awaited. Never a bare
    // conclusion on the answer.
    // (The component is `<script setup>`: the watcher is a top-level `watch` of the view's age.)
    const signature = 'watch(() => props.playerView.game.gameAge, (age: number): void => {';
    const at = actions.indexOf(signature);
    if (at >= 0) {
      const watcher = actions.slice(at, actions.indexOf('\n});\n', at));
      expect(watcher, 'the answer watcher acts only on an awaited discard payout').to.include('consoleCardActionsUi.payoutAwaited');
      expect(watcher, '…and pays it before it concludes').to.include('payDiscardAndConclude()');
      expect(watcher, 'never a bare conclusion on the answer').not.to.include('concludeFlow()');
    }
    expect(actions, 'no deferred conclusion of a party flow').not.to.match(/concludeAfterCommit|concludeAfterRail|partySubmitting/);
  });

  it('the play scene\'s stage asks the law before it closes', () => {
    expect(read('src/client/console/played/consolePlayedHero.ts')).to.include('await surfaceClear(');
  });

  it('H5 — the poll / WS road seeds the action commit\'s rail half too', () => {
    expect(read('src/client/components/App.vue')).to.include('seedActionCommitRail(prevView as PlayerViewModel | undefined, model as PlayerViewModel)');
  });
});
