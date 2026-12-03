import {expect} from 'chai';
import {
  COMMAND_SPINE, commandKeys, HINT_ORDER, planCommandRun, rememberBar, defaultDropPriority, CommandFitEntry, commandKeeps, ConsoleCommand, spineOrder,
} from '@/client/console/consoleCommandModel';
import {multiPickConfirmCommand} from '@/client/components/console/consoleHandSelectModel';

function entry(width: number, keep = false, dropPriority = 2): CommandFitEntry {
  return {width, keep, dropPriority};
}

describe('consoleCommandModel', () => {
  it('keeps every command when the run fits the zones', () => {
    const plan = planCommandRun([entry(5), entry(6), entry(4, true)], 10, 10);
    expect(plan.kept).to.deep.eq([0, 1, 2]);
    expect(plan.dropped).to.be.empty;
  });

  it('drops the highest drop-priority command first, never a keep', () => {
    const run = [
      entry(6, true, 0), // A — keep
      entry(6, false, 1), // X verb
      entry(6, false, 3), // global hint — drops first
      entry(6, true, 0), // B — keep
    ];
    const plan = planCommandRun(run, 5, 14); // budget 19 < 24
    expect(plan.dropped).to.deep.eq([2]);
    expect(plan.kept).to.deep.eq([0, 1, 3]);
  });

  it('among equal priorities drops the widest (frees the most room)', () => {
    const run = [entry(4, false, 2), entry(9, false, 2), entry(5, true, 0)];
    const plan = planCommandRun(run, 4, 6); // budget 10 < 18
    expect(plan.dropped).to.deep.eq([1]);
  });

  it('a narrow bar keeps a multi pick\'s COMMIT — A, B and the RT whose priority is zero never drop (CI\'s bottle, Pluto\'s discard in «Действия карт»)', () => {
    const cmds: Array<ConsoleCommand> = [
      {control: 'confirm', label: 'Select / Deselect'},
      {control: 'stickR', label: 'Select all', priority: 1},
      {control: 'triggerR', ...multiPickConfirmCommand('Discard', {min: 1, max: 1}, 0)},
      {control: 'secondary', label: 'Inspect', priority: 3},
      {control: 'stickL', label: 'Source', priority: 1},
      {control: 'back', label: 'Minimize'},
    ];
    const entries = cmds.map((c) => ({width: 8, keep: commandKeeps(c), dropPriority: c.priority ?? defaultDropPriority(c.control)}));
    // Room for two commands and a half: every hint goes, the commit stays beside A and B.
    const kept = planCommandRun(entries, 10, 10).kept.map((i) => cmds[i].control);
    expect(kept).to.deep.eq(['confirm', 'triggerR', 'back']);
    expect(commandKeeps({control: 'triggerR', priority: 1}), 'a hint on RT still drops').to.eq(false);
  });

  it('renders all keeps even when they alone overflow (CSS is the last resort)', () => {
    const run = [entry(8, true, 0), entry(9, true, 0)];
    const plan = planCommandRun(run, 3, 4);
    expect(plan.kept).to.deep.eq([0, 1]);
    expect(plan.dropped).to.be.empty;
  });

  it('preserves original order in kept and computes a sane split', () => {
    const run = [entry(3), entry(3), entry(3, true), entry(3, true)];
    const plan = planCommandRun(run, 6, 6);
    expect(plan.kept).to.deep.eq([0, 1, 2, 3]);
    expect(plan.splitIndex).to.be.within(0, 4);
  });

  it('defaultDropPriority: primary verbs lowest, chords mid, global hints highest', () => {
    expect(defaultDropPriority('confirm')).to.eq(0);
    expect(defaultDropPriority('back')).to.eq(0);
    expect(defaultDropPriority('secondary')).to.eq(1);
    expect(defaultDropPriority('bumperL')).to.eq(2);
    expect(defaultDropPriority('triggerR')).to.eq(2);
    expect(defaultDropPriority('view')).to.eq(3);
    expect(defaultDropPriority('stickL')).to.eq(3);
    expect(defaultDropPriority('dpad')).to.eq(3);
  });
});

/*
 * THE SPINE STANDS (`spineOrder`, `labelReserve`, `commandKeys`) — the pure half of «the command bar holds its places».
 * The census of one ordinary evening (the Steam Machine, 2026-12-03): the glyph of A moved 16 times in 40 changes of
 * the bar — up to 1 671 px at 1080p — because A was the FIRST cell of a run packed from the right.
 */
describe('consoleCommandModel — the spine stands', () => {
  const run = (...controls: Array<string>) => controls.map((control, i) => ({control, label: `${control}-${i}`}));
  const order = (commands: ReadonlyArray<{control: string}>) => spineOrder(commands).map((c) => c.control).join(' · ');

  it('the face buttons stand at the edge in ONE order — Y · X · A · B — and every hint to their left', () => {
    expect(order(run('confirm', 'secondary', 'triggerR', 'back'))).to.equal('triggerR · secondary · confirm · back');
    expect(order(run('back', 'confirm'))).to.equal('confirm · back');
  });

  it('the others stand in the order of their CONTROLS — the pad as it lies in the hands — never of their arrival', () => {
    // The board gave «Y · X · RT · LT · L3 · R3 · View»; the start's wizard «LT · RT». One order for both.
    expect(order(run('inspect', 'secondary', 'triggerR', 'triggerL', 'stickL', 'stickR', 'view')))
      .to.equal('stickL · triggerL · view · triggerR · stickR · inspect · secondary');
    expect(order(run('triggerL', 'triggerR'))).to.equal(order(run('triggerR', 'triggerL')));
    expect(order(run('stickL', 'confirm', 'dpadH', 'triggerL', 'back'))).to.equal('dpadH · stickL · triggerL · confirm · back');
    // Every control the shell composes has a place — a control the order does not know stands first, as it was given.
    for (const control of ['stickL', 'stickR', 'triggerL', 'triggerR', 'bumperL', 'bumperR', 'view', 'dpad', 'dpadH', 'dpadU']) {
      expect(HINT_ORDER, control).to.include(control);
    }
    expect(order(run('triggerR', 'someNewControl', 'confirm'))).to.equal('someNewControl · triggerR · confirm');
    // Two commands of one control keep the order they were given in.
    const twice = spineOrder([{control: 'confirm', label: 'one'}, {control: 'triggerR', label: 'hint'}, {control: 'confirm', label: 'two'}]);
    expect(twice.map((c) => c.label)).to.deep.equal(['hint', 'one', 'two']);
  });

  it('a surface\'s own commit on another glyph (priority 0 — never dropped) stands NEXT to the face buttons: the last of the others to cross the bay', () => {
    // «LB Раздать» of a distribution is a verb by its role. As a plain hint it would stand at its hand's place — the
    // HEAD of this run…
    const commit = {control: 'bumperL', label: 'Give', priority: 0};
    const composed = [{control: 'confirm', label: 'Select'}, commit, {control: 'triggerR', label: 'Next'}, {control: 'stickR', label: 'Scroll'}, {control: 'back', label: 'Back'}];
    expect(spineOrder(composed).map((c) => c.label)).to.deep.equal(['Next', 'Scroll', 'Give', 'Select', 'Back']);
    // …and when the right zone holds only three cells, the commit is one of them: the two hints flow left.
    const ordered = spineOrder(composed);
    const plan = planCommandRun(ordered.map((c) => ({width: 6, keep: commandKeeps(c), dropPriority: defaultDropPriority(c.control)})), 30, 18);
    expect(plan.kept.slice(plan.splitIndex).map((i) => ordered[i].label), 'the right zone').to.deep.equal(['Give', 'Select', 'Back']);
    // (…the control of the row: the same command WITHOUT its priority is a hint among hints, at its control's place.)
    expect(spineOrder(composed.map((c) => ({control: c.control, label: c.label}))).map((c) => c.label)).to.deep.equal(['Give', 'Next', 'Scroll', 'Select', 'Back']);
  });

  it('CONTROL — the run as it was composed puts A at the far end of everything that comes and goes', () => {
    // (What the bar drew: the same four commands, A first — one hint leaving moved A by that hint's width.)
    const asComposed = run('confirm', 'secondary', 'triggerR', 'back').map((c) => c.control);
    expect(asComposed.indexOf('confirm'), 'A is the first cell of the run').to.equal(0);
    expect(spineOrder(run('confirm', 'secondary', 'triggerR', 'back')).map((c) => c.control).indexOf('confirm'), 'A stands beside B').to.equal(2);
  });

  it('what overflows the right zone is the HEAD of the ordered run — hints, never a verb', () => {
    // Four hints of 6 and the three verbs: the right zone holds the verbs and one hint; the rest flows left.
    const ordered = spineOrder(run('confirm', 'secondary', 'triggerR', 'triggerL', 'stickL', 'view', 'back'));
    const plan = planCommandRun(ordered.map((c) => ({width: 6, keep: commandKeeps(c), dropPriority: defaultDropPriority(c.control)})), 30, 24);
    expect(plan.dropped).to.deep.equal([]);
    const left = plan.kept.slice(0, plan.splitIndex).map((i) => ordered[i].control);
    const right = plan.kept.slice(plan.splitIndex).map((i) => ordered[i].control);
    expect(right.slice(-3), 'the verbs stand in the right zone, at its edge').to.deep.equal(['secondary', 'confirm', 'back']);
    expect(left.every((control) => !COMMAND_SPINE.includes(control)), `only hints flow left: ${left.join(' ')}`).to.equal(true);
  });

  /*
   * EVERY CONTROL KEEPS ITS SLOT WHILE ITS SCREEN LASTS (`rememberBar`) — step (a) held A's widest word alone, and the
   * census of one evening then still moved A seven times inside its screens: by B's words, by X, by a hint.
   */
  describe('the bar\'s memory of one screen', () => {
    type Cmd = {control: string, label: string, priority?: number};
    const cell = (control: string, label: string, labelPx?: number) => ({key: control, command: {control, label} as Cmd, labelPx});
    const said = (memory: ReturnType<typeof rememberBar<Cmd>>) => memory.slots.map((slot) => `${slot.key}:${slot.labelPx}`).join(' ');

    it('a screen\'s first run is remembered slot by slot, in the one order, each with its word\'s width', () => {
      const memory = rememberBar<Cmd>(undefined, 'Hand', [cell('triggerR', 'Next', 80), cell('secondary', 'Inspect', 150), cell('confirm', 'Take', 96), cell('back', 'Back', 125)]);
      expect(memory.context).to.equal('Hand');
      expect(said(memory)).to.equal('triggerR:80 secondary:150 confirm:96 back:125');
    });

    it('a longer word widens its slot — once; a shorter one changes nothing; nothing learned is the SAME memory', () => {
      const first = [cell('confirm', 'Take', 96), cell('back', 'Back', 125)];
      let memory = rememberBar<Cmd>(undefined, 'Hand', first);
      memory = rememberBar(memory, 'Hand', [cell('confirm', 'Start the game', 200), first[1]]);
      expect(said(memory)).to.equal('confirm:200 back:125');
      const shorter = rememberBar(memory, 'Hand', [{...cell('confirm', 'Take', 96), command: memory.slots[0].last}, first[1]]);
      expect(shorter, 'a shorter word of the same command: the very same memory').to.equal(memory);
      // (A NEW command object in a slot is remembered — the slot keeps the SHAPE it was last offered with — and the
      // width stays the widest.)
      const reworded = rememberBar(memory, 'Hand', [cell('confirm', 'Take', 96), first[1]]);
      expect(reworded).to.not.equal(memory);
      expect(said(reworded)).to.equal('confirm:200 back:125');
      expect(reworded.slots[0].last.label).to.equal('Take');
    });

    it('a control that is not offered now KEEPS its slot — and one learned later takes its own place among them', () => {
      let memory = rememberBar<Cmd>(undefined, 'Start', [cell('triggerR', 'Next step', 151), cell('secondary', 'Inspect', 149), cell('confirm', 'Select', 126), cell('back', 'Collapse', 132)]);
      // The hint and X leave: their slots stand.
      memory = rememberBar(memory, 'Start', [cell('confirm', 'Select', 126), cell('back', 'Collapse', 132)]);
      expect(said(memory)).to.equal('triggerR:151 secondary:149 confirm:126 back:132');
      // «LT Пред. шаг» is learned on the next step: it stands LEFT of RT — its place, not the end of the list.
      memory = rememberBar(memory, 'Start', [cell('triggerL', 'Previous step', 150), cell('confirm', 'Select', 126), cell('back', 'Collapse', 132)]);
      expect(said(memory)).to.equal('triggerL:150 triggerR:151 secondary:149 confirm:126 back:132');
    });

    it('another screen starts from its own run — the slots are given back', () => {
      const memory = rememberBar<Cmd>(undefined, 'Start', [cell('triggerR', 'Next step', 151), cell('confirm', 'Select', 126)]);
      const board = rememberBar(memory, 'Board', [cell('confirm', 'Place', 110)]);
      expect(board.context).to.equal('Board');
      expect(said(board)).to.equal('confirm:110');
    });

    it('a label that could not be measured reserves nothing (and never un-learns a measured one)', () => {
      let memory = rememberBar<Cmd>(undefined, 'Hand', [cell('confirm', 'Take')]);
      expect(said(memory)).to.equal('confirm:0');
      memory = rememberBar(memory, 'Hand', [cell('confirm', 'Take', 96)]);
      memory = rememberBar(memory, 'Hand', [cell('confirm', 'Take', NaN)]);
      expect(said(memory)).to.equal('confirm:96');
    });
  });

  it('a cell\'s identity is its control — the same wherever the run puts it; twins are told apart by their turn', () => {
    expect(commandKeys([{control: 'triggerR'}, {control: 'secondary'}, {control: 'confirm'}, {control: 'back'}]))
      .to.deep.equal(['triggerR', 'secondary', 'confirm', 'back']);
    expect(commandKeys([{control: 'secondary'}, {control: 'confirm'}, {control: 'back'}]), 'no hint: the verbs keep their keys')
      .to.deep.equal(['secondary', 'confirm', 'back']);
    expect(commandKeys([{control: 'bumperL', control2: 'bumperR'}, {control: 'bumperL'}, {control: 'bumperL'}]))
      .to.deep.equal(['bumperL+bumperR', 'bumperL', 'bumperL#1']);
  });
});
