import {expect} from 'chai';
import {
  buildPlayCardBatch, playComposerFootHints, FootHint, PlayFootContext,
  computePrimaryAction, buildPaymentView, playChoiceMode, foldCopiedProductionEffects,
  playPrimaryVerb, initialVariantSelection, samePreviewShape, variantGroupNav, keepPlayAnswers, delegateGrantFollowUpRow,
  stepCandidatesAfterPayment,
  stepCandidatesAfterPicks,
} from '@/client/console/consolePlayCardComposer';
import {
  computeCommitGate, commitAllowed, commitAcceptsCursor, commitRedirectTarget,
} from '@/client/console/consoleCommitGate';
import {CardName} from '@/common/cards/CardName';
import {Payment} from '@/common/inputs/Payment';
import {PaymentLane, PaymentView, editableRows, quickAdjustRow} from '@/client/console/paymentPlan';
import {ActionPreviewBranch} from '@/common/models/ActionPreviewModel';

const DIAL_CONTROLS = ['bumperL', 'bumperR', 'triggerR'];
function hasDialControl(hints: ReadonlyArray<FootHint>): boolean {
  return hints.some((h) => DIAL_CONTROLS.includes(h.control) || (h.control2 !== undefined && DIAL_CONTROLS.includes(h.control2)));
}
function labels(hints: ReadonlyArray<FootHint>): Array<string> {
  return hints.map((h) => h.label);
}
function controls(hints: ReadonlyArray<FootHint>): Array<string> {
  return hints.map((h) => h.control);
}

/**
 * The console play-card batch must be BYTE-IDENTICAL to
 * PlayerHome.submitPlayCardBatch — i.e. the on-play variant/target choices are
 * ENCODED in the batch (pre-selected), not deferred to a follow-up. This is the
 * regression guard for the console↔desktop pre-select parity.
 */
describe('consolePlayCardComposer.buildPlayCardBatch', () => {
  const payment = {...Payment.EMPTY, megacredits: 12};

  it('no-branch card → just the wrapped play response', () => {
    const batch = buildPlayCardBatch({
      playPath: [1, 0],
      cardName: CardName.ACQUIRED_COMPANY,
      payment,
      branchIndex: -1,
      preResponses: [],
      optionResponse: undefined,
      stepResponses: [],
    });
    expect(batch).to.deep.equal([
      {type: 'or', index: 1, response: {type: 'or', index: 0, response: {type: 'projectCard', card: CardName.ACQUIRED_COMPANY, payment}}},
    ]);
  });

  it('on-play OR variant (Artificial Photosynthesis) → play + branch pick, NOT deferred', () => {
    const batch = buildPlayCardBatch({
      playPath: [2],
      cardName: CardName.ARTIFICIAL_PHOTOSYNTHESIS,
      payment,
      branchIndex: 1, // "increase plant production 1"
      preResponses: [],
      optionResponse: undefined,
      stepResponses: [],
    });
    expect(batch).to.deep.equal([
      {type: 'or', index: 2, response: {type: 'projectCard', card: CardName.ARTIFICIAL_PHOTOSYNTHESIS, payment}},
      {type: 'or', index: 1, response: {type: 'option'}},
    ]);
  });

  it('empty playPath (mandatory play-from-hand) → the bare projectCard response first', () => {
    const batch = buildPlayCardBatch({
      playPath: [],
      cardName: CardName.ACQUIRED_COMPANY,
      payment,
      branchIndex: -1,
      preResponses: [],
      optionResponse: undefined,
      stepResponses: [],
    });
    expect(batch).to.deep.equal([{type: 'projectCard', card: CardName.ACQUIRED_COMPANY, payment}]);
  });

  it('pre-branch + step responses replay in order', () => {
    const pre = {type: 'and', responses: [{type: 'amount', amount: 3}, {type: 'amount', amount: 0}]};
    const step = {type: 'card', cards: [CardName.ANTS]};
    const batch = buildPlayCardBatch({
      playPath: [0],
      cardName: CardName.ANTS,
      payment,
      branchIndex: 0,
      preResponses: [pre],
      optionResponse: undefined,
      stepResponses: [step],
    });
    expect(batch).to.deep.equal([
      {type: 'or', index: 0, response: {type: 'projectCard', card: CardName.ANTS, payment}},
      pre,
      {type: 'or', index: 0, response: {type: 'option'}},
      step,
    ]);
  });

  it('lone auto-resolved branch (branchIndex < 0) with a direct optionResponse → bare, no OR wrap', () => {
    const optionResponse = {type: 'amount', amount: 4};
    const batch = buildPlayCardBatch({
      playPath: [0],
      cardName: CardName.INSULATION,
      payment,
      branchIndex: -1,
      preResponses: [],
      optionResponse,
      stepResponses: [],
    });
    expect(batch).to.deep.equal([
      {type: 'or', index: 0, response: {type: 'projectCard', card: CardName.INSULATION, payment}},
      optionResponse,
    ]);
  });

  it('branch pick nests a direct optionResponse into the OR wrapper', () => {
    const optionResponse = {type: 'card', cards: [CardName.ANTS]};
    const batch = buildPlayCardBatch({
      playPath: [],
      cardName: CardName.ANTS,
      payment,
      branchIndex: 2,
      preResponses: [],
      optionResponse,
      stepResponses: [],
    });
    expect(batch).to.deep.equal([
      {type: 'projectCard', card: CardName.ANTS, payment},
      {type: 'or', index: 2, response: optionResponse},
    ]);
  });

  it('a REPEAT-action play (Project Inspection) appends the chosen action + its composed tail', () => {
    // The chosen action has its OWN branch (index 1) + a step response.
    const stepResp = {type: 'card', cards: [CardName.PETS]};
    const batch = buildPlayCardBatch({
      playPath: [1, 0],
      cardName: CardName.PROJECT_INSPECTION,
      payment,
      branchIndex: -1,
      preResponses: [],
      optionResponse: undefined,
      stepResponses: [],
      repeat: {
        chosenCard: CardName.SEARCH_FOR_LIFE,
        composed: {branchIndex: 1, preResponses: [], optionResponse: undefined, stepResponses: [stepResp]},
      },
    });
    // [wrapped ProjectInspection play, {card: chosen}, <chosen branch slot>, ...chosen steps]
    expect(batch).to.deep.equal([
      {type: 'or', index: 1, response: {type: 'or', index: 0, response: {type: 'projectCard', card: CardName.PROJECT_INSPECTION, payment}}},
      {type: 'card', cards: [CardName.SEARCH_FOR_LIFE]},
      {type: 'or', index: 1, response: {type: 'option'}},
      stepResp,
    ]);
  });
});

describe('consolePlayCardComposer.playComposerFootHints', () => {
  function ctx(over: Partial<PlayFootContext> = {}): PlayFootContext {
    return {
      sub: 'none', subIsCardList: false, hasRows: true, focusedKind: 'variant',
      paymentEditor: false, paymentReady: true, primaryLabel: 'Play now', primaryEnabled: true, ...over,
    };
  }

  it('AUTO payment (no editor) shows NO dial controls and NO LT verb', () => {
    const hints = playComposerFootHints(ctx({paymentEditor: false}));
    expect(hasDialControl(hints)).to.be.false;
    expect(controls(hints)).to.not.include('triggerL');
    expect(labels(hints)).to.not.include('Configure payment');
  });

  it('a MULTI-lane payment shows LT «Configure payment» (secondary, never A)', () => {
    const hints = playComposerFootHints(ctx({paymentEditor: true}));
    const lt = hints.find((h) => h.control === 'triggerL');
    expect(lt?.label).to.equal('Configure payment');
    // A stays the primary action, not the payment entry.
    expect(hints.find((h) => h.control === 'confirm')?.label).to.equal('Play now');
    expect(hasDialControl(hints)).to.be.false;
  });

  it('the payment SUB is the only review→sub place LB/RB/RT appear', () => {
    const hints = playComposerFootHints(ctx({sub: 'payment'}));
    expect(hasDialControl(hints)).to.be.true;
    expect(labels(hints)).to.include('MAX');
  });

  /**
   * The density switch is a TOGGLE: the same trigger that expanded the payment
   * block folds it back (alongside B), so the editor can never trap the player
   * — and its verb names the destination, not a generic «назад».
   */
  it('the payment SUB offers the way BACK to the compact summary on the same trigger', () => {
    const hints = playComposerFootHints(ctx({sub: 'payment'}));
    expect(controls(hints)).to.include('triggerL');
    expect(hints.find((h) => h.control === 'triggerL')?.label).to.equal('Back to quick payment');
    expect(labels(hints)).to.include('Back');
  });

  it('a focused amount stepper gets LB/RB and MAX', () => {
    const hints = playComposerFootHints(ctx({focusedKind: 'amount'}));
    expect(hasDialControl(hints)).to.be.true;
    expect(labels(hints)).to.include('MAX');
  });

  /** A LAYOUT row names its verbs: the bumpers DISTRIBUTE, RT places what is LEFT (never a bare «−1 / +1 · МАКС.»). */
  it('a focused layout row says «Distribute −1 / +1» and «Rest here» (dimmed once nothing is left)', () => {
    const hints = playComposerFootHints(ctx({focusedKind: 'distribute', distributeLeft: 3}));
    expect(hints.find((h) => h.control === 'bumperL')).to.deep.include({control2: 'bumperR', label: 'Distribute −1 / +1'});
    expect(hints.find((h) => h.control === 'triggerR')).to.deep.include({label: 'Rest here', enabled: true});
    expect(labels(hints)).to.not.include('MAX');
    const done = playComposerFootHints(ctx({focusedKind: 'distribute', distributeLeft: 0}));
    expect(done.find((h) => h.control === 'triggerR')).to.deep.include({label: 'Rest here', enabled: false});
  });

  it('a focused spend-heat stepper gets LB/RB but NOT MAX', () => {
    const hints = playComposerFootHints(ctx({focusedKind: 'spendHeat'}));
    expect(hints.some((h) => h.control === 'bumperL')).to.be.true;
    expect(labels(hints)).to.not.include('MAX');
  });

  it('the A verb + enabled come from the primary state (no dial on a variant)', () => {
    const ready = playComposerFootHints(ctx({focusedKind: 'variant', primaryLabel: 'Play now', primaryEnabled: true}));
    expect(ready.find((h) => h.control === 'confirm')).to.deep.include({label: 'Play now', enabled: true});
    expect(hasDialControl(ready)).to.be.false;
    const blocked = playComposerFootHints(ctx({primaryLabel: 'Play now', primaryEnabled: false}));
    expect(blocked.find((h) => h.control === 'confirm')?.enabled).to.equal(false);
  });

  it('a card list sub offers Inspect; a non-card list does not', () => {
    expect(labels(playComposerFootHints(ctx({sub: 'list', subIsCardList: true})))).to.include('Inspect');
    expect(labels(playComposerFootHints(ctx({sub: 'list', subIsCardList: false})))).to.not.include('Inspect');
  });

  it('an OPTIONAL choice names its DECLINE on RT, in a list and on a single table pick — never on a multi pick', () => {
    const list = playComposerFootHints(ctx({sub: 'list', decline: 'Do not remove'}));
    expect(list.find((h) => h.control === 'triggerR')?.label).to.equal('Do not remove');
    expect(controls(playComposerFootHints(ctx({sub: 'list'}))), 'no decline, no RT').to.not.include('triggerR');
  });

  it('no navigable rows → no Navigate hint', () => {
    expect(labels(playComposerFootHints(ctx({hasRows: false})))).to.not.include('Navigate');
  });

  it('inline quick-adjust shows SPLIT LB/RB with per-side enabled, and its own MAX', () => {
    const hints = playComposerFootHints(ctx({
      quickAdjust: {canDecrease: true, canIncrease: false},
    }));
    const lb = hints.find((h) => h.control === 'bumperL');
    const rb = hints.find((h) => h.control === 'bumperR');
    expect(lb).to.deep.include({label: '−1', enabled: true});
    expect(rb).to.deep.include({label: '+1', enabled: false});
    // RT МАКС. rides the DIAL, and follows the same «up» limit: the lone alt
    // lane has no editor to enter, so this is its only «fill it up».
    expect(hints.find((h) => h.control === 'triggerR')).to.deep.include({label: 'MAX', enabled: false});
    expect(hints.find((h) => h.control === 'confirm')?.label).to.equal('Play now');
  });

  /**
   * THE point of the single-alt case: the quick screen is already the whole
   * payment UI, so it must not advertise a second one. «Настроить оплату» there
   * opened the same block with a cursor that cannot move.
   */
  it('a single-alt payment offers NO LT entry — the bumpers ARE the editor', () => {
    const hints = playComposerFootHints(ctx({
      paymentEditor: false,
      quickAdjust: {canDecrease: true, canIncrease: true},
    }));
    expect(controls(hints)).to.not.include('triggerL');
    expect(labels(hints)).to.not.include('Configure payment');
    expect(hints.find((h) => h.control === 'triggerR')).to.deep.include({label: 'MAX', enabled: true});
  });

  it('a multi-lane payment keeps LT beside a focused stepper\'s own dial', () => {
    const hints = playComposerFootHints(ctx({paymentEditor: true, focusedKind: 'amount'}));
    expect(controls(hints)).to.include('triggerL');
    expect(hints.find((h) => h.control === 'confirm')?.label).to.equal('Play now');
  });

  it('a focused amount stepper OWNS LB/RB — quick-adjust does NOT also add them', () => {
    const hints = playComposerFootHints(ctx({focusedKind: 'amount', quickAdjust: {canDecrease: true, canIncrease: true}}));
    // The combined stepper LB/RB (control2) is present; no split −1/+1 pair from quick-adjust.
    expect(hints.filter((h) => h.control === 'bumperL')).to.have.length(1);
    expect(labels(hints)).to.include('MAX');
  });

  it('A shows the FOCUSED row verb (primaryLabel) — «Разыграть» only where passed', () => {
    // A always acts on the focused row: play on the CTA, change on a pick, next
    // on a variant — the component decides the verb, the bar renders it.
    expect(playComposerFootHints(ctx({primaryLabel: 'Play now'})).find((h) => h.control === 'confirm')?.label).to.equal('Play now');
    expect(playComposerFootHints(ctx({focusedKind: 'pick', primaryLabel: 'Change'})).find((h) => h.control === 'confirm')?.label).to.equal('Change');
    expect(playComposerFootHints(ctx({focusedKind: 'variant', primaryLabel: 'Next'})).find((h) => h.control === 'confirm')?.label).to.equal('Next');
  });

  it('«◄► Вариант» is published ONLY while the cursor stands in a side-by-side group', () => {
    const inRow = playComposerFootHints(ctx({focusedKind: 'variant', variantAxis: 'row'}));
    const option = inRow.find((h) => h.control === 'dpadH');
    expect(option?.label).to.equal('Option');
    // Right after the d-pad «Navigate» hint, before A.
    expect(controls(inRow).indexOf('dpadH')).to.equal(controls(inRow).indexOf('dpad') + 1);
    expect(controls(inRow).indexOf('dpadH')).to.be.lessThan(controls(inRow).indexOf('confirm'));
    expect(controls(playComposerFootHints(ctx({focusedKind: 'variant', variantAxis: 'column'})))).to.not.include('dpadH');
    expect(controls(playComposerFootHints(ctx({focusedKind: 'variant'})))).to.not.include('dpadH');
    expect(controls(playComposerFootHints(ctx({focusedKind: 'none', variantAxis: 'row'})))).to.not.include('dpadH');
  });

  it('a PALETTE of one kind of resource (TR54) reads «◄► Ресурс» — the row switches resources, not variants', () => {
    const palette = playComposerFootHints(ctx({focusedKind: 'variant', variantAxis: 'row', variantPalette: true}));
    expect(palette.find((h) => h.control === 'dpadH')?.label).to.equal('Resource');
    expect(playComposerFootHints(ctx({focusedKind: 'variant', variantAxis: 'row', variantPalette: false})).find((h) => h.control === 'dpadH')?.label).to.equal('Option');
  });

  it('NEVER emits a Y (inspect) control — Y is globally reserved for the info panel', () => {
    const scenarios = [
      ctx({}), ctx({sub: 'list', subIsCardList: true}), ctx({sub: 'payment'}),
      ctx({focusedKind: 'amount'}), ctx({focusedKind: 'pick', primaryLabel: 'Change'}),
      ctx({paymentEditor: true}), ctx({quickAdjust: {canDecrease: true, canIncrease: true}}),
    ];
    for (const s of scenarios) {
      expect(controls(playComposerFootHints(s)), 'no Y control').to.not.include('inspect');
    }
  });

  /**
   * THE EFFECT FORECAST's R3 «Эффекты»: published at the REVIEW level only,
   * and only when the forecast has something to show — an empty forecast
   * publishes no R3 anywhere (an empty layer is never offered).
   */
  it('R3 «Effects» appears in review ONLY when the forecast has something to show', () => {
    const on = playComposerFootHints(ctx({forecast: true}));
    expect(on.find((h) => h.control === 'stickR')?.label).to.equal('Effects');
    // Before B — the layer is a secondary verb, never ahead of A.
    expect(on.map((h) => h.control).indexOf('stickR')).to.be.greaterThan(on.map((h) => h.control).indexOf('confirm'));
    expect(on[on.length - 1].control).to.equal('back');
    expect(controls(playComposerFootHints(ctx({forecast: false})))).to.not.include('stickR');
    expect(controls(playComposerFootHints(ctx({})))).to.not.include('stickR');
    // Inside a pick / the payment editor the layer is not offered.
    expect(controls(playComposerFootHints(ctx({sub: 'payment', forecast: true})))).to.not.include('stickR');
    expect(controls(playComposerFootHints(ctx({sub: 'list', forecast: true})))).to.not.include('stickR');
  });
});

/**
 * THE «ИЛИ» RADIOGROUP MOVES BY ITS GEOMETRY: side by side, ←→ switch the
 * options and ↑↓ leave the group; stacked (the Deck), the ordinary ±1 walk
 * applies and ←→ are inert. The axis is MEASURED by the component and passed
 * in — the rule itself is pure.
 */
describe('consolePlayCardComposer.variantGroupNav', () => {
  // Rows: [variant#0, variant#1, step, cta] — the commit rail is reachable.
  const row = {axis: 'row' as const, variantIdx: [0, 1], returnIdx: 0, navMaxIndex: 3};

  it('grid (a palette folded 3 + 3 — TR54): ←→ inside the row, ↑↓ between the rows at the same column, the edges leave', () => {
    // Nav rows: [six palette tiles at 1..6, cta at 7]; the tiles fold [1 2 3] / [4 5 6].
    const grid = {axis: 'grid' as const, variantIdx: [1, 2, 3, 4, 5, 6], rows: [0, 0, 0, 1, 1, 1], returnIdx: 1, navMaxIndex: 7};
    expect(variantGroupNav({...grid, dir: 'right', focusIdx: 3}), '→ wraps inside the first row').to.equal(1);
    expect(variantGroupNav({...grid, dir: 'left', focusIdx: 4}), '← wraps inside the second row').to.equal(6);
    expect(variantGroupNav({...grid, dir: 'down', focusIdx: 2}), '↓ to the same column below').to.equal(5);
    expect(variantGroupNav({...grid, dir: 'up', focusIdx: 6}), '↑ to the same column above').to.equal(3);
    expect(variantGroupNav({...grid, dir: 'down', focusIdx: 5}), '↓ from the last row leaves for the commit row').to.equal(7);
    expect(variantGroupNav({...grid, dir: 'up', focusIdx: 1}), '↑ from the first row leaves upward').to.equal(0);
    expect(variantGroupNav({...grid, dir: 'down', focusIdx: 5, navMaxIndex: 6}), 'an unmade choice keeps the cursor in').to.equal(5);
  });

  it('row: ←→ switch the options with wrap; nothing is selected by it', () => {
    expect(variantGroupNav({...row, dir: 'right', focusIdx: 0})).to.equal(1);
    expect(variantGroupNav({...row, dir: 'right', focusIdx: 1})).to.equal(0);
    expect(variantGroupNav({...row, dir: 'left', focusIdx: 0})).to.equal(1);
    expect(variantGroupNav({...row, dir: 'left', focusIdx: 1})).to.equal(0);
  });

  it('row: ↓ leaves to the next stop after the group, ↑ stays when nothing stands above the first option', () => {
    expect(variantGroupNav({...row, dir: 'down', focusIdx: 1})).to.equal(2);
    expect(variantGroupNav({...row, dir: 'down', focusIdx: 0}), 'from ANY option — the group is one stop vertically').to.equal(2);
    expect(variantGroupNav({...row, dir: 'up', focusIdx: 1})).to.equal(1);
  });

  it('row: ↓ is bounded by the commit gate — an unmade choice keeps the cursor in the group', () => {
    // Only the two options exist and the rail refuses the cursor (navMaxIndex = 1).
    expect(variantGroupNav({...row, variantIdx: [0, 1], navMaxIndex: 1, dir: 'down', focusIdx: 1})).to.equal(1);
    expect(variantGroupNav({...row, variantIdx: [0, 1], navMaxIndex: 1, dir: 'down', focusIdx: 0})).to.equal(0);
  });

  it('row: ↑ from just below re-enters on the option the cursor LEFT (the group\'s memory), else the last one', () => {
    expect(variantGroupNav({...row, returnIdx: 1, dir: 'up', focusIdx: 2})).to.equal(1);
    expect(variantGroupNav({...row, returnIdx: 0, dir: 'up', focusIdx: 2})).to.equal(0);
    expect(variantGroupNav({...row, returnIdx: 9, dir: 'up', focusIdx: 2}), 'a stale memory falls back to the last option').to.equal(1);
    // From further down the group has no say — the ordinary walk moves ±1.
    expect(variantGroupNav({...row, dir: 'up', focusIdx: 3})).to.be.undefined;
    expect(variantGroupNav({...row, dir: 'left', focusIdx: 2})).to.be.undefined;
  });

  it('column: the group declines every press — the ordinary walk moves ↑↓ and ←→ stay inert', () => {
    for (const dir of ['up', 'down', 'left', 'right'] as const) {
      expect(variantGroupNav({...row, axis: 'column', dir, focusIdx: 0})).to.be.undefined;
    }
    expect(variantGroupNav({...row, variantIdx: [], dir: 'right', focusIdx: 0}), 'no options → no group').to.be.undefined;
  });
});

/**
 * A STATE-VERSION refresh of an OPEN composer's preview replaces it in place
 * ONLY when the shape is the same — the captures are keyed by branch position
 * and step index, so a re-shaped answer would land them on the wrong questions.
 */
describe('consolePlayCardComposer.samePreviewShape', () => {
  const branch = (over: Partial<ActionPreviewBranch> = {}): ActionPreviewBranch =>
    ({index: 0, title: 'a', available: true, renderKeys: [], effects: [], steps: [], ...over});
  const step = (kind: string) => ({kind} as unknown as ActionPreviewBranch['steps'][number]);

  it('the same branches, steps and pre-steps → same shape (values may differ)', () => {
    const a = {branches: [branch({effects: [{direction: 'gain', icon: 'megacredits', amount: 2}]}), branch({index: 1, steps: [step('input')]})], preSteps: [{kind: 'input'}]};
    const b = {branches: [branch({effects: [{direction: 'gain', icon: 'megacredits', amount: 5}]}), branch({index: 1, steps: [step('input')]})], preSteps: [{kind: 'input'}]};
    expect(samePreviewShape(a, b)).to.be.true;
  });

  it('a different branch count, index, availability, step kind or pre-step → NOT the same shape', () => {
    const base = {branches: [branch(), branch({index: 1, steps: [step('input')]})]};
    expect(samePreviewShape(base, {branches: [branch()]})).to.be.false;
    expect(samePreviewShape(base, {branches: [branch(), branch({index: -1, steps: [step('input')]})]})).to.be.false;
    expect(samePreviewShape(base, {branches: [branch(), branch({index: 1, available: false, steps: [step('input')]})]})).to.be.false;
    expect(samePreviewShape(base, {branches: [branch(), branch({index: 1, steps: [step('note')]})]})).to.be.false;
    expect(samePreviewShape(base, {branches: base.branches, preSteps: [{kind: 'input'}]})).to.be.false;
    expect(samePreviewShape(undefined, base)).to.be.false;
  });
});

describe('consolePlayCardComposer.computePrimaryAction', () => {
  const base = {branchSelectable: true, paymentReady: true, firstUnresolvedStepRowIndex: undefined};

  it('all resolved + payment valid → ready (A plays)', () => {
    expect(computePrimaryAction(base).kind).to.equal('ready');
  });

  it('an unresolved step → need-preselect at that row (A leads there)', () => {
    expect(computePrimaryAction({...base, firstUnresolvedStepRowIndex: 2})).to.deep.equal({kind: 'need-preselect', rowIndex: 2});
  });

  it('an unresolved step is only reported once payment/branch are OK', () => {
    // payment blocks first (a step still pending is masked until payment is fixed).
    expect(computePrimaryAction({...base, paymentReady: false, firstUnresolvedStepRowIndex: 1}).kind).to.equal('blocked-payment');
  });

  it('no selectable branch → blocked-requirement with a reason', () => {
    const st = computePrimaryAction({...base, branchSelectable: false});
    expect(st.kind).to.equal('blocked-requirement');
    expect((st as {reason: string}).reason).to.be.a('string').and.not.equal('');
  });

  /**
   * THE UNMADE ИЛИ CHOICE outranks everything: nothing downstream is even
   * defined until it is answered, and «no variant chosen» is neither a blocked
   * card nor a missing step.
   */
  it('an unmade ИЛИ choice → need-variant, ahead of every other state', () => {
    const pending = {rowIndex: 0};
    expect(computePrimaryAction({...base, variantPending: pending}))
      .to.deep.equal({kind: 'need-variant', rowIndex: 0});
    // …even when the branch reads unselectable (it is unselectable BECAUSE
    // nothing is selected), when the payment is short, or when a step waits.
    expect(computePrimaryAction({...base, branchSelectable: false, variantPending: pending}).kind).to.equal('need-variant');
    expect(computePrimaryAction({...base, paymentReady: false, variantPending: pending}).kind).to.equal('need-variant');
    expect(computePrimaryAction({...base, firstUnresolvedStepRowIndex: 3, variantPending: pending}).kind).to.equal('need-variant');
  });

  it('is NEVER ready while the choice is unmade — the CTA cannot go live', () => {
    expect(computePrimaryAction({...base, variantPending: {rowIndex: 1}}).kind).to.not.equal('ready');
    // …and the moment it IS made, the same state machine hands the play back.
    expect(computePrimaryAction(base).kind).to.equal('ready');
  });
});

/**
 * WHAT THE SCREEN PRE-SELECTS ON OPEN — and it is almost never anything.
 *
 * The reported defect: the composer opened with a branch already selected, so
 * the green frame meant «cursor» and «answer» at once and a single A played a
 * card on a result nobody had chosen.
 */
describe('consolePlayCardComposer.keepPlayAnswers — a change of variant takes the variant’s answers with it (TR56, П5)', () => {
  it('the PLAY’s answers (`pre#…` — the table’s questions) survive; the branch’s own (`step#…`, `option`) go', () => {
    const before = {'pre#0': 'Olympus', 'step#0': 'Construction Mechs', 'option': '1', 'step#1': 'x'};
    expect(keepPlayAnswers(before)).deep.eq({'pre#0': 'Olympus'});
  });

  it('the target answered under «мехи» is NOT read back as an answer when the player returns to «мехи» after «аэростаты»', () => {
    // Every branch numbers its steps from `step#0`: the mechs' target and the floaters' target share the key.
    let results: Record<string, {cardName: string}> = {'step#0': {cardName: 'Construction Mechs'}};
    results = keepPlayAnswers(results); // → floaters
    results = keepPlayAnswers(results); // → back to mechs
    expect(results['step#0'], 'the row is unanswered — the batch holds nothing for it').eq(undefined);
  });
});

describe('consolePlayCardComposer.initialVariantSelection', () => {
  const av = (available: boolean) => ({available});

  it('a REAL choice opens with NOTHING selected', () => {
    expect(initialVariantSelection([av(true), av(true)])).to.equal(undefined);
    expect(initialVariantSelection([av(true), av(true), av(true)])).to.equal(undefined);
  });

  it('a single branch is not a choice — it is selected', () => {
    expect(initialVariantSelection([av(true)])).to.equal(0);
    // …even an unavailable lone branch: the CTA's own blocked reason speaks
    // there, and demanding a «choice» among one door would be a ceremony.
    expect(initialVariantSelection([av(false)])).to.equal(0);
  });

  it('rules that leave exactly ONE playable branch make the choice themselves', () => {
    expect(initialVariantSelection([av(false), av(true)])).to.equal(1);
    expect(initialVariantSelection([av(true), av(false), av(false)])).to.equal(0);
  });

  it('no branch at all (implicit play) selects nothing', () => {
    expect(initialVariantSelection([])).to.equal(undefined);
    // Nothing playable either → still nothing to seed.
    expect(initialVariantSelection([av(false), av(false)])).to.equal(undefined);
  });
});

/**
 * ONE INPUT CANNOT BOTH CHOOSE AND COMMIT.
 *
 * This is the structural half of the guarantee (the component half is that A on
 * a variant selects and does not move the cursor): while the choice is unmade,
 * EVERY choosable variant is an outstanding requirement, so the commit gate
 * refuses the commit AND withholds the cursor from the commit rail. A repeat,
 * a held button or a double click therefore has nowhere to land.
 */
describe('the ИЛИ choice is a commit REQUIREMENT', () => {
  const variantReqs = (satisfied: boolean) => [
    {index: 0, verb: 'Choose an option', satisfied},
    {index: 1, verb: 'Choose an option', satisfied},
  ];

  it('unmade → commit refused AND the commit rail refuses the cursor', () => {
    const gate = computeCommitGate({requirements: variantReqs(false), submitting: false});
    expect(gate.kind).to.equal('incomplete');
    expect(commitAllowed(gate)).to.equal(false);
    expect(commitAcceptsCursor(gate)).to.equal(false);
    // A press that did not come through the cursor (a click) is redirected to
    // the choice rather than silently doing nothing.
    expect(commitRedirectTarget(gate)).to.equal(0);
  });

  it('made → the rail takes the cursor and the commit is allowed', () => {
    const gate = computeCommitGate({requirements: variantReqs(true), submitting: false});
    expect(commitAllowed(gate)).to.equal(true);
    expect(commitAcceptsCursor(gate)).to.equal(true);
    expect(commitRedirectTarget(gate)).to.equal(undefined);
  });
});

describe('consolePlayCardComposer.buildPaymentView', () => {
  const steelLane: PaymentLane = {unit: 'steel', rate: 2, available: 5, reserved: false};
  const titaniumLane: PaymentLane = {unit: 'titanium', rate: 3, available: 4, reserved: false};
  const rowOf = (v: PaymentView, unit: string) => v.rows.find((r) => r.unit === unit);

  it('pure M€ → one AUTO row, never quick-adjustable, never configurable', () => {
    const v = buildPaymentView({cost: 11, lanes: [], counts: {}, mcAvailable: 65});
    expect(v.quickAdjustEligible).to.be.false;
    expect(v.configurable).to.be.false;
    expect(v.editorEligible).to.be.false;
    expect(v.rows).to.have.length(1);
    expect(v.rows[0]).to.deep.include({
      unit: 'megacredits', auto: true, editable: false,
      used: 11, available: 65, remaining: 54, contribution: 11, rate: 1,
    });
    // No alternative source exists — but the verdict vocabulary is the SAME as
    // everywhere else: the mix meets the price. «Оплачено автоматически» would
    // judge the whole combination by the one lane that happens to be automatic.
    expect(v.status).to.deep.include({kind: 'exact', labelKey: 'Exact payment', ok: true, paid: 11, cost: 11});
  });

  it('ONE alt lane → quick-adjustable; the alt leads, the auto M€ row is ALWAYS last', () => {
    // cost 11, 5 steel @ rate 2 = 10, +1 M€.
    const v = buildPaymentView({cost: 11, lanes: [steelLane], counts: {steel: 5}, mcAvailable: 65});
    expect(v.quickAdjustEligible).to.be.true;
    expect(v.quickAdjustUnit).to.equal('steel');
    expect(v.configurable).to.be.true;
    // ...and NO editor: this one row, dialed in place, is the whole payment UI.
    // The editor would render the same block with an immobile cursor.
    expect(v.editorEligible).to.be.false;
    expect(v.rows.map((r) => r.unit)).to.deep.equal(['steel', 'megacredits']);
    expect(rowOf(v, 'steel')).to.deep.include({
      labelKey: 'Steel', rate: 2, available: 5, used: 5, remaining: 0, contribution: 10,
      auto: false, editable: true, quickAdjust: true, min: 0,
    });
    // Already at max steel (5 owned; cap = ceil(11/2) = 6).
    expect(rowOf(v, 'steel')?.canIncrease).to.be.false;
    expect(rowOf(v, 'steel')?.canDecrease).to.be.true;
    expect(rowOf(v, 'megacredits')).to.deep.include({used: 1, contribution: 1, auto: true, editable: false});
    expect(v.status.kind).to.equal('exact');
  });

  /**
   * THE layout-shift contract: the row set is fixed for a given prompt, so
   * dialing can never add or remove a row (and therefore never resize the
   * panel / move the CTA). The M€ row stays even at 0 spent.
   */
  it('the M€ row is present even when the alt covers the whole cost (stable row set)', () => {
    const covered = buildPaymentView({cost: 10, lanes: [steelLane], counts: {steel: 5}, mcAvailable: 65});
    const partial = buildPaymentView({cost: 10, lanes: [steelLane], counts: {steel: 1}, mcAvailable: 65});
    expect(covered.rows.map((r) => r.unit)).to.deep.equal(['steel', 'megacredits']);
    expect(partial.rows.map((r) => r.unit)).to.deep.equal(['steel', 'megacredits']);
    expect(rowOf(covered, 'megacredits')).to.deep.include({used: 0, remaining: 65, contribution: 0, auto: true});
  });

  it('an UNUSED lane still gets a row (same order, both densities)', () => {
    const v = buildPaymentView({cost: 21, lanes: [steelLane, titaniumLane], counts: {titanium: 4}, mcAvailable: 30});
    expect(v.rows.map((r) => r.unit)).to.deep.equal(['steel', 'titanium', 'megacredits']);
    expect(rowOf(v, 'steel')).to.deep.include({used: 0, remaining: 5, contribution: 0, editable: true});
  });

  it('quick-adjust canDecrease stays TRUE even when dropping the alt underpays (parity with the editor)', () => {
    // cost 11, 5 steel used, 0 M€ on hand → dropping steel underpays. Down must
    // stay LIVE; the shortfall is flagged and blocks the confirm, never the button.
    const v = buildPaymentView({cost: 11, lanes: [steelLane], counts: {steel: 5}, mcAvailable: 0});
    expect(rowOf(v, 'steel')?.canDecrease).to.be.true;
    expect(v.paymentValid).to.be.false;
    expect(v.deficit).to.equal(1);
    expect(v.status).to.deep.include({kind: 'short', labelKey: 'Not enough', delta: 1, ok: false, paid: 10, cost: 11});
  });

  it('TWO alt lanes → NOT quick-adjustable (the editor owns them), no row claims the bumpers', () => {
    const v = buildPaymentView({cost: 21, lanes: [steelLane, titaniumLane], counts: {steel: 2, titanium: 1}, mcAvailable: 30});
    expect(v.quickAdjustEligible).to.be.false;
    expect(v.configurable).to.be.true;
    // A mix the bumpers cannot express → and ONLY here does the editor exist.
    expect(v.editorEligible).to.be.true;
    expect(v.rows.every((r) => !r.quickAdjust)).to.be.true;
    // Both alt lanes stay hand-editable — that IS the expanded editor.
    expect(editableRows(v).map((r) => r.unit)).to.deep.equal(['steel', 'titanium']);
    expect(quickAdjustRow(v)).to.be.undefined;
  });

  /**
   * The AGGREGATE anti-overpay limit, as the ROWS state it: `canIncrease` /
   * `max` are the visible half of the same rule the mutation enforces, so no
   * surface can paint a live «+» the dial would refuse (or vice versa).
   */
  it('every alternative row refuses «+» as soon as the COMBINATION meets the price', () => {
    const steel3: PaymentLane = {unit: 'steel', rate: 3, available: 496, reserved: false};
    const titanium4: PaymentLane = {unit: 'titanium', rate: 4, available: 531, reserved: false};
    const lanes = [steel3, titanium4];
    // Neither lane alone covers 12 yet → both may still grow.
    const open = buildPaymentView({cost: 12, lanes, counts: {steel: 3}, mcAvailable: 650});
    expect(open.rows.filter((r) => !r.auto).map((r) => r.canIncrease)).to.deep.equal([true, true]);
    // 4 steel = 12: the price is met, so titanium's cap is 0 — the old per-row
    // cap let it reach 3 and commit 24 for a 12 M€ card.
    const met = buildPaymentView({cost: 12, lanes, counts: {steel: 4}, mcAvailable: 650});
    expect(met.rows.filter((r) => !r.auto).map((r) => r.canIncrease)).to.deep.equal([false, false]);
    expect(met.rows.find((r) => r.unit === 'titanium')?.max).to.equal(0);
    // The first crossing is legal and reported as overpay, not as a blocker…
    const crossed = buildPaymentView({cost: 12, lanes, counts: {steel: 3, titanium: 1}, mcAvailable: 650});
    expect(crossed.status).to.deep.include({kind: 'overpay', delta: 1, ok: true, paid: 13});
    expect(crossed.rows.filter((r) => !r.auto).map((r) => r.canIncrease)).to.deep.equal([false, false]);
    // …and «−» never dies, so the player can always walk back out of it.
    expect(crossed.rows.filter((r) => !r.auto).map((r) => r.canDecrease)).to.deep.equal([true, true]);
  });

  it('overpay: a rate-remainder mix is a WARNING verdict, never a blocker', () => {
    // cost 11, 6 steel @2 = 12 → overpay 1 (valid, no deficit).
    const v = buildPaymentView({cost: 11, lanes: [{unit: 'steel', rate: 2, available: 6, reserved: false}], counts: {steel: 6}, mcAvailable: 65});
    expect(v.paymentValid).to.be.true;
    expect(v.overpay).to.equal(1);
    expect(v.deficit).to.equal(0);
    expect(v.status).to.deep.include({kind: 'overpay', labelKey: 'Overpay', delta: 1, ok: true, paid: 12, cost: 11});
  });

  it('overpay is 0 for an exact mix, and never coexists with a deficit', () => {
    const exact = buildPaymentView({cost: 11, lanes: [steelLane], counts: {steel: 5}, mcAvailable: 65});
    expect(exact.overpay).to.equal(0); // 10 + 1 auto M€
    expect(exact.status.kind).to.equal('exact');
    const short = buildPaymentView({cost: 11, lanes: [steelLane], counts: {steel: 5}, mcAvailable: 0});
    expect(short.overpay).to.equal(0);
    expect(short.deficit).to.equal(1);
  });

  it('a free prompt reads FREE, not «exact» — and still renders the M€ row', () => {
    const v = buildPaymentView({cost: 0, lanes: [], counts: {}, mcAvailable: 12});
    expect(v.status).to.deep.include({kind: 'free', labelKey: 'Free', delta: 0, ok: true, paid: 0});
    expect(v.rows.map((r) => r.unit)).to.deep.equal(['megacredits']);
  });

  it('a mix that exceeds what is OWNED is impossible, not merely short', () => {
    // 9 steel dialed but only 5 owned: value covers the cost, the mix cannot exist.
    const v = buildPaymentView({cost: 11, lanes: [steelLane], counts: {steel: 9}, mcAvailable: 65});
    expect(v.paymentValid).to.be.false;
    expect(v.deficit).to.equal(0);
    expect(v.status).to.deep.include({kind: 'impossible', ok: false});
  });

  it('a special (non-standard) alt resource carries the same row shape + a label key', () => {
    const microbeLane: PaymentLane = {unit: 'microbes', rate: 1, available: 3, reserved: false};
    const v = buildPaymentView({cost: 3, lanes: [microbeLane], counts: {microbes: 3}, mcAvailable: 10});
    expect(rowOf(v, 'microbes')).to.deep.include({
      labelKey: 'Microbes', rate: 1, available: 3, used: 3, remaining: 0, contribution: 3,
    });
  });

  it('the reserved (card-owned) flag rides through to the row', () => {
    const v = buildPaymentView({cost: 4, lanes: [{unit: 'steel', rate: 2, available: 2, reserved: true}], counts: {steel: 2}, mcAvailable: 0});
    expect(rowOf(v, 'steel')?.reserved).to.be.true;
  });
});

/**
 * playChoiceMode — WHICH surface hosts a pre-select choice: the composer's own
 * inline sub-list, the HAND SECTION's pick mode (every candidate in hand —
 * single AND multi-select), the «РАЗЫГРАНО» view's TABLEAU pick (every
 * candidate a played card — single, the Astra merged multi, the Cyberia
 * deduped sequential), or an honest post-submit follow-up. The regression
 * guard for the pick routing (Public Plans / SRR / Robotic Workforce / Astra).
 */
describe('consolePlayCardComposer.playChoiceMode', () => {
  const HAND = new Set<string>([CardName.ANTS, CardName.BIRDS, CardName.DECOMPOSERS]);
  /** Cards already on SOME player's table — the played universe. */
  const TABLE = new Set<string>([CardName.PETS, CardName.FISH]);

  function cardChoice(names: ReadonlyArray<string>, over: Record<string, unknown> = {}, choiceOver: Record<string, unknown> = {}) {
    return {
      id: 'step#0', scope: 'step', index: 0, kind: 'card',
      input: {
        type: 'card', title: 't', buttonLabel: 'b',
        cards: names.map((name) => ({name})),
        min: 1, max: 1,
        ...over,
      },
      ...choiceOver,
    } as never;
  }

  /**
   * THE CARD BEING PLAYED IS A TABLE CARD, NOT A HAND CARD.
   *
   * It is still in `cardsInHand` while its own play preview is open, so a card
   * whose on-play effect legally targets ITSELF (Titan Floating Launch-pad adds
   * two floaters to any Jovian card and is Jovian) read as «every candidate is
   * in hand» and was sent to the HAND screen — which answered «нет карт на
   * руке», because the card being played is not offered there. The player was
   * left with an empty picker for the one target the rules do allow.
   */
  it('a self-target on play goes to the embedded step, never the hand screen', () => {
    const self = CardName.ANTS; // stands in for the card being played, still in HAND
    expect(playChoiceMode(cardChoice([self]), HAND, TABLE, self)).to.equal('playedTarget');
    // …and it joins real table cards rather than splitting the pick in two.
    expect(playChoiceMode(cardChoice([self, CardName.PETS]), HAND, TABLE, self)).to.equal('playedTarget');
  });

  /**
   * …but a prompt that really IS about the hand keeps its screen. Sponsored
   * Academies lists the card being played as a DISABLED row («эта карта
   * разыгрывается»), which is why SELECTABLE — not mere presence — is the
   * discriminator.
   */
  it('a hand prompt that merely MENTIONS the played card stays a hand pick', () => {
    const played = CardName.DECOMPOSERS;
    const c = cardChoice([CardName.ANTS, CardName.BIRDS], {
      disabledCards: [{name: played, reason: 'This card is being played'}],
    });
    expect(playChoiceMode(c, HAND, TABLE, played)).to.equal('handPick');
  });

  it('a single pick whose candidates are all in hand → handPick', () => {
    expect(playChoiceMode(cardChoice([CardName.ANTS, CardName.BIRDS]), HAND, TABLE)).to.equal('handPick');
  });

  it('a MULTI-select over the hand (Public Plans) → handPick, no longer a follow-up', () => {
    const c = cardChoice([CardName.ANTS, CardName.BIRDS], {min: 0, max: 2});
    expect(playChoiceMode(c, HAND, TABLE)).to.equal('handPick');
  });

  it('disabled candidates count toward the ownership check (SRR link ineligibles)', () => {
    const c = cardChoice([CardName.ANTS], {disabledCards: [{name: CardName.BIRDS}]});
    expect(playChoiceMode(c, HAND, TABLE)).to.equal('handPick');
    const off = cardChoice([CardName.ANTS], {disabledCards: [{name: CardName.LICHEN}]});
    expect(playChoiceMode(off, HAND, TABLE)).to.equal('inline');
  });

  /**
   * EVERY played-card shape goes to the EMBEDDED step — single, multi and
   * disabled-carrying alike. There is no second destination left: `tableauPick`
   * (the lift out of the real «Разыграно» table) is DELETED, and both composers
   * — card play and blue actions — descend into the step instead of handing the
   * decision to another screen.
   */
  it('routes every played-card shape to the embedded step — the ONLY destination', () => {
    expect(playChoiceMode(cardChoice([CardName.PETS]), HAND, TABLE)).to.equal('playedTarget');
    expect(playChoiceMode(cardChoice([CardName.PETS, CardName.FISH], {max: 2}), HAND, TABLE)).to.equal('playedTarget');
    const withDisabled = cardChoice([CardName.PETS], {disabledCards: [{name: CardName.FISH}]});
    expect(playChoiceMode(withDisabled, HAND, TABLE)).to.equal('playedTarget');
  });

  it('unowned candidates: a single pick stays inline, a multi stays a follow-up', () => {
    expect(playChoiceMode(cardChoice([CardName.LICHEN]), HAND, TABLE)).to.equal('inline');
    expect(playChoiceMode(cardChoice([CardName.LICHEN], {max: 2}), HAND, TABLE)).to.equal('followup');
  });

  it('a candidate-less pick → followup', () => {
    expect(playChoiceMode(cardChoice([]), HAND, TABLE)).to.equal('followup');
  });

  it('a repeat-action pick → repeat (pre-collected via the ДЕЙСТВИЯ КАРТ surface)', () => {
    expect(playChoiceMode(cardChoice([CardName.PETS], {}, {repeatAction: true}), HAND, TABLE)).to.equal('repeat');
  });

  /**
   * THE OWNER'S HARD RULE (2026-10-13): a card from the hand is chosen IN the hand. The DISCARD marker says «hand» by
   * itself — the same one test the `or` door asks (`handPickRouting.isHandPick`), so a discard step and a discard
   * option of an `or` can no longer land on two different surfaces.
   */
  it('a DISCARD-marked pick is a hand pick, whatever the client holds', () => {
    const c = cardChoice([CardName.LICHEN], {discardPrompt: {min: 1, max: 1}});
    expect(playChoiceMode(c, HAND, TABLE)).to.equal('handPick');
  });

  it('player / amount / or / spendHeat stay inline; an unknown shape is a follow-up', () => {
    const mk = (kind: string, type: string) => ({id: 'step#0', scope: 'step', index: 0, kind, input: {type, title: ''}} as never);
    expect(playChoiceMode(mk('player', 'player'), HAND, TABLE)).to.equal('inline');
    expect(playChoiceMode(mk('or', 'or'), HAND, TABLE)).to.equal('inline');
    expect(playChoiceMode(mk('other', 'and'), HAND, TABLE)).to.equal('followup');
  });
});

/**
 * foldCopiedProductionEffects — the Cyberia / Robotic Workforce RESULT fold:
 * once a copy-target is picked, its server-computed production box folds into
 * the branch's chips (one chip per resource, current → resulting), base
 * production chips summing with the copied deltas and non-production chips
 * passing through. Desktop `resultEffects` parity.
 */
describe('consolePlayCardComposer.foldCopiedProductionEffects', () => {
  const prod = (res: string): number => ({megacredits: 3, steel: 1, titanium: 0, plants: 2, energy: 0, heat: 0} as Record<string, number>)[res] ?? 0;

  function copyBranch(over: Partial<ActionPreviewBranch> = {}): ActionPreviewBranch {
    return {
      index: -1, title: '', available: true, renderKeys: [], effects: [],
      steps: [
        {kind: 'input', input: {type: 'card', title: 't', buttonLabel: 'Copy', cards: [{name: CardName.MINE}]} as never,
          copyProductionBox: {[CardName.MINE]: {megacredits: 0, steel: 1, titanium: 0, plants: 0, energy: 0, heat: 0}}},
      ],
      ...over,
    } as ActionPreviewBranch;
  }

  it('no copy step answered → undefined (base effects untouched)', () => {
    expect(foldCopiedProductionEffects(copyBranch(), () => undefined, prod)).to.be.undefined;
  });

  it('an answered copy step folds its box into current → resulting chips', () => {
    const out = foldCopiedProductionEffects(copyBranch(), (i) => (i === 0 ? CardName.MINE : undefined), prod);
    expect(out).to.deep.equal([
      {direction: 'gain', icon: 'steel', amount: 1, current: 1, resulting: 2, note: 'production'},
    ]);
  });

  it('base production chips SUM with the copied deltas; non-production chips pass through', () => {
    const branch = copyBranch({
      effects: [
        {direction: 'gain', icon: 'steel', amount: 1, current: 1, resulting: 2, note: 'production'},
        {direction: 'gain', icon: 'megacredits', amount: 2, current: 20, resulting: 22},
      ],
    });
    const out = foldCopiedProductionEffects(branch, () => CardName.MINE, prod);
    expect(out).to.deep.equal([
      {direction: 'gain', icon: 'steel', amount: 2, current: 1, resulting: 3, note: 'production'},
      {direction: 'gain', icon: 'megacredits', amount: 2, current: 20, resulting: 22},
    ]);
  });

  it('two answered copy steps (Cyberia) aggregate per resource, negatives read as cost', () => {
    const branch = copyBranch({
      steps: [
        {kind: 'input', input: {type: 'card', title: '1', buttonLabel: 'Copy', cards: []} as never,
          copyProductionBox: {[CardName.MINE]: {megacredits: 0, steel: 1, titanium: 0, plants: 0, energy: 0, heat: 0}}},
        {kind: 'input', input: {type: 'card', title: '2', buttonLabel: 'Copy', cards: []} as never,
          copyProductionBox: {[CardName.NUCLEAR_POWER]: {megacredits: 2, steel: 0, titanium: 0, plants: 0, energy: -1, heat: 0}}},
      ],
    });
    const out = foldCopiedProductionEffects(branch, (i) => (i === 0 ? CardName.MINE : CardName.NUCLEAR_POWER), prod);
    expect(out).to.deep.equal([
      {direction: 'gain', icon: 'megacredits', amount: 2, current: 3, resulting: 5, note: 'production'},
      {direction: 'gain', icon: 'steel', amount: 1, current: 1, resulting: 2, note: 'production'},
      {direction: 'cost', icon: 'energy', amount: 1, current: 0, resulting: -1, note: 'production'},
    ]);
  });

  it('a picked candidate ABSENT from the box map (bespoke produce) contributes nothing', () => {
    const out = foldCopiedProductionEffects(copyBranch(), () => CardName.PETS, prod);
    expect(out).to.be.undefined;
  });
});

/**
 * A ALWAYS ACTS ON THE FOCUSED ROW, so it must promise exactly one verb at a
 * time. The composer used to decide this inside the component, where nothing
 * could test it — and the answered target row drew a dimmed «Ⓐ Изменить выбор»
 * while the cursor sat on the commit rail, so the screen showed two Ⓐ verbs and
 * only one of them was true. The row's affordance and the command bar now read
 * the same decision, which is this one.
 */
describe('playPrimaryVerb — one button, one promise', () => {
  const READY = {kind: 'ready'} as const;

  it('promises PLAY only on the commit rail', () => {
    expect(playPrimaryVerb({focused: 'cta', primary: READY}))
      .to.deep.eq({label: 'Play now', enabled: true});
  });

  /** THE REGRESSION: with the cursor on the commit rail, no other row may be
   *  offering A. The verb for that focus is «Разыграть» and nothing else. */
  it('never promises CHANGE while the commit rail holds the cursor', () => {
    const verb = playPrimaryVerb({focused: 'cta', pickAnswered: true, primary: READY});
    expect(verb.label).to.eq('Play now');
    expect(verb.label).to.not.eq('Change');
  });

  it('promises CHANGE on an ANSWERED pick, SELECT on an empty one', () => {
    expect(playPrimaryVerb({focused: 'picker', pickAnswered: true, primary: READY}).label).to.eq('Change');
    expect(playPrimaryVerb({focused: 'picker', pickAnswered: false, primary: READY}).label).to.eq('Select');
  });

  /** The commit rail's verb follows the play STATE, so A never says «Разыграть»
   *  while something still blocks the play. */
  it('re-labels the commit rail for whatever actually blocks the play', () => {
    expect(playPrimaryVerb({focused: 'cta', primary: {kind: 'blocked-payment'}, paymentEditor: true})).to.deep.eq({label: 'Configure payment', enabled: true});
    expect(playPrimaryVerb({focused: 'cta', primary: {kind: 'blocked-payment'}}), 'one source: the bumpers mend it, A does nothing').to.deep.eq({label: 'Play now', enabled: false});
    expect(playPrimaryVerb({focused: 'cta', primary: {kind: 'need-preselect', rowIndex: 1}}).label).to.eq('Choose an option');
    const blocked = playPrimaryVerb({focused: 'cta', primary: {kind: 'blocked-requirement', reason: 'x'}});
    expect(blocked.enabled).to.eq(false);
  });

  it('advances toward the play on a stepper', () => {
    expect(playPrimaryVerb({focused: 'other', primary: READY})).to.deep.eq({label: 'Next', enabled: true});
    expect(playPrimaryVerb({focused: 'other', primary: READY, nextLeads: false}), 'nowhere to go on to').to.deep.eq({label: 'Next', enabled: false});
    expect(playPrimaryVerb({focused: 'none', primary: READY}), 'no row under the cursor').to.deep.eq({label: 'Next', enabled: false});
  });

  /** A on a VARIANT does one thing and says one thing: it SELECTS. «Далее» was
   *  the ambiguity — the press then read as «advance», and the next one landed
   *  on the commit rail. */
  it('promises SELECT on a variant — never «Далее», never the play', () => {
    const verb = playPrimaryVerb({focused: 'variant', primary: READY});
    expect(verb).to.deep.eq({label: 'Select', enabled: true});
    // …and it says the same on the option the player has already chosen: the
    // press is idempotent, so its promise must not change either.
    expect(playPrimaryVerb({focused: 'variant', pickAnswered: true, primary: READY}).label).to.eq('Select');
  });

  /** The command bar renders whatever this decided — so the two are one
   *  statement, not two that happen to agree today. */
  it('is what the command bar publishes on A', () => {
    const verb = playPrimaryVerb({focused: 'picker', pickAnswered: true, primary: READY});
    const hints = playComposerFootHints({
      sub: 'none', subIsCardList: false, hasRows: true, focusedKind: 'pick',
      paymentEditor: false, paymentReady: true,
      primaryLabel: verb.label, primaryEnabled: verb.enabled,
    } as PlayFootContext);
    const a = hints.find((h) => h.control === 'confirm');
    expect(a?.label).to.eq('Change');
  });
});

describe('delegateGrantFollowUpRow § separate — a SERIES of grants (P70 Colonial Envoys)', () => {
  it('N > 1 one by one: «N delegates one by one … you may add them to different resolutions»', () => {
    expect(delegateGrantFollowUpRow({count: 3, separate: true})).deep.eq({
      key: '${0} delegates one by one, after the play — you may add them to different resolutions', params: ['3'],
    });
  });

  it('a grant of N to ONE resolution keeps its words; a series of one is a lone grant', () => {
    expect(delegateGrantFollowUpRow({count: 3})).deep.eq({key: '${0} delegates to one resolution, after the play — chosen in the Parliament', params: ['3']});
    expect(delegateGrantFollowUpRow({count: 1, separate: true})).deep.eq({key: '1 delegate to a resolution, after the play — chosen in the Parliament'});
  });
});

describe('stepCandidatesAfterPicks — what the earlier picks leave of a step\'s list (#464 · #465)', () => {
  const cards = [{name: CardName.MINE}, {name: CardName.URBANIZED_AREA}, {name: CardName.DOMED_CRATER}];
  const step = {
    kind: 'input', input: {type: 'card'}, dedupeFromSteps: [0],
    candidatesAfter: {step: 0, byCard: {
      [CardName.MINE]: [CardName.URBANIZED_AREA, CardName.DOMED_CRATER], [CardName.URBANIZED_AREA]: [CardName.MINE],
    }},
  } as unknown as Parameters<typeof stepCandidatesAfterPicks>[1];
  const after = (chosen: CardName | undefined): Array<CardName> => stepCandidatesAfterPicks(cards, step, () => chosen).map((c) => c.name);

  it('nothing is ruled out while the earlier step is not answered', () => {
    expect(after(undefined)).to.deep.eq(cards.map((c) => c.name));
  });
  it('the card held there is not chosen twice, and a card the server rules out after it is no candidate', () => {
    expect(after(CardName.MINE)).to.deep.eq([CardName.URBANIZED_AREA, CardName.DOMED_CRATER]);
    expect(after(CardName.URBANIZED_AREA)).to.deep.eq([CardName.MINE]);
  });
  it('a first pick the server names nothing after leaves nothing — never the whole list', () => {
    expect(after(CardName.DOMED_CRATER)).to.deep.eq([]);
  });
});

describe('stepCandidatesAfterPayment — what the dialled payment leaves of a step that takes off a card (#484)', () => {
  const cards = [{name: CardName.DIRIGIBLES}, {name: CardName.EXTRACTOR_BALLOONS}];
  type Step = Parameters<typeof stepCandidatesAfterPayment>[1];
  const takes = (amount: number | undefined): Step => ({kind: 'input', input: {type: 'card'}, amount}) as unknown as Step;
  const left = (step: Step, floaters: number | undefined, held = 3): Array<CardName> =>
    stepCandidatesAfterPayment(cards, step, floaters === undefined ? {} : {floaters}, (unit) => unit === 'floaters' ? held : 0).map((c) => c.name);

  it('the holder whose last units pay is no candidate; one that keeps enough stays', () => {
    expect(left(takes(-1), undefined)).to.deep.eq([CardName.DIRIGIBLES, CardName.EXTRACTOR_BALLOONS]);
    expect(left(takes(-1), 2)).to.deep.eq([CardName.DIRIGIBLES, CardName.EXTRACTOR_BALLOONS]);
    expect(left(takes(-1), 3)).to.deep.eq([CardName.EXTRACTOR_BALLOONS]);
    expect(left(takes(-2), 2), 'the step takes two, one is left').to.deep.eq([CardName.EXTRACTOR_BALLOONS]);
  });
  it('a step that adds, or that says no amount, is not the payment\'s business', () => {
    expect(left(takes(1), 3)).to.have.length(2);
    expect(left(takes(undefined), 3)).to.have.length(2);
    expect(left(undefined, 3)).to.have.length(2);
  });
});
