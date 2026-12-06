import {expect} from 'chai';
import {colonyBackParksTheStack} from '@/client/console/colonyTrade/colonyResolution';
import {colonyTradeState, isColonyTradeInputLocked, resetColonyTrade} from '@/client/console/colonyTrade/consoleColonyTrade';
import {ColonyName} from '@/common/colonies/ColonyName';

/*
 * #296 — B ON THE COLONY FOCUS STAGE PAST THE COMMIT PARKS THE STACK (the autopilot's browser game 204022: a Triton trade
 * concluded on its stage; the server asked a distribution ahead of the trade's track reset; «Свернуть» set the QUESTION
 * aside and left the committed colonies frame on stage, whose stage absorbed every press while its trade was active —
 * seven B's taken for nothing, «Торговля · B Назад» on the bar, until a net concluded the trade).
 *
 * The stage absorbed by «the trade is active»; the trade's OWN lock says `awaiting` is free input. The verb — and the
 * bar's word, from the same function — now read the trade's lock: past the commit, over a live resolution that does not
 * own the moment, B is the stack's «Свернуть».
 */
describe('B on the colony focus stage past the commit parks the stack (#296)', () => {
  afterEach(() => resetColonyTrade());

  const facts = (over: Partial<Parameters<typeof colonyBackParksTheStack>[0]>) => ({
    back: true, resolutionLive: true, framePhase: 'committed' as const, tradeLocked: false, ...over,
  });

  it('the field\'s moment: B, the frame committed, the resolution live, the trade not owning the moment — the stack parks', () => {
    expect(colonyBackParksTheStack(facts({}))).to.equal(true);
  });

  it('a beat of the resolution owns the moment (a fleet, chips, a glide): B is absorbed — the `none` verb', () => {
    expect(colonyBackParksTheStack(facts({tradeLocked: true}))).to.equal(false);
  });

  it('before the commit the stage\'s own B folds one level; with no live resolution, nothing to park; not a B, not this verb', () => {
    expect(colonyBackParksTheStack(facts({framePhase: 'configure'})), 'configure').to.equal(false);
    expect(colonyBackParksTheStack(facts({framePhase: 'browse'})), 'browse').to.equal(false);
    expect(colonyBackParksTheStack(facts({resolutionLive: false})), 'someone else\'s inspect').to.equal(false);
    expect(colonyBackParksTheStack(facts({back: false})), 'A, an arrow').to.equal(false);
  });

  it('the trade\'s own lock is what owns the moment: `awaiting` is free input, the chips and the glide are not', () => {
    Object.assign(colonyTradeState, {active: true, colonyName: ColonyName.TRITON, phase: 'awaiting'});
    expect(isColonyTradeInputLocked(), 'awaiting — the reset, a reveal or a prompt may need the pad').to.equal(false);
    Object.assign(colonyTradeState, {phase: 'chips'});
    expect(isColonyTradeInputLocked(), 'the chips fly').to.equal(true);
    Object.assign(colonyTradeState, {phase: 'glide'});
    expect(isColonyTradeInputLocked(), 'the marker glides').to.equal(true);
  });
});
