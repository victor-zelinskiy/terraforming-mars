import {expect} from 'chai';
import {globSync, readFileSync} from 'node:fs';
import {
  claimWorkspaceOutcome, releaseWorkspaceOutcome, setWorkspaceOutcomePhase, workspaceOutcomeState, workspaceOutcomeStageName,
} from '@/client/console/consoleWorkspaceOutcome';

/**
 * THE STAGE'S NAME IS WITHDRAWN BY WHO WROTE IT. A workspace's crumb carries the name its embedded surface hands up. Two
 * surfaces trade places inside one claim, and the one that comes mounts BEFORE the one that goes is gone: a leaving
 * surface that blanked the name blanked its successor's. «КАРТЫ В РУКЕ › ПРОЕКТ МИРОВОГО ПРАВИТЕЛЬСТВА › ДОБОР КАРТ» stood
 * over «Какой тайл разместить следующим?» for as long as the player thought — the fallback, not the stage.
 */
describe('the stage name of an embedded surface', () => {
  beforeEach(() => {
    releaseWorkspaceOutcome('spec', {force: true});
    claimWorkspaceOutcome('hand', 'WG Project', ['pick']);
  });
  afterEach(() => {
    releaseWorkspaceOutcome('spec', {force: true});
  });

  it('a leaving surface keeps the name its successor has already written', () => {
    const pick = workspaceOutcomeStageName();
    const order = workspaceOutcomeStageName();
    pick.publish('Choose a prelude');
    order.publish('Placement order');
    pick.retract();
    expect(workspaceOutcomeState.phaseKey).to.eq('Placement order');
    order.retract();
    expect(workspaceOutcomeState.phaseKey).to.eq('');
  });

  it('…even when both call the stage by one word', () => {
    const first = workspaceOutcomeStageName();
    const second = workspaceOutcomeStageName();
    first.publish('Card draw');
    second.publish('Card draw');
    first.retract();
    expect(workspaceOutcomeState.phaseKey).to.eq('Card draw');
  });

  it('a name the workspace itself handed on is nobody\'s to withdraw', () => {
    const pick = workspaceOutcomeStageName();
    pick.publish('Discard');
    setWorkspaceOutcomePhase('Card draw');
    pick.retract();
    expect(workspaceOutcomeState.phaseKey).to.eq('Card draw');
  });

  it('an empty name is a withdrawal — of one\'s own only', () => {
    const order = workspaceOutcomeStageName();
    const band = workspaceOutcomeStageName();
    order.publish('Placement order');
    band.publish('');
    expect(workspaceOutcomeState.phaseKey).to.eq('Placement order');
    order.publish('');
    expect(workspaceOutcomeState.phaseKey).to.eq('');
  });

  it('no surface blanks the name directly', () => {
    const blind = globSync('src/client/**/*.{ts,vue}')
      .filter((f) => /setWorkspaceOutcomePhase\(\s*''\s*\)|setWorkspaceOutcomePhase\([^)]*:\s*''\s*\)/.test(readFileSync(f, 'utf8')))
      .map((f) => f.replaceAll('\\', '/'));
    expect(blind, 'use workspaceOutcomeStageName().retract()').to.deep.eq([]);
  });
});
