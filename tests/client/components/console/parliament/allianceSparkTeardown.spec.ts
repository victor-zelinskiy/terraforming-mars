/*
 * A SPARK TORN DOWN IN THE AIR IS NOT IN THE AIR (found by reading #254, 2026-12-01; that the autopilot's game 175013
 * met exactly this is not shown).
 *
 * The enactment's tail waits for the alliance's spark to land: `waitAllianceImpulseLanded` reads
 * `allianceImpulseState.flying`. The chamber counted a spark in at its take-off and out at its landing, and the landing
 * is a flight's WAITER. `killParliamentFlights()` is the silent teardown: it forgets every waiter unfired (the section's
 * unmount, and the sitting director forcing a stage's poses with the chamber still on screen). A spark it tore down was
 * never counted out: each later wait ran to the six-second ceiling, and a chamber that still stood never played
 * another activation (its attempt was «running»).
 */
import {expect} from 'chai';
import {mount, VueWrapper} from '@vue/test-utils';
import {defineComponent, h, PropType} from 'vue';
import {globalConfig} from '../../getLocalVue';
import {CardName} from '@/common/cards/CardName';
import {Color} from '@/common/Color';
import {PartyName} from '@/common/turmoil/PartyName';
import {PartyAccessModel} from '@/common/models/ParliamentModel';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {REDUX_PARTIES, ReduxParty} from '@/common/parliament/ParliamentTypes';
import {emptyParliamentView, ParliamentPartyVm, ParliamentViewVm, PartyActionStateVm, partyStateOf} from '@/client/console/parliament/consoleParliamentModel';
import {resetParliamentFlow} from '@/client/console/parliament/consoleParliamentFlow';
import {resetParliamentHolds} from '@/client/console/parliament/parliamentDisplayHolds';
import {allianceImpulseState, resetAllianceImpulse, seedAllianceSeen} from '@/client/console/parliament/allianceImpulse';
import {dropFlight, killParliamentFlights, parliamentFlights, setFlightEl} from '@/client/console/parliament/parliamentFlights';
import {sittingMotion} from '@/client/console/parliament/sittingDirector';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import ConsoleParliamentParties from '@/client/components/console/parliament/ConsoleParliamentParties.vue';

const BLUE: Color = 'blue';
const M: ReduxParty = PartyName.MARS;
const R: ReduxParty = PartyName.REDS;
const G: ReduxParty = PartyName.GREENS;

const TeleportStub = defineComponent({
  name: 'ConsoleTeleport',
  props: {to: {type: String, required: true}, disabled: {type: Boolean, default: false}, defer: {type: Boolean, default: false}},
  setup: (_props, {slots}) => () => h('div', {class: 'teleport-stub'}, slots.default?.()),
});
/** The plaque is its own spec's subject: here it only carries the SEAL a spark flies between. */
const PlaqueStub = defineComponent({
  name: 'ConsolePartyPlaque',
  props: {party: {type: String as PropType<ReduxParty>, required: true}},
  inheritAttrs: false,
  render: () => h('i', {class: 'plaque-stub'}, [h('span', {class: 'con-pseal__seal'})]),
});

function access(party: ReduxParty, over: Partial<PartyAccessModel> = {}): PartyAccessModel {
  return {party, ruling: false, delegates: 0, byDelegates: false, granted: [], hasEffect: false, satisfiesRequirement: false, ...over};
}
const marsRuling = () => access(M, {ruling: true, hasEffect: true, satisfiesRequirement: true, alliances: [{partner: R, source: CardName.THARSIS_ALLIANCE}]});
const redsAllied = () => access(R, {
  allied: [{via: M, source: CardName.THARSIS_ALLIANCE, road: 'ruling'}], alliances: [{partner: M, source: CardName.THARSIS_ALLIANCE}],
  hasEffect: true, satisfiesRequirement: true,
});
const greensAllied = () => access(G, {
  allied: [{via: M, source: CardName.THARSIS_ALLIANCE, road: 'ruling'}], alliances: [{partner: M, source: CardName.THARSIS_ALLIANCE}],
  hasEffect: true, satisfiesRequirement: true,
});
const redsDormant = () => access(R, {alliances: [{partner: M, source: CardName.THARSIS_ALLIANCE}]});

function view(holds: ReadonlyArray<PartyAccessModel>): ParliamentViewVm {
  const party = (p: ReduxParty): ParliamentPartyVm => ({
    party: p, effect: undefined, rule: 'r', support: 0, inArea: false, ruling: p === M,
    access: holds.find((a) => a.party === p) ?? access(p), actionId: undefined, action: undefined, bannerCubes: [],
  });
  return {
    ...emptyParliamentView(),
    rulingParty: M,
    parties: REDUX_PARTIES.map(party),
    viewer: {
      color: BLUE, name: 'me', participates: true, lobby: true, reserve: 5, onResolutions: 0, chairman: false, agenda: 0, influence: 0,
      access: holds, partyActionUses: {}, resolutionActionUses: 0,
    } as ParliamentViewVm['viewer'],
  };
}

/** Every seal stands on screen, each in its own place, and is the topmost thing at its centre. */
function sealsOnScreen(): void {
  const seals = Array.from(document.querySelectorAll<HTMLElement>('.con-parl__party .con-pseal__seal'));
  seals.forEach((seal, i) => {
    const rect = {left: 100 + i * 120, top: 200, width: 60, height: 60};
    seal.getBoundingClientRect = () => ({...rect, right: rect.left + rect.width, bottom: rect.top + rect.height, x: rect.left, y: rect.top, toJSON: () => ({})}) as DOMRect;
  });
  document.elementsFromPoint = (x: number) => {
    const seal = seals.find((s) => {
      const r = s.getBoundingClientRect();
      return x >= r.left && x <= r.right;
    });
    return seal === undefined ? [] : [seal];
  };
}

async function microtasks(): Promise<void> {
  for (let i = 0; i < 10; i++) {
    await Promise.resolve();
  }
}

describe('the alliance\'s spark — a teardown in the air counts it out (#254)', () => {
  let clock: ManualFlowClock;
  let wrapper: VueWrapper<any> | undefined;
  const originalFromPoint = document.elementsFromPoint;

  beforeEach(() => {
    clock = createManualClock(0);
    setFlowClock(clock);
    resetParliamentFlow();
    resetParliamentHolds();
    resetAllianceImpulse();
    killParliamentFlights();
    Object.defineProperty(window, 'innerWidth', {value: 1920, configurable: true});
    Object.defineProperty(window, 'innerHeight', {value: 1080, configurable: true});
    // The pose the player landed in: the pair dormant. The alliance's activation is what the chamber owes.
    seedAllianceSeen({thisPlayer: {color: BLUE}, game: {parliament: {players: [{color: BLUE, access: [marsRuling(), redsDormant()]}]}}} as unknown as PlayerViewModel);
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    killParliamentFlights();
    sittingMotion.beat = '';
    document.elementsFromPoint = originalFromPoint;
    resetParliamentFlow();
    resetParliamentHolds();
    resetAllianceImpulse();
    setFlowClock(undefined);
  });

  /** The chamber with the activation owed, its spark in the air (its proxy stands: nothing ends the flight by itself). */
  async function sparkInTheAir(holds: ReadonlyArray<PartyAccessModel> = [marsRuling(), redsAllied()]): Promise<string> {
    const v = view(holds);
    wrapper = mount(ConsoleParliamentParties as any, {
      ...globalConfig,
      attachTo: document.body,
      props: {
        view: v, partyStates: v.parties.map((p) => partyStateOf(p, true)), viewerColor: BLUE,
        partyActionStates: REDUX_PARTIES.map((): PartyActionStateVm => ({kind: 'none', label: '', reason: undefined, usesLeft: 0, usesPerGeneration: 0})),
      },
      global: {...globalConfig.global, stubs: {ConsoleTeleport: TeleportStub, ConsolePartyPlaque: PlaqueStub}},
    });
    sealsOnScreen();
    return launch();
  }

  /** Waits for the spark to leave its seal, and gives its flight the proxy that the flight layer would render. */
  async function launch(): Promise<string> {
    for (let i = 0; i < 20 && parliamentFlights.sparkFlights.length === 0; i++) {
      clock.advance(60);
      if (parliamentFlights.sparkFlights.length === 0) {
        await microtasks();
      }
    }
    const id = parliamentFlights.sparkFlights[0]?.id;
    expect(id, 'the spark left its seal').to.be.a('string');
    setFlightEl(id, document.createElement('div'));
    await microtasks();
    expect(parliamentFlights.sparkFlights.map((f) => f.id), 'the premise: its flight still stands').to.include(id);
    expect(allianceImpulseState.flying, 'the premise: the spark is in the air').to.eq(1);
    return id;
  }

  it('the section goes with the spark in the air: nothing is left counted as flying', async () => {
    await sparkInTheAir();
    // The section's unmount: its silent teardown, then the chamber inside it.
    killParliamentFlights();
    wrapper?.unmount();
    wrapper = undefined;
    await microtasks();
    expect(allianceImpulseState.flying, 'a spark that no longer exists holds no tail').to.eq(0);
  });

  it('the director forces the poses under a chamber that stands: nothing is left counted as flying', async () => {
    await sparkInTheAir();
    killParliamentFlights();
    await microtasks();
    expect(allianceImpulseState.flying, 'a spark that no longer exists holds no tail').to.eq(0);
  });

  it('…and that very chamber plays the next activation: its attempt did not die with the spark', async () => {
    const torn = await sparkInTheAir();
    killParliamentFlights();
    await microtasks();
    // Another party becomes allied: its activation is owed, and this chamber plays it.
    const v = view([marsRuling(), redsAllied(), greensAllied()]);
    await wrapper?.setProps({view: v, partyStates: v.parties.map((p) => partyStateOf(p, true))} as any);
    sealsOnScreen();
    const next = await launch();
    expect(next, 'a new spark, not the one that was torn down').not.to.eq(torn);
  });

  it('two are owed and the first is torn down in the air: the chamber that stands plays the second by itself', async () => {
    // Two alliance cards on the table (Tharsis, Eden, Promethean Alliance): two roads open, both unseen.
    const first = await sparkInTheAir([marsRuling(), redsAllied(), greensAllied()]);
    expect(allianceImpulseState.pending.size, 'the premise: one in the air, the other still owed').to.eq(1);
    killParliamentFlights();
    await microtasks();
    expect(allianceImpulseState.flying, 'the torn one is not in the air').to.eq(0);
    // Nothing happens in the game: no view, no press, no new mount.
    const second = await launch();
    expect(second, 'a new spark, for the other party').not.to.eq(first);
    expect(allianceImpulseState.pending.size, 'nobody is owed any more').to.eq(0);
  });

  it('one flight dropped silently (an owner tearing down its own run): it is not in the air either', async () => {
    const id = await sparkInTheAir();
    dropFlight(id, {silent: true});
    await microtasks();
    expect(allianceImpulseState.flying, 'a spark that no longer exists holds no tail').to.eq(0);
  });

  it('the control: a spark nobody tore down is still in the air, however long it flies', async () => {
    await sparkInTheAir();
    clock.advance(4000);
    await microtasks();
    expect(allianceImpulseState.flying, 'still in the air').to.eq(1);
  });

  it('the control: an ordinary end of the flight counts it out once', async () => {
    const id = await sparkInTheAir();
    dropFlight(id);
    await microtasks();
    expect(allianceImpulseState.flying, 'landed').to.eq(0);
    killParliamentFlights();
    wrapper?.unmount();
    wrapper = undefined;
    await microtasks();
    expect(allianceImpulseState.flying, 'and a teardown after it takes nothing more').to.eq(0);
  });
});
