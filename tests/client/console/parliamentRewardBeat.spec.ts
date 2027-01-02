import {expect} from 'chai';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {ParliamentEnactOutcomeModel} from '@/common/models/ParliamentModel';
import {OUTCOME_KINDS, OutcomeKind, REWARD_ADDRESS} from '@/common/parliament/rewardAddress';
import {PartyName} from '@/common/turmoil/PartyName';
import {Resource} from '@/common/Resource';
import {CardResource} from '@/common/CardResource';
import {CardName} from '@/common/cards/CardName';
import {CardModel} from '@/common/models/CardModel';
import {drawnCardsState, markAllTaken, markRevealPresented, reconcileDrawnCards} from '@/client/components/drawnCards/drawnCardsState';
import {ColonyName} from '@/common/colonies/ColonyName';
import {sittingRiseState} from '@/client/console/parliament/sittingRise';
import {consoleParliamentUi, resetConsoleParliamentUi} from '@/client/console/parliament/consoleParliamentFlow';
import {
  clearPanelRewardHold, heldProduction, heldStock, panelRewardHold, takeDeclaredAnswers,
} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {activeAnimationHoldLabels, isAnimationHoldActive} from '@/client/components/presentation/animationHold';
import {surfaceHoldsTokens} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {enterWorkspace, resetWorkspaceStack} from '@/client/console/consoleWorkspaceStack';
import {StandardMoves} from '@/common/parliament/ParliamentTypes';
import {
  sittingRewardsBehindTheDoor,
  agendaAnswerSettled, agendaCardOwed, agendaStepAnswerSpecs, detectAgendaBonus, detectNewViewerRewards, detectNewViewerTile, flushAgendaBonus, flushParliamentRewards, markAgendaBonusLanded, markAgendaCardLifted,
  markRewardLanded, parliamentAgendaBonusHeld, parliamentParksReveal,
  parliamentRewardDiag, parliamentRewardPending, parliamentRewardState, RATING_RAIL_KEY, releaseParliamentRewards, resetParliamentRewards,
  rewardBeatKey, rewardLanded, seedParliamentRewardHold, sittingKeyOf, takeAgendaBonus, queueAgendaBonuses, takeOwedRewards, waveSpecOf,
} from '@/client/console/parliament/parliamentRewardBeat';
import {installMotionClock, MotionClock} from '../testing/motionClock';

/*
 * THE REWARD BEAT'S LEDGER (Turmoil Redux, Э5 → v2): DETECT is pure against
 * two views, SEED holds the rail only while the sitting stands, OWE / FLY hand
 * the records to the director one touchdown at a time, and every path ends
 * with the counters released — a reward is never withheld, only shown. v2:
 * NO WALL CLOCK decides a tick — a hold ends by its touchdown, by a named end
 * of the stage, or by the hold registry's own ceiling.
 */
const BLUE = 'blue';
const RED = 'red';

function outcome(over: Partial<ParliamentEnactOutcomeModel> & {kind: ParliamentEnactOutcomeModel['kind']}): ParliamentEnactOutcomeModel {
  return {player: BLUE, step: 'grant', part: 'effect', ...over} as ParliamentEnactOutcomeModel;
}

/** A view; `undefined` is the action phase of generation `generation` with NO sitting yet (the soft gates' baseline). */
function view(phase: {generation: number, seq?: number, outcomes?: Array<ParliamentEnactOutcomeModel>, agenda?: {player: string, from: number, to: number, bonus?: 'tr' | 'card', vetoed?: true, answer?: StandardMoves}} | undefined, viewer = BLUE, generation = phase?.generation ?? 3): PlayerViewModel {
  return {
    thisPlayer: {color: viewer},
    game: {
      generation,
      parliament: phase === undefined ? {} : {
        phase: {
          generation: phase.generation, final: false, step: 'effects', outcomes: phase.outcomes ?? [],
          summary: {generation: phase.generation, seq: phase.seq, agenda: phase.agenda, support: [], refreshed: [], lobbyRefilled: [], outcomes: phase.outcomes ?? []},
        },
      },
    },
  } as unknown as PlayerViewModel;
}

describe('parliamentRewardBeat — the ledger of what the sitting still owes', () => {
  /** A row that reads a BEAT (an answer one beat after its reason) drives the motion clock — never the wall clock. */
  let motion: MotionClock | undefined;
  beforeEach(() => {
    resetParliamentRewards();
    clearPanelRewardHold();
    takeDeclaredAnswers();
    resetConsoleParliamentUi();
    resetWorkspaceStack();
  });
  afterEach(() => {
    motion?.uninstall();
    motion = undefined;
  });
  after(() => {
    resetParliamentRewards();
    clearPanelRewardHold();
    resetConsoleParliamentUi();
    resetWorkspaceStack();
  });

  it('a record\'s key is structural: seat · step · part · kind (a reaction shares its cause\'s step)', () => {
    expect(rewardBeatKey(outcome({kind: 'production', step: 'heat-production'}))).eq('blue:heat-production:effect:production');
    expect(rewardBeatKey(outcome({kind: 'reaction', step: 'heat-production', part: undefined}))).eq('blue:heat-production::reaction');
  });

  it('the rail chip of a record: production / stock on their rows, a reaction on the row of what it paid; nothing for the other kinds or a zero', () => {
    expect(waveSpecOf(outcome({kind: 'production', production: Resource.HEAT, amount: 2}))).deep.eq({channel: 'production', resource: 'heat', amount: 2});
    expect(waveSpecOf(outcome({kind: 'stock', stock: Resource.PLANTS, amount: 4}))).deep.eq({channel: 'stock', resource: 'plants', amount: 4});
    expect(waveSpecOf(outcome({kind: 'reaction', party: PartyName.GREENS, production: Resource.MEGACREDITS, amount: 2}))).deep.eq({channel: 'production', resource: 'megacredits', amount: 2});
    expect(waveSpecOf(outcome({kind: 'reaction', party: PartyName.GREENS, stock: Resource.MEGACREDITS, amount: 2}))).deep.eq({channel: 'stock', resource: 'megacredits', amount: 2});
    expect(waveSpecOf(outcome({kind: 'production', production: Resource.HEAT, amount: 0}))).is.undefined;
    expect(waveSpecOf(outcome({kind: 'cards', amount: 2}))).is.undefined;
    expect(waveSpecOf(outcome({kind: 'cardResource', resource: CardResource.ANIMAL, amount: 2}))).is.undefined;
    expect(waveSpecOf(outcome({kind: 'skipped', reason: 'No influence', amount: 2}))).is.undefined;
  });

  it('a LOSS (a levy: a negative stock / production record) flies its row BACKWARDS — the size as the amount, `direction: loss`; a reaction never flies a loss', () => {
    expect(waveSpecOf(outcome({kind: 'stock', stock: Resource.MEGACREDITS, amount: -10, owed: 10}))).deep.eq({channel: 'stock', resource: 'megacredits', amount: 10, direction: 'loss'});
    expect(waveSpecOf(outcome({kind: 'stock', stock: Resource.MEGACREDITS, amount: -4, owed: 10}))).deep.eq({channel: 'stock', resource: 'megacredits', amount: 4, direction: 'loss'});
    expect(waveSpecOf(outcome({kind: 'production', production: Resource.ENERGY, amount: -1}))).deep.eq({channel: 'production', resource: 'energy', amount: 1, direction: 'loss'});
    expect(waveSpecOf(outcome({kind: 'reaction', party: PartyName.GREENS, stock: Resource.MEGACREDITS, amount: -2}))).is.undefined;
    // A gain carries no direction at all (the ordinary language, unchanged).
    expect(waveSpecOf(outcome({kind: 'stock', stock: Resource.MEGACREDITS, amount: 7}))?.direction).is.undefined;
    // DETECT owes the loss like any rail record — with the address walked backwards.
    const before = view({generation: 3, outcomes: []});
    const after = view({generation: 3, outcomes: [outcome({kind: 'stock', step: 'levy', stock: Resource.MEGACREDITS, amount: -10, owed: 10})]});
    const owed = detectNewViewerRewards(before, after);
    expect(owed.map((r) => r.key)).deep.eq(['blue:levy:effect:stock']);
    expect(owed[0].delivery.direction).eq('loss');
    expect(owed[0].delivery.source, 'the address\'s source is where the loss LANDS').eq('card-icon');
    expect(owed[0].spec).deep.eq({channel: 'stock', resource: 'megacredits', amount: 10, direction: 'loss'});
  });

  it('DETECT the viewer\'s BOARD TILE: a `city` record (Skyscrapers\' tier) owes its receipt like the winner\'s ocean / greenery — a known record, a skip or another seat\'s tier does not', () => {
    const before = view({generation: 3, outcomes: []});
    const tier = outcome({kind: 'city', step: 'city-tier', space: '35' as never, stackHeight: 2});
    expect(detectNewViewerTile(before, view({generation: 3, outcomes: [tier]}))).deep.eq(tier);
    expect(detectNewViewerTile(before, view({generation: 3, outcomes: [outcome({kind: 'greenery', step: 'greenery', part: 'winner'})]}))?.kind).eq('greenery');
    expect(detectNewViewerTile(view({generation: 3, outcomes: [tier]}), view({generation: 3, outcomes: [tier]})), 'already known').is.undefined;
    expect(detectNewViewerTile(before, view({generation: 3, outcomes: [outcome({kind: 'skipped', step: 'city-tier', reason: 'No city on Mars to build on'})]}))).is.undefined;
    expect(detectNewViewerTile(before, view({generation: 3, outcomes: [tier]}, RED)), 'another seat\'s tier is not the viewer\'s').is.undefined;
    expect(detectNewViewerTile(view({generation: 2, outcomes: []}), view({generation: 3, outcomes: [tier]})), 'a new generation is a new sitting — the first view seeds nothing').is.undefined;
  });

  it('the wave and the ADDRESS agree: exactly the kinds addressed to the rail fly a rail chip, on the address\'s own unit', () => {
    const sample: Record<OutcomeKind, ParliamentEnactOutcomeModel> = {
      production: outcome({kind: 'production', production: Resource.HEAT, amount: 2}),
      stock: outcome({kind: 'stock', stock: Resource.PLANTS, amount: 3}),
      reaction: outcome({kind: 'reaction', production: Resource.MEGACREDITS, amount: 2, party: PartyName.GREENS}),
      cardResource: outcome({kind: 'cardResource', resource: CardResource.ANIMAL, amount: 2, card: CardName.BIRDS}),
      cards: outcome({kind: 'cards', amount: 2, drawn: 2}),
      ocean: outcome({kind: 'ocean', parameter: {id: 'oceans', before: 0, after: 1}}),
      greenery: outcome({kind: 'greenery'}),
      skipped: outcome({kind: 'skipped', reason: 'no-influence'}),
      // Colonial Affairs' two kinds: a discard rides the hand (the discard scene's own flight), a HUD-side
      // colony bonus commits through its own counter — neither flies a rail chip.
      discard: outcome({kind: 'discard', amount: 1, card: CardName.BIRDS, colony: 'Pluto' as never}),
      colonyBonus: outcome({kind: 'colonyBonus', amount: 2, colony: 'Iapetus' as never, description: 'Pay 1 M€ less for cards this generation'}),
      // Colony Contest's winner colony: built on the colonies screen (the sitting's own step) — no rail chip either.
      colony: outcome({kind: 'colony', colony: 'Luna' as never}),
      // Skyscrapers' city tier: the board scene builds the stack — no rail chip.
      city: outcome({kind: 'city', space: '05' as never, stackHeight: 2}),
      // Gas Export's WORLD move: the board's scale, no seat, no rail chip.
      globalParameter: {step: 'oxygen', part: 'world', kind: 'globalParameter', amount: -1, parameter: {id: 'oxygen', before: 5, after: 4}, unrewarded: true},
      // Unity Budget's WORLD step over the colony table: the colonies screen's own wave, no seat, no rail chip.
      colonyTrack: {step: 'colonyTracks', part: 'world', kind: 'colonyTrack', amount: 2, tracks: [{colony: 'Luna' as never, before: 2, after: 4}]},
      // Water Export's WORLD removal: the tile lifts off the board (the shared departure scene), no seat, no rail chip.
      tileRemoved: {step: 'oceanRemoval', part: 'world', kind: 'tileRemoved', amount: -1, space: '10' as never, parameter: {id: 'oceans', before: 1, after: 0}},
      // Reds Budget's Career step: the seat's marker walks on the sitting's track — its TR rides the walk, no rail wave.
      agenda: outcome({kind: 'agenda', amount: 1, tr: 1, walk: {from: 3, to: 4, steps: [{to: 4, bonus: 'tr'}]}}),
    };
    for (const kind of OUTCOME_KINDS) {
      const spec = waveSpecOf(sample[kind]);
      const address = REWARD_ADDRESS[kind];
      if (address.surface === 'rail') {
        expect(spec, `${kind} is addressed to the rail — it flies`).is.not.undefined;
        // The party's answer speaks the unit its RECORD carries (Greens answer a production step with production);
        // the table's row is the nominal default. A production / stock record IS its address's unit.
        const recorded = sample[kind].production !== undefined ? 'production' : 'stock';
        expect(spec?.channel, `${kind} flies on its unit`).eq(kind === 'reaction' ? recorded : address.unit);
      } else {
        expect(spec, `${kind} is addressed to ${address.surface} — nothing flies to the rail`).is.undefined;
      }
    }
  });

  it('DETECT: the viewer\'s NEW rail records of this response — never another seat\'s, never a record already known, never across a generation or from a first view', () => {
    const before = view({generation: 3, outcomes: [outcome({kind: 'production', production: Resource.HEAT, amount: 2, step: 'a'})]});
    const after = view({generation: 3, outcomes: [
      outcome({kind: 'production', production: Resource.HEAT, amount: 2, step: 'a'}),
      outcome({kind: 'reaction', party: PartyName.GREENS, production: Resource.MEGACREDITS, amount: 2, step: 'a', part: undefined}),
      outcome({kind: 'stock', stock: Resource.PLANTS, amount: 4, step: 'b'}),
      outcome({kind: 'cards', amount: 2, step: 'c'}),
      outcome({kind: 'stock', stock: Resource.PLANTS, amount: 6, step: 'b', player: RED}),
    ]});
    const fresh = detectNewViewerRewards(before, after);
    expect(fresh.map((r) => r.key)).deep.eq(['blue:a::reaction', 'blue:b:effect:stock']);
    expect(fresh[0].delivery.address.source).eq('party-plaque');
    expect(fresh[1].delivery.address.source).eq('card-icon');
    expect(detectNewViewerRewards(undefined, after), 'a first view (a reload) replays nothing').deep.eq([]);
    expect(detectNewViewerRewards(view({generation: 2}), after), 'a new generation is a new sitting — nothing to replay').deep.eq([]);
  });

  /* Colonial Affairs (RX07): a rail record that names its COLONY is owed like any other — and its flight
   * leaves the LEDGER ROW of that tile (the bonus cell the player read the amount in), never the card's icon;
   * a Pluto pair (a draw, a discard) and a HUD-side bonus (a loss) fly no rail chip and are never owed. */
  it('DETECT: a colony-tagged rail record is owed with the ledger row as its flight source; the pairs and the HUD-side bonuses are not', () => {
    const before = view({generation: 3, outcomes: []});
    const after = view({generation: 3, outcomes: [
      outcome({kind: 'stock', stock: Resource.MEGACREDITS, amount: 6, step: 'colony:Luna', colony: ColonyName.LUNA, multiplier: 3}),
      outcome({kind: 'production', production: Resource.ENERGY, amount: 3, step: 'colony:Europa', colony: ColonyName.EUROPA, multiplier: 3}),
      outcome({kind: 'cards', amount: 1, step: 'colony:Pluto:1:draw', colony: ColonyName.PLUTO, multiplier: 3}),
      outcome({kind: 'discard', amount: 1, step: 'colony:Pluto:1:discard', colony: ColonyName.PLUTO, multiplier: 3}),
      outcome({kind: 'colonyBonus', stock: Resource.MEGACREDITS, amount: -9, step: 'colony:Titania', colony: ColonyName.TITANIA, multiplier: 3}),
    ]});
    const fresh = detectNewViewerRewards(before, after);
    expect(fresh.map((r) => r.outcome.colony)).deep.eq([ColonyName.LUNA, ColonyName.EUROPA]);
    expect(fresh.map((r) => r.delivery.source)).deep.eq(['colony-row', 'colony-row']);
    expect(fresh.map((r) => r.delivery.address.source), 'the ADDRESS still says the card — the row is the record\'s own birthplace').deep.eq(['card-icon', 'card-icon']);
    expect(fresh[1].spec).deep.eq({channel: 'production', resource: 'energy', amount: 3});
  });

  it('DETECT: the viewer\'s Agenda TR bonus is new with the phase\'s first view of the move; a card step or another seat\'s move is not', () => {
    const start = view({generation: 3, agenda: {player: BLUE, from: 1, to: 2, bonus: 'tr'}});
    const bonus = detectAgendaBonus(view(undefined), start);
    expect(bonus).deep.eq({generation: 3, player: BLUE, step: 2, kind: 'tr', spec: {channel: 'stock', resource: RATING_RAIL_KEY, amount: 1}});
    expect(detectAgendaBonus(start, start), 'already seen').is.undefined;
    expect(detectAgendaBonus(undefined, start), 'a first view (a reload) holds nothing').is.undefined;
    expect(detectAgendaBonus(view(undefined), view({generation: 3, agenda: {player: BLUE, from: 6, to: 7, bonus: 'card'}})), 'a CARD step is a bonus of its own kind')
      .deep.eq({generation: 3, player: BLUE, step: 7, kind: 'card'});
    expect(detectAgendaBonus(view(undefined), view({generation: 3, agenda: {player: BLUE, from: 0, to: 1}})), 'an influence step pays nothing to carry').is.undefined;
    expect(detectAgendaBonus(view(undefined), view({generation: 3, agenda: {player: RED, from: 1, to: 2, bonus: 'tr'}}))).is.undefined;
    // (RX42: a rating the law refused never came — a token of it flew, and the rail stood one short until it landed.)
    expect(detectAgendaBonus(view(undefined), view({generation: 3, agenda: {player: BLUE, from: 1, to: 2, bonus: 'tr', vetoed: true}})), 'a refused rating').is.undefined;
  });

  it('the Agenda CARD bonus PARKS the agenda reveal (nothing on the rail) until the director lands the glide; the park is scoped to that batch', () => {
    consoleParliamentUi.stageStanding = true;
    seedParliamentRewardHold(view(undefined), view({generation: 3, seq: 7, agenda: {player: BLUE, from: 6, to: 7, bonus: 'card'}}));
    expect(heldStock(RATING_RAIL_KEY), 'a card step holds no rating').eq(0);
    expect(parliamentParksReveal({type: 'agenda'}), 'the agenda batch is parked').is.true;
    expect(parliamentParksReveal({type: 'tile'}), 'another batch is not').is.false;
    expect(parliamentParksReveal(undefined)).is.false;
    const bonus = takeAgendaBonus(3);
    expect(bonus?.kind).eq('card');
    expect(parliamentParksReveal({type: 'agenda'}), 'still parked while the glide flies').is.true;
    markAgendaBonusLanded();
    expect(parliamentParksReveal({type: 'agenda'}), 'released at the landing — the cover scene may lift it now').is.false;
    // A TR step never parks a batch.
    seedParliamentRewardHold(view(undefined, BLUE, 4), view({generation: 4, seq: 8, agenda: {player: BLUE, from: 1, to: 2, bonus: 'tr'}}));
    expect(parliamentParksReveal({type: 'agenda'})).is.false;
    expect(heldStock(RATING_RAIL_KEY)).eq(1);
  });

  it('SEED with the sitting ON SCREEN: the rail is held by the records\' amounts, the records are owed; a touchdown releases its own hold and reads «landed»', () => {
    consoleParliamentUi.stageStanding = true;
    const before = view({generation: 3, seq: 7});
    const after = view({generation: 3, seq: 7, outcomes: [
      outcome({kind: 'production', production: Resource.HEAT, amount: 2, step: 'a'}),
      outcome({kind: 'reaction', party: PartyName.GREENS, production: Resource.MEGACREDITS, amount: 2, step: 'a', part: undefined}),
    ]});
    seedParliamentRewardHold(before, after);
    expect(parliamentRewardState.sitting).eq('3:7');
    expect(parliamentRewardPending()).is.true;
    expect(heldProduction('heat')).eq(2);
    expect(heldProduction('megacredits')).eq(2);
    expect(rewardLanded(after.game.parliament!.phase!.outcomes![0])).is.false;
    const taken = takeOwedRewards();
    expect(taken).has.length(2);
    expect(parliamentRewardState.owed).deep.eq([]);
    expect(parliamentRewardPending(), 'in the air').is.true;
    markRewardLanded(taken[0]);
    expect(heldProduction('heat')).eq(0);
    expect(heldProduction('megacredits'), 'the other chip still flies').eq(2);
    expect(rewardLanded(taken[0].outcome)).is.true;
    expect(rewardLanded(taken[1].outcome)).is.false;
    markRewardLanded(taken[1]);
    expect(parliamentRewardPending()).is.false;
    expect(panelRewardHold.active).is.false;
  });

  /*
   * THE TAKE IS ONE DEBT OF THE PARLIAMENT'S SURFACE (CI, fz3 / CPU x4 / arwind-sitting-win-solo, 2026-11-18): the waves
   * go one after another, a run each; between two of them the surface carries no token, and a B owed since the first
   * wave folded it under the second chip's birth. The surface holds from the take to the LAST landing (or a flush).
   */
  it('the surface the waves leave is held from the take to the last landing - between two waves too; a flush settles it', () => {
    const surface = document.createElement('section');
    surface.className = 'con-parl con-ws';
    document.body.appendChild(surface);
    try {
      const before = view({generation: 3, seq: 8});
      const after = view({generation: 3, seq: 8, outcomes: [
        outcome({kind: 'production', production: Resource.HEAT, amount: 2, step: 'a'}),
        outcome({kind: 'reaction', party: PartyName.GREENS, production: Resource.MEGACREDITS, amount: 2, step: 'a', part: undefined}),
      ]});
      seedParliamentRewardHold(before, after);
      expect(surfaceHoldsTokens(surface), 'owed, not taken: nothing flies yet').is.false;
      const taken = takeOwedRewards(surface);
      expect(surfaceHoldsTokens(surface), 'taken: the surface owes its waves').is.true;
      markRewardLanded(taken[0]);
      expect(surfaceHoldsTokens(surface), 'the first wave landed, the second is not born yet').is.true;
      markRewardLanded(taken[1]);
      expect(surfaceHoldsTokens(surface), 'the last one landed').is.false;
      // ...and a take that is FLUSHED (the ceiling, a new sitting) lets the surface go at once.
      const again = view({generation: 3, seq: 9, outcomes: [outcome({kind: 'production', production: Resource.HEAT, amount: 1, step: 'a'})]});
      seedParliamentRewardHold(view({generation: 3, seq: 9}), again);
      takeOwedRewards(surface);
      expect(surfaceHoldsTokens(surface)).is.true;
      flushParliamentRewards('ceiling');
      expect(surfaceHoldsTokens(surface)).is.false;
    } finally {
      surface.remove();
    }
  });

  it('SEED ON SCREEN DECLARES THE RULING PARTY\'S ANSWER (iteration 6 — a party is a reactor): the wave flies it itself off the plaque, so the reaction record attaches to the wave\'s row — a plain payout is held but not declared; off screen nothing is declared', () => {
    consoleParliamentUi.stageStanding = true;
    const before = view({generation: 3, seq: 7});
    const after = view({generation: 3, seq: 7, outcomes: [
      outcome({kind: 'production', production: Resource.HEAT, amount: 2, step: 'a'}),
      outcome({kind: 'reaction', party: PartyName.GREENS, production: Resource.MEGACREDITS, amount: 2, step: 'a', part: undefined}),
    ]});
    seedParliamentRewardHold(before, after);
    expect(takeDeclaredAnswers().map((spec) => `${spec.channel}:${spec.resource}+${spec.amount}`), 'the party\'s answer alone is declared').deep.eq(['production:megacredits+2']);
    expect(heldProduction('heat'), 'the payout itself is held as before').eq(2);
    expect(heldProduction('megacredits')).eq(2);
    // OFF SCREEN (no stage, the frame parked): the counters tick with the commit — nothing held, nothing declared;
    // the framework's own chain tells the party's answer at the rail's edge.
    resetParliamentRewards();
    clearPanelRewardHold();
    consoleParliamentUi.stageStanding = false;
    enterWorkspace('parliament', {anchor: {type: 'always'}});
    seedParliamentRewardHold(before, after);
    expect(takeDeclaredAnswers()).deep.eq([]);
    expect(heldProduction('megacredits')).eq(0);
  });

  it('SEED with the sitting OFF SCREEN (its frame up but not standing — parked, collapsed): no hold, nothing owed — the counter ticks with the commit and the record reads «landed»; the Agenda bonus too', () => {
    consoleParliamentUi.stageStanding = false;
    enterWorkspace('parliament', {anchor: {type: 'always'}});
    const before = view({generation: 3, seq: 7});
    const record = outcome({kind: 'stock', stock: Resource.PLANTS, amount: 4, step: 'b'});
    seedParliamentRewardHold(before, view({generation: 3, seq: 7, outcomes: [record], agenda: {player: BLUE, from: 1, to: 2, bonus: 'tr'}}));
    expect(parliamentRewardPending()).is.false;
    expect(heldStock('plants')).eq(0);
    expect(rewardLanded(record)).is.true;
    expect(heldStock(RATING_RAIL_KEY), 'no track on screen to fly the bonus on — the rating ticks with the commit').eq(0);
    expect(parliamentRewardState.agendaBonuses).deep.eq([]);
  });

  /* THE SOFT GATES: the whole sitting rides ONE response, which the seat may receive on the board (the last pass was
   * another seat's) — no stage stands, no Parliament frame is up yet, the plate / the generation scene opens it next.
   * The walk is AHEAD: the rail holds what it paid, but those holds claim no foreground until the stage stands (the
   * plate itself must come up) — the stage's rising edge claims it, and arms the registry's ceiling. */
  it('SEED with the walk still AHEAD (no stage, no frame): the rail is held and the records owed, claiming NO foreground until the stage stands', () => {
    consoleParliamentUi.stageStanding = false;
    const record = outcome({kind: 'stock', stock: Resource.PLANTS, amount: 4, step: 'b'});
    seedParliamentRewardHold(view(undefined), view({generation: 3, seq: 7, outcomes: [record], agenda: {player: BLUE, from: 1, to: 2, bonus: 'tr'}}));
    expect(parliamentRewardPending(), 'owed to the walk').is.true;
    expect(heldStock('plants')).eq(4);
    expect(heldStock(RATING_RAIL_KEY), 'the Agenda step\'s rating waits for its glide').eq(1);
    expect(parliamentRewardState.awaitingStage).is.true;
    const held = (label: string) => activeAnimationHoldLabels().some((l) => l.startsWith(label));
    expect(held('parliament-reward-owed'), 'the plate may come up').is.false;
    expect(held('parliament-agenda-bonus-owed')).is.false;
    // (…and its door is still shut: whoever goes to a screen of their own instead is told so by the shell — `parliamentController`.)
    expect(sittingRewardsBehindTheDoor()).is.true;
    consoleParliamentUi.stageStanding = true;
    expect(sittingRewardsBehindTheDoor(), 'the stage stands: the walk pays').is.false;
    expect(held('parliament-reward-owed'), 'the stage stands: the owed wave claims the foreground').is.true;
    flushParliamentRewards('reset');
    flushAgendaBonus('reset');
  });

  /*
   * …AND A RECEIPT OF THE TABLE ALONE IS OWED BEHIND THE SAME DOOR (the pilot's game 315429, 2026-12-28: a law put a resource on a card of the
   * viewer and paid them nothing else; the satellite and the point it brings waited for a sitting nobody opened — 34 points over an applied
   * 35 for as long as the player stood on the board. The door's breath asked for the rewards and the steps of the Career only).
   */
  it('a receipt of the table is behind the door as a reward is, and goes with it', () => {
    consoleParliamentUi.stageStanding = false;
    const card = CardName.SUPERCOMPUTER;
    const record = outcome({kind: 'cardResource', step: 'resources', effect: 'resources', onto: 'each-counted', influence: 1, resource: CardResource.DATA, amount: 1, count: 1, counted: [card],
      countedByCard: [{card, resource: CardResource.DATA, count: 0}], cards: [{card, amount: 1, resource: CardResource.DATA, before: 0}]} as Parameters<typeof outcome>[0]);
    // (The sitting was on its way up as the response came — and did not stand: the board was given back at the rise's own bound.)
    sittingRiseState.owed = true;
    seedParliamentRewardHold(view({generation: 3, seq: 7}), view({generation: 3, seq: 7, outcomes: [record]}));
    sittingRiseState.owed = false;
    const held = (): number => panelRewardHold.cardRes.data ?? 0;
    expect([parliamentRewardPending(), parliamentRewardState.agendaBonuses.length, held()], 'nothing but the receipt').deep.eq([false, 0, 1]);
    expect(sittingRewardsBehindTheDoor()).is.true;
    releaseParliamentRewards('waited');
    expect([sittingRewardsBehindTheDoor(), held()]).deep.eq([false, 0]);
  });

  it('a new sitting drops what the old one still owed (its holds released), and the phase\'s end clears the ledger', () => {
    consoleParliamentUi.stageStanding = true;
    seedParliamentRewardHold(view({generation: 3, seq: 7}), view({generation: 3, seq: 7, outcomes: [outcome({kind: 'stock', stock: Resource.PLANTS, amount: 4})]}));
    expect(heldStock('plants')).eq(4);
    seedParliamentRewardHold(view({generation: 4, seq: 8}), view({generation: 4, seq: 8}));
    expect(parliamentRewardState.sitting).eq('4:8');
    expect(parliamentRewardPending()).is.false;
    expect(heldStock('plants'), 'the old hold is released, not leaked').eq(0);
    seedParliamentRewardHold(view({generation: 4, seq: 8}), view(undefined));
    expect(parliamentRewardState.sitting).eq('');
    expect(sittingKeyOf(view(undefined))).eq('');
  });

  it('the Agenda TR bonus holds the rating on the rail until the director takes it and its chip lands', () => {
    consoleParliamentUi.stageStanding = true;
    seedParliamentRewardHold(view(undefined), view({generation: 3, seq: 7, agenda: {player: BLUE, from: 1, to: 2, bonus: 'tr'}}));
    expect(heldStock(RATING_RAIL_KEY)).eq(1);
    expect(takeAgendaBonus(2), 'another generation\'s bonus is not this one').is.undefined;
    const bonus = takeAgendaBonus(3);
    expect(bonus?.step).eq(2);
    expect(heldStock(RATING_RAIL_KEY), 'still held while the chip flies').eq(1);
    markAgendaBonusLanded();
    expect(heldStock(RATING_RAIL_KEY)).eq(0);
    expect(parliamentRewardState.agendaBonuses).deep.eq([]);
  });

  /* The gate's dense4 (`scenario-politics`, 2027-01-02): the play drew cards and moved the marker; the walk opens behind the take, and nothing of it plays meanwhile. */
  it('…and never holds the screen while the player still takes the cards that stand before the walk', () => {
    const holds = (): boolean => activeAnimationHoldLabels().some((label) => label.startsWith('parliament-agenda-bonus-owed'));
    consoleParliamentUi.stageStanding = true;
    seedParliamentRewardHold(view(undefined), view({generation: 3, seq: 7, agenda: {player: BLUE, from: 1, to: 2, bonus: 'tr'}}));
    expect(holds(), 'owed, and nothing stands before it').is.true;
    const id = 7702;
    reconcileDrawnCards([{id, source: {type: 'card', cardName: CardName.FISH}, segments: [{count: 1}], cards: [{name: CardName.FISH}]} as unknown as Parameters<typeof reconcileDrawnCards>[0][number]]);
    markRevealPresented(id);
    expect({holds: holds(), rail: heldStock(RATING_RAIL_KEY)}, 'their reading is nobody\'s motion; the rating still waits for its walk').deep.eq({holds: false, rail: 1});
    markAllTaken(id);
    expect(holds(), 'the cards are theirs: the walk is next').is.true;
    drawnCardsState.events.splice(0);
  });

  it('A WALK OF TWO PAYING STEPS (TR04): the queue holds the rail once per TR step, each entry is taken and released by ITS step, in order — the second point ticks only on the second landing', () => {
    consoleParliamentUi.stageStanding = true;
    const spec = {channel: 'stock' as const, resource: RATING_RAIL_KEY, amount: 1};
    queueAgendaBonuses([
      {generation: 3, player: BLUE, step: 6, kind: 'tr', spec},
      {generation: 3, player: BLUE, step: 7, kind: 'card'},
      {generation: 3, player: BLUE, step: 9, kind: 'tr', spec},
    ]);
    expect(heldStock(RATING_RAIL_KEY), 'two TR steps — the rail holds two points').eq(2);
    expect(parliamentParksReveal({type: 'agenda'}), 'the card step parks the agenda reveal').is.true;
    expect(takeAgendaBonus(3, 9)?.step, 'a step is taken by its own number').eq(9);
    expect(takeAgendaBonus(3)?.step, 'no step named — the head of the queue').eq(6);
    expect(takeAgendaBonus(undefined, 7)?.kind, 'no generation named — any generation, this step').eq('card');
    markAgendaBonusLanded(6);
    expect(heldStock(RATING_RAIL_KEY), 'the first point ticked, the second is still held').eq(1);
    expect(parliamentRewardState.agendaBonuses.map((b) => b.step)).deep.eq([7, 9]);
    markAgendaBonusLanded(7);
    expect(parliamentParksReveal({type: 'agenda'}), 'the cover may lift now').is.false;
    markAgendaBonusLanded(9);
    expect(heldStock(RATING_RAIL_KEY)).eq(0);
    expect(parliamentRewardState.agendaBonuses).deep.eq([]);
    markAgendaBonusLanded(9);
    expect(parliamentRewardState.agendaBonuses, 'a second landing of the same step is a no-op').deep.eq([]);
  });

  it('THE WINNER\'S STEP CARRIES ITS ANSWER (the server\'s measure — `summary.agenda.answer`): DETECT rides it on the TR entry; the SEED holds and DECLARES it, so the party\'s record attaches to ПОВЕСТКА; a card step and an answerless step carry none', () => {
    expect(agendaStepAnswerSpecs({stock: {megacredits: 2, heat: -1}, production: {plants: 1}}), 'gains only, stock first').deep.eq([
      {channel: 'stock', resource: 'megacredits', amount: 2}, {channel: 'production', resource: 'plants', amount: 1},
    ]);
    expect(agendaStepAnswerSpecs(undefined)).deep.eq([]);
    const before = view(undefined, BLUE, 4);
    const answered = view({generation: 4, seq: 8, agenda: {player: BLUE, from: 1, to: 2, bonus: 'tr', answer: {stock: {megacredits: 2}}}});
    expect(detectAgendaBonus(before, answered)).deep.eq({
      generation: 4, player: BLUE, step: 2, kind: 'tr', spec: {channel: 'stock', resource: RATING_RAIL_KEY, amount: 1},
      reactions: [{channel: 'stock', resource: 'megacredits', amount: 2}],
    });
    expect(detectAgendaBonus(before, view({generation: 4, seq: 8, agenda: {player: BLUE, from: 1, to: 2, bonus: 'tr'}}))?.reactions, 'nobody answered').is.undefined;
    expect(detectAgendaBonus(before, view({generation: 4, seq: 8, agenda: {player: BLUE, from: 6, to: 7, bonus: 'card', answer: {stock: {megacredits: 2}}}}))?.reactions,
      'a card step\'s answer is no rating\'s — the chain keeps it').is.undefined;
    consoleParliamentUi.stageStanding = true;
    takeDeclaredAnswers();
    seedParliamentRewardHold(before, answered);
    expect(heldStock(RATING_RAIL_KEY)).eq(1);
    expect(heldStock('megacredits'), 'the answer held with its reason').eq(2);
    expect(takeDeclaredAnswers().map((spec) => `${spec.channel}:${spec.resource}+${spec.amount}`), 'DECLARED — the Greens\' record attaches to this walk').deep.eq(['stock:megacredits+2']);
  });

  it('THE STEP\'S ANSWER LANDS BEFORE THE NEXT BEAT: `agendaAnswerSettled` resolves only once the answer has flown (a beat after the chip), at once when nothing is owed, and on a flush', async () => {
    const clock = motion = installMotionClock();
    consoleParliamentUi.stageStanding = true;
    const spec = {channel: 'stock' as const, resource: RATING_RAIL_KEY, amount: 1};
    const answer = {channel: 'stock' as const, resource: 'megacredits', amount: 2};
    let settled = false;
    await agendaAnswerSettled(5);
    queueAgendaBonuses([{generation: 3, player: BLUE, step: 5, kind: 'tr', spec, reactions: [answer]}]);
    markAgendaBonusLanded(5);
    void agendaAnswerSettled(5).then(() => {
      settled = true;
    });
    await Promise.resolve();
    expect(settled, 'owed: the answer\'s beat has not fired yet').is.false;
    await clock.advance(250);
    expect(settled, 'the answer flew (nothing attached here — its rows ticked) and the landing resolved').is.true;
    expect(heldStock('megacredits')).eq(0);
    expect(parliamentAgendaBonusHeld()).is.false;
    // A flush DURING the answer's beat lets the landing go with the holds.
    queueAgendaBonuses([{generation: 3, player: BLUE, step: 8, kind: 'tr', spec, reactions: [answer]}]);
    markAgendaBonusLanded(8);
    const flushed = agendaAnswerSettled(8);
    flushAgendaBonus('unmount');
    await clock.drive(flushed, 'the flush lets the landing go');
    expect(heldStock('megacredits')).eq(0);
  });

  it('THE TABLE\'S ANSWER TO A TR STEP (PL-002): held with the rating from the seed, released one beat AFTER the step\'s chip has landed — never with it, never before; a flush lets both go at once', async () => {
    const clock = motion = installMotionClock();
    consoleParliamentUi.stageStanding = true;
    const spec = {channel: 'stock' as const, resource: RATING_RAIL_KEY, amount: 1};
    const answer = {channel: 'stock' as const, resource: 'megacredits', amount: 2};
    queueAgendaBonuses([{generation: 3, player: BLUE, step: 6, kind: 'tr', spec, reactions: [answer]}]);
    expect(heldStock(RATING_RAIL_KEY)).eq(1);
    expect(heldStock('megacredits'), 'the answer is held with its reason').eq(2);
    markAgendaBonusLanded(6);
    expect(heldStock(RATING_RAIL_KEY), 'the rating ticks on the touchdown').eq(0);
    expect(heldStock('megacredits'), 'the answer waits one beat').eq(2);
    expect(parliamentAgendaBonusHeld(), 'the beat in flight still holds the foreground').is.true;
    await clock.advance(200);
    expect(heldStock('megacredits'), 'the answer ticked one beat after its reason').eq(0);
    expect(parliamentAgendaBonusHeld()).is.false;
    // A flush (the section unmounts, the motion is cut) lets the held answer go at once.
    queueAgendaBonuses([{generation: 3, player: BLUE, step: 9, kind: 'tr', spec, reactions: [answer]}]);
    expect(heldStock('megacredits')).eq(2);
    flushAgendaBonus('unmount');
    expect(heldStock('megacredits')).eq(0);
    expect(heldStock(RATING_RAIL_KEY)).eq(0);
    // …and a flush DURING the answer's beat kills the beat and releases at once.
    queueAgendaBonuses([{generation: 3, player: BLUE, step: 9, kind: 'tr', spec, reactions: [answer]}]);
    markAgendaBonusLanded(9);
    expect(heldStock('megacredits')).eq(2);
    flushAgendaBonus('unmount');
    expect(heldStock('megacredits')).eq(0);
    await clock.advance(200);
    expect(heldStock('megacredits'), 'the killed beat released nothing twice').eq(0);
    expect(parliamentRewardDiag().trail.some((e) => e.ev === 'answer-agenda'), 'the answer is on the trail').is.true;
  });

  it('A CARD STEP\'S COVER LIFTS (TR37): the park lets the batch go and the ledger\'s hold stands down, while the step stays OWED until the card has LANDED in the dock', () => {
    consoleParliamentUi.stageStanding = true;
    const spec = {channel: 'stock' as const, resource: RATING_RAIL_KEY, amount: 1};
    queueAgendaBonuses([
      {generation: 3, player: BLUE, step: 7, kind: 'card'},
      {generation: 3, player: BLUE, step: 9, kind: 'tr', spec},
    ]);
    expect(parliamentParksReveal({type: 'agenda'}), 'parked until the cover is off the node').is.true;
    expect(parliamentAgendaBonusHeld(), 'held — nothing has lifted').is.true;
    expect(agendaCardOwed(7)).is.true;
    markAgendaCardLifted(7);
    expect(parliamentParksReveal({type: 'agenda'}), 'the cover is in the air: the scene owns the batch, the park lets go').is.false;
    expect(agendaCardOwed(7), '…but the step is still owed — the card has not landed').is.true;
    expect(parliamentAgendaBonusHeld(), 'the TR step still holds').is.true;
    markAgendaBonusLanded(9);
    expect(parliamentAgendaBonusHeld(), 'a lifted step whose batch stands for nobody is held again — its ceiling nets a take that cannot come').is.true;
    reconcileDrawnCards([{id: 71, source: {type: 'agenda', step: 7}, segments: [{source: {type: 'agenda', step: 7}, count: 1}], cards: [{name: CardName.FISH} as CardModel]}]);
    expect(parliamentAgendaBonusHeld(), 'a lifted card step whose batch stands alone holds nothing — the take is the player\'s, never a beat on a clock').is.false;
    expect(parliamentRewardState.agendaBonuses.map((b) => b.step), 'the entry stands').deep.eq([7]);
    reconcileDrawnCards([]);
    markAgendaCardLifted(7);
    markAgendaCardLifted(11);
    expect(parliamentRewardState.agendaBonuses.filter((b) => b.lifted).length, 'a second lift and an unknown step are no-ops').eq(1);
    markAgendaBonusLanded(7);
    expect(agendaCardOwed(7), 'LANDED: the step is paid').is.false;
    expect(parliamentRewardState.agendaBonuses).deep.eq([]);
    expect(parliamentRewardDiag().trail.some((e) => e.ev === 'lift-agenda'), 'the lift is on the trail').is.true;
  });

  it('v2 — NO WALL CLOCK: seeding arms no timer; a hold outlives any pause and ends only by a touchdown, an explicit end of the stage, or the registry\'s ceiling', () => {
    const armed: Array<number> = [];
    const realSet = globalThis.setTimeout;
    (globalThis as unknown as {setTimeout: unknown}).setTimeout = (_fn: () => void, ms: number) => {
      armed.push(ms);
      return 0;
    };
    try {
      consoleParliamentUi.stageStanding = true;
      seedParliamentRewardHold(view({generation: 3, seq: 7}), view({generation: 3, seq: 7,
        outcomes: [outcome({kind: 'stock', stock: Resource.PLANTS, amount: 4, step: 'a'})], agenda: {player: BLUE, from: 1, to: 2, bonus: 'tr'}}));
    } finally {
      globalThis.setTimeout = realSet;
    }
    // The ONLY timers around a seed are the hold registry's own ceilings (the wedge net every critical animation
    // shares) — the ledger itself arms none: nothing here ticks by the clock.
    expect(armed.every((ms) => ms >= 30_000), `the ledger armed no net of its own (${armed.join(',')})`).is.true;
    expect(heldStock('plants')).eq(4);
    expect(heldStock(RATING_RAIL_KEY)).eq(1);
    // The blocking suppliers stand for both (the door the placement / host families wait on).
    expect(isAnimationHoldActive()).is.true;
    const labels = activeAnimationHoldLabels();
    expect(labels.some((l) => l.startsWith('parliament-reward-owed')), labels.join(',')).is.true;
    expect(labels.some((l) => l.startsWith('parliament-agenda-bonus-owed')), labels.join(',')).is.true;
    // An explicit END OF THE STAGE releases everything at once, with its reason in the trail.
    releaseParliamentRewards('board');
    expect(parliamentRewardPending()).is.false;
    expect(heldStock('plants')).eq(0);
    expect(heldStock(RATING_RAIL_KEY)).eq(0);
    expect(parliamentRewardState.agendaBonuses).deep.eq([]);
    const trail = parliamentRewardDiag().trail.map((e) => `${e.ev}:${(e.detail as {why?: string} | undefined)?.why ?? ''}`);
    expect(trail).includes('flush:board');
    expect(trail).includes('flush-agenda:board');
    expect(activeAnimationHoldLabels().some((l) => l.startsWith('parliament-'))).is.false;
  });

  it('flush releases every owed and flying hold at once — a beat that cannot play is announced by its counter, never withheld', () => {
    consoleParliamentUi.stageStanding = true;
    seedParliamentRewardHold(view({generation: 3, seq: 7}), view({generation: 3, seq: 7, outcomes: [
      outcome({kind: 'stock', stock: Resource.PLANTS, amount: 4, step: 'a'}),
      outcome({kind: 'production', production: Resource.HEAT, amount: 1, step: 'b'}),
    ]}));
    takeOwedRewards();
    flushParliamentRewards();
    expect(parliamentRewardPending()).is.false;
    expect(heldStock('plants')).eq(0);
    expect(heldProduction('heat')).eq(0);
    expect(parliamentRewardState.landed).has.length(2);
  });
});
