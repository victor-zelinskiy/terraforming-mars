import {expect} from 'chai';
import {buildRewardView, buildTraversalRewardViews, HydroPlayerSnapshot, snapshotAfterPrice} from '../../../../src/client/components/hydronetwork/hydroReward';
import {HYDRO_STAGES} from '../../../../src/client/components/hydronetwork/hydroStages';

function snapshot(overrides: Partial<HydroPlayerSnapshot> = {}): HydroPlayerSnapshot {
  return {
    steel: 6, plants: 4, titanium: 1, energy: 2, heat: 1, megacredits: 10,
    prod: {megacredits: 5, steel: 1, titanium: 0, plants: 1, energy: 2, heat: 1},
    plantTags: 3, jovianTags: 1,
    ...overrides,
  };
}
const stage = (pos: number) => HYDRO_STAGES[pos];

describe('buildRewardView', () => {
  it('pos 3: +2 M€ production as current → new', () => {
    const v = buildRewardView({stage: stage(3), snapshot: snapshot(), rewardChoice: undefined});
    expect(v.lines.length).eq(1);
    expect(v.lines[0]).deep.include({production: true, labelKey: 'M€ production', before: 5, after: 7, delta: 2});
  });

  it('pos 4: +1 titanium production', () => {
    const v = buildRewardView({stage: stage(4), snapshot: snapshot(), rewardChoice: undefined});
    expect(v.lines[0]).deep.include({production: true, before: 0, after: 1, delta: 1});
  });

  it('pos 6: plants = current + plant-tag count (the computed amount)', () => {
    const v = buildRewardView({stage: stage(6), snapshot: snapshot({plants: 4, plantTags: 3}), rewardChoice: undefined});
    expect(v.lines[0]).deep.include({labelKey: 'Plants', before: 4, after: 7, delta: 3, noteKey: 'Plant tags', noteValue: 3});
  });

  it('pos 8: +1 Jovian tag', () => {
    const v = buildRewardView({stage: stage(8), snapshot: snapshot({jovianTags: 1}), rewardChoice: undefined});
    expect(v.lines[0]).deep.include({special: 'jovian-tag', labelKey: 'Jovian tags', before: 1, after: 2, delta: 1});
  });

  it('pos 1: a choice must be made before a delta shows', () => {
    expect(buildRewardView({stage: stage(1), snapshot: snapshot(), rewardChoice: undefined}).needsChoiceFirst).eq(true);
    const steel = buildRewardView({stage: stage(1), snapshot: snapshot({steel: 6}), rewardChoice: 0});
    expect(steel.lines[0]).deep.include({labelKey: 'Steel', before: 6, after: 8, delta: 2});
    const plants = buildRewardView({stage: stage(1), snapshot: snapshot({plants: 4}), rewardChoice: 1});
    expect(plants.lines[0]).deep.include({labelKey: 'Plants', before: 4, after: 6, delta: 2});
  });

  it('THE PRICE LEAVES FIRST: steel paid for the move is gone before stage 1 pays steel', () => {
    // (Delta Works: 1 steel for 1 energy. «500 → 502» stood beside a rail that read 501.)
    const paid = snapshotAfterPrice(snapshot({steel: 500}), {steel: 1});
    const steel = buildRewardView({stage: stage(1), snapshot: paid, rewardChoice: 0});
    expect(steel.lines[0]).deep.include({before: 499, after: 501, delta: 2, chained: true});
    const plants = buildRewardView({stage: stage(1), snapshot: paid, rewardChoice: 1});
    expect(plants.lines[0].chained, 'a pool the price did not touch').eq(undefined);
    const free = snapshot();
    expect(snapshotAfterPrice(free, {steel: 0}), 'no steel in the price — the same base').eq(free);
  });

  it('a traversal\'s later stage over the same pool is chained, its first is not', () => {
    const v = buildTraversalRewardViews({steps: [{position: 1, choice: 1}, {position: 6}], snapshot: snapshot({plants: 4, plantTags: 3})});
    expect(v.combined.lines.map((l) => [l.before, l.after, l.chained])).deep.eq([[4, 6, undefined], [6, 9, true]]);
  });

  it('pos 2: energy vs heat production by chosen option', () => {
    expect(buildRewardView({stage: stage(2), snapshot: snapshot(), rewardChoice: 0}).lines[0]).deep.include({production: true, before: 2, after: 3});
    expect(buildRewardView({stage: stage(2), snapshot: snapshot(), rewardChoice: 1}).lines[0]).deep.include({production: true, before: 1, after: 2});
  });

  it('pos 9: animals delta only once a target card is picked', () => {
    const before = buildRewardView({stage: stage(9), snapshot: snapshot(), rewardChoice: undefined});
    expect(before.lines.length).eq(0);
    expect(before.rawChips.length).eq(1);
    const after = buildRewardView({stage: stage(9), snapshot: snapshot(), rewardChoice: undefined, animalTargetCurrent: 1, animalTargetCardName: 'Birds'});
    expect(after.lines[0]).deep.include({special: 'animals', labelKey: 'Animals on card', before: 1, after: 3, delta: 2, cardName: 'Birds'});
  });

  it('pos 5 / 7: a flow-resolved reward shows a chip + follow-up hint, no delta', () => {
    const draw = buildRewardView({stage: stage(5), snapshot: snapshot(), rewardChoice: undefined});
    expect(draw.lines.length).eq(0);
    expect(draw.followUpKey).is.not.undefined;
    const reuse = buildRewardView({stage: stage(7), snapshot: snapshot(), rewardChoice: undefined});
    expect(reuse.followUpKey).is.not.undefined;
  });

  it('pos 10 / 11: VP finish', () => {
    expect(buildRewardView({stage: stage(10), snapshot: snapshot(), rewardChoice: undefined}).vp).eq(2);
    expect(buildRewardView({stage: stage(11), snapshot: snapshot(), rewardChoice: undefined}).vp).eq(5);
  });

  describe('buildTraversalRewardViews (Delta Surge — the snapshot THREADS)', () => {
    it('chains before → after through the stages in path order', () => {
      const s = snapshot();
      s.plants = 1;
      s.plantTags = 2;
      // Stage 1 chose plants (+2), stage 6 pays per plant tag (+2): the
      // second line must read the FIRST gain in its before.
      const t = buildTraversalRewardViews({
        steps: [{position: 1, choice: 1}, {position: 6}],
        snapshot: s,
      });
      expect(t.perStage[1]?.lines[0]).deep.include({before: 1, after: 3, delta: 2});
      expect(t.perStage[6]?.lines[0]).deep.include({before: 3, after: 5, delta: 2});
      expect(t.combined.lines.map((l) => l.delta)).deep.eq([2, 2]);
      // The stage-6 options preview reads the THREADED base.
      expect(t.startSnapshots[6]?.plants).eq(3);
    });

    it('carries the destination VP and flags an unmade choice', () => {
      const t = buildTraversalRewardViews({
        steps: [{position: 2}, {position: 3}, {position: 10}],
        snapshot: snapshot(),
      });
      expect(t.combined.vp).eq(2);
      expect(t.combined.needsChoiceFirst, 'stage 2 choice unmade').eq(true);
      expect(t.perStage[3]?.lines[0]).deep.include({delta: 2, production: true});
    });

    it('threads production too (stage 2 energy choice before nothing that reads it — the copy stays honest)', () => {
      const s = snapshot();
      s.prod.energy = 1;
      const t = buildTraversalRewardViews({steps: [{position: 2, choice: 0}], snapshot: s});
      expect(t.perStage[2]?.lines[0]).deep.include({before: 1, after: 2, delta: 1, production: true});
    });
  });
});
