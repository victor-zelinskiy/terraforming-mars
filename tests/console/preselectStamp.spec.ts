import {expect} from 'chai';
import {CardName} from '../../src/common/cards/CardName';
import {ColonyName} from '../../src/common/colonies/ColonyName';
import {Payment} from '../../src/common/inputs/Payment';
import {PreselectAddress} from '../../src/common/inputs/preselectAddress';
import {ActionPreview, ActionPreviewBranch} from '../../src/common/models/ActionPreviewModel';
import {PlayerInputModel, SelectCardModel} from '../../src/common/models/PlayerInputModel';
import {buildPlayCardBatch} from '../../src/client/console/consolePlayCardComposer';
import {branchChoices, buildActionBatch, orderedPreResponses, orderedStepResponses, repeatActionResponses} from '../../src/client/console/consoleActionComposer';
import {stepResponse} from '../../src/client/components/colonies/colonyTradePlan';
import {armPostCommitWitness, checkPostCommitChoice, checkPreselectReask, notePreselectBatch, POST_COMMIT_CHOICE, resetPostCommitWitness, resetPreselectWitness} from '../../src/client/console/preselectWitness';
import {forgetSeatAnswers, noteSeatAnswers} from '../../src/client/console/transport/seatElsewhere';
import {ACTION_MENU_NEXT_TITLE} from '../../src/common/inputs/actionMenuTitles';
import {NeptunianPowerConsultants} from '../../src/server/cards/promo/NeptunianPowerConsultants';
import {Server} from '../../src/server/models/ServerModel';
import {testGame} from '../TestGame';

/**
 * THE CLIENT HALF OF THE PRE-SELECT LAW — every batch builder stamps every
 * answer after the head with the address the preview gave its step
 * (`addressed(response, step.for)`), and the «re-asked» witness reports a
 * question of the last batch standing again. Pure builders, the server runner.
 */
const GRANT: PreselectAddress = {role: 'card', source: {kind: 'card', card: CardName.ICHTIOLOGY_GRANT}};
const CHOICE: PreselectAddress = {role: 'or', source: {kind: 'card', card: CardName.ICHTIOLOGY_GRANT}};
const CARD_MODEL = {type: 'card', title: 'x', buttonLabel: 'x', cards: [], min: 1, max: 1} as unknown as SelectCardModel;

function branchWith(steps: ActionPreviewBranch['steps'], extra: Partial<ActionPreviewBranch> = {}): ActionPreviewBranch {
  return {index: 1, title: 't', available: true, renderKeys: [], effects: [], steps, for: CHOICE, ...extra};
}

describe('pre-select stamping (the client batch builders)', () => {
  it('orderedStepResponses stamps each input answer with ITS step\'s address; an unaddressed step stays bare', () => {
    const branch = branchWith([
      {kind: 'input', input: CARD_MODEL, for: GRANT},
      {kind: 'note', noteKind: 'generic'},
      {kind: 'input', input: CARD_MODEL},
    ]);
    const out = orderedStepResponses(branch, {0: {type: 'card', cards: [CardName.PETS]}, 2: {type: 'card', cards: [CardName.BIRDS]}});
    expect(out).deep.eq([
      {type: 'card', cards: [CardName.PETS], for: GRANT},
      {type: 'card', cards: [CardName.BIRDS]},
    ]);
  });

  it('TR58: a BRANCH\'s heat split rides the batch, addressed to Stormcraft — never dropped (the server would ask it after the press)', () => {
    const storm: PreselectAddress = {role: 'and', source: {kind: 'corporation', card: CardName.STORMCRAFT_INCORPORATED}};
    const branch = branchWith([
      {kind: 'spendHeat', input: {type: 'and', title: 'x', buttonLabel: 'x', options: []} as unknown as PlayerInputModel, for: storm},
      {kind: 'input', input: CARD_MODEL, for: GRANT},
    ]);
    const split = {type: 'and', responses: [{type: 'amount', amount: 1}, {type: 'amount', amount: 2}]};
    const out = orderedStepResponses(branch, {0: split, 1: {type: 'card', cards: [CardName.DIRIGIBLES]}});
    expect(out).deep.eq([
      {...split, for: storm},
      {type: 'card', cards: [CardName.DIRIGIBLES], for: GRANT},
    ]);
  });

  it('EVERY step the composer draws as a ROW is posted — a shown answer is never dropped (the class of the TR58 heat split)', () => {
    const branch = branchWith([
      {kind: 'input', input: CARD_MODEL},
      {kind: 'spendHeat', input: {type: 'and', title: 'x', buttonLabel: 'x', options: []} as unknown as PlayerInputModel},
      {kind: 'note', noteKind: 'generic'},
    ]);
    const rows = branchChoices(branch).filter((c) => c.scope === 'step');
    const captured: Record<number, unknown> = {};
    rows.forEach((c) => {
      captured[c.index] = {type: 'answer', step: c.index};
    });
    expect(rows.length, 'the composer draws the input and the heat split as rows').eq(2);
    expect(orderedStepResponses(branch, captured), 'every row it drew rides the batch').deep.eq(rows.map((c) => captured[c.index]));
  });

  it('orderedPreResponses stamps a pre-step\'s answer', () => {
    const preview = {card: CardName.ICHTIOLOGY_GRANT, isCorporation: false, kind: 'declarative', branches: [],
      preSteps: [{kind: 'input', input: CARD_MODEL, for: GRANT}]} as unknown as ActionPreview;
    expect(orderedPreResponses(preview, {0: {type: 'card', cards: [CardName.PETS]}})).deep.eq([{type: 'card', cards: [CardName.PETS], for: GRANT}]);
  });

  it('buildPlayCardBatch: the head bare, the branch pick and the steps addressed — `[play, {or, for}, {card, for}]`', () => {
    const batch = buildPlayCardBatch({
      playPath: [3], cardName: CardName.ICHTIOLOGY_GRANT, payment: Payment.of({megacredits: 10}),
      branchIndex: 1, branchFor: CHOICE, preResponses: [], optionResponse: undefined,
      stepResponses: [{type: 'card', cards: [CardName.TARDIGRADES], for: GRANT}],
    });
    expect(batch[0]).not.to.have.property('for');
    expect(batch[1]).deep.eq({type: 'or', index: 1, response: {type: 'option'}, for: CHOICE});
    expect(batch[2]).deep.eq({type: 'card', cards: [CardName.TARDIGRADES], for: GRANT});
  });

  it('…a lone branch\'s bare optionInput answer carries the branch\'s address', () => {
    const batch = buildPlayCardBatch({
      playPath: [], cardName: CardName.ICHTIOLOGY_GRANT, payment: Payment.of({megacredits: 10}),
      branchIndex: -1, branchFor: GRANT, preResponses: [], optionResponse: {type: 'card', cards: [CardName.PETS]}, stepResponses: [],
    });
    expect(batch[1]).deep.eq({type: 'card', cards: [CardName.PETS], for: GRANT});
  });

  it('buildActionBatch and the repeat tail stamp the same way', () => {
    const batch = buildActionBatch({
      performPath: [2], cardName: CardName.VERMIN, branchIndex: 0, branchFor: CHOICE,
      preResponses: [], optionResponse: undefined, stepResponses: [],
    });
    expect(batch[1]).deep.eq({type: 'or', index: 0, response: {type: 'option'}, for: CHOICE});
    const tail = repeatActionResponses(CardName.VERMIN, {branchIndex: 0, branchFor: CHOICE, preResponses: [], optionResponse: undefined, stepResponses: []});
    expect(tail[0], 'the repeat\'s own card pick is the head of the copied action').deep.eq({type: 'card', cards: [CardName.VERMIN]});
    expect(tail[1]).deep.eq({type: 'or', index: 0, response: {type: 'option'}, for: CHOICE});
  });

  it('the trade composer\'s reward target is addressed to the colony\'s own pick', () => {
    const venus: PreselectAddress = {role: 'card', source: {kind: 'colony', name: ColonyName.VENUS_REDUX}};
    const response = stepResponse({kind: 'cardTarget', role: 'tradeReward', resource: 'floater', amount: 1, pick: CARD_MODEL, for: venus}, CardName.DIRIGIBLES);
    expect(response).deep.eq({type: 'card', cards: [CardName.DIRIGIBLES], for: venus});
  });
});

describe('the «re-asked» witness', () => {
  const discardOfAcademies = {type: 'card', title: 'x', buttonLabel: 'x', cards: [], min: 1, max: 1,
    discardPrompt: {min: 1, max: 1, source: {kind: 'card', card: CardName.SPONSORED_ACADEMIES}}} as unknown as PlayerInputModel;
  const academiesDiscard: PreselectAddress = {role: 'discard', source: {kind: 'card', card: CardName.SPONSORED_ACADEMIES}};
  let warns: Array<string>;
  let original: typeof console.warn;

  beforeEach(() => {
    resetPreselectWitness();
    warns = [];
    original = console.warn;
    console.warn = (...args: Array<unknown>) => warns.push(args.map(String).join(' '));
  });
  afterEach(() => {
    console.warn = original;
    resetPreselectWitness();
  });

  it('the discard the batch answered, standing again → ONE report (and one warn the e2e harness reads)', () => {
    notePreselectBatch([{type: 'or', index: 0, response: {}}, {type: 'card', cards: [CardName.ANTS], for: academiesDiscard}]);
    expect(checkPreselectReask(discardOfAcademies)).has.length(1);
    expect(warns).has.length(1);
    expect(warns[0]).to.include('RE-ASKED PRE-SELECT');
    expect(checkPreselectReask(discardOfAcademies), 'the same view applied again does not warn twice').deep.eq([]);
  });

  it('a STAGED tail is not judged — its own re-ask is by design, and a multi-tile card\'s second placement shares its address', () => {
    notePreselectBatch([{type: 'or'}, {type: 'space', spaceId: '05', stagedFor: CardName.ICE_ASTEROID}]);
    const secondOcean = {type: 'space', title: 'x', buttonLabel: 'x', spaces: [], sourceCard: CardName.ICE_ASTEROID} as unknown as PlayerInputModel;
    expect(checkPreselectReask(secondOcean)).deep.eq([]);
    expect(warns).is.empty;
  });

  it('a question nested in an `or` is found too', () => {
    notePreselectBatch([{type: 'or'}, {type: 'card', cards: [CardName.ANTS], for: academiesDiscard}]);
    expect(checkPreselectReask({type: 'or', title: 'x', buttonLabel: 'x', options: [discardOfAcademies]} as unknown as PlayerInputModel)).has.length(1);
  });

  it('an interloper (another asker) is no report — and the memory survives it until the action menu', () => {
    notePreselectBatch([{type: 'or'}, {type: 'card', cards: [CardName.ANTS], for: academiesDiscard}]);
    const olympus = {type: 'or', title: 'x', buttonLabel: 'x', options: [{type: 'option'}, {type: 'option'}],
      choiceContext: {source: {kind: 'card', card: CardName.OLYMPUS_CONFERENCE}}} as unknown as PlayerInputModel;
    expect(checkPreselectReask(olympus)).deep.eq([]);
    expect(checkPreselectReask({type: 'or', title: ACTION_MENU_NEXT_TITLE, buttonLabel: 'x', options: []} as unknown as PlayerInputModel)).deep.eq([]);
    expect(checkPreselectReask(discardOfAcademies), 'the action is over — a later discard is a new question').deep.eq([]);
    expect(warns).is.empty;
  });
});

/*
 * A SPENT BATCH IS FORGOTTEN (CI's autopilot on `8d534049f1`, game 1037, issue-to-be): Focused Organization played in
 * the opening with its resource collected in the play's batch — it landed; Double Down then copied the prelude, a plain
 * pick, and the copy asked ITS resource, a new question of the same asker and role. The memory, kept «until the action
 * menu» (the opening has none), read it as the batch's answer asked again — a red test over a correct game.
 */
describe('the «re-asked» witness — a batch whose answers all landed is spent', () => {
  const FO = CardName.FOCUSED_ORGANIZATION;
  const foResource: PreselectAddress = {role: 'resource', source: {kind: 'card', card: FO}};
  const resourceOfFo = (promptId: number) => ({type: 'resource', title: 'x', buttonLabel: 'x', promptId,
    choiceContext: {source: {kind: 'card', card: FO}, mode: 'reward'}} as unknown as PlayerInputModel);
  const copyPick = (promptId: number) => ({type: 'card', title: 'x', buttonLabel: 'x', cards: [], min: 1, max: 1, promptId} as unknown as PlayerInputModel);
  let original: typeof console.warn;
  beforeEach(() => {
    resetPreselectWitness();
    original = console.warn;
    console.warn = () => undefined;
  });
  afterEach(() => {
    console.warn = original;
    resetPreselectWitness();
  });

  it('past its head, nothing of it asked and nothing parked — the next question of the same asker is a new one', () => {
    notePreselectBatch([{type: 'card', cards: [FO]}, {type: 'resource', resource: 'heat', for: foResource}], 10);
    expect(checkPreselectReask(copyPick(11), 0), 'Double Down\'s pick: the play\'s answers all landed').deep.eq([]);
    expect(checkPreselectReask(resourceOfFo(12), 0), 'the copy asks its own resource').deep.eq([]);
  });

  it('…while an answer is PARKED behind an interloper the memory stands — its own prompt asked again is a report', () => {
    notePreselectBatch([{type: 'card', cards: [FO]}, {type: 'resource', resource: 'heat', for: foResource}], 10);
    expect(checkPreselectReask(copyPick(11), 1), 'an interloper, the answer parked').deep.eq([]);
    expect(checkPreselectReask(resourceOfFo(12), 1)).has.length(1);
  });

  it('ONE CARD ASKS THE SAME THING TWICE: the answer the server says has LANDED is off the memory — the second question is a new one', () => {
    // Research under Olympus Conference: two science tags, one question each, the batch answers the first (2026-12-26 — a false red on every such play).
    const olympus: PreselectAddress = {role: 'or', source: {kind: 'card', card: CardName.OLYMPUS_CONFERENCE}};
    const asks = {type: 'or', title: 'x', buttonLabel: 'x', promptId: 11, options: [],
      choiceContext: {source: {kind: 'card', card: CardName.OLYMPUS_CONFERENCE}, mode: 'reward'}} as unknown as PlayerInputModel;
    const batch = [{type: 'card', cards: [CardName.RESEARCH]}, {type: 'or', index: 0, response: {type: 'option'}, for: olympus}];
    notePreselectBatch(batch, 10);
    expect(checkPreselectReask(asks, 0, [olympus])).deep.eq([]);
    notePreselectBatch(batch, 10);
    expect(checkPreselectReask(asks, 0, []), 'CONTROL — nothing landed: the answered question stands again').has.length(1);
    notePreselectBatch([...batch, batch[1]], 10);
    expect(checkPreselectReask(asks, 0, [olympus]), 'two answers, one taken: the other was refused').has.length(1);
  });

  it('…a refusal in the batch\'s own answer is still a report, and a view still on the head spends nothing', () => {
    notePreselectBatch([{type: 'card', cards: [FO]}, {type: 'resource', resource: 'heat', for: foResource}], 10);
    expect(checkPreselectReask(copyPick(10), 0), 'the head\'s own prompt, a view from before the answer').deep.eq([]);
    expect(checkPreselectReask(resourceOfFo(11), 0), 'dropped and asked again in the batch\'s own answer').has.length(1);
  });

  it('…and the seat answered from ANOTHER DEVICE since the batch: the same card\'s question is its next one, and not the batch\'s asked again', () => {
    const answered = (answersTaken: number) => ({id: 'p-spec' as never, runId: 'run', answersTaken});
    try {
      noteSeatAnswers(answered(5), false);
      notePreselectBatch([{type: 'card', cards: [FO]}, {type: 'resource', resource: 'heat', for: foResource}], 10);
      expect(checkPreselectReask(resourceOfFo(11), 1), 'CONTROL — this page\'s alone: a report').has.length(1);
      notePreselectBatch([{type: 'card', cards: [FO]}, {type: 'resource', resource: 'heat', for: foResource}], 10);
      noteSeatAnswers(answered(9), false);
      expect(checkPreselectReask(resourceOfFo(31), 0)).deep.eq([]);
    } finally {
      forgetSeatAnswers();
    }
  });
});

describe('the «post-commit choice» witness (TR51 — strictly pre-select)', () => {
  const orOf = (card: string, kind: 'card' | 'corporation' = 'card'): PlayerInputModel => ({
    type: 'or', title: 'x', buttonLabel: 'x', options: [{type: 'option', title: 'a', buttonLabel: 'a'}],
    choiceContext: {source: {kind, card}, mode: 'effect-choice'},
  } as unknown as PlayerInputModel);
  afterEach(() => resetPostCommitWitness());

  // The pilot's game 314017: Party Sanctions' staged door was open here, and the very same card was played on the seat's other device.
  it('a play made on another device is not this page\'s commit', () => {
    const answered = (answersTaken: number) => ({id: 'p1', runId: 'r1', answersTaken, game: {gameAge: answersTaken, undoCount: 0}}) as never;
    const asked = {type: 'card', promptId: 36, title: 'Select a card', cards: [], choiceContext: {source: {kind: 'card', card: CardName.ARWIND_INC}}} as unknown as PlayerInputModel;
    forgetSeatAnswers();
    try {
      noteSeatAnswers(answered(5), false);
      armPostCommitWitness(CardName.PARTY_SANCTIONS, [CardName.ARWIND_INC], [], 'play');
      expect(checkPostCommitChoice(asked), 'its own commit is judged').to.have.length(1);
      armPostCommitWitness(CardName.PARTY_SANCTIONS, [CardName.ARWIND_INC], [], 'play');
      noteSeatAnswers(answered(7), false);
      expect(checkPostCommitChoice(asked), 'the other device\'s is not').to.have.length(0);
    } finally {
      forgetSeatAnswers();
    }
  });

  it('a choice of a table card the forecast named as asking, raised after the commit, is reported — once', () => {
    armPostCommitWitness(CardName.INFLUENTIAL_DISCOVERY, [CardName.OLYMPUS_CONFERENCE], []);
    const reports = checkPostCommitChoice(orOf(CardName.OLYMPUS_CONFERENCE));
    expect(reports).has.length(1);
    expect(reports[0]).to.contain(POST_COMMIT_CHOICE);
    expect(checkPostCommitChoice(orOf(CardName.OLYMPUS_CONFERENCE)), 'one report per commit').deep.eq([]);
  });

  it('a question the composer HANDED ON with its reason is not reported; nor a card nobody named; nor a deck pick', () => {
    armPostCommitWitness(CardName.INFLUENTIAL_DISCOVERY, [CardName.MARS_UNIVERSITY], [{card: CardName.MARS_UNIVERSITY, role: '*'}]);
    expect(checkPostCommitChoice(orOf(CardName.MARS_UNIVERSITY))).deep.eq([]);
    expect(checkPostCommitChoice(orOf(CardName.POINT_LUNA, 'corporation')), 'not an asker of this commit').deep.eq([]);
    const deckPick = {type: 'card', title: 'x', buttonLabel: 'x', cards: [], min: 1, max: 1,
      deckPickPrompt: {source: {kind: 'card', card: CardName.INFLUENTIAL_DISCOVERY}}} as unknown as PlayerInputModel;
    expect(checkPostCommitChoice(deckPick), 'cards revealed only now are never a pre-select').deep.eq([]);
  });

  it('the committed card\'s OWN choice after the press is reported unless it was handed on by its role', () => {
    armPostCommitWitness(CardName.INFLUENTIAL_DISCOVERY, [], [{card: CardName.INFLUENTIAL_DISCOVERY, role: 'card'}]);
    expect(checkPostCommitChoice(orOf(CardName.INFLUENTIAL_DISCOVERY))).has.length(1);
  });

  /*
   * #395 — «the or of Neptunian Power Consultants is asked after the commit», one view after its own play: the bot's turn
   * in the same answer laid an ocean, and the card asked. The question is the same word for word whoever laid the ocean;
   * only the server knows whose move it was, and says so on the question. Both roads here are the real engine's.
   */
  it('a question ANOTHER SEAT\'s move raised is no pre-select of this commit; the same question off one\'s own move is', () => {
    const askedBy = (mover: 'self' | 'other'): PlayerInputModel => {
      const [game, player, other] = testGame(2);
      const npc = new NeptunianPowerConsultants();
      player.playedCards.push(npc);
      player.megaCredits = 20;
      game.deferredActions.runAll(() => {});
      player.popWaitingFor();
      const by = mover === 'self' ? player : other;
      game.addOcean(by, game.board.getAvailableSpacesForOcean(by)[0]);
      game.deferredActions.runAll(() => {});
      const asked = Server.getPlayerModel(player).waitingFor;
      expect(asked?.choiceContext?.source.card, 'the card asks').to.eq(CardName.NEPTUNIAN_POWER_CONSULTANTS);
      return asked!;
    };
    armPostCommitWitness(CardName.NEPTUNIAN_POWER_CONSULTANTS, [], [], 'play');
    expect(checkPostCommitChoice(askedBy('other')), 'another seat\'s ocean').deep.eq([]);
    expect(checkPostCommitChoice(askedBy('self')), 'one\'s own ocean — the watch still stands').has.length(1);
  });

  it('the watch ends with the action — the next action menu', () => {
    armPostCommitWitness(CardName.INFLUENTIAL_DISCOVERY, [CardName.OLYMPUS_CONFERENCE], []);
    expect(checkPostCommitChoice({type: 'or', title: ACTION_MENU_NEXT_TITLE, buttonLabel: 'x', options: []} as unknown as PlayerInputModel)).deep.eq([]);
    expect(checkPostCommitChoice(orOf(CardName.OLYMPUS_CONFERENCE))).deep.eq([]);
  });

  /*
   * #395 — one game of the scheduled Autopilot's 24 named «the or of St. Joseph of Cupertino Mission is asked after the
   * commit», after the card's STAGED action — a road that arms no watch (the composer hands it to the board); its repeat
   * did not name it. The watch ends at the action menu however its title came (a `Message` too — the router reads both),
   * and a report names its own road: who armed it, how many views it passed, which prompts.
   */
  it('the watch ends at an action menu whose title is a Message too, and a report names who armed it and what it passed', () => {
    armPostCommitWitness(CardName.INFLUENTIAL_DISCOVERY, [CardName.OLYMPUS_CONFERENCE], [], 'play');
    expect(checkPostCommitChoice({type: 'or', title: {message: ACTION_MENU_NEXT_TITLE, data: []}, buttonLabel: 'x', options: []} as unknown as PlayerInputModel)).deep.eq([]);
    expect(checkPostCommitChoice(orOf(CardName.OLYMPUS_CONFERENCE)), 'the watch ended with the action').deep.eq([]);
    armPostCommitWitness(CardName.INFLUENTIAL_DISCOVERY, [CardName.OLYMPUS_CONFERENCE], [], 'play');
    expect(checkPostCommitChoice({type: 'card', title: 'x', buttonLabel: 'x', cards: [], min: 1, max: 1, promptId: 41} as unknown as PlayerInputModel)).deep.eq([]);
    const reports = checkPostCommitChoice({...orOf(CardName.OLYMPUS_CONFERENCE), promptId: 42} as unknown as PlayerInputModel);
    expect(reports).has.length(1);
    expect(reports[0]).to.contain(`(armed by the play of ${CardName.INFLUENTIAL_DISCOVERY}; 2 view(s) since, prompts #41 #42)`);
  });
});
