import {mount} from '@vue/test-utils';
import {globalConfig} from '../getLocalVue';
import {expect} from 'chai';
import ConsoleActionComposer from '@/client/components/console/ConsoleActionComposer.vue';
import {
  cancelConsoleHandPick, consoleHandPickState, declineConsoleHandPick, handPickArmsDiscardTray, resetConsoleHandPick, resolveConsoleHandPick,
} from '@/client/console/consoleHandPick';

/*
 * A NESTED-INPUT OR-BRANCH IS A DOOR, NOT A DEAD END.
 *
 * «Хищники» in a MarsBot game: the removal picker the server builds is an
 * `OrOptions` whose FIRST option is the card `SelectCard` and whose second is the
 * bot's storage/M€ proxy (`RemoveResourcesFromCard.execute`). The composer used
 * to render that first row DISABLED with «недоступно на этом экране», so the only
 * reachable target was the bot — the card's whole point (take an animal from an
 * opponent) was gone the moment a bot sat at the table.
 *
 * The shape is generic (any `OrOptions` carrying an input option), so these specs
 * assert the CONTRACT: the branch descends, the answer NESTS byte-identically
 * into `{type:'or', index, response:<nested>}`, and B walks back exactly one
 * logical level.
 */

const GlyphStub = {name: 'GamepadGlyph', props: ['control'], template: '<i class="glyph-stub" />'};

const PLAYER_VIEW: any = {
  id: 'p1',
  thisPlayer: {color: 'blue', name: 'Me', megacredits: 47, steel: 0, titanium: 0, plants: 0, energy: 0, heat: 0, tableau: []},
  players: [{color: 'blue', name: 'Me', tableau: []}],
  game: {generation: 1},
  cardsInHand: [],
};

/** A view whose OPPONENT holds the animal card — the removal reaches across the
 *  table, which is exactly the target the bug hid. */
function viewWithOpponentCard(name: string, resources: number): any {
  return {
    ...PLAYER_VIEW,
    players: [
      {color: 'blue', name: 'Me', tableau: []},
      {color: 'red', name: 'victor', tableau: [{name, resources}]},
    ],
  };
}

function entryFor(cardName: string) {
  return {
    group: {key: cardName, cardName, isCorporation: false, isDisabled: false, nodes: [{key: cardName + '#0', actionNode: undefined, renderRoot: undefined, text: undefined}]},
    cardName,
    isCorporation: false,
    state: {status: 'available', activatable: true, reasons: [], softReason: undefined},
  } as any;
}

function factory(preview: any, cardName: string, view: any) {
  return mount(ConsoleActionComposer, {
    ...globalConfig,
    global: {...globalConfig.global, stubs: {GamepadGlyph: GlyphStub}},
    props: {playerView: view, entry: entryFor(cardName), preview, nodeIndex: 0},
  });
}

/** The picker `RemoveResourcesFromCard` builds when a MarsBot is a legal target:
 *  [the card SelectCard, the bot's player-row]. */
function removalOr(cards: ReadonlyArray<{name: string, resources?: number}>) {
  return {
    type: 'or',
    title: 'Select card to remove 1 animal',
    buttonLabel: 'Save',
    options: [
      {type: 'card', title: 'Select card to remove 1 animal', buttonLabel: 'Remove resource(s)', cards, min: 1, max: 1},
      {
        type: 'option', title: 'Remove 1 animal from Bot', buttonLabel: 'Remove',
        metadata: {kind: 'resourceRemoval', icon: 'animal', amount: 1, player: {color: 'red', current: 96, resulting: 95}},
      },
    ],
  };
}

function predatorsPreview(cards: ReadonlyArray<{name: string, resources?: number}>) {
  return {
    card: 'Predators', isCorporation: false, kind: 'bespoke',
    branches: [{
      index: -1, title: '', available: true, renderKeys: [], effects: [],
      steps: [{kind: 'input', input: removalOr(cards), amount: -1, cardResource: 'animal'}],
    }],
  };
}

describe('ConsoleActionComposer — a nested-input or-branch', () => {
  it('the card branch is PICKABLE (never «недоступно на этом экране») and marked as a door', async () => {
    const w = factory(predatorsPreview([{name: 'Birds', resources: 4}]), 'Predators', viewWithOpponentCard('Birds', 4));
    await w.vm.$nextTick();
    const vm = w.vm as any;
    vm.openChoice(vm.allChoices[0]);
    await w.vm.$nextTick();

    const rows = vm.listItems;
    expect(rows).to.have.length(2);
    // THE BUG: the branch that reaches the opponent's card was rendered disabled
    // with a reason the rules never gave.
    expect(rows[0].disabled, 'the card branch stays selectable').to.eq(false);
    expect(rows[0].reason, 'and invents no refusal').to.eq('');
    expect(rows[0].nested, 'it is a door — it opens a pick of its own').to.eq(true);
    // …and the bot row is an ordinary leaf beside it.
    expect(rows[1].nested ?? false).to.eq(false);
    // The variant grammar's door (TR51 — `ConsoleVariantChoice`): one ›, on the branch that opens a pick of its own.
    expect(w.findAll('.con-composer__sublist .con-vchoice__door')).to.have.length(1);
    w.unmount();
  });

  it('pointed at ITSELF, the gain goes on from what the removal left: «1 → 2», never the «2 → 3» of another card\'s animal', async () => {
    const own = {...PLAYER_VIEW.thisPlayer, tableau: [{name: 'Predators', resources: 2}]};
    const view = {...PLAYER_VIEW, thisPlayer: own, players: [own, {color: 'red', name: 'victor', tableau: [{name: 'Birds', resources: 4}]}]};
    const branch = {
      ...predatorsPreview([]).branches[0],
      effects: [
        {direction: 'gain', icon: 'animal', amount: 1, current: 2, resulting: 3, note: 'on this card'}, {direction: 'gain', icon: 'vp', amount: 1, current: 2, resulting: 3},
      ],
      steps: [{
        kind: 'input', amount: -1, cardResource: 'animal', vpBox: {'Birds': {from: 4, to: 3}, 'Predators': {from: 2, to: 1}},
        input: {type: 'card', title: 'Select card to remove 1 animal', buttonLabel: 'Remove resource(s)', cards: [{name: 'Birds', resources: 4}, {name: 'Predators', resources: 2}], min: 1, max: 1},
      }],
    };
    const w = factory({...predatorsPreview([]), branches: [branch]}, 'Predators', view);
    await w.vm.$nextTick();
    const vm = w.vm as any;
    const gains = () => vm.heroGain.map((e: {current: number, resulting: number}) => `${e.current} → ${e.resulting}`);
    expect(gains(), 'no target yet').to.deep.eq(['2 → 3', '2 → 3']);
    vm.openChoice(vm.allChoices[0]);
    await w.vm.$nextTick();
    const seat = (name: string) => {
      const owners = vm.playedTargetModel.owners as ReadonlyArray<{id: string, candidates: ReadonlyArray<{cardName: string}>}>;
      const owner = owners.find((o) => o.candidates.some((c) => c.cardName === name))!;
      vm.sub = {...vm.sub, focus: {ownerId: owner.id, index: owner.candidates.findIndex((c) => c.cardName === name)}};
    };
    seat('Birds');
    await w.vm.$nextTick();
    expect(gains(), 'the cursor on another card').to.deep.eq(['2 → 3', '2 → 3']);
    seat('Predators');
    await w.vm.$nextTick();
    expect(gains(), 'the cursor on this very card').to.deep.eq(['1 → 2', '1 → 2']);
    vm.confirmPlayedTarget();
    await w.vm.$nextTick();
    expect(vm.captured[0]).to.deep.eq({type: 'card', cards: ['Predators']});
    expect(gains(), 'the answered target').to.deep.eq(['1 → 2', '1 → 2']);
    w.unmount();
  });

  it('picking it DESCENDS into the embedded played-target step and nests the answer', async () => {
    const w = factory(predatorsPreview([{name: 'Birds', resources: 4}]), 'Predators', viewWithOpponentCard('Birds', 4));
    await w.vm.$nextTick();
    const vm = w.vm as any;
    vm.openChoice(vm.allChoices[0]);
    await w.vm.$nextTick();
    vm.pickListItem(0);
    await w.vm.$nextTick();

    // The SAME surface a bare card pick opens — a bot row above it is no reason
    // for pointing at a card to feel different.
    expect(vm.sub.kind).to.eq('playedTarget');
    expect(w.find('.con-ptsel').exists(), 'the embedded step is open').to.eq(true);

    vm.confirmPlayedTarget();
    await w.vm.$nextTick();
    // BYTE PARITY with the live prompt: the card pick nests into the branch.
    expect(vm.captured[0]).to.deep.eq({type: 'or', index: 0, response: {type: 'card', cards: ['Birds']}});
    expect(vm.sub, 'the descent closes on its answer').to.eq(undefined);
    // …and the collapsed row names the CARD, not the question it answered.
    expect(vm.chosenLabel(vm.allChoices[0])).to.eq('Birds');
    expect(vm.chosenImpact(vm.allChoices[0])).to.eq('4 → 3');
    w.unmount();
  });

  it('B out of the descent returns to the BRANCH LIST — one logical level', async () => {
    const w = factory(predatorsPreview([{name: 'Birds', resources: 4}]), 'Predators', viewWithOpponentCard('Birds', 4));
    await w.vm.$nextTick();
    const vm = w.vm as any;
    vm.openChoice(vm.allChoices[0]);
    await w.vm.$nextTick();
    vm.pickListItem(0);
    await w.vm.$nextTick();

    vm.handleIntent({kind: 'press', button: 'back'});
    await w.vm.$nextTick();
    expect(vm.sub.kind, 'back lands on the or-list, not out of the pick').to.eq('list');
    expect(vm.sub.index, 'with the cursor on the branch it opened').to.eq(0);
    expect(vm.captured[0], 'and nothing was captured on the way').to.eq(undefined);
    w.unmount();
  });

  it('a FLAT nested list answers when the candidates are not on any tableau', async () => {
    // Nobody's tableau holds «Birds» here, so the descent is the premium list
    // rather than the tableau step — and it still nests byte-identically.
    const w = factory(predatorsPreview([{name: 'Birds', resources: 4}]), 'Predators', PLAYER_VIEW);
    await w.vm.$nextTick();
    const vm = w.vm as any;
    vm.openChoice(vm.allChoices[0]);
    await w.vm.$nextTick();
    vm.pickListItem(0);
    await w.vm.$nextTick();

    expect(vm.sub.kind).to.eq('orNested');
    expect(vm.listItems.map((it: any) => it.key)).to.deep.eq(['Birds']);
    // The step's own delta reaches the nested rows: a removal reads `4 → 3`.
    expect(vm.listItems[0].impact).to.eq('4 → 3');
    vm.pickListItem(0);
    await w.vm.$nextTick();
    expect(vm.captured[0]).to.deep.eq({type: 'or', index: 0, response: {type: 'card', cards: ['Birds']}});
    w.unmount();
  });

  it('the LEAF branch beside it still submits its bare option response', async () => {
    const w = factory(predatorsPreview([{name: 'Birds', resources: 4}]), 'Predators', viewWithOpponentCard('Birds', 4));
    await w.vm.$nextTick();
    const vm = w.vm as any;
    vm.openChoice(vm.allChoices[0]);
    await w.vm.$nextTick();
    vm.pickListItem(1);
    await w.vm.$nextTick();

    expect(vm.captured[0]).to.deep.eq({type: 'or', index: 1, response: {type: 'option'}});
    expect(vm.sub).to.eq(undefined);
    w.unmount();
  });

  it('an answered branch wears the ANSWER mark, not the door chevron', async () => {
    const w = factory(predatorsPreview([{name: 'Birds', resources: 4}]), 'Predators', viewWithOpponentCard('Birds', 4));
    await w.vm.$nextTick();
    const vm = w.vm as any;
    vm.openChoice(vm.allChoices[0]);
    await w.vm.$nextTick();
    vm.pickListItem(0);
    await w.vm.$nextTick();
    vm.confirmPlayedTarget();
    await w.vm.$nextTick();
    vm.openChoice(vm.allChoices[0]);
    await w.vm.$nextTick();

    const row = w.findAll('.con-composer__sublist .con-vchoice__opt')[0];
    expect(row.find('.con-vchoice__seal--on').exists(), 'the answered branch reads as answered — the ONE seal').to.eq(true);
    expect(row.find('.con-vchoice__door').exists(), 'and no longer as an unopened door').to.eq(false);
    w.unmount();
  });

  it('a branch this screen cannot draw keeps its honest refusal', async () => {
    // A nested `SelectAmount` has no host here. It must NOT become a door onto
    // an empty list — a row that opens into nothing is a worse lie than one that
    // says the screen cannot serve it.
    const preview = {
      card: 'Predators', isCorporation: false, kind: 'bespoke',
      branches: [{
        index: -1, title: '', available: true, renderKeys: [], effects: [],
        steps: [{
          kind: 'input',
          input: {
            type: 'or', title: 'Choose', buttonLabel: 'Save',
            options: [
              {type: 'amount', title: 'How many?', buttonLabel: 'Save', min: 1, max: 3, maxByDefault: false},
              {type: 'option', title: 'Remove 1 animal from Bot', buttonLabel: 'Remove'},
            ],
          },
        }],
      }],
    };
    const w = factory(preview, 'Predators', PLAYER_VIEW);
    await w.vm.$nextTick();
    const vm = w.vm as any;
    vm.openChoice(vm.allChoices[0]);
    await w.vm.$nextTick();

    expect(vm.listItems[0].disabled).to.eq(true);
    expect(vm.listItems[0].nested, 'it is not advertised as a door').to.eq(false);
    expect(vm.listItems[0].reason).to.not.eq('');
    vm.pickListItem(0);
    await w.vm.$nextTick();
    expect(vm.sub.kind, 'and A on it does nothing').to.eq('list');
    w.unmount();
  });

  it('answering the leaf AFTER a nested answer forgets the nested one', async () => {
    // Two answers to one question must never coexist: the row would name a card
    // while the capture takes from the bot.
    const w = factory(predatorsPreview([{name: 'Birds', resources: 4}]), 'Predators', viewWithOpponentCard('Birds', 4));
    await w.vm.$nextTick();
    const vm = w.vm as any;
    vm.openChoice(vm.allChoices[0]);
    await w.vm.$nextTick();
    vm.pickListItem(0);
    await w.vm.$nextTick();
    vm.confirmPlayedTarget();
    await w.vm.$nextTick();

    vm.openChoice(vm.allChoices[0]);
    await w.vm.$nextTick();
    vm.pickListItem(1);
    await w.vm.$nextTick();

    expect(vm.captured[0]).to.deep.eq({type: 'or', index: 1, response: {type: 'option'}});
    expect(vm.chosenLabel(vm.allChoices[0]), 'the row names the bot option, not the old card')
      .to.eq('Remove 1 animal from Bot');
    w.unmount();
  });
});

/*
 * A CARD FROM THE HAND IS CHOSEN IN THE HAND — at every depth (the owner's hard rule 2026-10-13, after a TV photo of
 * Mars University's discard listed as a column of card NAMES). An `or` option whose own question is a pick FROM THE
 * HAND (Mars University's «discard a card to draw one» beside «do nothing») opens the hand album through the bridge —
 * never the composer's flat list — and its answer nests into THAT option.
 */
describe('ConsoleActionComposer — an `or` option that picks FROM THE HAND', () => {
  afterEach(() => resetConsoleHandPick());

  const HAND_VIEW = {...PLAYER_VIEW, cardsInHand: [{name: 'Algae'}, {name: 'Lichen'}]};

  function discardOrPreview() {
    return {
      card: 'Mars University', isCorporation: false, kind: 'bespoke',
      branches: [{
        index: -1, title: '', available: true, renderKeys: [], effects: [],
        steps: [{
          kind: 'input',
          input: {
            type: 'or', title: 'You played a science tag.', buttonLabel: 'Confirm',
            options: [
              {
                type: 'card', title: 'Select a card to discard', buttonLabel: 'Discard',
                cards: [{name: 'Algae'}, {name: 'Lichen'}], min: 1, max: 1,
                discardPrompt: {source: {kind: 'card', card: 'Mars University'}, min: 1, max: 1},
              },
              {type: 'option', title: 'Do nothing', buttonLabel: 'Confirm'},
            ],
          },
        }],
      }],
    };
  }

  it('A on the discard option opens the HAND ALBUM — never a list of names — with the raw marker and nothing leaving', async () => {
    const w = factory(discardOrPreview(), 'Mars University', HAND_VIEW);
    await w.vm.$nextTick();
    const vm = w.vm as any;
    vm.openChoice(vm.allChoices[0]);
    await w.vm.$nextTick();
    vm.pickListItem(0);
    await w.vm.$nextTick();

    // The hand is NEVER a list of the composer's own: the composer keeps the OPTION list it stood on (the level the
    // album answers, and the one B returns to) — never a nested list of the hand's names.
    expect(vm.sub?.kind, 'the option list waits under the album').to.eq('list');
    expect(vm.listItems.map((it: any) => it.card), 'its rows are the two answers, not the hand').to.deep.eq([undefined, undefined]);
    expect(consoleHandPickState.active, 'the hand album took the pick').to.eq(true);
    const req = consoleHandPickState.request!;
    expect([...req.selectable]).to.deep.eq(['Algae', 'Lichen']);
    expect(req.discard, 'the server\'s discard marker rides raw — the album wears the discard\'s skin').to.not.eq(undefined);
    expect(req.leaving, 'a pre-select: nothing leaves the hand before the commit').to.eq('none');
    expect(handPickArmsDiscardTray(req), 'so the discard tray is never armed by this pick').to.eq(false);
    w.unmount();
  });

  it('the album\'s answer nests into the option, and the row names the CARD', async () => {
    const w = factory(discardOrPreview(), 'Mars University', HAND_VIEW);
    await w.vm.$nextTick();
    const vm = w.vm as any;
    vm.openChoice(vm.allChoices[0]);
    await w.vm.$nextTick();
    vm.pickListItem(0);
    await w.vm.$nextTick();
    resolveConsoleHandPick(['Lichen' as never]);
    await w.vm.$nextTick();

    expect(vm.captured[0]).to.deep.eq({type: 'or', index: 0, response: {type: 'card', cards: ['Lichen']}});
    expect(vm.sub, 'the answer closes the option list').to.eq(undefined);
    expect(vm.chosenLabel(vm.allChoices[0]), 'the answer, not the question — and a discard SAYS it is one').to.eq('Discard: Lichen');
    w.unmount();
  });

  it('B in the album returns to the OPTION LIST, cursor on the discard — one logical level', async () => {
    const w = factory(discardOrPreview(), 'Mars University', HAND_VIEW);
    await w.vm.$nextTick();
    const vm = w.vm as any;
    vm.openChoice(vm.allChoices[0]);
    await w.vm.$nextTick();
    vm.pickListItem(0);
    await w.vm.$nextTick();
    cancelConsoleHandPick();
    await w.vm.$nextTick();

    expect(vm.sub.kind).to.eq('list');
    expect(vm.sub.index).to.eq(0);
    expect(vm.captured[0], 'nothing captured on the way back').to.eq(undefined);
    w.unmount();
  });
});

/*
 * AN OPTIONAL CHOICE DECLINES WITH A BUTTON (the owner's decisions, 2026-10-13): the server's skip-marked refusal is
 * no row among the answers — it is RT, repeated by a plate in the surface's question line — and a choice whose ONE
 * answer is a pick (Mars University's discard) has no list at all: A on its row opens that pick directly, the decline
 * inside it.
 */
describe('ConsoleActionComposer — an OPTIONAL choice declines with a button', () => {
  afterEach(() => resetConsoleHandPick());

  const HAND_VIEW = {...PLAYER_VIEW, cardsInHand: [{name: 'Algae'}, {name: 'Lichen'}]};

  function previewOf(input: any) {
    return {
      card: 'Mars University', isCorporation: false, kind: 'bespoke',
      branches: [{index: -1, title: '', available: true, renderKeys: [], effects: [], steps: [{kind: 'input', input}]}],
    };
  }

  /** Mars University's live shape: the hand discard, and «do nothing» carrying the SKIP marker. */
  const markedDiscard = () => ({
    type: 'or', title: 'You played a science tag.', buttonLabel: 'Confirm',
    options: [
      {
        type: 'card', title: 'Select a card to discard', buttonLabel: 'Discard',
        cards: [{name: 'Algae'}, {name: 'Lichen'}], min: 1, max: 1,
        discardPrompt: {source: {kind: 'card', card: 'Mars University'}, min: 1, max: 1, exchange: {icon: 'cards', amount: 1}},
      },
      {type: 'option', title: 'Do nothing', buttonLabel: 'Confirm', metadata: {kind: 'skip'}},
    ],
  });

  it('A on the row opens the HAND ALBUM directly — no option list — with the decline inside it', async () => {
    const w = factory(previewOf(markedDiscard()), 'Mars University', HAND_VIEW);
    await w.vm.$nextTick();
    const vm = w.vm as any;
    vm.openChoice(vm.allChoices[0]);
    await w.vm.$nextTick();

    expect(vm.sub, 'no list stands under the album: there was nothing to choose on it').to.eq(undefined);
    expect(consoleHandPickState.active).to.eq(true);
    expect(consoleHandPickState.request?.decline, 'the refusal of a discard, forgoing the card it would draw')
      .to.deep.eq({index: 1, label: 'Do not discard', forgone: [{direction: 'gain', icon: 'cards', amount: 1}]});
    w.unmount();
  });

  it('RT in the album answers the choice with its DECLINE — and the row reads the refusal', async () => {
    const w = factory(previewOf(markedDiscard()), 'Mars University', HAND_VIEW);
    await w.vm.$nextTick();
    const vm = w.vm as any;
    vm.openChoice(vm.allChoices[0]);
    await w.vm.$nextTick();
    declineConsoleHandPick();
    await w.vm.$nextTick();

    expect(consoleHandPickState.active).to.eq(false);
    expect(vm.captured[0], 'byte-identical to the old decline row').to.deep.eq({type: 'or', index: 1, response: {type: 'option'}});
    expect(vm.chosenLabel(vm.allChoices[0]), 'the refusal in its own words, never «Do nothing»').to.eq('Do not discard');
    w.unmount();
  });

  it('B in an album opened straight from its row goes back to the ROW — there is no list above it', async () => {
    const w = factory(previewOf(markedDiscard()), 'Mars University', HAND_VIEW);
    await w.vm.$nextTick();
    const vm = w.vm as any;
    vm.openChoice(vm.allChoices[0]);
    await w.vm.$nextTick();
    cancelConsoleHandPick();
    await w.vm.$nextTick();

    expect(vm.sub).to.eq(undefined);
    expect(vm.captured[0], 'B is never a decline').to.eq(undefined);
    w.unmount();
  });

  it('a list of answers drops the decline ROW — RT declines, the bar names it, B is never the refusal', async () => {
    const steal = {
      type: 'or', title: 'Remove up to 3 plants', buttonLabel: 'Confirm',
      options: [
        {type: 'option', title: 'Remove 3 plants from red', buttonLabel: 'Confirm', metadata: {kind: 'resourceRemoval', icon: 'plants', amount: 3, player: {color: 'red', current: 5, resulting: 2}}},
        {type: 'option', title: 'Do not remove', buttonLabel: 'Confirm', metadata: {kind: 'skip'}},
        {type: 'option', title: 'Remove 3 plants from green', buttonLabel: 'Confirm', metadata: {kind: 'resourceRemoval', icon: 'plants', amount: 3, player: {color: 'green', current: 4, resulting: 1}}},
      ],
    };
    const w = factory(previewOf(steal), 'Mars University', PLAYER_VIEW);
    await w.vm.$nextTick();
    const vm = w.vm as any;
    vm.openChoice(vm.allChoices[0]);
    await w.vm.$nextTick();

    expect(vm.sub?.kind).to.eq('list');
    expect(vm.listItems.map((it: any) => it.label), 'the two targets — the refusal is no row')
      .to.deep.eq(['Remove 3 plants from red', 'Remove 3 plants from green']);
    expect(vm.subDecline?.index).to.eq(1);
    expect(vm.footCommands.find((c: any) => c.control === 'triggerR')?.label).to.eq('Do not remove');
    expect(w.find('[data-decline-plate]').exists(), 'the plate stands in the question line').to.eq(true);

    vm.onSubPress('back');
    await w.vm.$nextTick();
    expect(vm.captured[0], 'B steps back — never the decline').to.eq(undefined);

    vm.openChoice(vm.allChoices[0]);
    await w.vm.$nextTick();
    vm.onSubPress('nextTab');
    await w.vm.$nextTick();
    expect(vm.captured[0]).to.deep.eq({type: 'or', index: 1, response: {type: 'option'}});
    expect(vm.sub).to.eq(undefined);
    w.unmount();
  });

  it('a YES / NO keeps its two answers — the refusal stays a row there', async () => {
    const yesNo = {
      type: 'or', title: 'Use the effect?', buttonLabel: 'Confirm',
      options: [
        {type: 'option', title: 'Gain 3 TR', buttonLabel: 'Confirm', metadata: {effects: [{direction: 'gain', icon: 'tr', amount: 3}]}},
        {type: 'option', title: 'Do nothing', buttonLabel: 'Confirm', metadata: {kind: 'skip'}},
      ],
    };
    const w = factory(previewOf(yesNo), 'Mars University', PLAYER_VIEW);
    await w.vm.$nextTick();
    const vm = w.vm as any;
    vm.openChoice(vm.allChoices[0]);
    await w.vm.$nextTick();
    expect(vm.listItems).to.have.length(2);
    expect(vm.subDecline).to.eq(undefined);
    w.unmount();
  });
});
