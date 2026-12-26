import {expect} from 'chai';
import {mount} from '@vue/test-utils';
import ConsoleHydroPlanSteps from '@/client/components/console/hydroFlow/ConsoleHydroPlanSteps.vue';
import {Resource} from '@/common/Resource';
import {choiceValuesWide, HydroPlanDecision} from '@/client/console/hydroFlow/hydroPlanSteps';

/** THE DECISION STRIP — the one reward decision a movement owes now: a row of its options, each with what it gives «now → then». */
function decision(pos: number, chosen: number | undefined = undefined): HydroPlanDecision {
  return {
    id: 'reward:' + pos,
    stagePosition: pos,
    stageNameKey: 'Retention dams',
    options: [
      {chips: [], line: {resource: Resource.STEEL, labelKey: 'Steel', before: 2, after: 4, delta: 2}},
      {chips: [], line: {resource: Resource.PLANTS, labelKey: 'Plants', before: 0, after: 2, delta: 2}},
    ],
    chosen,
  };
}

function mountStrip(steps: ReadonlyArray<HydroPlanDecision>, extra: Record<string, unknown> = {}) {
  return mount(ConsoleHydroPlanSteps, {
    props: {steps, ...extra},
    global: {stubs: {HydroReward: true}},
  });
}

describe('the Hydronetwork decision strip', () => {
  it('a decision stands as one row of its options', () => {
    const w = mountStrip([decision(1)]);
    expect(w.findAll('.con-hydro__choice-row')).to.have.length(1);
    expect(w.findAll('.con-hydro__choice-card'), 'both options stand').to.have.length(2);
    w.unmount();
  });

  it('VALUES THAT RUN WIDE step their type down and give the delta pill up — six characters between the two numbers; a short pair keeps its pill', () => {
    // The law, by the digits: «98 → 100» is five, «100 → 102» is six.
    expect([choiceValuesWide(2, 4), choiceValuesWide(98, 100), choiceValuesWide(100, 102), choiceValuesWide(500, 502)]).to.deep.eq([false, false, true, true]);
    // A late stock (the screen census: «500 → 502 +2», the pill cut by the card's own edge on the couch's 4K).
    const late: HydroPlanDecision = {
      ...decision(1),
      options: [
        {chips: [], line: {resource: Resource.STEEL, labelKey: 'Steel', before: 500, after: 502, delta: 2}},
        {chips: [], line: {resource: Resource.PLANTS, labelKey: 'Plants', before: 8, after: 10, delta: 2}},
      ],
    };
    const w = mountStrip([late], {stage: 'options'});
    const rows = w.findAll('.con-hydro__choice-values');
    expect(rows.map((r) => r.classes().includes('con-hydro__choice-values--wide')), 'the wide pair alone wears the class').to.deep.eq([true, false]);
    // (The pill stays in the tree — the sheet hides it under the class; a narrow pair shows it as before.)
    expect(rows.map((r) => r.find('.con-hydro__plus').text())).to.deep.eq(['+2', '+2']);
    w.unmount();
  });

  it('A on an option emits the pick; focus/selection classes follow the props', async () => {
    const w = mountStrip([decision(1)], {focus: 1, stage: 'options'});
    const cards = w.findAll('.con-hydro__choice-card');
    expect(cards[1].classes()).to.contain('con-hydro__choice-card--focused');
    await cards[0].trigger('click');
    expect(w.emitted('pick')?.[0]).to.deep.eq([0]);
    w.unmount();
  });

  it('a held option reads selected; the other settles back past the confirm', () => {
    const w = mountStrip([decision(1, 0)], {stage: 'confirm'});
    const cards = w.findAll('.con-hydro__choice-card');
    expect(cards[0].classes()).to.contain('con-hydro__choice-card--selected');
    expect(cards[1].classes()).to.contain('con-hydro__choice-card--muted');
    w.unmount();
  });
});
