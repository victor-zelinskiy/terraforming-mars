import {mount, VueWrapper} from '@vue/test-utils';
import {nextTick} from 'vue';
import {expect} from 'chai';
import {globalConfig} from '../getLocalVue';
import {fakePlayerViewModel, fakePublicPlayerModel} from '../testHelpers';
import ConsoleTaskHost from '@/client/components/console/ConsoleTaskHost.vue';
import {ConsoleTask} from '@/client/console/consoleTaskRouter';
import {resetPromptSequence} from '@/client/console/promptSequence';
import {PlayerInputModel} from '@/common/models/PlayerInputModel';
import {PlayerViewModel} from '@/common/models/PlayerModel';

/*
 * A QUESTION THAT ARRIVES IN PLACE NEVER OPENS ON A LAYOUT LAID OUT FOR ANOTHER ONE (`promptDraft.ts` — the store of what
 * a player laid out on a set-aside question). The task host stays mounted through a series of questions; when the next
 * one opens straight on a nested step (an optional choice whose one answer is an amount), the host resets TWICE in one
 * flush: once while its nested step is still the old one (a layout for the wrong task — the stepper at a non-amount's
 * «max», 0), then again once `nested` follows the new question. Between the two, the draft watch wrote that half-built
 * layout under the NEW question's identity, and the second reset restored it: the stepper opened at 0 instead of the
 * amount's own default. The law: a draft is written only for the question its surface last laid out.
 */
const option = (title: string, metadata?: unknown) => ({type: 'option', title, buttonLabel: 'Confirm', metadata});
const choice = (promptId: number, options: ReadonlyArray<unknown>) =>
  ({type: 'or', title: 'Select one option', buttonLabel: 'Confirm', promptId, options} as unknown as PlayerInputModel);
/** An optional choice whose ONE answer is an amount (the host opens straight on that step): «up to 5», max by default. */
const optionalAmount = (promptId: number) => choice(promptId, [
  {type: 'amount', title: 'Select amount', buttonLabel: 'Save', min: 0, max: 5, maxByDefault: true},
  option('Do nothing', {kind: 'skip'}),
]);

function viewOf(waitingFor: PlayerInputModel): PlayerViewModel {
  const thisPlayer = fakePublicPlayerModel({megacredits: 12});
  return fakePlayerViewModel({thisPlayer, players: [thisPlayer], waitingFor} as Partial<PlayerViewModel>);
}
const CHOICE: ConsoleTask = {kind: 'choice', flavor: 'generic'};
type HostState = {value: number};

describe('ConsoleTaskHost — a question that arrives in place opens on its own layout (promptDraft)', () => {
  afterEach(() => resetPromptSequence());

  it('a series: a plain choice, then a choice that opens straight on an amount — the stepper opens at the amount\'s default', async () => {
    const wrapper: VueWrapper = mount(ConsoleTaskHost, {...globalConfig, props: {playerView: viewOf(choice(1, [option('Gain 3 plants'), option('Gain 2 steel')])), task: CHOICE}});
    await nextTick();
    await wrapper.setProps({playerView: viewOf(optionalAmount(2))});
    await nextTick();
    await nextTick();
    expect((wrapper.vm as unknown as HostState).value, 'max by default — never a layout laid out for the question before').to.eq(5);
    wrapper.unmount();
  });

  it('the control: the same amount question mounted on its own opens at its default', async () => {
    const wrapper: VueWrapper = mount(ConsoleTaskHost, {...globalConfig, props: {playerView: viewOf(optionalAmount(2)), task: CHOICE}});
    await nextTick();
    expect((wrapper.vm as unknown as HostState).value).to.eq(5);
    wrapper.unmount();
  });
});
