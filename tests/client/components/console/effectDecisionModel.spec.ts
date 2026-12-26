import {expect} from 'chai';
import {CardName} from '@/common/cards/CardName';
import {PlayerInputModel} from '@/common/models/PlayerInputModel';
import {
  DECLINE_ATTACK,
  DECLINE_BUY_CARD,
  DECLINE_DEFAULT,
  EYEBROW_ATTACK,
  EYEBROW_SPEND_SOURCE,
  HEADLINE_ATTACK,
  HEADLINE_BUY_CARD,
  HEADLINE_CHOOSE,
  HEADLINE_PAY,
  HEADLINE_STEEL_SOURCE,
  HEADLINE_STEEL_SOURCE_CONFIRM,
  HEADLINE_TARGET,
  HEADLINE_USE,
  LEAD_HAND_CARDS,
  STAGE_CARD_DRAW,
  STAGE_EFFECT,
  STAGE_SOURCE,
  ACTION_DISCARD_DRAW,
  nextStageKeyOf,
  buildEffectDecision,
  chipsFromDiscard,
  decisionCommandKeys,
  decisionCommands,
  decisionFocusStep,
  decisionPressIntent,
  declineModelOf,
  isDeclineOption,
} from '@/client/console/effectDecision/effectDecisionModel';
import {DISCARD_DECLINE_KEY} from '@/client/console/optionalChoice';

/*
 * THE ADAPTER IS THE SAFETY GATE. Everything it accepts is served by the new
 * decision screen; everything it refuses keeps its existing UI. So these tests
 * are as much about what it REFUSES as about what it builds — and about the one
 * rule that must never bend: nothing is decided by reading localized text.
 */
describe('effectDecisionModel', () => {
  const HAND = new Set<string>([CardName.ANTS, CardName.BUSHES]);

  const leaf = (title: string, metadata?: unknown) =>
    ({type: 'option', title, buttonLabel: 'Confirm', metadata} as unknown as PlayerInputModel);

  const handPick = (over: Record<string, unknown> = {}) => ({
    type: 'card',
    title: 'Select a card to discard',
    buttonLabel: 'Discard',
    cards: [{name: CardName.ANTS}, {name: CardName.BUSHES}],
    min: 1,
    max: 1,
    ...over,
  } as unknown as PlayerInputModel);

  const or = (options: Array<PlayerInputModel>, choiceContext?: unknown) => ({
    type: 'or',
    title: 'Select one option',
    buttonLabel: 'Confirm',
    options,
    choiceContext,
  } as unknown as PlayerInputModel);

  const cardContext = (mode = 'optional-effect', card = CardName.MARS_UNIVERSITY) =>
    ({source: {kind: 'card', card}, trigger: 'You played a science tag.', mode});

  // ── a variant at its ceiling (P44 · ledger EQ) ─────────────────────────────

  it('an option that raises a scale at its maximum is OFFERED and says so — the executor warning is never dropped', () => {
    const maxed = {...leaf('Raise temperature 2 steps'), warnings: ['maxtemp']} as unknown as PlayerInputModel;
    const vm = buildEffectDecision(or([maxed, leaf('Raise oxygen 2 steps')], cardContext('effect-choice', CardName.ATMOSPHERIC_ENHANCERS)), {handNames: HAND});
    expect(vm?.actions.map((a) => a.notice)).deep.eq(['At its maximum · changes nothing', undefined]);
  });

  // ── the gate ──────────────────────────────────────────────────────────────

  it('refuses everything that is not a MARKED top-level choice', () => {
    // No marker → the ordinary picker keeps it (this is the whole migration gate).
    expect(buildEffectDecision(or([leaf('a'), leaf('b')]), {handNames: HAND})).is.undefined;
    // Not an OrOptions at all.
    expect(buildEffectDecision(handPick(), {handNames: HAND})).is.undefined;
    expect(buildEffectDecision(undefined, {handNames: HAND})).is.undefined;
    // A single branch never surfaces (OrOptions.reduce resolves it server-side).
    expect(buildEffectDecision(or([leaf('a')], cardContext()), {handNames: HAND})).is.undefined;
  });

  it('refuses a branch it cannot serve honestly, rather than half-rendering it', () => {
    // A payment dial / a board pick / a player pick are real screens of their
    // own — the decision modal does not fake them.
    const payment = {type: 'payment', title: 'Pay', buttonLabel: 'Pay'} as unknown as PlayerInputModel;
    expect(buildEffectDecision(or([payment, leaf('no')], cardContext()), {handNames: HAND})).is.undefined;

    const space = {type: 'space', title: 'Place', buttonLabel: 'Confirm'} as unknown as PlayerInputModel;
    expect(buildEffectDecision(or([space, leaf('no')], cardContext()), {handNames: HAND})).is.undefined;

    // A card pick over cards that are NOT in hand is a target picker, not the
    // hand overlay.
    const foreign = handPick({cards: [{name: CardName.TARDIGRADES}]});
    expect(buildEffectDecision(or([foreign, leaf('no')], cardContext()), {handNames: HAND})).is.undefined;
  });

  // ── the decline ───────────────────────────────────────────────────────────

  it('finds the decline STRUCTURALLY — never by its title, never by its index', () => {
    const skip = leaf('Do nothing', {kind: 'skip'});
    expect(isDeclineOption(skip)).is.true;
    // A title that says the same thing without the marker is NOT a decline.
    expect(isDeclineOption(leaf('Do nothing'))).is.false;

    // Skip sitting FIRST (RemoveAnyPlants puts it mid-list on purpose).
    const vm = buildEffectDecision(
      or([skip, leaf('Gain 3 plants', {kind: 'resourceGain'})], cardContext()), {handNames: HAND});
    expect(vm?.actions.map((a) => a.role)).deep.eq(['primary', 'decline']);
    // …and it is moved LAST on screen whatever the server order was.
    expect(vm?.declineIndex).eq(1);
    expect(vm?.actions[1].optionIndex, 'the submitted index is the SERVER index').eq(0);
  });

  it('gives the decline the decision own words, not the server boilerplate', () => {
    const buy = leaf('Pay 2 M€ to draw a card', {
      effects: [{direction: 'cost', icon: 'megacredits', amount: 2}, {direction: 'gain', icon: 'cards', amount: 1}],
    });
    const vm = buildEffectDecision(or([buy, leaf('Do nothing', {kind: 'skip'})], cardContext()), {handNames: HAND});
    expect(vm?.headlineKey).eq(HEADLINE_BUY_CARD);
    expect(vm?.actions[1].title, 'never «Ничего не делать»').eq(DECLINE_BUY_CARD);
  });

  // ── the headline ──────────────────────────────────────────────────────────

  it('asks a REAL question, derived from the shape', () => {
    const decline = leaf('Do nothing', {kind: 'skip'});
    const build = (offer: PlayerInputModel) =>
      buildEffectDecision(or([offer, decline], cardContext()), {handNames: HAND})?.headlineKey;

    // pays + draws a card
    expect(build(leaf('Pay', {effects: [
      {direction: 'cost', icon: 'megacredits', amount: 2},
      {direction: 'gain', icon: 'cards', amount: 1},
    ]}))).eq(HEADLINE_BUY_CARD);
    // pays for something else
    expect(build(leaf('Pay', {effects: [
      {direction: 'cost', icon: 'megacredits', amount: 5},
      {direction: 'gain', icon: 'tr', amount: 1},
    ]}))).eq(HEADLINE_PAY);
    // a plain optional effect
    expect(build(leaf('Gain 3 TR', {effects: [{direction: 'gain', icon: 'tr', amount: 3}]}))).eq(HEADLINE_USE);

    // TWO real effects and no decline — not a yes/no question at all.
    const twoWay = buildEffectDecision(
      or([leaf('Add a science'), leaf('Remove a science')], cardContext('effect-choice')), {handNames: HAND});
    expect(twoWay?.headlineKey).eq(HEADLINE_CHOOSE);
    expect(twoWay?.declineIndex).is.undefined;
    expect(twoWay?.actions.map((a) => a.role)).deep.eq(['primary', 'secondary']);
  });

  it('an ATTACK is asked as an attack — its cost chips belong to the VICTIM', () => {
    // The victim option's chips read direction 'cost' (the target's loss), so
    // the shape-derived «Заплатить?» would misattribute whose money leaves.
    const victim = leaf('Remove 4 M€ from red', {
      kind: 'resourceRemoval', icon: 'megacredits', amount: 4,
      player: {color: 'red', current: 12, resulting: 8},
    });
    const optional = buildEffectDecision(
      or([victim, leaf('Do nothing', {kind: 'skip'})], cardContext('attack', CardName.FLOODING)), {handNames: HAND});
    expect(optional?.headlineKey).eq(HEADLINE_ATTACK);
    // An attack's refusal is a BUTTON (RT + the plate), never a card beside the target — even with one target.
    expect(optional?.actions.map((a) => a.role)).deep.eq(['primary']);
    expect(optional?.declineIndex).is.undefined;
    expect(optional?.decline, 'the decline pairs with the question').deep.eq({optionIndex: 1, title: DECLINE_ATTACK, forgone: []});

    // A MANDATORY attack (no decline — Air Raid's steal) is a target pick.
    const mandatory = buildEffectDecision(
      or([victim, leaf('Steal 4 M€ from blue')], cardContext('attack')), {handNames: HAND});
    expect(mandatory?.headlineKey).eq(HEADLINE_TARGET);
  });

  // ── navigation + previews ─────────────────────────────────────────────────

  it('says where a press LEADS, and previews the exchange of a hand pick', () => {
    const pick = handPick({
      discardPrompt: {min: 1, max: 1, source: {kind: 'card', card: CardName.MARS_UNIVERSITY},
        exchange: {icon: 'cards', amount: 1, perCard: false}},
    });
    const vm = buildEffectDecision(
      or([pick, leaf('Do nothing', {kind: 'skip'})], cardContext()), {handNames: HAND});

    const offer = vm?.actions[0];
    expect(vm?.actions, 'the decline is no card').lengthOf(1);
    expect(offer?.navigation).eq('handCards');
    expect(offer?.leadKey, 'the row must say it opens the hand').eq(LEAD_HAND_CARDS);
    // The row states the DECISION; the server's «выберите карту…» is an
    // instruction for the next screen, which the lead line already covers.
    expect(offer?.title).eq(ACTION_DISCARD_DRAW);
    expect(offer?.nested, 'the pick itself rides along for the overlay').is.not.undefined;
    // «−1 карта → +1 карта», synthesized from the discard marker (a hand pick
    // carries no OptionMetadata of its own).
    expect(offer?.chips).deep.eq([
      {direction: 'cost', icon: 'cards', amount: 1},
      {direction: 'gain', icon: 'cards', amount: 1},
    ]);
    expect(vm?.headlineKey).eq(HEADLINE_USE);
    // The refusal of a discard is a discard's («Не сбрасывать»), and it names what it forgoes — the card it would draw.
    expect(vm?.decline).deep.eq({optionIndex: 1, title: DISCARD_DECLINE_KEY, forgone: [{direction: 'gain', icon: 'cards', amount: 1}]});
  });

  /**
   * THE DECISION IS ITS PICK (the owner, 2026-10-13): Mars University's «use the effect?» screen stood BEFORE the album
   * with nothing to decide on it — one card «discard and draw» and its refusal. The shell opens the album directly, the
   * decline inside it; any decision that offers a second answer keeps its screen.
   */
  it('a decision whose ONE answer is a hand pick IS that pick — the album opens directly', () => {
    const pick = handPick({discardPrompt: {min: 1, max: 1, exchange: {icon: 'cards', amount: 1, perCard: false}}});
    const vm = buildEffectDecision(or([pick, leaf('Do nothing', {kind: 'skip'})], cardContext()), {handNames: HAND});
    expect(vm?.directPick).eq(vm?.actions[0]);
    expect(vm?.directPick?.optionIndex).eq(0);

    // A second answer beside the pick: the screen stands (the decline is still a button).
    const two = buildEffectDecision(
      or([pick, leaf('Gain 1 M€'), leaf('Do nothing', {kind: 'skip'})], cardContext()), {handNames: HAND});
    expect(two?.directPick).is.undefined;
    expect(two?.decline?.optionIndex).eq(2);
    // No decline at all: a mandatory pick is not this shape.
    expect(buildEffectDecision(or([pick, leaf('Gain 1 M€')], cardContext()), {handNames: HAND})?.directPick).is.undefined;
  });

  it('a YES / NO keeps its two cards — the refusal stays a card there, never a button', () => {
    const yes = leaf('Pay 2 M€ to draw a card', {
      effects: [{direction: 'cost', icon: 'megacredits', amount: 2}, {direction: 'gain', icon: 'cards', amount: 1}],
    });
    const vm = buildEffectDecision(or([yes, leaf('Do nothing', {kind: 'skip'})], cardContext()), {handNames: HAND});
    expect(vm?.actions.map((a) => a.role)).deep.eq(['primary', 'decline']);
    expect(vm?.decline).is.undefined;
    expect(vm?.directPick).is.undefined;
  });

  it('a list of targets declines with the button — every target stays a card, the refusal is none of them', () => {
    const steal = (color: string) => leaf(`Steal from ${color}`, {
      kind: 'resourceRemoval', icon: 'plants', amount: 3, player: {color, current: 5, resulting: 2},
    });
    // The server's order with the decline MID-list (RemoveAnyPlants).
    const vm = buildEffectDecision(
      or([steal('red'), leaf('Do not remove', {kind: 'skip'}), steal('blue')], cardContext('attack')), {handNames: HAND});
    expect(vm?.actions.map((a) => a.optionIndex)).deep.eq([0, 2]);
    expect(vm?.decline?.optionIndex, 'the SERVER index').eq(1);
    expect(vm?.decline?.title).eq(DECLINE_ATTACK);
  });

  it('scales a per-card exchange, and stays quiet when there is nothing back', () => {
    expect(chipsFromDiscard({min: 3, max: 3, exchange: {icon: 'megacredits', amount: 2, perCard: true}}))
      .deep.eq([
        {direction: 'cost', icon: 'cards', amount: 3},
        {direction: 'gain', icon: 'megacredits', amount: 6},
      ]);
    expect(chipsFromDiscard({min: 1, max: 1})).deep.eq([{direction: 'cost', icon: 'cards', amount: 1}]);
    expect(chipsFromDiscard(undefined)).deep.eq([]);
  });

  // ── the source ────────────────────────────────────────────────────────────

  it('carries the source, and only claims it is inspectable when it IS a card', () => {
    const decline = leaf('Do nothing', {kind: 'skip'});
    const card = buildEffectDecision(or([leaf('a'), decline], cardContext()), {handNames: HAND});
    expect(card?.source).deep.eq({kind: 'card', card: CardName.MARS_UNIVERSITY, inspectable: true});
    expect(card?.eyebrowKey).eq('Card effect');
    expect(card?.trigger).eq('You played a science tag.');

    // A colony / system source has nothing to open in the card viewer — no
    // fake card, and no L3 hint downstream.
    const colony = buildEffectDecision(
      or([leaf('a'), decline], {source: {kind: 'colony'}, mode: 'optional-effect'}), {handNames: HAND});
    expect(colony?.source).deep.eq({kind: 'colony', card: undefined, inspectable: false});
    expect(colony?.eyebrowKey).eq('Colony effect');

    // A subsystem of the board says its own name: «Mars Hydronetwork», never «game rule» — and there is nothing to open.
    const hydro = buildEffectDecision(
      or([leaf('a'), leaf('b')], {source: {kind: 'system', name: 'Mars Hydronetwork'}, mode: 'effect-choice'}), {handNames: HAND});
    expect(hydro?.eyebrowKey).eq('Mars Hydronetwork');
    expect(hydro?.source, 'the eyebrow is its source').eq(undefined);

    // The MODE outranks the source for the context chip.
    const attack = buildEffectDecision(
      or([leaf('a'), decline], cardContext('attack')), {handNames: HAND});
    expect(attack?.eyebrowKey).eq(EYEBROW_ATTACK);
  });

  /**
   * THE EMBEDDED CRUMB TAIL. When the workspace whose press raised this
   * decision hosts it, the surface hands its stage name UP instead of drawing a
   * kicker of its own — and a tail must never echo the host's root noun
   * («КАРТЫ В РУКЕ › ГАНИМЕД › ЭФФЕКТ КАРТЫ» says «карты» twice). So the SOURCE
   * kind deliberately does not enter; only the structural mode does.
   */
  it('names its embedded STAGE from the mode alone — never from the source', () => {
    const decline = leaf('Do nothing', {kind: 'skip'});
    const card = buildEffectDecision(or([leaf('a'), decline], cardContext()), {handNames: HAND});
    expect(card?.stageKey).eq(STAGE_EFFECT);

    // A colony source is still «ЭФФЕКТ» as a tail — the crumb's root and
    // subject already say whose flow this is.
    const colony = buildEffectDecision(
      or([leaf('a'), decline], {source: {kind: 'colony'}, mode: 'optional-effect'}), {handNames: HAND});
    expect(colony?.stageKey).eq(STAGE_EFFECT);
    expect(colony?.eyebrowKey, 'the standalone chip still names the source').eq('Colony effect');

    const attack = buildEffectDecision(or([leaf('a'), decline], cardContext('attack')), {handNames: HAND});
    expect(attack?.stageKey).eq(EYEBROW_ATTACK);
  });

  /**
   * THE TAIL IS HANDED ON, NEVER RETRACTED. Between an answer and the thing it
   * bought nobody owns the crumb's stage, and clearing it there drops the line
   * back to the play's own «РАЗЫГРАНО» — two steps behind a flow that only
   * moves forward. Derived from the server's own effect chips, so the branch
   * that resolves on the press («Конференция на Олимпе») and the one that opens
   * the hand («Марсианский университет») can never disagree.
   */
  it('names the stage a branch LEADS TO — from the chips, for both press kinds', () => {
    // Olympus: «снять жетон, чтобы добрать карту» resolves on the press.
    const olympus = buildEffectDecision(or([
      leaf('Remove a science resource from this card to draw a card',
        {effects: [{direction: 'gain', icon: 'cards', amount: 1}]}),
      leaf('Add a science resource to this card',
        {effects: [{direction: 'gain', icon: 'science', amount: 1}]}),
    ], cardContext('effect-choice')), {handNames: HAND});
    expect(nextStageKeyOf(olympus?.actions[0]), 'the branch that draws leads to the draw').eq(STAGE_CARD_DRAW);
    expect(nextStageKeyOf(olympus?.actions[1]), 'a branch that draws nothing leads nowhere countable').eq('');

    // Mars University: the same rule read off a discard EXCHANGE, so the hand
    // pick hands over the very same stage.
    const university = buildEffectDecision(or([
      handPick({discardPrompt: {min: 1, max: 1, exchange: {icon: 'cards', amount: 1, perCard: false}}}),
      leaf('Do nothing', {kind: 'skip'}),
    ], cardContext()), {handNames: HAND});
    expect(nextStageKeyOf(university?.actions[0])).eq(STAGE_CARD_DRAW);
    expect(university?.actions, 'the decline is a button, not an action').lengthOf(1);
    expect(nextStageKeyOf(undefined)).eq('');
  });

  it('keeps unavailable targets informational — never as a pressable action', () => {
    const model = or([leaf('Steal 4 M€'), leaf('Do nothing', {kind: 'skip'})], cardContext('attack'));
    (model as unknown as {disabledOptions: Array<unknown>}).disabledOptions = [
      {title: 'Steal from Blue', reason: 'Resources are protected'},
    ];
    const vm = buildEffectDecision(model, {handNames: HAND});
    expect(vm?.actions, 'the target — the decline is the button').lengthOf(1);
    expect(vm?.decline?.optionIndex).eq(1);
    expect(vm?.unavailable).deep.eq([{title: 'Steal from Blue', reason: 'Resources are protected', playerColor: undefined}]);
  });

  it('defaults the decline copy when the offer costs nothing', () => {
    const vm = buildEffectDecision(
      or([leaf('Turn the card face down'), leaf('Do nothing', {kind: 'skip'})], cardContext()), {handNames: HAND});
    expect(vm?.actions[1].title).eq(DECLINE_DEFAULT);
  });

  // ── the pad semantics ─────────────────────────────────────────────────────

  describe('the pad', () => {
    const vmOf = (options: Array<PlayerInputModel>) =>
      buildEffectDecision(or(options, cardContext()), {handNames: HAND})!;

    const offerThenDecline = () => [
      leaf('Gain 3 TR', {effects: [{direction: 'gain', icon: 'tr', amount: 3}]}),
      leaf('Do nothing', {kind: 'skip'}),
    ];

    it('A answers with the SERVER index of the focused action', () => {
      const vm = vmOf(offerThenDecline());
      expect(decisionPressIntent(vm, 0, 'primary')).deep.eq({kind: 'submit', optionIndex: 0});
      expect(decisionPressIntent(vm, 1, 'primary')).deep.eq({kind: 'submit', optionIndex: 1});
    });

    it('B STEPS BACK — it is never a silent decline', () => {
      // The single most dangerous thing a decision screen could do is treat the
      // back button as "no". Declining happens on its own card, deliberately.
      const vm = vmOf(offerThenDecline());
      expect(decisionPressIntent(vm, 0, 'back')).deep.eq({kind: 'defer'});
      expect(decisionPressIntent(vm, 1, 'back'), 'even ON the decline card').deep.eq({kind: 'defer'});
    });

    it('a second A cannot answer twice', () => {
      const vm = vmOf(offerThenDecline());
      expect(decisionPressIntent(vm, 0, 'primary', true)).is.undefined;
    });

    it('RT is the DECLINE of a button decline — and nothing on a YES / NO, or once an answer is on its way', () => {
      const attack = buildEffectDecision(
        or([leaf('Steal 4 M€', {player: {color: 'red'}}), leaf('Do nothing', {kind: 'skip'})], cardContext('attack')), {handNames: HAND})!;
      expect(decisionPressIntent(attack, 0, 'nextTab')).deep.eq({kind: 'decline', optionIndex: 1});
      expect(decisionPressIntent(attack, 0, 'nextTab', true), 'a second press cannot answer twice').is.undefined;
      expect(decisionPressIntent(vmOf(offerThenDecline()), 0, 'nextTab'), 'a YES / NO declines on its own card').is.undefined;
      // …and B is still never the decline.
      expect(decisionPressIntent(attack, 0, 'back')).deep.eq({kind: 'defer'});
    });

    it('the decline rides the shared pick shape (`declineModelOf`) into the album', () => {
      expect(declineModelOf(undefined)).is.undefined;
      expect(declineModelOf({optionIndex: 3, title: DISCARD_DECLINE_KEY, forgone: []}))
        .deep.eq({index: 3, label: DISCARD_DECLINE_KEY, forgone: []});
    });

    it('a navigating action HANDS OFF instead of answering', () => {
      const pick = handPick({discardPrompt: {min: 1, max: 1}});
      const vm = vmOf([pick, leaf('Do nothing', {kind: 'skip'})]);
      const press = decisionPressIntent(vm, 0, 'primary');
      expect(press?.kind).eq('handPick');
      expect(press?.kind === 'handPick' ? press.action.optionIndex : -1).eq(0);
    });

    it('X inspects the source only when there IS an inspectable one', () => {
      const withCard = vmOf(offerThenDecline());
      expect(decisionPressIntent(withCard, 0, 'inspect'))
        .deep.eq({kind: 'inspectSource', card: CardName.MARS_UNIVERSITY});

      const colony = buildEffectDecision(
        or(offerThenDecline(), {source: {kind: 'colony'}, mode: 'optional-effect'}), {handNames: HAND})!;
      expect(decisionPressIntent(colony, 0, 'inspect'), 'no fake card for a colony').is.undefined;
    });

    it('focus wraps in both directions', () => {
      const vm = vmOf(offerThenDecline());
      expect(decisionFocusStep(vm, 1, 1)).eq(0);
      expect(decisionFocusStep(vm, 0, -1)).eq(1);
    });

    it('says SELECT for a hand-off and CONFIRM for a decision made here', () => {
      const pick = handPick({discardPrompt: {min: 1, max: 1}});
      const nav = vmOf([pick, leaf('Gain 1 M€'), leaf('Do nothing', {kind: 'skip'})]);
      // The button decline names itself on RT, just before the way back.
      expect(decisionCommandKeys(nav, 0)).deep.eq(['Navigate', 'Select', 'Inspect the source', DECLINE_DEFAULT, 'Minimize']);
      expect(decisionCommandKeys(nav, 1)).deep.eq(['Navigate', 'Confirm', 'Inspect the source', DECLINE_DEFAULT, 'Minimize']);
      expect(decisionCommands(nav, 0).map((c) => c.control)).deep.eq(['dpad', 'confirm', 'secondary', 'triggerR', 'back']);
      // A YES / NO has no RT: its refusal is the second card.
      expect(decisionCommands(vmOf(offerThenDecline()), 1).map((c) => c.control)).deep.eq(['dpad', 'confirm', 'secondary', 'back']);

      const colony = buildEffectDecision(
        or(offerThenDecline(), {source: {kind: 'colony'}, mode: 'optional-effect'}), {handNames: HAND})!;
      expect(decisionCommandKeys(colony, 0), 'no source verb without a source')
        .deep.eq(['Navigate', 'Confirm', 'Minimize']);
    });
  });

  // ── the 'spend-source' genre — one fixed cost, several stores that can pay
  //    it (Modular Floodgates' stored steel vs the supply). The decision is
  //    WHERE the units leave from, so every key talks about the source and
  //    «Choose an effect» must never appear over a payment split. ────────────

  describe('spend-source', () => {
    const split = () => [
      leaf('Spend 1 steel from your supply', {
        kind: 'generic', icon: 'steel', amount: 1,
        effects: [{direction: 'cost', icon: 'steel', amount: 1, current: 3, resulting: 2}],
      }),
      leaf('Spend 1 steel from Modular Floodgates', {
        kind: 'generic', icon: 'steel', amount: 1, card: CardName.MODULAR_FLOODGATES,
        effects: [{direction: 'cost', icon: 'steel', amount: 1, current: 2, resulting: 1, note: 'on the card'}],
      }),
    ];

    it('asks about the SOURCE — eyebrow, headline and crumb tail all talk storage', () => {
      const vm = buildEffectDecision(
        or(split(), cardContext('spend-source', CardName.SPACE_ELEVATOR)), {handNames: HAND})!;
      expect(vm.eyebrowKey).eq(EYEBROW_SPEND_SOURCE);
      expect(vm.headlineKey).eq(HEADLINE_STEEL_SOURCE);
      expect(vm.stageKey).eq(STAGE_SOURCE);
      // No decline: both rows are real answers, each with its own cost chip
      // (`current → resulting` of ITS store — the card share carries the
      // disambiguating note).
      expect(vm.declineIndex).is.undefined;
      expect(vm.actions.map((a) => a.chips.length)).deep.eq([1, 1]);
      // Who charges stays inspectable, exactly as in every other decision.
      expect(vm.source?.card).eq(CardName.SPACE_ELEVATOR);
    });

    it('a LONE option is a CONFIRMATION screen, never the generic list', () => {
      // Empty supply: the card is the only store left. The server deliberately
      // does NOT reduce this OrOptions (a protected store leaves only on an
      // explicit press), so the single-branch gate must not bounce it back to
      // the legacy text block.
      const lone = or([split()[1]], cardContext('spend-source', CardName.SPACE_ELEVATOR));
      const vm = buildEffectDecision(lone, {handNames: HAND})!;
      expect(vm, 'the premium screen must accept the lone split').is.not.undefined;
      expect(vm.eyebrowKey).eq(EYEBROW_SPEND_SOURCE);
      // «Select a source» over one row is a question with no choice — the
      // lone form asks for a confirmation instead.
      expect(vm.headlineKey).eq(HEADLINE_STEEL_SOURCE_CONFIRM);
      expect(vm.actions).has.length(1);
      expect(vm.actions[0].chips).has.length(1);
      expect(vm.source?.card).eq(CardName.SPACE_ELEVATOR);

      // …and the exception is the GENRE's, not every prompt's: a lone branch
      // of any other mode keeps the reduce-anomaly refusal.
      expect(buildEffectDecision(or([split()[1]], cardContext()), {handNames: HAND})).is.undefined;
    });
  });
});
