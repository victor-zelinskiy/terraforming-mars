import {expect} from 'chai';
import {taskFor, ConsoleTask, TaskKind} from '@/client/console/consoleTaskRouter';
import {consoleTaskSummary, GENERIC_KICKER} from '@/client/console/consoleTaskSummary';
import {PlayerViewModel} from '@/common/models/PlayerModel';

/* Synthetic playerViews — only the fields the router + summary read. */
function view(wf: any, hand: Array<string> = [], srr: Array<string> = []): PlayerViewModel {
  return {
    waitingFor: wf,
    cardsInHand: hand.map((name) => ({name})),
    thisPlayer: {selfReplicatingRobotsCards: srr.map((name) => ({name}))},
  } as unknown as PlayerViewModel;
}

function summaryOf(wf: any, hand: Array<string> = [], srr: Array<string> = []) {
  const v = view(wf, hand, srr);
  const task = taskFor(v) as ConsoleTask;
  return consoleTaskSummary(task, v);
}

function textOf(ask: any): string {
  return typeof ask === 'string' ? ask : ask.message;
}

/**
 * The SAME prompt shapes the router's CTS-2 table classifies — re-walked here
 * so a routing change and a copy change can never drift apart. Every row must
 * produce a SPECIFIC kicker (the whole point of the rework); only the honest
 * `unknown` guard may fall back to the generic one.
 */
const ROWS: Array<{row: string, wf: any, hand?: Array<string>, srr?: Array<string>, kicker: string}> = [
  {row: 'action menu', wf: {type: 'or', title: 'Take your first action', options: []}, kicker: 'Your turn'},
  {row: 'placement', wf: {type: 'space', title: 'Select space for city tile', spaces: []}, kicker: 'Tile placement'},
  {row: 'generic or', wf: {type: 'or', title: 'Choose an option', options: []}, kicker: 'Choice'},
  {row: 'WGT or', wf: {type: 'or', title: 'Select action for World Government Terraforming', options: [], worldGovernmentPrompt: {source: 'solar-phase'}}, kicker: 'Government Support'},
  {row: 'option confirm', wf: {type: 'option', title: 'Confirm'}, kicker: 'Confirmation'},
  {row: 'player target', wf: {type: 'player', title: 'Select player'}, kicker: 'Choose a player'},
  {row: 'amount', wf: {type: 'amount', title: 'Select amount'}, kicker: 'Amount'},
  {row: 'hydro delta amount', wf: {type: 'deltaProject', title: 'Spend energy'}, kicker: 'Mars Hydronetwork'},
  {row: 'resource', wf: {type: 'resource', title: 'Select resource'}, kicker: 'Resource'},
  {row: 'resources', wf: {type: 'resources', title: 'Distribute'}, kicker: 'Distribute resources'},
  {row: 'productionToLose', wf: {type: 'productionToLose', title: 'Lose production'}, kicker: 'Production loss'},
  {row: 'payment', wf: {type: 'payment', title: 'Pay'}, kicker: 'Payment'},
  {row: 'draft pick', wf: {type: 'card', title: 'Select a card to keep', buttonLabel: 'Keep', cards: [{name: 'Birds'}]}, kicker: 'Draft'},
  {row: 'draft wait', wf: {type: 'card', title: 'You can change…', optional: true, buttonLabel: 'Select', cards: [{name: 'Birds'}]}, kicker: 'Draft'},
  {row: 'research buy', wf: {type: 'card', title: 'Select cards to buy', buttonLabel: 'Buy', buyMode: true, cards: [{name: 'Birds'}]}, kicker: 'Purchase'},
  {row: 'hand select', wf: {type: 'card', title: 'Select a card to discard', buttonLabel: 'Discard', cards: [{name: 'Birds'}]}, hand: ['Birds'], kicker: 'Cards in hand'},
  {row: 'card target', wf: {type: 'card', title: 'Select card to add microbe', buttonLabel: 'Add', cards: [{name: 'Tardigrades'}]}, kicker: 'Card target'},
  {row: 'deck keep-some', wf: {type: 'card', title: 'Select 2 card(s) to keep', buttonLabel: 'Select', cards: [{name: 'Birds'}, {name: 'Tardigrades'}], deckPickPrompt: {revealed: 2, min: 2, max: 2, origin: 'deck', mode: 'keep'}}, kicker: 'Card draw'},
  {row: 'discard-pile keep-some', wf: {type: 'card', title: 'Select 1 card(s) to keep', buttonLabel: 'Select', cards: [{name: 'Birds'}], deckPickPrompt: {revealed: 1, min: 1, max: 1, origin: 'discard', mode: 'keep'}}, kicker: 'From the discard pile'},
  {row: 'play from hand', wf: {type: 'projectCard', title: 'Play a card from hand', cards: [{name: 'Birds'}]}, hand: ['Birds'], kicker: 'Play project card'},
  {row: 'std project', wf: {type: 'projectCard', title: 'Play a standard project', cards: [{name: 'Power Plant:SP'}]}, kicker: 'Standard project'},
  {row: 'colony', wf: {type: 'colony', title: 'Select colony', coloniesModel: []}, kicker: 'Colony'},
  // The DELIVERY of a colony bonus another player's trade paid the viewer:
  // the announcement must name the EVENT, never the button.
  {row: 'colony bonus collect', wf: {type: 'option', title: 'Collect 1 card(s) from Miranda', colonyBonusPrompt: {colonyName: 'Miranda', cards: 1, index: 1, total: 1}}, kicker: 'Colony bonus'},
  {row: 'award funding', wf: {type: 'or', title: 'Fund an award', options: [], awardFundingPrompt: {free: true}}, kicker: 'Award sponsorship'},
  {row: 'initial draft', wf: {type: 'initialCards', title: 'Select initial cards'}, kicker: 'Start of the game'},
  {row: 'corp first action', wf: {type: 'or', title: 'Take first action of X', options: [], startGamePrompt: {kind: 'corporationInitialAction'}}, kicker: 'First corporation action'},
  {row: 'start: corp play', wf: {type: 'card', title: 'Play your corporation', cards: [], startGamePrompt: {kind: 'corporationPlay'}}, kicker: 'Corporation'},
  {row: 'start: corp pay', wf: {type: 'card', title: 'Pay for your cards', cards: [], startGamePrompt: {kind: 'corporationPay'}}, kicker: 'Payment'},
  {row: 'start: prelude', wf: {type: 'card', title: 'Select prelude card to play', cards: [], startGamePrompt: {kind: 'preludeSelection', preludeMode: 'hand'}}, kicker: 'Prelude'},
  {row: 'start: merger corp', wf: {type: 'card', title: 'Select corporation', cards: [], startGamePrompt: {kind: 'corporationSelection'}}, kicker: 'Corporation'},
  // DIEGETIC: «Арес» is a box, not a thing on the board.
  {row: 'ares global', wf: {type: 'aresGlobalParameters', title: 'Shift'}, kicker: 'Planetary events'},
  {row: 'venus bonus', wf: {type: 'and', title: 'Gain 2', options: [], venusBonusPrompt: {kind: 'standard', baseCount: 2}}, kicker: 'Venus bonus'},
  {row: 'spend heat', wf: {type: 'and', title: 'Spend 6 heat', options: [], spendHeatPrompt: {amount: 6}}, kicker: 'Spend heat'},
  // The Parliament's chairman-seat pick (Turmoil Redux) — routed on the vote marker, never the title.
  {row: 'parliament seat pick', wf: {type: 'party', title: 'Select party', votePrompt: {source: 'chairman-seat', cost: 0}}, kicker: 'Parliament'},
  // A DELEGATE GRANT (Turmoil Redux — the Venus tile): the same input type, its own marker; the plate names the Parliament, A opens the vote.
  {row: 'parliament delegate grant', wf: {type: 'party', title: 'Add 2 delegates to a resolution', votePrompt: {source: 'grant', cost: 0, count: 2, printed: 2}}, kicker: 'Parliament'},
  // The sitting's confirmation (Turmoil Redux, the soft gates) — routed on the phase marker; the plate names the Parliament, A opens the sitting.
  {row: 'parliament confirmation', wf: {type: 'option', title: 'The Mars Parliament of generation 2 adjourns', parliamentPhasePrompt: {stage: 'close', generation: 2, final: false, seq: 1}}, kicker: 'Parliament'},
  {row: 'chairman-quest gate', wf: {type: 'option', title: 'You completed the chairman quest', chairmanQuestPrompt: {generation: 3}}, kicker: 'Parliament'},
];

describe('consoleTaskSummary (no prompt is ever a bare «awaiting decision»)', () => {
  for (const r of ROWS) {
    it(`${r.row} → «${r.kicker}»`, () => {
      const s = summaryOf(r.wf, r.hand ?? [], r.srr ?? []);
      expect(s.kickerKey).to.eq(r.kicker);
      expect(s.kickerKey).to.not.eq(GENERIC_KICKER);
      expect(textOf(s.ask)).to.not.eq('');
    });
  }

  it('EXHAUSTIVE: every classified task yields a non-empty ask + return verb', () => {
    for (const r of ROWS) {
      const s = summaryOf(r.wf, r.hand ?? [], r.srr ?? []);
      expect(textOf(s.ask), r.row).to.not.eq('');
      expect(s.returnKey, r.row).to.not.eq('');
    }
  });

  it('the server title WINS over the per-kind key (it is the most specific ask)', () => {
    const s = summaryOf({type: 'card', title: 'Select a card to discard', buttonLabel: 'Discard', cards: [{name: 'Birds'}]}, ['Birds']);
    expect(textOf(s.ask)).to.eq('Select a card to discard');
  });

  it('a GENERIC server title falls back to the per-kind key, never the boilerplate', () => {
    const s = summaryOf({type: 'player', title: 'Select player'});
    expect(textOf(s.ask)).to.eq('Choose a player');
  });

  it('a Message title passes through untouched (data tokens survive)', () => {
    const msg = {message: 'Select space for ${0} tile', data: [{type: 0, value: 'Lunar Beam'}]};
    const s = summaryOf({type: 'space', title: msg, spaces: []});
    expect(s.ask).to.eq(msg);
  });

  it('the finale\'s plate: «Разместить озеленение» — and under a law that REPLACES the greenery, the law as its source and A the exchange (#279)', () => {
    const finale = (diverted?: {resolution: string, data: number}) => ({
      type: 'or', title: 'Place any final greenery from plants', buttonLabel: 'Confirm',
      options: [{type: 'space', title: 'Select space for greenery tile', spaces: []}, {type: 'option', title: 'Don\'t place a greenery'}],
      finalGreeneryPrompt: {spaces: 3, ...(diverted !== undefined ? {diverted} : {})},
    });
    const classic = summaryOf(finale());
    expect([classic.openKey, classic.sourceResolution], 'the classic finale places a tile').to.deep.eq(['Place a greenery', undefined]);
    const diverted = summaryOf({...finale({resolution: 'RX35', data: 1}),
      options: [{type: 'option', title: 'Convert plants'}, {type: 'option', title: 'Don\'t place a greenery'}]});
    expect([diverted.openKey, diverted.sourceResolution], 'no tile is promised: the law is named, A is the exchange')
      .to.deep.eq(['Exchange plants for data', 'RX35']);
    expect(textOf(diverted.ask)).to.eq('Final greenery');
  });

  // ── the individual cases the markers exist for ──────────────────────
  it('contextual choice: an ATTACK reads as an attack, and names the source card', () => {
    const s = summaryOf({type: 'or', title: 'Choose a target', options: [], choiceContext: {source: {kind: 'card', card: 'Hackers'}, mode: 'attack'}});
    expect(s.kickerKey).to.eq('Attack');
    expect(s.sourceCard).to.eq('Hackers');
  });

  it('contextual choice: a REWARD reads as a bonus (never confused with an Award)', () => {
    const s = summaryOf({type: 'or', title: 'Collect', options: [], choiceContext: {source: {kind: 'card', card: 'Mining Guild'}, mode: 'reward'}});
    expect(s.kickerKey).to.eq('Bonus');
  });

  it('contextual choice: the mode OUTRANKS the source (a corp attack is an attack)', () => {
    const s = summaryOf({type: 'or', title: 'Attack', options: [], choiceContext: {source: {kind: 'corporation', card: 'Vitor'}, mode: 'attack'}});
    expect(s.kickerKey).to.eq('Attack');
  });

  it('contextual choice: with no mode, the SOURCE names the asker', () => {
    const s = summaryOf({type: 'or', title: 'Use it?', options: [], choiceContext: {source: {kind: 'corporation', card: 'Splice'}}});
    expect(s.kickerKey).to.eq('Corporation effect');
  });

  it('composite: the Venus alt-track bonus is named, not a generic «and»', () => {
    const s = summaryOf({type: 'and', title: 'Select bonus', options: [], venusBonusPrompt: {kind: 'standard', baseCount: 2}});
    expect(s.kickerKey).to.eq('Venus bonus');
  });

  it('composite: the Stormcraft spend-heat prompt is named', () => {
    const s = summaryOf({type: 'and', title: 'Spend heat', options: [], spendHeatPrompt: {amount: 3}});
    expect(s.kickerKey).to.eq('Spend heat');
  });

  // Supercapacitors: the optional energy→heat conversion arrives as a
  // SelectAmount with a `conversion` hint DURING the production phase — the
  // kicker names the moment («ЭФФЕКТ ПРОИЗВОДСТВА»), and the choiceContext
  // marker reaches the copy layer as the source card. Structural on both
  // counts (hint + phase + marker), never the title.
  it('a production-phase conversion amount reads «Production effect» and names its source', () => {
    const wf = {
      type: 'amount', title: 'Choose how much energy to convert to heat',
      min: 0, max: 2, conversion: {from: 'energy', to: 'heat'},
      choiceContext: {source: {kind: 'card', card: 'Supercapacitors'}, mode: 'optional-effect'},
    };
    const v = {
      waitingFor: wf, cardsInHand: [], game: {phase: 'production'},
      thisPlayer: {selfReplicatingRobotsCards: []},
    } as unknown as PlayerViewModel;
    const s = consoleTaskSummary(taskFor(v) as ConsoleTask, v);
    expect(s.kickerKey).to.eq('Production effect');
    expect(s.sourceCard).to.eq('Supercapacitors');
  });

  it('a conversion amount OUTSIDE the production phase keeps the plain «Amount» kicker', () => {
    const wf = {type: 'amount', title: 'Convert', min: 0, max: 2, conversion: {from: 'heat', to: 'megacredits'}};
    const v = {
      waitingFor: wf, cardsInHand: [], game: {phase: 'action'},
      thisPlayer: {selfReplicatingRobotsCards: []},
    } as unknown as PlayerViewModel;
    const s = consoleTaskSummary(taskFor(v) as ConsoleTask, v);
    expect(s.kickerKey).to.eq('Amount');
  });

  // Philares: the resource dial arrives with the tile already placed — often on
  // an OPPONENT's turn — so the marker must reach the copy layer for a NON-`or`
  // prompt too. All three surfaces (deferred band, command bar, host kicker)
  // read this one summary, so covering it here covers the whole contract.
  it('a distribute prompt names its SOURCE card via choiceContext', () => {
    const s = summaryOf({
      type: 'resources', title: 'Gain 2 standard resources', count: 2,
      choiceContext: {source: {kind: 'corporation', card: 'Philares'}, mode: 'reward'},
    });
    expect(s.kickerKey).to.eq('Distribute resources');
    expect(s.sourceCard).to.eq('Philares');
  });

  // The hand screen's own header already read `discardPrompt.source`; the chip /
  // bar / kicker did not, so a DEFERRED discard sat on the board home as an
  // anonymous «Сброс карты» with nothing saying who demanded it.
  it('a discard names its SOURCE card via discardPrompt', () => {
    const s = summaryOf({
      type: 'card', title: 'Select a card to discard', buttonLabel: 'Discard',
      cards: [{name: 'Birds'}], min: 1, max: 1,
      discardPrompt: {min: 1, max: 1, source: {kind: 'card', card: 'Mars University'}},
    }, ['Birds']);
    expect(s.kickerKey).to.eq('Discarding a card');
    expect(s.sourceCard).to.eq('Mars University');
  });

  it('a placement names its SOURCE card via placementContext', () => {
    const s = summaryOf({type: 'space', title: 'Select space', spaces: [], placementContext: {cancellable: true, source: {kind: 'card', card: 'Lunar Beam'}}});
    expect(s.kickerKey).to.eq('Tile placement');
    expect(s.sourceCard).to.eq('Lunar Beam');
  });

  it('an ENACTED RESOLUTION\'s asks carry the resolution as their source, name the event and the press (Turmoil Redux)', () => {
    const source = {kind: 'resolution', resolution: 'RDX_GREENS_AQUIFER_CONTEST'};
    // The payout pick: the kicker names the EVENT, the ask stays the server's own sentence.
    const pick = summaryOf({
      type: 'card', title: {message: 'Add ${0} animal(s) to one of your cards', data: [{type: 1, value: '2'}]}, buttonLabel: 'Add',
      cards: [{name: 'Fish'}, {name: 'Pets'}], choiceContext: {source, mode: 'reward'}, resourceGainPrompt: {amount: 2, cardResource: 'animal'},
    });
    expect(pick.kickerKey).to.eq('Resolution effect');
    expect(pick.sourceResolution).to.eq('RDX_GREENS_AQUIFER_CONTEST');
    expect(pick.sourceCard, 'never a project card standing in for a resolution').is.undefined;
    expect(textOf(pick.ask)).to.eq('Add ${0} animal(s) to one of your cards');
    expect(pick.openKey).to.eq('Choose the recipient card');
    // The winner's ocean: a placement keeps its own kicker (it already says what the press starts).
    const ocean = summaryOf({type: 'space', title: 'Select space for ocean tile', spaces: [], placementContext: {cancellable: false, source}});
    expect(ocean.kickerKey).to.eq('Tile placement');
    expect(ocean.sourceResolution).to.eq('RDX_GREENS_AQUIFER_CONTEST');
    expect(ocean.openKey).to.eq('Place a tile');
    // Anything else keeps its copy untouched.
    expect(summaryOf({type: 'space', title: 'Select space', spaces: []}).sourceResolution).is.undefined;
  });

  it('a cell pick that places NO tile is a marker placement, not a tile one', () => {
    // Land Claim / an Arcadian community (`'marker'`) and Mars Nomads moving
    // its camp (`'bonus-only'`) both put a MARKER down — the kicker must not
    // announce a tile over a prompt asking for a marker's spot.
    expect(summaryOf({type: 'space', title: 'Select space for claim', spaces: [], placementEffect: 'marker'}).kickerKey)
      .to.eq('Marker placement');
    expect(summaryOf({type: 'space', title: 'Select new space', spaces: [], placementEffect: 'bonus-only'}).kickerKey)
      .to.eq('Marker placement');
    // …and the default (absent / explicit `'tile'`) still reads as a tile.
    expect(summaryOf({type: 'space', title: 'Select space', spaces: [], placementEffect: 'tile'}).kickerKey)
      .to.eq('Tile placement');
  });

  it('a CLIENT-built payment reads its own prompt, not the action menu behind it', () => {
    const v = view({type: 'or', title: 'Take your next action', options: []});
    const s = consoleTaskSummary({kind: 'payment'}, v, {
      prompt: {type: 'payment', title: 'Pay for City'} as any,
      sourceCard: 'City' as any,
    });
    expect(s.kickerKey).to.eq('Payment');
    expect(textOf(s.ask)).to.eq('Pay for City');
    expect(s.sourceCard).to.eq('City');
  });

  it('ONLY the unknown guard may read generic', () => {
    const s = summaryOf({type: 'delegate', title: 'Select delegate'});
    expect(s.kickerKey).to.eq(GENERIC_KICKER);
  });

  // The return verb is the deferred chip's B hint — it must stay contextual.
  const RETURN: Array<[string, any, Array<string>, string]> = [
    ['draft', {type: 'card', title: 'Keep', buttonLabel: 'Keep', cards: [{name: 'Birds'}]}, [], 'Return to the draft'],
    ['hand select', {type: 'card', title: 'Discard', buttonLabel: 'Discard', cards: [{name: 'Birds'}]}, ['Birds'], 'Return to selection'],
    ['payment', {type: 'payment', title: 'Pay'}, [], 'Return to payment'],
    ['start sequence', {type: 'card', title: 'Play', cards: [], startGamePrompt: {kind: 'preludeSelection'}}, [], 'Resume start setup'],
    ['initial draft', {type: 'initialCards', title: 'Select'}, [], 'Return to selection'],
  ];
  for (const [name, wf, hand, expected] of RETURN) {
    it(`return verb: ${name} → «${expected}»`, () => {
      expect(summaryOf(wf, hand).returnKey).to.eq(expected);
    });
  }

  it('EVERY TaskKind is covered by the fixture table (completeness anchor)', () => {
    const ALL: ReadonlyArray<TaskKind> = [
      'actionMenu', 'space', 'choice', 'awardFunding', 'player', 'amount', 'resource',
      'distribute', 'payment', 'draftWait', 'cardSelect', 'deckSelect', 'handSelect', 'projectCard',
      'colony', 'colonyBonus', 'composite', 'initialDraft', 'startSequence', 'corpFirstAction',
      'aresGlobal', 'party', 'parliamentPhase', 'chairmanQuest', 'unknown',
    ];
    const covered = new Set<TaskKind>();
    for (const r of ROWS) {
      const t = taskFor(view(r.wf, r.hand ?? [], r.srr ?? []));
      if (t !== undefined) {
        covered.add(t.kind);
      }
    }
    // `composite` + `unknown` are asserted by their own dedicated cases above.
    covered.add('composite');
    covered.add('unknown');
    const missing = ALL.filter((k) => !covered.has(k));
    expect(missing, `TaskKinds with no summary fixture: ${missing.join(', ')}`).to.deep.eq([]);
  });
});
