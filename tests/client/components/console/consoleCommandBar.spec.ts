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
  // …and the page keeps its own width (a row that plans a run says how wide its page is — `pageWide`).
  const ownWidth = window.innerWidth;
  afterEach(() => {
    holdConfirmState.key = '';
    holdConfirmState.progress = 0;
    holdConfirmState.tapped = 0;
    if (window.innerWidth !== ownWidth) {
      (window as unknown as {innerWidth: number}).innerWidth = ownWidth;
      window.dispatchEvent(new window.Event('resize'));
    }
  });
  /** The page is `px` wide from here to the end of the test — the room a bar plans its run in. */
  async function pageWide(px: number): Promise<void> {
    (window as unknown as {innerWidth: number}).innerWidth = px;
    window.dispatchEvent(new window.Event('resize'));
    await nextTick();
  }

  it('the classic bar: the context, then a command per entry, THE SPINE AT THE EDGE (hints · Y · X · B · A) — glyph(s), label, badge and registers; no bay, nothing on the left', async () => {
    // (A couch's width: the run fits, and every entry is drawn.)
    await pageWide(1920);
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

  it('a TAP on a hold verb is answered once — the ring pulses, re-mounted for every tap (#360)', async () => {
    const w = bar([{control: 'confirm', label: 'Play with no effect', hold: true}, {control: 'back', label: 'Back'}]);
    const ring = w.find('.con-cmdbar__cmd[data-cmd="confirm"] .con-cmdbar__hold');
    const tapsAt = holdConfirmState.tapped;
    expect(ring.find('.con-cmdbar__hold-tap').exists(), 'no tap yet, no pulse').to.eq(false);
    holdConfirmState.tapped = tapsAt + 1;
    await nextTick();
    const first = ring.find('.con-cmdbar__hold-tap');
    expect(first.exists(), 'the tap pulses the ring').to.eq(true);
    expect(ring.attributes('data-hold-tap')).to.eq(String(tapsAt + 1));
    holdConfirmState.tapped = tapsAt + 2;
    await nextTick();
    expect(ring.find('.con-cmdbar__hold-tap').element, 'a second tap mounts a fresh pulse').to.not.eq(first.element);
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

    // The same run without the bay: ONE zone, the same law — whole hints drop, A and B never, at the edge.
    await w.setProps({bay: false});
    const classic = w.findAll('.con-cmdbar__cmd').map((c) => c.find('.con-cmdbar__label').text());
    expect(classic.length, 'the classic bar plans its run too').to.be.lessThan(all.length);
    expect(classic.length, '…and its one zone holds more than the right zone of the bay did').to.be.greaterThan(2);
    expect(classic.slice(-2)).to.deep.eq(['Back', 'Select']);
    expect(w.find('.con-cmdbar__bay').exists()).to.eq(false);
    expect(w.find('.con-cmdbar__cmds--left').exists(), 'one zone: nothing flows to the left').to.eq(false);
  });

  it('THE LETTERS ARE MEASURED AGAIN WHEN THE BAR CHANGES ITS SIZE — a window that became the whole 4K screen kept the plan of the small ones', async () => {
    // (jsdom has no ResizeObserver: the spec lends one — to the page, which is asked whether it has it, and to the scope, which makes it.)
    const scopes = [globalThis, window] as unknown as ReadonlyArray<{ResizeObserver?: unknown}>;
    const ownStyle = globalThis.getComputedStyle;
    const resized: Array<() => void> = [];
    let read = 0;
    const Lent = class {
      constructor(told: (entries: ReadonlyArray<unknown>) => void) {
        resized.push(() => told([]));
      }
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    };
    scopes.forEach((scope) => {
      scope.ResizeObserver = Lent;
    });
    globalThis.getComputedStyle = ((el: Element, pseudo?: string | null) => {
      read += el.classList.contains('con-cmdbar__label') ? 1 : 0;
      return ownStyle.call(window, el, pseudo);
    }) as typeof globalThis.getComputedStyle;
    try {
      const w = bar([{control: 'confirm', label: 'Confirm'}], {bay: true});
      await nextTick();
      const atFirst = read;
      expect(atFirst, 'read as the bar stands').to.be.greaterThan(0);
      expect(resized.length, 'the bar watches its own size').to.be.greaterThan(0);
      resized.forEach((tell) => tell());
      expect(read, 'and read again').to.be.greaterThan(atFirst);
      w.unmount();
    } finally {
      scopes.forEach((scope) => {
        delete scope.ResizeObserver;
      });
      globalThis.getComputedStyle = ownStyle;
    }
  });

  it('THE CLASSIC BAR NEVER CUTS A HINT — a word that is a sentence takes the room of the hints, and they leave whole; A and B stay, and A is the same element', async () => {
    // The campaign's waiting room (the couch, 4K at scale 2 — the page's own 1920 of layout): the navigation hint, three
    // face verbs and an A that said a whole sentence. The run was wider than the bar, and the first hint stood cut in
    // half under the context.
    await pageWide(1920);
    const short: Array<ConsoleCommand> = [
      {control: 'dpad', label: 'Navigate'},
      {control: 'inspect', label: 'Change the legacy'},
      {control: 'secondary', label: 'Inspect the mission'},
      {control: 'back', label: 'Main menu'},
      {control: 'confirm', label: 'Waiting for the launch', enabled: false},
    ];
    const w = bar(short, {context: 'Campaign'});
    await nextTick();
    const labels = () => w.findAll('.con-cmdbar__cmd').map((c) => c.find('.con-cmdbar__label').text());
    expect(labels(), 'a run that fits is drawn whole').to.deep.eq(['Navigate', 'Change the legacy', 'Inspect the mission', 'Main menu', 'Waiting for the launch']);
    const a = w.find('.con-cmdbar__cmd[data-cmd="confirm"]').element;

    const sentence = 'You are ready — the mission starts when the host launches it, so stay on this very screen until the launch comes and the mission opens from here by itself';
    await w.setProps({commands: [...short.slice(0, 4), {control: 'confirm', label: sentence, enabled: false}]});
    await nextTick();
    const kept = labels();
    expect(kept, 'the sentence takes the room of every command that may leave — they leave WHOLE; B and A never do').to.deep.eq(['Main menu', sentence]);
    const after = w.find('.con-cmdbar__cmd[data-cmd="confirm"]');
    expect(after.element, 'A is the same element — a hint that left redrew nothing of it').to.equal(a);
    expect(after.classes()).to.include('con-cmdbar__cmd--disabled');
    expect(after.attributes('data-cmd-label')).to.eq(sentence);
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
