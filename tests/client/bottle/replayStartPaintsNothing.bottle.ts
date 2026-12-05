/*
 * A START THAT PAINTS NOTHING SHOWS NO FACE (FREEZE ZERO, stage M ③ — the blind row `start:reactor-face` falls by a cure,
 * never by its deletion: `tests/client/bottle/consoleBottle.ts` · LAYOUT_BLIND).
 *
 * Poseidon's first action builds its colony inside the opening, and Poseidon's own reaction (+1 M€ production) is
 * promised its place IN THE START: the place waits for the corporation's face there (`ConsoleStartScene.startReactorFace`).
 * Nothing cuts the reaction here — no press, no minimize. A start whose root has NO BOX paints no face: the bottle's world
 * (no layout), or an ancestor that does not paint (`display: none`; a YIELDED start keeps its box — `visibility: hidden`
 * — and is not this). The wait used to run its whole budget there and end on its ceiling: a line
 * («wait-graph/ceiling/start:reactor-face»), excused as blind although a real browser had named the class (CI's monkey
 * under CPU ×4, 2026-11-17). The law: a scene that paints nothing shows no face — the wait is over at once, with no line,
 * and the reactor rises at the stage, as for any place that shows no face (`place-faceless`).
 */
import {expect} from 'chai';
import {bootBottle, ConsoleBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {CardName} from '@/common/cards/CardName';

describe('replay · a start that paints nothing shows no face (stage M ③ — `start:reactor-face`)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let bottle: ConsoleBottle | undefined;
  afterEach(async () => {
    await bottle?.dispose();
    bottle = undefined;
  });
  const classes = (): Array<string> => (bottle?.liveness().defects ?? []).map((d) => d.cls);

  it('a reaction waiting for its face in an opening with no box: the wait is over at once — no ceiling, the reactor rises at the stage', async () => {
    const table = await bottleServer().bootFixture('first-action-poseidon-opening');
    bottle = await bootBottle(table);
    const live = bottle;
    await live.until(() => /Take first action/.test(live.bar()), 10_000, 100);
    for (let i = 0; i < 40 && !live.frames().includes('colonies:committed'); i++) {
      await live.press('Enter');
      await live.until(() => live.frames().includes('colonies:committed'), 1_000, 50);
    }
    for (let i = 0; i < 40 && !/^A ?Build/.test(live.bar()); i++) {
      await live.press('Enter');
      await live.until(() => /^A ?Build/.test(live.bar()), 1_000, 50);
    }
    expect(live.bar(), 'Europa, the first tile').to.match(/^A ?Build/);
    const root = (globalThis as unknown as {window: {document: Document}}).window.document.querySelector('.con-start');
    expect(root === null ? -1 : root.getBoundingClientRect().width, 'the premise: the opening stands, and paints nothing here (no box)').to.equal(0);
    await live.press('Enter');
    const poseidon = (via: string): boolean => live.ready().reaction.declared.some((d) => d.card === CardName.POSEIDON && d.via === via);
    expect(await live.until(() => poseidon('place') || live.ready().reaction.phase !== 'idle', 3_000, 16), 'Poseidon\'s reaction is under way').to.equal(true);
    // Nothing cuts the reaction: no press, no minimize — the place's wait has all the time it asks for.
    await live.advance(12_000);
    const waited = live.lines().filter((line) => line.includes('ceiling start:reactor-face'));
    expect(waited, 'no ceiling over a face that a scene painting nothing could never show').to.deep.equal([]);
    expect(live.ready().reaction.phase, 'the reaction played to its end').to.equal('idle');
    expect(classes(), 'nothing is filed').to.deep.equal([]);
  });
});
