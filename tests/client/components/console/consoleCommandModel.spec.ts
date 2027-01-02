import {expect} from 'chai';
import {
  COMMAND_SPINE, commandKeys, labelReserve, planCommandRun, planCommandRunWithReserve, defaultDropPriority, CommandFitEntry, commandKeeps, ConsoleCommand, spineOrder,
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

  it('COMMANDS ARE INDIVISIBLE: a run that fits the two zones together, with no split that fits EACH, lets a HINT go — never a zone shrinking its labels, never a verb', () => {
    // 20 in a 7 + 13 bar: the sum keeps all four — and one zone overflowed by 2, every label of it under an ellipsis (the
    // couch's 4K draw stage: «Навигац… · Источн… · Сброшенные карт…» — the d-pad, L3, R3).
    const hints = [entry(5, false, 3), entry(5, false, 3), entry(5, true, 0), entry(5, true, 0)];
    const plan = planCommandRun(hints, 7, 13);
    expect(plan.dropped, 'one hint leaves whole').to.have.length(1);
    expect(plan.kept.slice(plan.splitIndex).length * 5, 'the right zone holds what stands in it').to.be.at.most(13);
    expect(plan.kept.slice(0, plan.splitIndex).length * 5, 'and the left too').to.be.at.most(7);
    // …but a VERB of the surface (X, a bumper, a trigger) never leaves for the split alone: cut at worst, never gone — a
    // commit missing from the bar is a screen the player cannot finish.
    const verbs = [entry(5, false, 1), entry(5, false, 2), entry(5, true, 0), entry(5, true, 0)];
    expect(planCommandRun(verbs, 7, 13).dropped, 'the verbs stay').to.deep.eq([]);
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
    expect(defaultDropPriority('dpad'), 'the cursor on the screen says the d-pad').to.eq(4);
    expect(defaultDropPriority('dpadH')).to.eq(4);
  });

  it('THE D-PAD GOES FIRST: the couch\'s draw stage keeps «L3 Источник · R3 Сброшенные карты» — the widest hint is not the one to lose', () => {
    // ◄► Навигация · L3 Источник (priority 1) · R3 Сброшенные карты · X · B · A — the pair of zones holds the run, no split
    // holds each zone.
    const of = (width: number, control: string, priority?: number): CommandFitEntry =>
      ({width, keep: commandKeeps({control, priority}), dropPriority: priority ?? defaultDropPriority(control)});
    const run = [of(8, 'dpadH'), of(7, 'stickL', 1), of(11, 'stickR'), of(8, 'secondary'), of(8, 'back'), of(6, 'confirm')];
    const plan = planCommandRun(run, 25, 30);
    expect(plan.dropped, 'the navigation hint leaves').to.deep.eq([0]);
    // CONTROL — the tie broken by the width alone let the discard pile's door go.
    const tied = run.map((e, i) => (i === 0 ? {...e, dropPriority: 3} : e));
    expect(planCommandRun(tied, 25, 30).dropped).to.deep.eq([2]);
  });

  it('TWO HALVES OF ONE GESTURE stand on one side of the dock: the split never falls between «LB −1» and «RB +1»', () => {
    const pair = (pairedWithNext: boolean): Array<CommandFitEntry> => [entry(6), {...entry(4), pairedWithNext}, entry(4), entry(8), entry(6, true)];
    // The widths alone put the dock between the two (6 + 4 | 4 + 8 + 6)…
    expect(planCommandRun(pair(false), 12, 18).splitIndex, 'the premise').to.eq(2);
    // …the pair goes whole: to the right where it fits,
    expect(planCommandRun(pair(true), 12, 22).splitIndex).to.eq(1);
    // …to the left where only that side has the room,
    expect(planCommandRun(pair(true), 14, 18).splitIndex).to.eq(3);
    // …and stays as cut where neither has.
    expect(planCommandRun(pair(true), 12, 18).splitIndex).to.eq(2);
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

  it('the face buttons stand at the edge in ONE order — Y · X · B · A, A the last cell — and every hint to their left', () => {
    expect(order(run('confirm', 'secondary', 'triggerR', 'back'))).to.equal('triggerR · secondary · back · confirm');
    expect(order(run('inspect', 'secondary', 'triggerR', 'triggerL', 'stickL', 'stickR', 'view')))
      .to.equal('triggerR · triggerL · stickL · stickR · view · inspect · secondary');
    expect(order(run('confirm', 'back'))).to.equal('back · confirm');
    expect(COMMAND_SPINE[COMMAND_SPINE.length - 1], 'A is the cell at the very edge').to.equal('confirm');
  });

  /*
   * A's PLACE DEPENDS ON NOTHING. With B at the edge («… A · B», the first build of the law) A stood beside whatever B
   * was — and where a screen offers no B at all (the sitting's results card) and its next step does, A moved by B's
   * cell between the two: the Parliament's own contract «A stands in the SAME place» went red on three presets.
   */
  it('A is the last cell whether or not B stands — a B that comes or goes changes nothing to the right of itself', () => {
    const last = (commands: ReadonlyArray<{control: string}>) => spineOrder(commands).map((c) => c.control).slice(-1)[0];
    expect(last(run('confirm', 'secondary'))).to.equal('confirm');
    expect(last(run('confirm', 'secondary', 'back'))).to.equal('confirm');
    expect(last(run('back', 'triggerR', 'confirm', 'inspect'))).to.equal('confirm');
    // (…the control: under the order as it first stood the last cell was B when B stood, and A when it did not.)
    const old = ['inspect', 'secondary', 'confirm', 'back'];
    const lastOld = (controls: Array<string>) => [...controls].sort((a, b) => old.indexOf(a) - old.indexOf(b)).slice(-1)[0];
    expect([lastOld(['confirm', 'secondary']), lastOld(['confirm', 'secondary', 'back'])]).to.deep.equal(['confirm', 'back']);
  });

  it('the hints keep the order the surface gave them; two commands of one control keep theirs', () => {
    expect(order(run('stickL', 'confirm', 'dpadH', 'triggerL', 'back'))).to.equal('stickL · dpadH · triggerL · back · confirm');
    const twice = spineOrder([{control: 'confirm', label: 'one'}, {control: 'triggerR', label: 'hint'}, {control: 'confirm', label: 'two'}]);
    expect(twice.map((c) => c.label)).to.deep.equal(['hint', 'one', 'two']);
  });

  it('a surface\'s own commit on another glyph (priority 0 — never dropped) stands NEXT to the face buttons: the last of the others to cross the bay', () => {
    // «RT Сбросить» of a multi-pick is a verb by its role. As a plain hint it would stand at the HEAD of the run…
    const commit = {control: 'triggerR', label: 'Discard', priority: 0};
    const composed = [{control: 'confirm', label: 'Select'}, commit, {control: 'stickL', label: 'Scroll'}, {control: 'triggerL', label: 'Filter'}, {control: 'back', label: 'Back'}];
    expect(spineOrder(composed).map((c) => c.label)).to.deep.equal(['Scroll', 'Filter', 'Discard', 'Back', 'Select']);
    // …and when the right zone holds only three cells, the commit is one of them: the two hints flow left.
    const ordered = spineOrder(composed);
    const plan = planCommandRun(ordered.map((c) => ({width: 6, keep: commandKeeps(c), dropPriority: defaultDropPriority(c.control)})), 30, 18);
    expect(plan.kept.slice(plan.splitIndex).map((i) => ordered[i].label), 'the right zone').to.deep.equal(['Discard', 'Back', 'Select']);
    // (…the control of the row: the same command WITHOUT its priority is a hint among hints, in the order given.)
    expect(spineOrder(composed.map((c) => ({control: c.control, label: c.label}))).map((c) => c.label)).to.deep.equal(['Discard', 'Scroll', 'Filter', 'Back', 'Select']);
  });

  it('CONTROL — the run as it was composed puts A at the far end of everything that comes and goes', () => {
    // (What the bar drew: the same four commands, A first — one hint leaving moved A by that hint's width.)
    const asComposed = run('confirm', 'secondary', 'triggerR', 'back').map((c) => c.control);
    expect(asComposed.indexOf('confirm'), 'A is the first cell of the run').to.equal(0);
    expect(spineOrder(run('confirm', 'secondary', 'triggerR', 'back')).map((c) => c.control).indexOf('confirm'), 'A is the last cell: the edge').to.equal(3);
  });

  it('what overflows the right zone is the HEAD of the ordered run — hints, never a verb', () => {
    // Four hints of 6 and the three verbs: the right zone holds the verbs and one hint; the rest flows left.
    const ordered = spineOrder(run('confirm', 'secondary', 'triggerR', 'triggerL', 'stickL', 'view', 'back'));
    const plan = planCommandRun(ordered.map((c) => ({width: 6, keep: commandKeeps(c), dropPriority: defaultDropPriority(c.control)})), 30, 24);
    expect(plan.dropped).to.deep.equal([]);
    const left = plan.kept.slice(0, plan.splitIndex).map((i) => ordered[i].control);
    const right = plan.kept.slice(plan.splitIndex).map((i) => ordered[i].control);
    expect(right.slice(-3), 'the verbs stand in the right zone, at its edge').to.deep.equal(['secondary', 'back', 'confirm']);
    expect(left.every((control) => !COMMAND_SPINE.includes(control)), `only hints flow left: ${left.join(' ')}`).to.equal(true);
  });

  /*
   * A RESERVE IS ROOM THE BAR HAS — NEVER ROOM A COMMAND PAYS FOR. The full e2e of the spine found it in the start's
   * tender exchange (2026-12-03): with A reserving the wizard's widest word, the page's own commit — «RT Заменить
   * отмеченные» — was dropped from the bar.
   */
  it('a reserve that would cost a command its place is GIVEN UP — the run is drawn as wide as its words, whole', () => {
    // RT (a hint of 9) · X (6) · A (5 by its word, 11 by its reserve) · B (6), the two zones hold 28 between them.
    const entry = (width: number, control: string) => ({width, keep: commandKeeps({control}), dropPriority: defaultDropPriority(control)});
    const bare = [entry(9, 'triggerR'), entry(6, 'secondary'), entry(5, 'confirm'), entry(6, 'back')];
    const reserved = [entry(9, 'triggerR'), entry(6, 'secondary'), entry(11, 'confirm'), entry(6, 'back')];
    // CONTROL — the plan as it was made: counted by the reserve alone, the hint is dropped.
    expect(planCommandRun(reserved, 14, 14).dropped, 'by the reserve alone a command pays for it').to.deep.equal([0]);
    const plan = planCommandRunWithReserve(reserved, bare, 14, 14);
    expect([plan.dropped, plan.reserve], 'nothing dropped; the reserve is given up').to.deep.equal([[], false]);
    // A table that holds the reserve keeps it…
    expect(planCommandRunWithReserve(reserved, bare, 20, 14).reserve, 'room for the reserve').to.equal(true);
    // …and a run that does not fit even by its words keeps the reserve too: giving it up would save nobody.
    const tight = planCommandRunWithReserve(reserved, bare, 6, 7);
    expect(tight.dropped, 'both droppable commands go either way').to.deep.equal([0, 1]);
    expect(planCommandRun(bare, 6, 7).dropped).to.deep.equal(tight.dropped);
    expect(tight.reserve).to.equal(true);
    // (…while a table on which the reserve costs ONE of them gives it up for that one.)
    const one = planCommandRunWithReserve(reserved, bare, 6, 12);
    expect([one.dropped, one.reserve]).to.deep.equal([[0], false]);
  });

  it('a reserve never carries a face button over the dock — where the words alone keep the verbs together, it is given up', () => {
    const verb = (width: number): CommandFitEntry => ({...entry(width, true, 0), spine: true});
    const hint = entry(6, false, 3);
    // X · B · A: the three stand in the right zone by their words; with a sentence's room under A, X and B do not.
    const bare = [verb(6), verb(5), verb(8)];
    const reserved = [verb(6), verb(5), verb(30)];
    const plan = planCommandRunWithReserve(reserved, bare, 30, 36);
    expect([plan.splitIndex, plan.reserve, plan.dropped]).to.deep.equal([0, false, []]);
    // (A hint that goes left for the reserve is where the hints go anyway: the reserve stands.)
    const withHint = planCommandRunWithReserve([hint, verb(5), verb(14)], [hint, verb(5), verb(8)], 30, 20);
    expect([withHint.splitIndex, withHint.reserve]).to.deep.equal([1, true]);
    // …and verbs that do not stand together by their words either give nothing up.
    expect(planCommandRunWithReserve(reserved, [verb(6), verb(5), verb(30)], 30, 36).reserve).to.equal(true);
  });

  it('a sentence is no word to reserve: its own cell is as wide as it is, the ones after it are not', () => {
    const held = labelReserve(undefined, 'Start', 200, 600);
    expect(labelReserve(held, 'Start', 1184, 600), 'the reserve stays the widest WORD').to.equal(held);
    expect(labelReserve(undefined, 'Start', 1184, 600).px).to.equal(0);
    expect(labelReserve(held, 'Start', 560, 600).px).to.equal(560);
  });

  it('A\'s reserve only grows while its screen lasts, and is given back when the screen changes', () => {
    let held = labelReserve(undefined, 'Hand', 96);
    expect(held).to.deep.equal({context: 'Hand', px: 96});
    held = labelReserve(held, 'Hand', 200);
    expect(held.px, 'a longer word widens the cell — once').to.equal(200);
    const same = labelReserve(held, 'Hand', 126);
    expect(same, 'a shorter word changes nothing (the very same reserve)').to.equal(held);
    expect(labelReserve(held, 'Board', 126), 'another screen starts from its own word').to.deep.equal({context: 'Board', px: 126});
    expect(labelReserve(held, 'Hand', undefined), 'no A on the bar keeps what the screen has shown').to.equal(held);
    expect(labelReserve(undefined, 'Board', undefined).px).to.equal(0);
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
