import {expect} from 'chai';
import {playedTargetRailKeep, PlayedTargetQuickImpact} from '../../src/client/console/played/consolePlayedTargetModel';

/*
 * WHICH READINGS THE TARGET PICK'S RAIL KEEPS WHEN ITS LINE IS SHORT (#378). The quiet readings fold first (a fact
 * without a change), from the tail; the reading with numbers — the `current → resulting` a target is chosen by — goes
 * last. On the couch's 4K TR46's «Карт к вскрытию: 2 → 4» folded behind its own rule line, the model's first
 * (E2E `console-supercomputer` C, 2026-12-09).
 */
const quiet = (key: string): PlayedTargetQuickImpact => ({key, label: key, entity: 'target'});
const loud = (key: string): PlayedTargetQuickImpact => ({key, label: key, entity: 'target', from: 2, to: 4});
const keys = (list: ReadonlyArray<PlayedTargetQuickImpact>): Array<string> => list.map((i) => i.key);

describe('playedTargetRailKeep — the quiet readings fold first, the reading with numbers last', () => {
  it('TR46 on the couch: the rule line folds, «Карт к вскрытию: 2 → 4» stays', () => {
    expect(keys(playedTargetRailKeep([quiet('rule'), loud('reveal')], 1))).to.deep.equal(['reveal']);
    // …as the preview REALLY builds them: the rule names its keep through a param, the look prints its two numbers
    // through its label's params — no `from` / `to` — and is an OUTCOME of the pick (the E2E's red, 2026-12-09).
    const rule: PlayedTargetQuickImpact = {key: 'rule', label: 'All from here: as many cards off the deck, ${0} to the hand', params: ['1'], entity: 'target'};
    const look: PlayedTargetQuickImpact = {key: 'look', label: 'Cards turned over: ${0} → ${1}', params: ['2', '4'], outcome: 'gain', tagSays: true, entity: 'target'};
    expect(keys(playedTargetRailKeep([rule, look], 1))).to.deep.equal(['look']);
  });

  it('the quiet ones go from the tail; the kept keep the model\'s order', () => {
    expect(keys(playedTargetRailKeep([loud('a'), quiet('b'), quiet('c')], 2))).to.deep.equal(['a', 'b']);
    expect(keys(playedTargetRailKeep([quiet('a'), loud('b'), quiet('c')], 2))).to.deep.equal(['a', 'b']);
    expect(keys(playedTargetRailKeep([quiet('a'), loud('b'), quiet('c')], 1))).to.deep.equal(['b']);
  });

  it('with no quiet one left a loud one goes, from the tail; at least one stays', () => {
    expect(keys(playedTargetRailKeep([loud('a'), loud('b'), loud('c')], 1))).to.deep.equal(['a']);
    expect(keys(playedTargetRailKeep([quiet('a'), quiet('b')], 0))).to.deep.equal(['a']);
  });

  it('a static count is quiet even with numbers; a line that holds them all keeps them all', () => {
    const counted: PlayedTargetQuickImpact = {...loud('count'), static: true};
    expect(keys(playedTargetRailKeep([counted, loud('change')], 1))).to.deep.equal(['change']);
    expect(keys(playedTargetRailKeep([quiet('a'), loud('b')], 3))).to.deep.equal(['a', 'b']);
  });
});
