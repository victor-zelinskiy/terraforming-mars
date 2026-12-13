import {expect} from 'chai';
import {startDeliveryInTheAir, startPressRefusal, startSceneCommands, StartPressSignals, StartSceneCommandState} from '@/client/console/consoleStartUi';
import {defaultDropPriority, planCommandRun} from '@/client/console/consoleCommandModel';

/**
 * The initial-setup command contract (the 2026-07 polish pass): the bottom
 * command bar is the ONE controller-hint surface, and every hint must match
 * its handler exactly —
 *  - A carries its context-exact verb (Select / Deselect / the launch), and
 *    is ABSENT while the pick limit blocks the focused card;
 *  - LB / RB are the symmetric step navigation (RB gated on step validity,
 *    absent on the summary — starting the game is ONLY the A commit);
 *  - RT / LT never appear anywhere in the setup;
 *  - no generic «Навигация» hint.
 */

function state(overrides: Partial<StartSceneCommandState>): StartSceneCommandState {
  return {
    dealActive: false,
    mode: 'wizard',
    onSummary: false,
    singlePick: false,
    focusedPicked: false,
    canPickFocused: true,
    hasCards: true,
    stepComplete: false,
    hasPrevStep: false,
    launchVerb: 'Begin the game',
    launches: true,
    wizardReady: true,
    awaiting: false,
    payBeat: false,
    ceremonyVerb: 'Play now',
    hasFocusables: true,
    firstAction: 'off',
    ...overrides,
  };
}

function labelOf(cmds: ReturnType<typeof startSceneCommands>, control: string): string | undefined {
  return cmds.find((c) => c.control === control)?.label;
}

describe('consoleStartUi (initial-setup command contract)', () => {
  it('never advertises LB/RB or a generic Navigate anywhere in the setup', () => {
    const shapes: Array<StartSceneCommandState> = [
      state({}),
      state({focusedPicked: true, canPickFocused: false}),
      state({canPickFocused: false}),
      state({singlePick: true}),
      state({onSummary: true}),
      state({mode: 'ceremony'}),
      state({mode: 'ceremony', payBeat: true}),
      state({dealActive: true}),
    ];
    for (const s of shapes) {
      const cmds = startSceneCommands(s);
      expect(cmds.some((c) => c.control === 'bumperR' || c.control === 'bumperL'),
        JSON.stringify(s)).to.eq(false);
      expect(cmds.some((c) => c.label === 'Navigate'), JSON.stringify(s)).to.eq(false);
    }
  });

  it('A is context-exact on a multi-pick step: Select / Deselect / absent at the limit', () => {
    // Unpicked + pickable → Select.
    expect(labelOf(startSceneCommands(state({})), 'confirm')).to.eq('Select');
    // Picked → Deselect (even while further picks are possible).
    expect(labelOf(startSceneCommands(state({focusedPicked: true})), 'confirm')).to.eq('Deselect');
    // Unpicked at the limit → NO A at all (X stays; the rail explains).
    const blocked = startSceneCommands(state({canPickFocused: false}));
    expect(blocked.some((c) => c.control === 'confirm')).to.eq(false);
    expect(labelOf(blocked, 'secondary')).to.eq('Inspect');
  });

  it('a single-pick step (corp / CEO) always offers A Select (select replaces)', () => {
    expect(labelOf(startSceneCommands(state({singlePick: true, canPickFocused: false})), 'confirm')).to.eq('Select');
  });

  it('LT/RT are the step navigation: LT only past step 1, RT gated on validity', () => {
    const first = startSceneCommands(state({hasPrevStep: false, stepComplete: false}));
    expect(first.some((c) => c.control === 'triggerL')).to.eq(false);
    const rt = first.find((c) => c.control === 'triggerR');
    expect(rt?.label).to.eq('Next step');
    expect(rt?.enabled).to.eq(false);

    const mid = startSceneCommands(state({hasPrevStep: true, stepComplete: true}));
    expect(labelOf(mid, 'triggerL')).to.eq('Prev step');
    expect(mid.find((c) => c.control === 'triggerR')?.enabled).to.eq(true);
  });

  it('a bar too narrow for the step keeps its way FORWARD: RT outlasts LT and X (CI\'s bottle, game 445)', () => {
    const cmds = startSceneCommands(state({hasPrevStep: true, stepComplete: true, focusedPicked: true}));
    // Every hint the same width — the tie the narrow bar met: one of five has to go, then two.
    const entries = cmds.map((c) => ({width: 5, keep: c.control === 'confirm' || c.control === 'back', dropPriority: c.priority ?? defaultDropPriority(c.control)}));
    const keptOf = (budget: number) => planCommandRun(entries, budget / 2, budget / 2).kept.map((i) => cmds[i].control);
    expect(keptOf(20), 'four of five fit').to.include('triggerR').and.not.include('triggerL');
    expect(keptOf(15), 'three of five fit').to.deep.eq(['confirm', 'triggerR', 'back']);
  });

  it('the summary: A carries the launch verb, RT does not exist', () => {
    const cmds = startSceneCommands(state({onSummary: true}));
    const a = cmds.find((c) => c.control === 'confirm');
    expect(a?.label).to.eq('Begin the game');
    expect(a?.enabled).to.eq(true);
    expect(a?.highlight).to.eq(true);
    expect(cmds.some((c) => c.control === 'triggerR')).to.eq(false);
    expect(labelOf(cmds, 'triggerL')).to.eq('Prev step');
    expect(labelOf(cmds, 'back')).to.eq('Minimize');
  });

  it('the summary while others still pick: the submit verb, no launch highlight', () => {
    const cmds = startSceneCommands(state({onSummary: true, launchVerb: 'Submit your choice', launches: false}));
    const a = cmds.find((c) => c.control === 'confirm');
    expect(a?.label).to.eq('Submit your choice');
    expect(a?.highlight).to.eq(false);
  });

  it('an invalid summary disables A (never hides the commit)', () => {
    const a = startSceneCommands(state({onSummary: true, wizardReady: false})).find((c) => c.control === 'confirm');
    expect(a?.enabled).to.eq(false);
    expect(a?.highlight).to.eq(false);
  });

  it('the deal cinematic advertises ONLY the skip', () => {
    expect(startSceneCommands(state({dealActive: true}))).to.deep.eq([{control: 'confirm', label: 'Skip'}]);
  });

  it('the ceremony: A verb + Inspect gated on an actionable focus; the pay beat is one press', () => {
    const cmds = startSceneCommands(state({mode: 'ceremony', ceremonyVerb: 'Play now'}));
    expect(labelOf(cmds, 'confirm')).to.eq('Play now');
    expect(labelOf(cmds, 'secondary')).to.eq('Inspect');
    const pay = startSceneCommands(state({mode: 'ceremony', payBeat: true}));
    expect(pay.map((c) => c.label)).to.deep.eq(['Pay', 'Minimize']);
  });
  /**
   * SENT — the setup is confirmed and the table is still finishing. Nothing
   * is asked of this player, so the bar must not advertise a verb that does
   * nothing: only the inspect (base behaviour) and «свернуть».
   */
  it('the WAITING summary offers no verb it cannot honour — inspect + minimize only', () => {
    const cmds = startSceneCommands(state({onSummary: true, awaiting: true}));
    expect(cmds.map((c) => c.control)).to.deep.eq(['secondary', 'back']);
    expect(labelOf(cmds, 'confirm'), 'A must not claim a press that does nothing').to.be.undefined;
    expect(labelOf(cmds, 'back')).to.eq('Minimize');
  });

  /**
   * CAMPAIGN: THE LEGACY OVERVIEW door (R3) exists on EVERY wizard page —
   * the card steps, the summary AND the sent-and-awaiting summary (the read
   * informs the picks, so it may never be page-gated) — and never outside
   * the wizard. The open overview owns the bar: X inspect + B one level back.
   */
  it('R3 «Наследие» is advertised on every wizard page when legacy exists', () => {
    for (const shape of [
      state({legacyAvailable: true}),
      state({legacyAvailable: true, onSummary: true}),
      state({legacyAvailable: true, onSummary: true, awaiting: true}),
    ]) {
      expect(labelOf(startSceneCommands(shape), 'stickR'), JSON.stringify(shape)).to.eq('Legacy');
    }
    // No legacy → no door; and the ceremony never advertises it.
    expect(startSceneCommands(state({})).some((c) => c.control === 'stickR')).to.eq(false);
    expect(startSceneCommands(state({mode: 'ceremony', legacyAvailable: true}))
      .some((c) => c.control === 'stickR')).to.eq(false);
  });

  it('the open legacy overview owns the bar: inspect + one-level Back only', () => {
    const cmds = startSceneCommands(state({legacyAvailable: true, legacyOverview: true}));
    expect(cmds.map((c) => c.control)).to.deep.eq(['secondary', 'back']);
    expect(labelOf(cmds, 'back'), 'B is ONE logical level, never the workspace minimize').to.eq('Back');
    // …from the summary and the awaiting summary too — the stage is the same.
    const fromAwait = startSceneCommands(state({legacyAvailable: true, legacyOverview: true, onSummary: true, awaiting: true}));
    expect(fromAwait.map((c) => c.control)).to.deep.eq(['secondary', 'back']);
  });

  it('«Тендеры» (§19): the DOOR is L3 on every page — LIT where a tender executes; the LIST owns the bar (A disabled elsewhere); a CONFIRM is A / B; a MODE owns the bar (pick · RT commit · LT / B out)', () => {
    const quiet = startSceneCommands(state({tenderDoor: {ready: 0}, stepComplete: true, legacyAvailable: true}));
    const door = quiet.find((c) => c.control === 'stickL');
    expect(door, 'the door stands on every page').to.deep.include({label: 'Tenders'});
    expect(door?.highlight, 'nothing executes here — the door is quiet').to.not.eq(true);
    expect(quiet.map((c) => c.control).indexOf('stickL'), 'the left door before the right one').to.be.lessThan(quiet.map((c) => c.control).indexOf('stickR'));
    const lit = startSceneCommands(state({tenderDoor: {ready: 2}, stepComplete: true}));
    expect(lit.find((c) => c.control === 'stickL'), 'LIT — a short label, the glyph hot').to.deep.include({label: 'Tenders', highlight: true});
    const onSummary = startSceneCommands(state({tenderDoor: {ready: 0}, onSummary: true, wizardReady: true}));
    expect(onSummary.some((c) => c.control === 'stickL'), 'the summary reads the door too').to.eq(true);
    const list = startSceneCommands(state({tenderList: {enabled: false}, tenderDoor: {ready: 1}}));
    expect(list.map((c) => c.control)).to.deep.eq(['confirm', 'secondary', 'back']);
    expect(list.find((c) => c.control === 'confirm')?.enabled, 'a certificate of another page: DISABLED, never hidden').to.eq(false);
    expect(labelOf(list, 'back')).to.eq('Back');
    // THE ACTIVATION SHEET (§20): the tender's ONE verb on A; a tag sheet picks on A and commits on RT; B one level back.
    const sheet = startSceneCommands(state({tenderSheet: {verb: 'Execute the tender', enabled: true, tag: false, pickLabel: '', pickEnabled: false}, tenderList: {enabled: true}}));
    expect(sheet.map((c) => c.control), 'the sheet outranks the list under it').to.deep.eq(['confirm', 'secondary', 'back']);
    expect(sheet.find((c) => c.control === 'confirm')).to.deep.include({label: 'Execute the tender', highlight: true});
    expect(labelOf(sheet, 'back')).to.eq('Back');
    const tagSheet = startSceneCommands(state({tenderSheet: {verb: 'Request the three cards', enabled: false, tag: true, pickLabel: 'Choose this tag', pickEnabled: true}}));
    expect(tagSheet.map((c) => c.control)).to.deep.eq(['confirm', 'triggerR', 'secondary', 'back']);
    expect(tagSheet.find((c) => c.control === 'triggerR')?.enabled, 'RT waits for a named tag').to.eq(false);
    const confirm =startSceneCommands(state({tenderMode: {kind: 'confirm', commitLabel: 'Execute the tender', canCommit: true, pickLabel: '', pickEnabled: false}}));
    expect(confirm.map((c) => c.control)).to.deep.eq(['confirm', 'secondary', 'back']);
    expect(labelOf(confirm, 'confirm')).to.eq('Execute the tender');
    expect(labelOf(confirm, 'back')).to.eq('Cancel the tender');
    const review = startSceneCommands(state({tenderMode: {kind: 'review', commitLabel: 'Redeal the rest', canCommit: true, pickLabel: 'Keep this card', pickEnabled: true}}));
    expect(review.map((c) => c.control)).to.deep.eq(['confirm', 'triggerR', 'secondary', 'back']);
    expect(labelOf(review, 'triggerR')).to.eq('Redeal the rest');
    expect(labelOf(review, 'back')).to.eq('Cancel the exchange');
    const restructure = startSceneCommands(state({tenderMode: {kind: 'restructure', commitLabel: 'Choose the candidate that joins', canCommit: false, pickLabel: 'Into the lineage', pickEnabled: true}}));
    expect(restructure.map((c) => c.control), 'no decline — the cards are drawn').to.deep.eq(['confirm', 'triggerR', 'secondary', 'back']);
    expect(restructure.find((c) => c.control === 'triggerR')?.enabled, 'RT waits for a whole lineage').to.eq(false);
    expect(labelOf(restructure, 'triggerR'), 'RT names what is missing').to.eq('Choose the candidate that joins');
    expect(labelOf(restructure, 'back'), 'B only folds the workspace').to.eq('Minimize');
    const request = startSceneCommands(state({tenderMode: {kind: 'tag', commitLabel: 'Request the three cards', canCommit: false, pickLabel: 'Choose this tag', pickEnabled: true}}));
    expect(request.map((c) => c.control)).to.deep.eq(['confirm', 'triggerR', 'secondary', 'back']);
    expect(request.find((c) => c.control === 'triggerR')?.enabled, 'RT waits for a named tag').to.eq(false);
    expect(labelOf(request, 'back')).to.eq('Cancel the request');
    // The legacy stage is a read again: X and one-level B, no tender verb.
    const stage = startSceneCommands(state({legacyAvailable: true, legacyOverview: true}));
    expect(stage.map((c) => c.control)).to.deep.eq(['secondary', 'back']);
  });

  /**
   * THE FIRST-ACTION STAGE — the deployment's conditional last stage.  /**
   * THE FIRST-ACTION STAGE — the deployment's conditional last stage. The
   * waiting state must never advertise an active CTA (the action cannot be
   * performed until the player's turn arrives); READY carries the ONE clear
   * A verb; the rise / the submit round trip go honestly quiet.
   */
  it('the first-action WAIT advertises no A at all — inspect + minimize only', () => {
    const cmds = startSceneCommands(state({mode: 'ceremony', firstAction: 'waiting'}));
    expect(cmds.map((c) => c.control)).to.deep.eq(['secondary', 'back']);
    expect(labelOf(cmds, 'confirm'), 'no active CTA while the action cannot be performed').to.be.undefined;
  });

  it('the first-action READY carries the one highlighted CTA', () => {
    const cmds = startSceneCommands(state({mode: 'ceremony', firstAction: 'ready'}));
    const a = cmds.find((c) => c.control === 'confirm');
    expect(a?.label).to.eq('Take first action');
    expect(a?.highlight).to.eq(true);
    expect(labelOf(cmds, 'back')).to.eq('Minimize');
  });

  it('several owed corporations: the READY stage advertises the LB/RB choice, the wait does not', () => {
    const ready = startSceneCommands(state({mode: 'ceremony', firstAction: 'ready', firstActionChoice: true}));
    const choice = ready.find((c) => c.control === 'bumperL');
    expect(choice?.label).to.eq('Other corporation');
    // The CTA still leads the bar — the choice is an option beside it.
    expect(ready[0]?.control).to.eq('confirm');
    const waiting = startSceneCommands(state({mode: 'ceremony', firstAction: 'waiting', firstActionChoice: false}));
    expect(waiting.some((c) => c.control === 'bumperL')).to.be.false;
  });

  it('a first action the TABLE answers (TR81): R3 «Эффекты» is advertised while the door may open — never otherwise', () => {
    const open = startSceneCommands(state({mode: 'ceremony', firstAction: 'ready', firstActionEffects: true}));
    expect(labelOf(open, 'stickR')).to.eq('Effects');
    expect(open[0]?.control, 'the CTA still leads the bar').to.eq('confirm');
    const closed = startSceneCommands(state({mode: 'ceremony', firstAction: 'ready'}));
    expect(closed.some((c) => c.control === 'stickR')).to.be.false;
  });

  it('a queue Prelude the TABLE answers (TR82): R3 «Эффекты» stands beside the play verb — never otherwise', () => {
    const open = startSceneCommands(state({mode: 'ceremony', hasFocusables: true, queueEffects: true}));
    expect(labelOf(open, 'stickR')).to.eq('Effects');
    expect(open[0]?.control, 'the play verb still leads the bar').to.eq('confirm');
    const closed = startSceneCommands(state({mode: 'ceremony', hasFocusables: true}));
    expect(closed.some((c) => c.control === 'stickR')).to.be.false;
  });

  it('the first-action BUSY beat (rise / submit) goes honestly quiet', () => {
    expect(startSceneCommands(state({mode: 'ceremony', firstAction: 'busy'}))).to.deep.eq([]);
  });

  it('the first-action stage outranks the generic ceremony verb', () => {
    const cmds = startSceneCommands(state({mode: 'ceremony', firstAction: 'ready', hasFocusables: false}));
    expect(labelOf(cmds, 'confirm')).to.eq('Take first action');
  });

  /**
   * THE BONUS-ACTION STAGE — a prelude granted actions the workspace cannot
   * host, so the one press HANDS THE SCREEN to the board. The verb therefore
   * names the DESTINATION: «Выполнить» would read as «this press performs the
   * action», and the press performs nothing — it moves the player.
   */
  it('the bonus-action READY carries a CTA that names where the press GOES', () => {
    const cmds = startSceneCommands(state({mode: 'ceremony', bonusAction: 'ready'}));
    const a = cmds.find((c) => c.control === 'confirm');
    expect(a?.label).to.eq('Go to the board');
    expect(a?.highlight).to.eq(true);
    expect(labelOf(cmds, 'back'), 'B stays the ordinary minimize').to.eq('Minimize');
  });

  it('the bonus-action WAIT advertises no A at all', () => {
    const cmds = startSceneCommands(state({mode: 'ceremony', bonusAction: 'waiting'}));
    expect(cmds.map((c) => c.control)).to.deep.eq(['secondary', 'back']);
  });

  it('the bonus stage outranks the first-action stage (the bonuses are taken first)', () => {
    // Head Start grants the actions «immediately»; when a corporation also owes
    // its opening move, that move is served ON THE BOARD as one of them.
    const cmds = startSceneCommands(state({
      mode: 'ceremony', bonusAction: 'ready', firstAction: 'ready',
    }));
    expect(labelOf(cmds, 'confirm')).to.eq('Go to the board');
  });

  it('no bonus stage → the first-action stage is untouched', () => {
    const cmds = startSceneCommands(state({mode: 'ceremony', bonusAction: 'off', firstAction: 'ready'}));
    expect(labelOf(cmds, 'confirm')).to.eq('Take first action');
  });

  it('a focused GAIN row relabels A to «Получить» on BOTH stages', () => {
    // The cursor stands on a claimable gain (Head Start's «до или после») —
    // the A the bar advertises must be the A the press performs.
    expect(labelOf(startSceneCommands(state({
      mode: 'ceremony', bonusAction: 'ready', stageGainFocused: true,
    })), 'confirm')).to.eq('Claim now');
    expect(labelOf(startSceneCommands(state({
      mode: 'ceremony', firstAction: 'ready', stageGainFocused: true,
    })), 'confirm')).to.eq('Claim now');
    // …and never off the rows: the stage CTA keeps its own verb.
    expect(labelOf(startSceneCommands(state({
      mode: 'ceremony', bonusAction: 'ready', stageGainFocused: false,
    })), 'confirm')).to.eq('Go to the board');
  });

  it('a gain worth NOTHING right now offers no press — taking it would spend it for zero', () => {
    const confirmOf = (empty: boolean) => startSceneCommands(state({
      mode: 'ceremony', bonusAction: 'ready', stageGainFocused: true, stageGainEmpty: empty,
    })).find((c) => c.control === 'confirm');
    expect(confirmOf(true)?.enabled).to.eq(false);
    expect(confirmOf(false)?.enabled).to.eq(true);
  });

  /**
   * THE RISK STAGE — A was pressed on a prelude whose effect cannot resolve.
   * The press did NOT commit; it opened the stage that explains why. The bar
   * must now say exactly what the next input does, in the SAME words the
   * warning uses, because the defect being fixed here was two true sentences
   * that together meant something false: «Сначала разыграйте другой пролог»
   * over «A — Подтвердить» reads as «press A to go to the other prelude».
   */
  it('the risk stage names the LOSS on A and «back to selection» on B', () => {
    const cmds = startSceneCommands(state({
      mode: 'ceremony', riskCommitLabel: 'Play with no effect', riskHold: true,
    }));
    expect(cmds.map((c) => c.control)).to.deep.eq(['confirm', 'secondary', 'back']);
    expect(labelOf(cmds, 'confirm')).to.eq('Play with no effect');
    expect(labelOf(cmds, 'back')).to.eq('Back to selection');
  });

  it('…and the verb is never a generic confirmation', () => {
    for (const label of ['Play with no effect', 'Play anyway']) {
      const a = startSceneCommands(state({mode: 'ceremony', riskCommitLabel: label}))
        .find((c) => c.control === 'confirm');
      expect(a?.label, 'the commit verb must name what is lost').to.eq(label);
      expect(['Confirm', 'Press again to confirm', 'Play now'],
        'a generic verb beside an order-dependency warning is the whole bug')
        .to.not.include(a?.label);
    }
  });

  it('a HELD commit is advertised as held (the ring), a tapped one is not', () => {
    const held = startSceneCommands(state({
      mode: 'ceremony', riskCommitLabel: 'Play with no effect', riskHold: true,
    })).find((c) => c.control === 'confirm');
    expect(held?.hold).to.eq(true);
    const tapped = startSceneCommands(state({
      mode: 'ceremony', riskCommitLabel: 'Play anyway', riskHold: false,
    })).find((c) => c.control === 'confirm');
    expect(tapped?.hold).to.eq(false);
  });

  it('the risk stage never earns the launch highlight (a lost effect is not what the game waits for)', () => {
    const a = startSceneCommands(state({mode: 'ceremony', riskCommitLabel: 'Play with no effect'}))
      .find((c) => c.control === 'confirm');
    expect(a?.highlight).to.be.undefined;
  });

  it('the risk stage yields to the beats that own the bar outright (pay / first action)', () => {
    expect(startSceneCommands(state({
      mode: 'ceremony', riskCommitLabel: 'Play with no effect', payBeat: true,
    })).map((c) => c.label)).to.deep.eq(['Pay', 'Minimize']);
    expect(labelOf(startSceneCommands(state({
      mode: 'ceremony', riskCommitLabel: 'Play with no effect', firstAction: 'ready',
    })), 'confirm')).to.eq('Take first action');
  });
});

/**
 * THE ONE GATE OF A DEPLOYMENT PRESS (`startPressRefusal`): a press is honoured only when what it would start can
 * happen — never a hero lift or a delivery cascade for a submit the transport is going to drop.
 */
/*
 * «DELIVERED» IS ONE ANSWER FOR THE GATE AND THE ADMISSION (issue #87). The gate read the delivery ledger by NAME; the
 * admission's `card-arrival` block reads the flights. A name leaves the ledger at its touchdown, the flight lives
 * through the landing's tail — and in that tail the next question was still held while the gate said «delivered».
 */
describe('startDeliveryInTheAir — nothing is delivered while anything is in the air', () => {
  it('the episode pending, or any flight in the air — either holds the legacy press', () => {
    expect(startDeliveryInTheAir(true, 0)).to.eq(true);
    expect(startDeliveryInTheAir(false, 2), 'the tail of a landing: the names are released, the flights are not').to.eq(true);
    expect(startDeliveryInTheAir(false, 0)).to.eq(false);
  });

  it('…and through the gate: a press on «Наследие» in a landing\'s tail is refused as «delivery»', () => {
    const open: StartPressSignals = {
      heroActive: false, ceremony: true, shellRevealed: true, embedPresenting: false, queueArriving: false,
      requestInProgress: false, deliveryPending: startDeliveryInTheAir(false, 1),
    };
    expect(startPressRefusal('legacy', open)).to.eq('delivery');
    expect(startPressRefusal('prelude', open), 'another row\'s press does not wait for the dock').to.be.undefined;
    expect(startPressRefusal('legacy', {...open, deliveryPending: startDeliveryInTheAir(false, 0)})).to.be.undefined;
  });
});

describe('startPressRefusal — why a deployment press is refused', () => {
  const open: StartPressSignals = {
    heroActive: false, ceremony: true, shellRevealed: true, embedPresenting: false, queueArriving: false,
    requestInProgress: false, deliveryPending: false,
  };

  it('honours a press when nothing stands in its way', () => {
    expect(startPressRefusal('prelude', open)).to.be.undefined;
    expect(startPressRefusal('legacy', open)).to.be.undefined;
  });

  it('a hero in flight outranks everything, in the wizard too (never a double arm)', () => {
    expect(startPressRefusal('corp', {...open, heroActive: true})).to.eq('hero');
    expect(startPressRefusal('corp', {...open, heroActive: true, ceremony: false})).to.eq('hero');
  });

  it('the shell gates apply to the ceremony only: unrevealed / an embedded outcome presenting / a card still arriving', () => {
    expect(startPressRefusal('prelude', {...open, shellRevealed: false})).to.eq('shell');
    expect(startPressRefusal('prelude', {...open, embedPresenting: true})).to.eq('shell');
    expect(startPressRefusal('prelude', {...open, queueArriving: true})).to.eq('shell');
    expect(startPressRefusal('prelude', {...open, ceremony: false, shellRevealed: false, requestInProgress: true})).to.be.undefined;
  });

  it('a BUSY funnel refuses every ceremony press — the submit would be dropped and its cinematic would fly for nothing', () => {
    expect(startPressRefusal('prelude', {...open, requestInProgress: true})).to.eq('request');
    expect(startPressRefusal('pay', {...open, requestInProgress: true})).to.eq('request');
    expect(startPressRefusal('legacy', {...open, requestInProgress: true})).to.eq('request');
  });

  it('the carried cards wait for the bought cards\' delivery; every other press does not', () => {
    expect(startPressRefusal('legacy', {...open, deliveryPending: true})).to.eq('delivery');
    expect(startPressRefusal('prelude', {...open, deliveryPending: true})).to.be.undefined;
    expect(startPressRefusal('corp', {...open, deliveryPending: true})).to.be.undefined;
  });

  it('THE BAR NAMES THE WAIT: a blocked press dims A and says why — «Performing…» for the busy funnel, «Cards arriving…» for the delivery; X and B stay', () => {
    const busy = startSceneCommands(state({mode: 'ceremony', pressBlocked: 'request'}));
    expect(busy.find((c) => c.control === 'confirm')).to.deep.include({label: 'Performing…', enabled: false});
    expect(busy.map((c) => c.control)).to.deep.eq(['confirm', 'secondary', 'back']);
    const arriving = startSceneCommands(state({mode: 'ceremony', pressBlocked: 'delivery', queueEffects: true}));
    expect(arriving.find((c) => c.control === 'confirm')).to.deep.include({label: 'Cards arriving…', enabled: false});
    expect(arriving.map((c) => c.control)).to.deep.eq(['confirm', 'secondary', 'stickR', 'back']);
    // The shell's own gate renames nothing — the stage it belongs to already reads it.
    expect(labelOf(startSceneCommands(state({mode: 'ceremony', pressBlocked: 'shell'})), 'confirm')).to.eq('Play now');
    // …and the pay beat reads the busy funnel the same way (the press right after the corporation's landing), its own
    // bar otherwise untouched.
    expect(startSceneCommands(state({mode: 'ceremony', pressBlocked: 'request', payBeat: true})).map((c) => [c.label, c.enabled])).to.deep.eq([['Performing…', false], ['Minimize', undefined]]);
    expect(startSceneCommands(state({mode: 'ceremony', pressBlocked: 'delivery', payBeat: true})).map((c) => c.label)).to.deep.eq(['Pay', 'Minimize']);
  });

  /**
   * A PLAYED CARD'S TRANSACTION IS A WAIT THE BAR NAMES (FREEZE ZERO stage 8 — `console-start-legacy-quick-press` on
   * the box, 3 of 3). This line once read «the hero's gate renames nothing — its stage reads it»: the shell's quiet rung
   * covers the hero's scene only from the lift on (`playedHeroHolding`, never while the submit is in flight), and the
   * campaign merge's landing scene stood under an offered «Оплатить» while the pad hurried it with the press. A press
   * the gate refuses as `hero` is named like the busy funnel's — on the pay beat too.
   */
  it('THE HERO\'S WAIT IS NAMED: a press refused while a played card\'s transaction stands dims A and reads «Performing…»', () => {
    expect(startSceneCommands(state({mode: 'ceremony', pressBlocked: 'hero'})).find((c) => c.control === 'confirm'))
      .to.deep.include({label: 'Performing…', enabled: false});
    expect(startSceneCommands(state({mode: 'ceremony', pressBlocked: 'hero', payBeat: true})).map((c) => [c.label, c.enabled]))
      .to.deep.eq([['Performing…', false], ['Minimize', undefined]]);
  });
});
