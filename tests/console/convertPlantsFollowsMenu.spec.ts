import {expect} from 'chai';
import {createManualClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {resetFlowKernel} from '@/client/console/kernel/flowScope';
import {beginConsoleSession, resetConsoleSession} from '@/client/console/session/consoleSession';
import {createConvertController} from '@/client/console/shell/convertController';
import {findConvertPlantsOption} from '@/client/console/turnIntents';
import {CardName} from '@/common/cards/CardName';
import type {PlayerViewModel} from '@/common/models/PlayerModel';
import type {PlayerInputModel} from '@/common/models/PlayerInputModel';

/*
 * THE PLANTS' PICK FOLLOWS THE MENU THAT STANDS. It is a client's pick: it keeps its place in the action menu while the
 * player chooses a cell, and another answer may move that menu. A milestone that becomes claimable stands BEFORE the
 * plants, so the press answered the milestones and the server refused it. (The player's road, red on the code before:
 * `tests/client/bottle/replayPressWhileAnswering.bottle.ts` § «moves the menu under the pick».)
 */
describe('the plants\' pick follows the menu that stands (convertController.reconcileConvertPlants)', () => {
  beforeEach(() => {
    resetFlowKernel();
    resetConsoleSession();
    resetFlowKernel();
    setFlowClock(createManualClock(0));
    beginConsoleSession();
  });
  afterEach(() => {
    resetConsoleSession();
    setFlowClock(undefined);
  });

  const place = (...spaces: ReadonlyArray<string>): PlayerInputModel => priced(0, ...spaces);
  /** …with a cell the player cannot pay for: `deficit` M€ are missing (the server's word, part of the question). */
  const priced = (deficit: number, ...spaces: ReadonlyArray<string>): PlayerInputModel =>
    ({type: 'space', title: `Convert plants (${deficit})`, spaces, illegalSpaces: [{spaceId: '20', deficit}]}) as unknown as PlayerInputModel;
  const option = (title: string): PlayerInputModel => ({type: 'option', title}) as unknown as PlayerInputModel;
  const milestones = {type: 'or', title: 'Claim a milestone', options: [option('Terraformer')]} as unknown as PlayerInputModel;
  const law = {type: 'option', title: 'Convert plants', metadata: {card: CardName.CONVERT_PLANTS}} as unknown as PlayerInputModel;
  const menu = (...options: ReadonlyArray<PlayerInputModel>): PlayerViewModel =>
    ({waitingFor: {type: 'or', title: 'Take your next action', options}}) as unknown as PlayerViewModel;

  /** The controller with a pick taken from `from`, and what stands after `to` is applied. */
  function picked(from: PlayerViewModel, to: PlayerViewModel, canConvert = true) {
    const controller = createConvertController({playerView: from, thisPlayer: {canConvertPlants: true}} as never);
    const found = findConvertPlantsOption(from.waitingFor, true);
    expect(found?.path, 'the pick is taken').to.deep.equal([0]);
    controller.convertPlantsPending.value = found;
    controller.reconcileConvertPlants(to, canConvert);
    const prompt = controller.convertPlantsPrompt.value as {title: string, spaces: ReadonlyArray<string>, illegalSpaces: unknown} | undefined;
    return {now: controller.convertPlantsPending.value, prompt};
  }

  it('THE MENU MOVED (a milestone became claimable): the pick takes its new place', () => {
    const {now, prompt} = picked(menu(place('03', '04'), option('End Turn')), menu(milestones, place('03', '04'), option('End Turn')));
    expect({path: now?.path, spaces: prompt?.spaces}).to.deep.equal({path: [1], spaces: ['03', '04']});
  });

  it('THE SAME CELLS, ANOTHER QUESTION: what the player reads of it is the live one (a price, a title)', () => {
    const {prompt} = picked(menu(priced(2, '03', '04')), menu(priced(5, '03', '04')));
    expect(prompt).to.deep.include({title: 'Convert plants (5)', illegalSpaces: [{spaceId: '20', deficit: 5}]});
  });

  it('the cells changed: the pick offers the new ones', () => {
    const {now, prompt} = picked(menu(place('03', '04')), menu(milestones, place('04', '05')));
    expect({path: now?.path, spaces: prompt?.spaces}).to.deep.equal({path: [1], spaces: ['04', '05']});
  });

  it('it is not offered any more, or it is no placement under a law: the pick is dropped', () => {
    expect(picked(menu(place('03')), menu(option('End Turn'))).now, 'gone from the menu').to.equal(undefined);
    expect(picked(menu(place('03')), menu(place('03')), false).now, 'the server says it cannot be made').to.equal(undefined);
    expect(picked(menu(place('03')), menu(law)).now, 'an option with no cells').to.equal(undefined);
    expect(picked(menu(place('03')), {waitingFor: undefined} as unknown as PlayerViewModel).now, 'nothing is asked').to.equal(undefined);
  });
});
