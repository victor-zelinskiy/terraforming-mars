/*
 * ConsoleCommandBar — the ONE bottom bar of the console: the live meaning of every button. A `<script setup>`
 * component (step A of docs/claude/vapor/RECIPES.md): what it renders for its props — the context, a command per entry
 * with its glyph(s), its label (a `${0}` key interpolated with its params), its badge and its registers; the HOLD ring
 * over the shared hold gate; and the BAY form (the centre socket of the hand dock — the run split around it, whole
 * low-priority commands dropped, A and B never). It emits nothing and no parent stands a ref on it. The glyph badge is
 * stubbed by name (it is its own component's subject). The unit runner renders the English keys.
 */
import {expect} from 'chai';
import {defineComponent, h, nextTick, PropType} from 'vue';
import {mount} from '@vue/test-utils';
import {globalConfig} from '../getLocalVue';
import {GlyphControl} from '@/client/gamepad/glyphSets';
import {ConsoleCommand} from '@/client/console/consoleCommandModel';
import {holdConfirmState} from '@/client/console/consoleHoldConfirm';
import ConsoleCommandBar from '@/client/components/console/ConsoleCommandBar.vue';

const GlyphStub = defineComponent({
  name: 'GamepadGlyph',
  props: {control: {type: String as PropType<GlyphControl>, required: true}},
  render() {
    return h('i', {'class': 'glyph-stub', 'data-control': this.control});
  },
});

const global = {...globalConfig.global, stubs: {GamepadGlyph: GlyphStub}};

function bar(commands: ReadonlyArray<ConsoleCommand>, over: {context?: string, bay?: boolean} = {}) {
  return mount(ConsoleCommandBar, {global, props: {context: over.context ?? 'Board', commands, bay: over.bay ?? false}});
}

describe('ConsoleCommandBar — the one bottom bar', () => {
  // The hold gate is a MODULE (one ring for the whole console): every test leaves it at rest.
  afterEach(() => {
    holdConfirmState.key = '';
    holdConfirmState.progress = 0;
  });

  it('the classic bar: the context, then a command per entry, THE SPINE AT THE EDGE (hints · Y · X · B · A) — glyph(s), label, badge and registers; no bay, nothing on the left', () => {
    const w = bar([
      {control: 'confirm', label: 'Select'},
      {control: 'back', label: 'Back', enabled: false},
      {control: 'secondary', label: 'Claim', highlight: true, badge: 2},
      {control: 'inspect', label: 'End the game', tone: 'danger', badge: 3, badgeTone: 'neutral'},
      {control: 'bumperL', control2: 'bumperR', label: 'Bonus'},
      {control: 'stickR', label: 'Scroll', badge: 0},
    ], {context: 'Card actions'});
    // The template starts with its root: the wrapper IS the bar.
    expect(w.classes()).to.deep.eq(['con-cmdbar']);
    expect(w.attributes('aria-hidden')).to.eq('true');
    expect(w.find('.con-cmdbar__context').text()).to.eq('Card actions');
    expect(w.find('.con-cmdbar__bay').exists(), 'no bay socket').to.eq(false);
    expect(w.find('.con-cmdbar__cmds--left').exists(), 'nothing flows to the left zone').to.eq(false);
    expect(w.find('.con-cmdbar__cmds').classes(), 'the run is not the bay\'s right zone').to.deep.eq(['con-cmdbar__cmds']);

    const cmds = w.findAll('.con-cmdbar__cmds > .con-cmdbar__cmd');
    // The run was given as A · B · X · Y · LB+RB · R-stick; the bar draws the hints in their order, then Y · X · B · A —
    // A the last cell, at the very edge.
    expect(cmds.map((c) => c.find('.con-cmdbar__label').text())).to.deep.eq(['Bonus', 'Scroll', 'End the game', 'Claim', 'Back', 'Select']);
    expect(cmds.map((c) => c.findAll('.glyph-stub').map((g) => g.attributes('data-control'))))
      .to.deep.eq([['bumperL', 'bumperR'], ['stickR'], ['inspect'], ['secondary'], ['back'], ['confirm']]);
    expect(cmds.map((c) => c.classes().filter((k) => k !== 'con-cmdbar__cmd')))
      .to.deep.eq([[], [], ['con-cmdbar__cmd--danger'], ['con-cmdbar__cmd--hot'], ['con-cmdbar__cmd--disabled'], []]);
    // A badge only for a count above zero; its register is «go» unless the command says `neutral`.
    const badges = cmds.map((c) => c.find('.con-cmdbar__badge'));
    expect(badges.map((b) => b.exists())).to.deep.eq([false, false, true, true, false, false]);
    expect([badges[3].text(), badges[3].attributes('data-badge-tone'), badges[3].classes().includes('con-cmdbar__badge--neutral')]).to.deep.eq(['2', 'go', false]);
    expect([badges[2].text(), badges[2].attributes('data-badge-tone'), badges[2].classes().includes('con-cmdbar__badge--neutral')]).to.deep.eq(['3', 'neutral', true]);
    // No command is a hold: no ring anywhere.
    expect(w.find('.con-cmdbar__hold').exists()).to.eq(false);
  });

  it('a `${0}` label is interpolated with its params, a SPREAD pair frames its label with the two arrows, and the run follows its props', async () => {
    const w = bar([
      {control: 'secondary', label: 'Open: ${0}', labelParams: ['Colonies']},
      {control: 'bumperL', control2: 'bumperR', spread: true, label: 'Page'},
    ]);
    // (The pair is a hint, X is the spine's: the hint stands first.)
    const [page, open] = w.findAll('.con-cmdbar__cmd');
    expect(open.find('.con-cmdbar__label').text()).to.eq('Open: Colonies');
    // glyph · ◀ · label · ▶ · glyph — the two glyphs on the outer edges.
    expect(Array.from((page.element as Element).children).map((el) => el.className))
      .to.deep.eq(['glyph-stub', 'con-cmdbar__spread-arrow', 'con-cmdbar__label', 'con-cmdbar__spread-arrow', 'glyph-stub']);
    expect(page.findAll('.con-cmdbar__spread-arrow').map((a) => a.text())).to.deep.eq(['◀', '▶']);
    expect(page.findAll('.glyph-stub').map((g) => g.attributes('data-control'))).to.deep.eq(['bumperL', 'bumperR']);

    await w.setProps({context: 'Hand', commands: [{control: 'confirm', label: 'Play'}]});
    expect(w.find('.con-cmdbar__context').text()).to.eq('Hand');
    expect(w.findAll('.con-cmdbar__cmd').map((c) => c.find('.con-cmdbar__label').text())).to.deep.eq(['Play']);
  });

  /*
   * THE SPINE STANDS (`consoleCommandModel.spineOrder` / `commandKeys`) — a census of one ordinary evening on the Steam
   * Machine (2026-12-03): the glyph of A moved 16 times in 40 changes of the bar, up to 1 671 px, because A was the first
   * cell of a run packed from the right and the cells were keyed by their index.
   */
  it('a control that STAYS is the same element wherever the run puts it — hints come and go beside the verbs', async () => {
    const cell = (w: ReturnType<typeof bar>, control: string) => w.find(`.con-cmdbar__cmd[data-cmd="${control}"]`).element;
    const order = (w: ReturnType<typeof bar>) => w.findAll('.con-cmdbar__cmd').map((c) => c.attributes('data-cmd'));
    const w = bar([
      {control: 'confirm', label: 'Deselect'},
      {control: 'secondary', label: 'Inspect'},
      {control: 'triggerR', label: 'Next step'},
      {control: 'back', label: 'Collapse'},
    ], {context: 'Start'});
    expect(order(w), 'the hint stands left of the verbs; A is the last cell').to.deep.eq(['triggerR', 'secondary', 'back', 'confirm']);
    const [a, x, b] = [cell(w, 'confirm'), cell(w, 'secondary'), cell(w, 'back')];

    // The hint leaves and A's label changes: the three verbs are the very elements they were.
    await w.setProps({commands: [
      {control: 'confirm', label: 'Select'},
      {control: 'secondary', label: 'Inspect'},
      {control: 'back', label: 'Collapse'},
    ]});
    expect(order(w)).to.deep.eq(['secondary', 'back', 'confirm']);
    expect([cell(w, 'confirm'), cell(w, 'secondary'), cell(w, 'back')], 'A, X and B were not re-made').to.deep.eq([a, x, b]);
    expect(w.find('.con-cmdbar__cmd[data-cmd="confirm"] .con-cmdbar__label').text()).to.eq('Select');

    // Two hints join, one of them between the verbs in the run as given: they stand to the LEFT all the same.
    await w.setProps({commands: [
      {control: 'confirm', label: 'Select'},
      {control: 'triggerL', label: 'Previous step'},
      {control: 'secondary', label: 'Inspect'},
      {control: 'triggerR', label: 'Next step'},
      {control: 'back', label: 'Collapse'},
    ]});
    expect(order(w)).to.deep.eq(['triggerL', 'triggerR', 'secondary', 'back', 'confirm']);
    expect([cell(w, 'confirm'), cell(w, 'secondary'), cell(w, 'back')], 'still the same three elements').to.deep.eq([a, x, b]);
  });

  it('a HOLD command wears the shared ring round its glyph, and the ring follows the hold gate', async () => {
    const w = bar([
      {control: 'confirm', label: 'Hold to finish', hold: true},
      {control: 'back', label: 'Back'},
    ]);
    // By NAME, never by place: the order of the cells is the spine's (B stands before A).
    const [hold, back] = [w.find('.con-cmdbar__cmd[data-cmd="confirm"]'), w.find('.con-cmdbar__cmd[data-cmd="back"]')];
    expect(back.find('.con-cmdbar__hold').exists(), 'a tap has no ring').to.eq(false);
    const ring = hold.find('.con-cmdbar__hold');
    expect(ring.find('.glyph-stub').attributes('data-control'), 'the ring wraps the glyph').to.eq('confirm');
    expect(hold.findAll('.glyph-stub').length, 'the glyph is drawn once').to.eq(1);
    expect((ring.element as HTMLElement).style.getPropertyValue('--con-hold-progress')).to.eq('0');
    expect(ring.classes()).to.not.include('con-cmdbar__hold--live');

    holdConfirmState.key = 'spec-hold';
    holdConfirmState.progress = 0.4;
    await nextTick();
    expect((ring.element as HTMLElement).style.getPropertyValue('--con-hold-progress')).to.eq('0.4');
    expect(ring.classes()).to.include('con-cmdbar__hold--live');

    // Nothing held: the ring is at rest whatever the last progress was.
    holdConfirmState.key = '';
    await nextTick();
    expect((ring.element as HTMLElement).style.getPropertyValue('--con-hold-progress')).to.eq('0');
    expect(ring.classes()).to.not.include('con-cmdbar__hold--live');
  });

  it('the BAY bar reserves the dock\'s socket and splits the run around it — whole commands drop, A and B never, and they stand at the edge', async () => {
    const run: Array<ConsoleCommand> = [
      {control: 'confirm', label: 'Select'},
      {control: 'back', label: 'Back'},
    ];
    for (let i = 0; i < 18; i++) {
      run.push({control: 'stickR', label: `A long hint number ${i} nobody could fit`});
    }
    const w = bar(run, {bay: true});
    // The fonts are read off the painted bar once it is mounted; the plan is re-made with them.
    await nextTick();
    expect(w.classes()).to.deep.eq(['con-cmdbar', 'con-cmdbar--bay']);
    expect(w.find('.con-cmdbar__bay').exists(), 'the reserved centre track').to.eq(true);
    // zone-left (the context + what flowed left) · the bay · the right zone.
    expect(Array.from((w.element as Element).children).map((el) => el.className.split(' ')[0]))
      .to.deep.eq(['con-cmdbar__zone-left', 'con-cmdbar__bay', 'con-cmdbar__cmds']);
    expect(w.find('.con-cmdbar > .con-cmdbar__cmds').classes()).to.include('con-cmdbar__cmds--right');

    const shown = w.findAll('.con-cmdbar__cmd').map((c) => c.find('.con-cmdbar__label').text());
    const all = run.map((c) => c.label);
    expect(shown.length, 'the run did not fit: whole commands dropped').to.be.lessThan(all.length);
    expect(shown.slice(-2), 'A and B are never dropped — and they are the LAST two, A at the very edge of the right zone').to.deep.eq(['Back', 'Select']);
    // What is left: the hints in the run's own order (left zone first, then the right one), then the spine.
    const hints = all.slice(2);
    expect(shown).to.deep.eq([...hints.filter((label) => shown.includes(label)), 'Back', 'Select']);

    // The same run without the bay: every command renders (the classic bars are hint-light).
    await w.setProps({bay: false});
    expect(w.findAll('.con-cmdbar__cmd').length).to.eq(all.length);
    expect(w.find('.con-cmdbar__bay').exists()).to.eq(false);
  });

  it('a verb\'s PROMISE is painted beside it — `data-promise` / `data-promise-verb`, what the supervisor holds to the server\'s question; a verb with none carries nothing', async () => {
    const w = bar([
      {control: 'confirm', label: 'Place a greenery', promise: {verb: 'Place a greenery', needs: 'space'}},
      {control: 'back', label: 'Minimize'},
    ]);
    const a = w.find('.con-cmdbar__cmd[data-cmd="confirm"]');
    expect([a.attributes('data-promise'), a.attributes('data-promise-verb')]).to.deep.eq(['space', 'Place a greenery']);
    const b = w.find('.con-cmdbar__cmd[data-cmd="back"]');
    expect([b.attributes('data-promise'), b.attributes('data-promise-verb')], 'no promise, no attribute').to.deep.eq([undefined, undefined]);
    // The promise follows the props: the exchange (an option), then a neutral «Open» that promises nothing.
    await w.setProps({commands: [{control: 'confirm', label: 'Exchange plants for data', promise: {verb: 'Exchange plants for data', needs: 'option'}}]});
    expect(w.find('.con-cmdbar__cmd[data-cmd="confirm"]').attributes('data-promise')).to.eq('option');
    await w.setProps({commands: [{control: 'confirm', label: 'Open'}]});
    expect(w.find('.con-cmdbar__cmd[data-cmd="confirm"]').attributes('data-promise'), 'a neutral verb: the attribute is gone').to.eq(undefined);
  });
});
