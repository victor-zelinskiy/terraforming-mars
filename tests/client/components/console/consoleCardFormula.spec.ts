import {expect} from 'chai';
import {mount} from '@vue/test-utils';
import ConsoleCardFormula from '@/client/components/console/ConsoleCardFormula.vue';
import {allScopeActionCardNames, playerActions} from '@/client/components/actions/actionExtraction';
import {allScopeEffectCardNames, playerEffects} from '@/client/components/effects/effectExtraction';
import {CardName} from '@/common/cards/CardName';
import {CardModel} from '@/common/models/CardModel';
import {ICardRenderEffect, ICardRenderRoot} from '@/common/cards/render/Types';

/**
 * A card's formula outside its card — an action's tile, an effect's tile, the repeated action — is drawn by the SAME renderer
 * as the card's face. The browse screens used to draw it with the old face's nodes, and the tile beside a card wore another
 * arrow than the card. These rows hold the two ends: every source of the scope still draws (or says) something here, and
 * nothing of it falls to the renderer's «unknown» chip.
 */
type Source = {key: string, node: ICardRenderEffect | undefined, root: ICardRenderRoot | undefined, text: string | undefined};

const tableauOf = (names: ReadonlyArray<CardName>) => names.map((name) => ({name}) as CardModel);
const actions = (): Array<Source> => playerActions(tableauOf(allScopeActionCardNames()))
  .map((e) => ({key: e.key, node: e.actionNode, root: e.renderRoot, text: e.text}));
const effects = (): Array<Source> => playerEffects(tableauOf(allScopeEffectCardNames()))
  .map((e) => ({key: e.key, node: e.effectNode, root: e.renderRoot, text: e.text}));

function drawn(source: Source) {
  return mount(ConsoleCardFormula, {props: {node: source.node, root: source.root, text: source.text, textClass: 'words'}});
}

describe('ConsoleCardFormula', () => {
  for (const [family, sources, floor] of [['action', actions, 150], ['effect', effects, 100]] as const) {
    it(`every ${family} of the scope draws its printed formula or says its words`, () => {
      const list = sources();
      expect(list.length, 'anti-vacuous: the scope is walked').to.be.greaterThan(floor);
      const empty: Array<string> = [];
      const unknown: Array<string> = [];
      let formulas = 0;
      for (const source of list) {
        const w = drawn(source);
        const formula = w.find('[data-card-formula]');
        if (formula.exists()) {
          formulas++;
          if (formula.findAll('.pcard-mi, .pcard-sym, .pcard-tile, .pcard-prod').length === 0) {
            empty.push(source.key);
          }
          if (formula.find('.pcard-mi__chip').exists()) {
            unknown.push(source.key);
          }
        } else if (w.text().trim() === '') {
          empty.push(source.key);
        }
        w.unmount();
      }
      expect(formulas, 'anti-vacuous: formulas are drawn').to.be.greaterThan(floor);
      expect(empty, 'nothing on the stage').to.deep.equal([]);
      expect(unknown, 'a node the face\'s renderer has no drawing for').to.deep.equal([]);
    }).timeout(30_000); // (a walk of the whole deck, mounted card by card: its budget is the walk's, never mocha's 2 s for logic)
  }

  it('a node wins over the whole block, and no old-face node is drawn', () => {
    const source = actions().find((s) => s.node !== undefined)!;
    const w = drawn({...source, root: {is: 'root', rows: []}});
    expect(w.find('.pcard-effect--action').exists()).is.true;
    expect(w.html()).does.not.include('card-effect-box');
    w.unmount();
  });

  it('words stand where there is no formula', () => {
    const w = drawn({key: 'x', node: undefined, root: undefined, text: 'Effect'});
    expect(w.find('.words').text()).eq('Effect');
    expect(w.find('[data-card-formula]').exists()).is.false;
    w.unmount();
  });
});
