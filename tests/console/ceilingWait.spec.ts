import {expect} from 'chai';
import {beginCeilingWait, ceilingStats, raceCeiling, resetCeilingStats} from '@/client/console/waitGraph/ceilingWait';
import {collectWaitNodes, resetWaitGraph} from '@/client/console/waitGraph/waitGraph';
import {waitTable} from '@/client/console/kernel/flowScope';
import {beginConsoleSession, endConsoleSession} from '@/client/console/session/consoleSession';
import {causeOf} from '@/common/diagnostics/cause';

/*
 * A WAIT WHOSE ONLY WAY OUT IS A CEILING (the owner's field freeze of 2026-11-08 — Flooding's 8 s): a node of the wait
 * graph for its life, and a ceiling that ends it rather than the awaited thing is SAID once — the worklist of hidden
 * mutual waits.
 */
describe('ceilingWait — a ceiling is a node, and a ceiling hit is said', () => {
  const warns: Array<string> = [];
  const original = console.warn;
  beforeEach(() => {
    resetWaitGraph();
    resetCeilingStats();
    warns.splice(0);
    console.warn = (...args: Array<unknown>) => warns.push(args.map(String).join(' '));
  });
  afterEach(() => {
    console.warn = original;
    resetWaitGraph();
    resetCeilingStats();
  });

  it('stands as a node with its ceiling as the bound and its target, numbered by run; met ends it silently', () => {
    const w = beginCeilingWait({id: 'played-hero:payback', owner: 'playedHero', what: 'the play answer', maxMs: 8_000, target: 'server'}, 100);
    const node = collectWaitNodes(200).find((n) => n.id.startsWith('ceiling:played-hero:payback#'));
    expect(node).to.include({family: 'flow', owner: 'playedHero', boundMs: 8_000, since: 100});
    expect(node?.targets).to.deep.eq([{kind: 'server', what: 'the play answer'}]);
    w.met();
    w.ceiling();
    expect(collectWaitNodes(300)).to.deep.eq([]);
    expect(ceilingStats).to.include({met: 1, hits: 0});
    expect(warns).to.deep.eq([]);
  });

  it('THE WAIT IS A ROW OF THE FLOW KERNEL\'S TABLE — owned by the session, bounded by its ceiling; it leaves with either', () => {
    beginConsoleSession();
    const rows = (): Array<string> => waitTable().filter((row) => row.what.includes('ceiling:deck-pick:deal#')).map((row) => `${row.owner} ${row.boundMs}`);
    const w = beginCeilingWait({id: 'deck-pick:deal', owner: 'deckPick', what: 'the deal to land', maxMs: 4_000});
    expect(rows().length, 'one row while the wait stands').to.equal(1);
    expect(rows()[0]).to.match(/^session:game#\d+ 4000$/);
    w.met();
    expect(rows(), 'met: the row is gone with the node').to.deep.eq([]);

    // A run that FORGOT its wait (no met / ceiling / end): the game screen leaving withdraws the row and the node —
    // it can no longer stand into the next game as an «overdue» nobody owns.
    beginCeilingWait({id: 'deck-pick:deal', owner: 'deckPick', what: 'the deal to land', maxMs: 4_000});
    expect(collectWaitNodes(Date.now()).filter((n) => n.id.startsWith('ceiling:deck-pick:deal#'))).to.have.length(1);
    endConsoleSession();
    expect(rows()).to.deep.eq([]);
    expect(collectWaitNodes(Date.now()).filter((n) => n.id.startsWith('ceiling:deck-pick:deal#'))).to.deep.eq([]);
    expect(warns, 'a wait withdrawn with its session is not a ceiling hit').to.deep.eq([]);
    expect(ceilingStats.hits).to.equal(0);
  });

  /*
   * THE NODE's BOUND IS THE WAIT's OWN (the freeze gate's seed of the day, 2026-11-19 — `wg-project-short-deck`): a
   * foreign tile waits twenty seconds for a board — sixty while a sitting's promise to yield stands. The node stood
   * at twenty, and the graph's judge named the kept wait «overdue — past its 20 s bound, standing 22 s».
   */
  it('a wait whose bound is KEPT LONGER says so: the node carries the bound the wait has now, and the line names the one it ended on', () => {
    const w = beginCeilingWait({id: 'remote-placement:watchable-board', owner: 'consoleRemotePlacement', what: 'a board free for the landing', maxMs: 20_000}, 100);
    const bound = (): number | undefined => collectWaitNodes(200).find((n) => n.id.startsWith('ceiling:remote-placement:watchable-board#'))?.boundMs;
    expect(bound()).to.eq(20_000);
    w.bound(60_000);
    expect(bound(), 'the keeper holds').to.eq(60_000);
    w.bound(20_000);
    expect(bound(), 'the promise is gone — the short bound again').to.eq(20_000);
    w.bound(60_000);
    w.ceiling();
    expect(warns).to.have.length(1);
    expect(warns[0]).to.match(/did not come in 60000 ms — the wait ended on its ceiling$/);
    // …and a bound moved after the end moves nothing.
    w.bound(5_000);
    expect(collectWaitNodes(300)).to.deep.eq([]);
  });

  /*
   * THE WAIT IS THE PLAYER's FOR A WHILE (the landing law, 2026-11-25): a foreign tile behind the viewer's own screen
   * waits for the player, on no clock. The node says so — and back on its own clock its bound has grown by the time
   * that was theirs, since the graph judges a node by its age.
   */
  it('a wait held by the PLAYER waits on the player with no bound; back on its clock the bound carries the time that was theirs', () => {
    const w = beginCeilingWait({id: 'remote-placement:watchable-board', owner: 'consoleRemotePlacement', what: 'a board free for the landing', maxMs: 20_000}, 1_000);
    const node = () => collectWaitNodes(2_000).find((n) => n.id.startsWith('ceiling:remote-placement:watchable-board#'));
    w.heldByPlayer('the board back from behind their own screen', 3_000);
    expect(node()?.boundMs, 'no clock behind the screen of the player').to.eq(undefined);
    expect(node()?.targets).to.deep.eq([{kind: 'player', what: 'the board back from behind their own screen'}]);
    w.heldByPlayer('the board back from behind their own screen', 9_000); // (said again: nothing moves)
    w.bound(60_000);
    expect(node()?.boundMs, 'a bound moved meanwhile waits for the clock of the wait').to.eq(undefined);
    w.heldByPlayer(undefined, 303_000); // five minutes in the hand
    expect(node()?.targets).to.deep.eq([{kind: 'motion', what: 'a board free for the landing'}]);
    expect(node()?.boundMs, 'the bound of the wait, and the five minutes that were the time of the player').to.eq(60_000 + 300_000);
    w.bound(20_000);
    expect(node()?.boundMs).to.eq(20_000 + 300_000);
    w.met();
    expect(warns).to.deep.eq([]);
  });

  it('a ceiling hit is said ONCE with who waited and for what, counted, and the node is gone', () => {
    const w = beginCeilingWait({id: 'scale-swing:stage', owner: 'scaleSwing', what: 'a watchable stage', maxMs: 6_000, detail: 'temperature'});
    w.ceiling();
    w.ceiling();
    w.met();
    expect(warns).to.have.length(1);
    expect(warns[0]).to.eq('[wait-graph] ceiling scale-swing:stage (scaleSwing: temperature) — «a watchable stage» did not come in 6000 ms — the wait ended on its ceiling');
    expect(ceilingStats.hits).eq(1);
    expect(ceilingStats.met).eq(0);
    expect(collectWaitNodes(1)).to.deep.eq([]);
  });

  it('a ceiling may say WHY it was the wait\'s honest end at the moment it comes — the line carries it, and its tier follows', () => {
    // (A story's wait for its stage: a defect when the stage stood in view, the player's own time when THEY covered it.)
    const honest = beginCeilingWait({id: 'scale-step-rating:stage', owner: 'scaleStepRatingBeat', what: 'the stage of the scale step rating', maxMs: 32_000});
    honest.ceiling('the player keeps the board covered — the rating is applied at its due, untold');
    const defect = beginCeilingWait({id: 'scale-step-rating:stage', owner: 'scaleStepRatingBeat', what: 'the stage of the scale step rating', maxMs: 32_000});
    defect.ceiling();
    expect(warns[0]).to.match(/the wait ended on its ceiling \(planned: the player keeps the board covered — the rating is applied at its due, untold\)$/);
    expect(warns[1]).to.match(/the wait ended on its ceiling$/);
    expect(causeOf(warns[0], 'warn')).to.deep.include({cls: 'wait-graph/ceiling/scale-step-rating:stage', tier: 'planned'});
    expect(causeOf(warns[1], 'warn')).to.deep.include({cls: 'wait-graph/ceiling/scale-step-rating:stage', tier: 'defect'});
    // The spec's own `planned` (a wait honest by its nature) still stands when the ceiling says nothing.
    const byNature = beginCeilingWait({id: 'remote-placement:watchable-board', owner: 'consoleRemotePlacement', what: 'a board', maxMs: 12_000, planned: 'the viewer keeps the board covered'});
    byNature.ceiling();
    expect(warns[2]).to.match(/\(planned: the viewer keeps the board covered\)$/);
    // A REASON WITH A BRACKET OF ITS OWN still reads as planned: the line's reader takes the first closing parenthesis
    // for the end, so none may stand inside (two false defects of CI's `fz1` · `net1500`, 2026-11-19).
    const bracketed = beginCeilingWait({id: 'remote-placement:watchable-board', owner: 'consoleRemotePlacement', what: 'a board', maxMs: 12_000});
    bracketed.ceiling('the viewer kept the board covered (workspace) — the tile is revealed without its flight');
    expect(warns[3]).to.match(/\(planned: the viewer kept the board covered workspace — the tile is revealed without its flight\)$/);
    expect(causeOf(warns[3], 'warn')).to.deep.include({tier: 'planned'});
  });

  /*
   * A SHORTER LIMIT OF THE CALLER'S ENDED IT (#25): the line says the time the wait really stood and that limit, with the
   * wait's own bound beside them. (The line printed the bound for a wait its 2.4 s budget had ended: «did not come in
   * 8000 ms».) The class and its tier stay what they were: the shape reads the line only up to «did not come in».
   */
  it('a shorter limit of the caller that ended it is said with its time, the bound beside it: same class, same tier, `planned` still at the end', () => {
    const face = () => beginCeilingWait({id: 'start:reactor-face', owner: 'ConsoleStartScene', what: 'the face of the corporation', maxMs: 8_000});
    face().ceiling(undefined, {limit: 'its budget of 2400 ms', afterMs: 2_450});
    expect(warns[0]).to.eq('[wait-graph] ceiling start:reactor-face (ConsoleStartScene) — «the face of the corporation» did not come in 2450 ms — ' +
      'the wait ended on its ceiling: its budget of 2400 ms; its bound is 8000 ms');
    expect(causeOf(warns[0], 'warn')).to.deep.include({cls: 'wait-graph/ceiling/start:reactor-face', shape: 'wait-graph/ceiling', tier: 'defect'});
    // …the bound ended it: the line is the one it always was.
    face().ceiling();
    expect(warns[1]).to.eq('[wait-graph] ceiling start:reactor-face (ConsoleStartScene) — «the face of the corporation» did not come in 8000 ms — the wait ended on its ceiling');
    expect(causeOf(warns[1], 'warn')).to.deep.include({cls: causeOf(warns[0], 'warn')?.cls, tier: 'defect'});
    // …honest at its end, and a bracket inside the limit ends no reason early: the tier is still read off the line's own last word.
    face().ceiling('the page did not paint', {limit: 'its budget (2400 ms)', afterMs: 2_450});
    expect(warns[2]).to.match(/did not come in 2450 ms — the wait ended on its ceiling: its budget 2400 ms; its bound is 8000 ms \(planned: the page did not paint\)$/);
    expect(causeOf(warns[2], 'warn')).to.deep.include({cls: 'wait-graph/ceiling/start:reactor-face', tier: 'planned'});
  });

  /*
   * THE OWNER's WORD NEVER BREAKS THE LINE (the freeze gate, CI run 45083901169 — eleven records of a class that did
   * not exist: `wait-graph/unshaped`). A detail said what its wait stood on with brackets of its own — «the arm's own
   * seat «[data-embed-source-slot]» (0 in the DOM)» — and the line's reader took the first `)` for the end of the
   * owner's part: the ceiling stopped being a ceiling of anybody. The line says the detail without brackets, whatever
   * the owner wrote; the node keeps the owner's own words.
   */
  it('a detail with brackets of its own is said without them — the line stays a ceiling of its class', () => {
    const w = beginCeilingWait({
      id: 'played-hero:target', owner: 'playedHero', what: 'a measurable landing slot for the card', maxMs: 200,
      detail: 'Research (Standard) · workspace:showing-result · the arm\'s own seat «[data-embed-source-slot]» (0 in the DOM)',
    }, 100);
    w.update('Research (Standard) · workspace:showing-result · the arm\'s own seat «[data-embed-source-slot]» (2 in the DOM)');
    w.ceiling();
    expect(warns).to.have.length(1);
    expect(warns[0]).to.eq('[wait-graph] ceiling played-hero:target (playedHero: Research Standard · workspace:showing-result · the arm\'s own seat «[data-embed-source-slot]» 2 in the DOM) — ' +
      '«a measurable landing slot for the card» did not come in 200 ms — the wait ended on its ceiling');
    expect(causeOf(warns[0], 'warn')).to.deep.include({cls: 'wait-graph/ceiling/played-hero:target', shape: 'wait-graph/ceiling'});
  });

  it('an abandoned wait ends silently and counts nothing', () => {
    const w = beginCeilingWait({id: 'x', owner: 'o', what: 'w', maxMs: 10});
    w.end();
    w.ceiling();
    expect(warns).to.deep.eq([]);
    expect(ceilingStats).to.include({met: 0, hits: 0});
  });

  it('raceCeiling: the awaited thing first → true, met; the ceiling first → false, said', async () => {
    expect(await raceCeiling({id: 'fast', owner: 'o', what: 'w', maxMs: 1_000}, Promise.resolve())).eq(true);
    expect(await raceCeiling({id: 'slow', owner: 'o', what: 'never', maxMs: 5}, new Promise(() => {}))).eq(false);
    expect(ceilingStats).to.include({met: 1, hits: 1});
    expect(warns.some((w) => w.startsWith('[wait-graph] ceiling slow (o) — «never»'))).eq(true);
  });
});
