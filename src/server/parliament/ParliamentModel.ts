/*
 * SERVER → CLIENT projection of the Mars Parliament. Pure: reads the
 * parliament and the game, mutates nothing (guarded by tests). The viewer's
 * own projections (vote availability and per-slot consequences, party-action
 * tiles) are attached only to the viewer's model.
 */
import {IGame} from '../IGame';
import {IPlayer} from '../IPlayer';
import {message} from '../logs/MessageBuilder';
import {Color} from '../../common/Color';
import {PlayerId} from '../../common/Types';
import {
  AGENDA_REACTION_PENDING_KEY, ParliamentModel, ParliamentPhaseModel, ParliamentPhaseSummaryModel, ParliamentPlayerModel, ParliamentRenewalEventModel, ParliamentSlotModel, RatingVetoModel,
  PartyAccessModel, PartyActionModel, ResolutionActionModel, VoteOptionModel, VoteProjectionModel, ParliamentEnactedModel, ParliamentEnactOutcomeModel,
} from '../../common/models/ParliamentModel';
import {PartyName} from '../../common/turmoil/PartyName';
import {VotePromptMeta} from '../../common/models/PlayerInputModel';
import {PARTY_EFFECT_DELEGATES, REDUX_PARTIES, ReduxParty, ResolutionInstanceId} from '../../common/parliament/ParliamentTypes';
import {copyStandardMoves} from './standardMoves';
import {Delegate, Parliament, PARTY_ACTION_USES_PER_GENERATION, Slot} from './Parliament';
import {PARTY_EFFECTS} from './parties/PartyEffects';
import {SerializedEnactOutcome, SerializedPhaseSummary} from './SerializedParliament';
import {Resource} from '../../common/Resource';
import {declaredCountIds, declaredSequelProductions, declaredStockReads, declaresColonyBonuses, declaresHandLevel, resolutionCount} from './resolutions/ResolutionCounts';
import {botProductionEquivalent} from '../automa/BotResolutionCounts';
import {botQuestReachable} from '../../common/parliament/botQuestPath';
import {botQuestTableOf} from '../automa/BotQuestEvents';
import {ownColonyBonuses} from '../colonies/allColonyBonuses';
import {worldMoveForecast} from '../models/effectForecast';
import {ratingLeaders} from './ratingVetoGate';
import {ResolutionDefinition} from './resolutions/IResolution';
import {ParliamentPhase} from './ParliamentPhase';
import {agendaReactionPending} from './AgendaWalkReactions';
import {partyWaiverIsOneShot} from '../models/requirementEasing';

function colorOf(game: IGame, delegate: Delegate): Color | 'neutral' {
  return delegate === 'NEUTRAL' ? 'neutral' : game.getPlayerById(delegate).color;
}

/**
 * The effect's recorded outcomes, players named by colour (the wire never
 * carries a PlayerId). A WORLD record has no seat at all (`part: 'world'` —
 * the planet moved for everybody) and travels with none.
 */
function outcomeModels(game: IGame, outcomes: ReadonlyArray<SerializedEnactOutcome> | undefined): Array<ParliamentEnactOutcomeModel> | undefined {
  if (outcomes === undefined || outcomes.length === 0) {
    return undefined;
  }
  return outcomes.map((o) => {
    // `megacredits` is what MarsBot's payout became UNDER THE HOOD (D16): a fact of the server, never of a
    // surface — every reader draws the record in the player's units, so it never travels.
    const {player, chosenBy, megacredits: _hidden, ...rest} = o;
    const model: ParliamentEnactOutcomeModel = player === undefined ? {...rest} : {...rest, player: game.getPlayerById(player).color};
    // WHO CHOSE (a world removal's executor) is a fact of the record, named by colour like every seat on the wire.
    if (chosenBy !== undefined) {
      model.actor = game.getPlayerById(chosenBy).color;
    }
    return model;
  });
}

function enactedModel(parliament: Parliament, instance: ResolutionInstanceId): ParliamentEnactedModel {
  const definition = parliament.resolutionOf(instance);
  return {instance, resolution: definition.id, party: definition.party};
}

/**
 * WHO IS UNDER THE RATING VETO NOW (RX42 UNMI Veto) — every seat first by terraform rating, read live off the whole
 * table (the one source of truth the funnel reads), with its rating. Built once per model; stamped on the enacted
 * law and on every candidate that vetoes a rating.
 */
function ratingVetoModel(game: IGame): RatingVetoModel {
  const leaders = ratingLeaders(game);
  return {leaders: game.playersInGenerationOrder.filter((p) => leaders.has(p.id)).map((p) => ({color: p.color, tr: p.terraformRating}))};
}

export function getParliamentModel(game: IGame, viewer?: IPlayer): ParliamentModel | undefined {
  const parliament = game.parliament;
  if (parliament === undefined) {
    return undefined;
  }
  const winner = parliament.winner();
  // The rating veto's live reading (RX42) — built once, read by the enacted law and by every vetoing candidate.
  let trVeto: RatingVetoModel | undefined;
  const trVetoOf = (definition: ResolutionDefinition): RatingVetoModel | undefined => {
    if (definition.passive?.vetoRating === undefined) {
      return undefined;
    }
    trVeto = trVeto ?? ratingVetoModel(game);
    return trVeto;
  };
  const slots: Array<ParliamentSlotModel> = parliament.slots.map((slot, index) => {
    const definition = parliament.resolutionOf(slot.instance);
    const leader = parliament.leaderOf(slot);
    const model: ParliamentSlotModel = {
      instance: slot.instance,
      resolution: definition.id,
      party: definition.party,
      votes: slot.votes.map((vote) => ({owner: colorOf(game, vote.owner), seq: vote.seq})),
      totalVotes: slot.votes.length,
      isWinning: winner?.instance === slot.instance,
      tiePriority: index + 1,
      viewerVotes: viewer === undefined ? 0 : parliament.votesOf(viewer, slot),
    };
    if (leader !== undefined) {
      model.leader = colorOf(game, leader.owner);
    }
    // A candidate that VETOES a rating (RX42) reads who it would bind «as if enacted now» — the same live reading.
    const trVetoIfEnacted = parliament.enacted === slot.instance ? undefined : trVetoOf(definition);
    if (trVetoIfEnacted !== undefined) {
      model.trVetoIfEnacted = trVetoIfEnacted;
    }
    // The world move's answer, read for the VIEWER (PL-052) — the enacted law reads it from its records instead.
    if (viewer !== undefined && definition.worldMoves !== undefined && parliament.enacted !== slot.instance) {
      const forecast = worldMoveForecast(viewer, definition.worldMoves);
      if (forecast !== undefined) {
        model.worldForecast = forecast;
      }
    }
    return model;
  });

  const popularSupport: Record<string, number> = {};
  for (const party of REDUX_PARTIES) {
    popularSupport[party] = parliament.popularSupportOf(party);
  }

  const players: Array<ParliamentPlayerModel> = game.playersInGenerationOrder.map((player) => playerModel(game, parliament, player));

  const model: ParliamentModel = {
    slots,
    rulingParty: parliament.rulingParty(),
    popularSupport,
    players,
    deckSize: parliament.deck.length,
    discardSize: parliament.discard.length,
    neutralSupply: parliament.neutralSupply(),
    botMode: parliament.botMode,
  };
  if (parliament.enacted !== undefined) {
    model.enacted = enactedModel(parliament, parliament.enacted);
    // …and WHO the enacted law binds right now, when it vetoes a rating (RX42).
    const enactedTrVeto = trVetoOf(parliament.resolutionOf(parliament.enacted));
    if (enactedTrVeto !== undefined) {
      model.enacted.trVeto = enactedTrVeto;
    }
  }
  if (parliament.chairman !== undefined) {
    model.chairman = game.getPlayerById(parliament.chairman).color;
  }
  const quest = parliament.quest;
  if (quest !== undefined) {
    const progress: Record<string, number> = {};
    for (const [id, value] of quest.progress) {
      progress[game.getPlayerById(id).color] = value;
    }
    model.quest = {
      definition: quest.definition,
      source: quest.source,
      generation: quest.generation,
      progress,
      completedBy: quest.completedBy === undefined ? undefined : game.getPlayerById(quest.completedBy).color,
    };
    // A bot seat at the table (`'politics'`): can its ordinary play reach this quest at all?
    const bot = game.players.find((p) => p.isMarsBot === true);
    if (bot !== undefined && parliament.participates(bot, 'quest')) {
      model.quest.botReachable = botQuestReachable(quest.definition.goal, botQuestTableOf(game));
    }
  }
  if (parliament.phase !== undefined) {
    const p = parliament.phase;
    const phase: ParliamentPhaseModel = {generation: p.generation, final: p.final, step: p.step};
    if (p.summary !== undefined) {
      phase.winner = {instance: p.summary.winner.instance, player: p.summary.winner.player === undefined ? undefined : colorOf(game, p.summary.winner.player)};
      // The sitting SO FAR, in the one shape the finished phase leaves behind.
      phase.summary = summaryModel(game, parliament, p.summary);
    }
    if (p.effects?.pending !== undefined) {
      const asked = game.getPlayerById(p.effects.pending.player);
      phase.pending = {player: asked.color, key: p.effects.pending.key};
      const input = asked.getWaitingFor()?.type;
      if (input !== undefined) {
        phase.pending.input = input;
      }
    } else if (p.step === 'effects' && p.effects?.scan !== undefined) {
      // A STEP'S DEFERRED TAIL IS ASKING (the 0 °C ocean of the winner's temperature step — Mohole Contest;
      // Europa's ocean under the winner's colony; the floaters of Titan's bonus): the step itself MUTATED
      // (no `pending`), the engine's own follow-up now waits for the seat the step ran for — the reaction
      // window (`scan`) names that seat and that step. Published under the same `pending`, so every other
      // seat reads the honest wait («blue is placing») and the seat itself reads a step of the sitting, never
      // an ask from nowhere. The confirmation is never a tail (it is asked at `done`); a stale menu of the
      // harness has no place here either — only a prompt that is not the sitting's confirmation counts.
      const asked = game.getPlayerById(p.effects.scan.player);
      const wf = asked.getWaitingFor();
      if (wf !== undefined && wf.parliamentPhasePrompt === undefined) {
        phase.pending = {player: asked.color, key: p.effects.scan.key, input: wf.type};
      }
    }
    // THE WINNER'S STEP OF THE CAREER IS ANSWERED BY ITS TABLE (TR78 Arwind Inc.): the driver waits on the question
    // between the `agenda` step and the support — published under the same `pending`, so every other seat reads the
    // honest «blue is choosing a card» instead of a sitting that stopped without a word.
    const reaction = phase.pending === undefined ? agendaReactionPending(parliament, undefined, 'phase') : undefined;
    if (reaction !== undefined) {
      const asked = game.getPlayerById(reaction.player);
      phase.pending = {player: asked.color, key: AGENDA_REACTION_PENDING_KEY};
      const input = asked.getWaitingFor()?.type;
      if (input !== undefined) {
        phase.pending.input = input;
      }
    }
    const outcomes = outcomeModels(game, p.summary?.outcomes);
    if (outcomes !== undefined) {
      phase.outcomes = outcomes;
    }
    if ((p.closedEarly ?? []).length > 0) {
      phase.closed = (p.closedEarly ?? []).map((id) => game.getPlayerById(id).color);
    }
    const ahead = ParliamentPhase.seatsAhead(game, parliament);
    if (ahead.size > 0) {
      phase.ahead = [...ahead].map((id) => game.getPlayerById(id).color);
    }
    model.phase = phase;
  } else if (viewer !== undefined && parliament.holdsSittingAck(viewer.id) && parliament.lastPhase !== undefined &&
    parliament.lastPhase.seq === parliament.sittingAcks?.seq) {
    // THE VIEWER'S SITTING STANDS (the soft gates): the chain is over on the server, but THIS seat has not closed
    // it — so for this seat the sitting is at its last step, `done`, with the finished summary, until its own
    // «Закрыть заседание» answers (the record says so; a reload says so). Every other seat — and this one, once
    // it has closed — reads no phase: the next generation is theirs.
    const summary = parliament.lastPhase;
    const phase: ParliamentPhaseModel = {
      generation: summary.generation,
      final: summary.final,
      step: 'done',
      winner: {instance: summary.winner.instance, player: summary.winner.player === undefined ? undefined : colorOf(game, summary.winner.player)},
      summary: summaryModel(game, parliament, summary),
    };
    const outcomes = outcomeModels(game, summary.outcomes);
    if (outcomes !== undefined) {
      phase.outcomes = outcomes;
    }
    model.phase = phase;
  }
  if (parliament.lastPhase !== undefined) {
    model.lastPhase = summaryModel(game, parliament, parliament.lastPhase);
  }
  if (parliament.phaseHistory.length > 0) {
    model.phaseHistory = parliament.phaseHistory.map((summary) => summaryModel(game, parliament, summary));
  }
  if (parliament.sittingAcks !== undefined) {
    const acks = parliament.sittingAcks;
    model.sitting = {generation: acks.generation, seq: acks.seq, final: acks.final, pending: acks.pending.map((id) => game.getPlayerById(id).color)};
  }
  if (parliament.lastAdvance !== undefined) {
    const advance = parliament.lastAdvance;
    model.lastAdvance = {
      seq: advance.seq,
      player: game.getPlayerById(advance.player).color,
      from: advance.from,
      to: advance.to,
      bonus: advance.bonus,
      // Always present in memory (`Parliament.deserialize` normalizes a pre-TR04 save); the fallback is the same one step.
      steps: advance.steps ?? [advance.bonus === undefined ? {to: advance.to} : {to: advance.to, bonus: advance.bonus}],
      reason: advance.reason,
      ...(advance.card === undefined ? {} : {card: advance.card}),
      ...(advance.resolution === undefined ? {} : {resolution: advance.resolution}),
      generation: advance.generation,
    };
  }
  if (parliament.lastRally !== undefined) {
    // The record is written in the model's own shape by its one writer (`applyRally`); only the seat is a colour here.
    const rally = parliament.lastRally;
    model.lastRally = {...rally, player: game.getPlayerById(rally.player).color};
  }
  if (parliament.lastRemoval !== undefined) {
    // Written in the model's own shape by its one writer (`RemoveDelegate`); only the seat is a colour here.
    const removal = parliament.lastRemoval;
    model.lastRemoval = {...removal, player: game.getPlayerById(removal.player).color};
  }
  if (viewer !== undefined) {
    model.viewer = {
      vote: voteModel(game, parliament, viewer),
      partyActions: partyActionModels(parliament, viewer),
    };
    const resolutionAction = resolutionActionModel(parliament, viewer);
    if (resolutionAction !== undefined) {
      model.viewer.resolutionAction = resolutionAction;
    }
  }
  return model;
}

function playerModel(game: IGame, parliament: Parliament, player: IPlayer): ParliamentPlayerModel {
  // TWO ASPECTS ON THE WIRE: `participates` is the seat's DELEGATES (its row,
  // its lobby / reserve / cubes, its Agenda marker), `enactment` whether a law
  // PAYS it (the server's `payout` aspect — decision D16: a MarsBot seat under
  // `'politics'` is paid like every seat, through its own counts) — the payout
  // readers (the ledger, the yields, the standing) gate on the latter.
  const participates = parliament.participates(player, 'delegates');
  const enactment = parliament.participates(player, 'payout');
  // …and whether it performs the DEED a law grants the seats — a tile, a step of the Career (D11): a human always,
  // the bot under `'politics'`.
  const seatGrant = parliament.participates(player, 'seat-grant');
  // …and whether a standing law's RESTRICTION binds it (RX42 UNMI Veto, Р3): a human always, the bot under `'politics'`.
  const restriction = parliament.participates(player, 'restriction');
  const access: Array<PartyAccessModel> = REDUX_PARTIES.map((party) => {
    const a = parliament.access(player, party);
    return {
      party,
      ruling: a.ruling,
      delegates: a.delegates,
      effectDelegates: a.effectDelegates,
      ...(a.effectDelegatesBy === undefined ? {} : {effectDelegatesBy: a.effectDelegatesBy}),
      byDelegates: a.byDelegates,
      // THE ALLIANCE ROAD (TR62) — on the wire only where a pair exists, so every older surface reads nothing new.
      ...(a.alliances.length === 0 ? {} : {alliances: a.alliances.map((pair) => ({...pair}))}),
      ...(a.allied.length === 0 ? {} : {allied: a.allied.map((road) => ({...road}))}),
      granted: a.granted,
      hasEffect: a.hasEffect,
      satisfiesRequirement: a.satisfiesRequirement,
    };
  });
  const partyActionUses: Partial<Record<PartyName, number>> = {};
  for (const party of REDUX_PARTIES) {
    const uses = parliament.partyActionUsesOf(player, party);
    if (uses > 0) {
      partyActionUses[party] = uses;
    }
  }
  const model: ParliamentPlayerModel = {
    color: player.color,
    participates,
    enactment,
    seatGrant,
    restriction,
    lobby: parliament.lobby.has(player.id),
    reserve: parliament.reserve(player),
    onResolutions: parliament.votesOf(player),
    chairman: parliament.chairman === player.id,
    agenda: parliament.agendaOf(player),
    influence: parliament.influence(player),
    access,
    partyActionUses,
    resolutionActionUses: parliament.resolutionActionUsesOf(player),
  };
  // …and WHAT the seat's influence BEYOND THE TRACK is made of — one entry per
  // giver, in the order it was given. Only for a seat that takes part, and only
  // when there is something to name: «бонусы 0» is not a line that exists.
  const sources = participates ? parliament.influenceSourcesOf(player) : [];
  if (sources.length > 0) {
    model.influenceSources = sources.map((entry) => (entry.source === undefined ? {amount: entry.amount} : {amount: entry.amount, source: entry.source}));
  }
  // …and WHO lifts the seat's party requirements on cards right now (TR70 armed, TR83 The Deimos Group standing) — the
  // ONE reader the requirement itself asks (`IPlayer.partyRequirementWaiver`). The Parliament's own roads stay printed
  // (`access().satisfiesRequirement` — a requirement is the card's); the plaque says «снято» and the vote stops
  // promising a requirement the seat does not have. On the wire only when there is one.
  const waiver = player.partyRequirementWaiver();
  if (waiver !== undefined) {
    model.partyRequirementWaiver = {source: waiver, oneShot: partyWaiverIsOneShot(player, waiver)};
  }
  // The counted terms of the catalog's effects, read from the seat's tableau
  // by the ONE shared predicate — every surface computes the seat's number
  // from these (never from a tag count of its own).
  const countIds = enactment ? declaredCountIds(parliament.catalog) : [];
  if (countIds.length > 0) {
    model.counts = countIds.map((id) => resolutionCount(player, id));
  }
  // …and the PRODUCTIONS a sequential effect divides (Climate Research's heat
  // production): the same reading the payout will stand on.
  const productions = enactment ? declaredSequelProductions(parliament.catalog) : [];
  if (productions.length > 0) {
    const reads: Partial<Record<Resource, number>> = {};
    for (const resource of productions) {
      reads[resource] = player.isMarsBot === true ? botProductionEquivalent(player, resource) : player.production.get(resource);
    }
    model.production = reads;
  }
  // …and every SUPPLY a resolution READS of the seat — what a LEVY takes from
  // (the Budgets' M€) and what a LEVEL is measured against (Plant Ban's
  // plants): the same numbers the steps will read, so the panel's shortfall
  // warning, its cut forecast and the payout agree.
  const read = enactment ? declaredStockReads(parliament.catalog) : [];
  if (read.length > 0) {
    const reads: Partial<Record<Resource, number>> = {};
    for (const resource of read) {
      reads[resource] = player.stock.get(resource);
    }
    model.stock = reads;
  }
  // …and the COLONY LEDGER a resolution paying «all your colony bonuses»
  // multiplies (Colonial Affairs): the tiles the seat has a cube on, in the
  // table's order, each with its PRINTED colony bonus as a grant and the
  // seat's CUBES on it (every cube pays in full) — the engine's one reading
  // of «each colony you have» (`ownColonyBonuses`), the same the enactment's
  // plan walks, so the client never derives the list from the colonies model.
  if (enactment && declaresColonyBonuses(parliament.catalog)) {
    model.colonyBonuses = ownColonyBonuses(game, player)
      .map(({colony, cubes}) => ({colony: colony.name, grant: colony.colonyBonusGrant(), description: colony.metadata.colony.description, cubes}));
  }
  // …and the HAND a LEVEL part tops up (Joint Research's «until you have 6 +
  // influence in hand»): the same count the step will read — cards withheld in
  // a pending intake are not in the hand, exactly as the step sees it.
  if (enactment && declaresHandLevel(parliament.catalog)) {
    model.hand = player.isMarsBot === true ? 0 : player.cardsInHand.length;
  }
  // …and the bot's one difference a reading must know: it has no tableau, every card-resource unit lands (D16).
  if (enactment && player.isMarsBot === true) {
    model.everyUnitLands = true;
  }
  if (participates && !parliament.participates(player, 'party-effects')) {
    model.noPartyEffects = true;
  }
  return model;
}

/**
 * What the viewer's NEXT delegates would do on each slot — a pure re-run of
 * the leader / winner rules on a copy. ONE delegate for the vote; while a
 * GRANT stands (the Redux Venus's «add 2 delegates to a resolution» — the
 * viewer's pending `votePrompt` of source `grant`) as many as the grant
 * places, so the vote step's forecast reads the cubes that will actually land.
 */
function voteModel(game: IGame, parliament: Parliament, viewer: IPlayer): VoteOptionModel {
  const availability = parliament.canVote(viewer);
  const count = pendingDelegateGrantCount(viewer);
  const projections: Array<VoteProjectionModel> = parliament.slots.map((slot) => projectVote(game, parliament, viewer, slot, count));
  if (availability.ok) {
    return {available: true, reason: '', source: availability.source, cost: availability.cost, projections};
  }
  return {available: false, reason: availability.reason, source: availability.source, cost: availability.cost, projections};
}

/** The delegates the viewer's pending prompt PLACES — 1 unless a delegate grant stands (`PlaceDelegatesOnResolution`). */
function pendingDelegateGrantCount(viewer: IPlayer): number {
  // The marker lives on `BasePlayerInput`; the interface the player hands out
  // does not declare it (the same read `ServerModel.detectWaitingForKind` makes).
  const meta = (viewer.getWaitingFor() as {votePrompt?: VotePromptMeta} | undefined)?.votePrompt;
  return meta?.source === 'grant' ? Math.max(1, meta.count ?? 1) : 1;
}

/** The viewer's party requirements are lifted for good (a standing waiver — TR83), not for one play. */
function standingPartyWaiver(viewer: IPlayer): boolean {
  const waiver = viewer.partyRequirementWaiver();
  return waiver !== undefined && !partyWaiverIsOneShot(viewer, waiver);
}

function projectVote(game: IGame, parliament: Parliament, viewer: IPlayer, slot: Slot, count = 1): VoteProjectionModel {
  // A throwaway parliament over copied slots: the rules run on the copy, the
  // live state is untouched (`Parliament.projection` — the same copy a card's
  // plan of neutral votes reads, TR31).
  const copy = parliament.projection();
  const target = copy.slotByInstance(slot.instance);
  if (target === undefined) {
    throw new Error('slot vanished');
  }
  for (let i = 0; i < count; i++) {
    target.votes.push({owner: viewer.id, seq: ++copy.voteSeq});
  }
  const leader = copy.leaderOf(target);
  const winner = copy.winner();
  const before = parliament.access(viewer, parliament.resolutionOf(slot.instance).party);
  const afterVotes = parliament.votesOf(viewer, slot) + count;
  const projection: VoteProjectionModel = {
    instance: slot.instance,
    votesAfter: target.votes.length,
    viewerLeads: leader?.owner === viewer.id,
    becomesWinning: winner?.instance === slot.instance,
    // The EFFECT opens at the viewer's own threshold (a card may have lowered it — TR36);
    // the REQUIREMENT at the printed two, always (FAQ p.19) — and never for a seat whose party requirements a STANDING
    // waiver lifts (TR83 The Deimos Group: there is no requirement to open; a one-play one is spent by the next card).
    unlocksEffect: !before.hasEffect && afterVotes >= before.effectDelegates,
    unlocksRequirement: !before.satisfiesRequirement && afterVotes >= PARTY_EFFECT_DELEGATES && !standingPartyWaiver(viewer),
  };
  // THE ALLIANCE THIS DELEGATE OPENS (TR62): the cube brings the card's party to its PRINTED road (the second own cube)
  // and the viewer's table allies it with another party — whose effect and cards come with it, unless they are the
  // viewer's already by a road the requirement knows (the ally rules / two cubes / another alliance).
  const party = parliament.resolutionOf(slot.instance).party;
  const printedBefore = before.ruling || before.delegates >= PARTY_EFFECT_DELEGATES;
  if (!printedBefore && afterVotes >= PARTY_EFFECT_DELEGATES) {
    for (const alliance of parliament.alliancesOf(viewer)) {
      if (!alliance.parties.includes(party)) {
        continue;
      }
      const ally = alliance.parties[0] === party ? alliance.parties[1] : alliance.parties[0];
      if (!parliament.access(viewer, ally).satisfiesRequirement) {
        projection.unlocksAlliance = {party: ally, source: alliance.source};
        break;
      }
    }
  }
  if (leader !== undefined) {
    projection.leaderAfter = colorOf(game, leader.owner);
    if (leader.tieBreak !== undefined && leader.owner === viewer.id) {
      projection.tieNote = leader.tieBreak;
    }
  }
  if (winner?.instance === slot.instance && winner.tieBreak === 'slot-priority') {
    projection.tieNote = projection.tieNote ?? 'slot-priority';
  }
  return projection;
}

/**
 * How many actions of the Parliament the player could take right now — the
 * party actions and the enacted resolution's action alike (the action menu's
 * own verdict, turn-independent): the wheel's count of actions reads this.
 */
export function availablePartyActionCount(player: IPlayer): number {
  const parliament = player.game?.parliament;
  if (parliament === undefined) {
    return 0;
  }
  const parties = partyActionModels(parliament, player).filter((action) => action.available).length;
  return parties + (resolutionActionModel(parliament, player)?.available === true ? 1 : 0);
}

/**
 * Of those, the ones that would change NOTHING right now — the enacted law's proven verdict (`futile`, the one its
 * action preview carries). A party action carries no such verdict today. The card actions' `futileCardActions` twin.
 */
export function futilePartyActionCount(player: IPlayer): number {
  const parliament = player.game?.parliament;
  if (parliament === undefined) {
    return 0;
  }
  const law = resolutionActionModel(parliament, player);
  return law?.available === true && law.futile !== undefined ? 1 : 0;
}

/**
 * THE ENACTED RESOLUTION'S ACTION for the viewer (Turmoil Redux — Open IP
 * Trade): the party action model's twin. Undefined while no enacted law has
 * an action; otherwise the same verdict ladder as a party's — access (the
 * seat participates), the uses left, the action's own gate with its reason.
 */
export function resolutionActionModel(parliament: Parliament, viewer: IPlayer): ResolutionActionModel | undefined {
  const enacted = parliament.enactedDefinition();
  const action = enacted?.action;
  if (enacted === undefined || action === undefined) {
    return undefined;
  }
  const hasAccess = parliament.participates(viewer, 'enactment');
  const usesLeft = parliament.resolutionActionUsesLeft(viewer);
  let available = hasAccess && usesLeft > 0;
  let reason: ResolutionActionModel['reason'] = '';
  if (!hasAccess) {
    reason = 'MarsBot takes no part in the parliament';
  } else if (usesLeft <= 0) {
    // A law taken more than once a generation (Manufacturing Run RX37) names its numbers — «2 of 2» / «3 of 3».
    const per = action.usesPerGeneration(viewer);
    reason = per > 1 ?
      message('This resolution action was already used ${0} of ${1} times this generation', (b) =>
        b.number(Math.min(per, parliament.resolutionActionUsesOf(viewer))).number(per)) :
      'This resolution action was already used this generation';
  } else {
    const verdict = action.canAct(viewer);
    if (verdict.available === false) {
      available = false;
      reason = verdict.reason;
    }
  }
  const model: ResolutionActionModel = {
    resolution: enacted.id,
    party: enacted.party,
    hasAccess,
    usesLeft,
    usesPerGeneration: action.usesPerGeneration(viewer),
    available,
    reason,
    preview: action.preview(viewer),
  };
  if (available) {
    // Information, never a block (Live Experiments' «without effect»).
    const futile = action.futility?.(viewer);
    if (futile !== undefined) {
      model.futile = futile;
    }
    // The card play the action promises (RX36) — the console's pre-select reads it.
    const play = action.playModel?.(viewer);
    if (play !== undefined) {
      model.play = play;
    }
  }
  return model;
}

function partyActionModels(parliament: Parliament, viewer: IPlayer): Array<PartyActionModel> {
  const models: Array<PartyActionModel> = [];
  for (const party of REDUX_PARTIES) {
    const model = partyActionModel(parliament, viewer, party);
    if (model !== undefined) {
      models.push(model);
    }
  }
  return models;
}

/**
 * ONE party's action for the viewer — access, uses, the server's verdict with its reason, the result chips — or
 * `undefined` for a party without an action. The model's list and the action PREVIEW read this one verdict.
 */
export function partyActionModel(parliament: Parliament, viewer: IPlayer, party: ReduxParty): PartyActionModel | undefined {
  const definition = PARTY_EFFECTS[party];
  if (definition.actionId === undefined) {
    return undefined;
  }
  const hasAccess = parliament.hasPartyEffect(viewer, party);
  const usesLeft = parliament.partyActionUsesLeft(viewer, party);
  let available = hasAccess && usesLeft > 0;
  let reason: PartyActionModel['reason'] = '';
  if (!hasAccess) {
    reason = 'You do not have this party\'s effect';
  } else if (usesLeft <= 0) {
    reason = 'This party action was already used this generation';
  } else {
    const verdict = definition.canAct?.(viewer);
    if (verdict !== undefined && verdict.available === false) {
      available = false;
      reason = verdict.reason;
    }
  }
  return {
    id: definition.actionId,
    party,
    hasAccess,
    usesLeft,
    usesPerGeneration: PARTY_ACTION_USES_PER_GENERATION,
    available,
    reason,
    preview: definition.preview?.(viewer) ?? [],
  };
}

function summaryModel(game: IGame, parliament: Parliament, summary: SerializedPhaseSummary): ParliamentPhaseSummaryModel {
  const winnerDefinition = parliament.resolutionOf(summary.winner.instance);
  const model: ParliamentPhaseSummaryModel = {
    generation: summary.generation,
    final: summary.final,
    ...(!summary.final && summary.generation === game.generation && game.endsBehindThisGeneration() ? {endsGame: true} : {}),
    ...(summary.seq === undefined ? {} : {seq: summary.seq}),
    ...(summary.correlationId === undefined ? {} : {correlationId: summary.correlationId}),
    winner: {
      instance: summary.winner.instance,
      resolution: winnerDefinition.id,
      party: winnerDefinition.party,
      votes: summary.winner.votes,
      player: summary.winner.player === undefined ? undefined : colorOf(game, summary.winner.player),
      tieBreak: summary.winner.tieBreak,
      ...(summary.winner.slot === undefined ? {} : {slot: summary.winner.slot}),
    },
    support: summary.support.map((entry) => ({party: entry.party as ReduxParty, gained: entry.gained, total: entry.total, reason: entry.reason})),
    enacted: enactedModel(parliament, summary.enacted),
    refreshed: summary.refreshed.map((entry) => {
      const definition = parliament.resolutionOf(entry.instance);
      return {instance: entry.instance, resolution: definition.id, party: definition.party, neutralVotes: entry.neutralVotes};
    }),
    lobbyRefilled: summary.lobbyRefilled.map((id: PlayerId) => game.getPlayerById(id).color),
  };
  if (summary.agenda !== undefined) {
    model.agenda = {
      player: game.getPlayerById(summary.agenda.player).color, from: summary.agenda.from, to: summary.agenda.to, bonus: summary.agenda.bonus,
      ...(summary.agenda.vetoed === true ? {vetoed: true as const} : {}),
      ...(summary.agenda.answer === undefined ? {} : {answer: copyStandardMoves(summary.agenda.answer)}),
    };
  }
  if (summary.rulingAnswers !== undefined) {
    model.rulingAnswers = summary.rulingAnswers.map((answer) => ({
      player: game.getPlayerById(answer.player).color,
      card: answer.card,
      party: answer.party as ReduxParty,
      ...(answer.tr === undefined ? {} : {tr: answer.tr}),
      ...(answer.cards === undefined ? {} : {cards: answer.cards}),
      ...(answer.stock === undefined ? {} : {stock: {...answer.stock}}),
      ...(answer.production === undefined ? {} : {production: {...answer.production}}),
    }));
  }
  if (summary.bannerCubes !== undefined) {
    model.bannerCubes = summary.bannerCubes.map((cube) => ({
      player: game.getPlayerById(cube.player).color,
      party: cube.party as ReduxParty,
      card: cube.card,
    }));
  }
  if (summary.influenceRead !== undefined) {
    model.influenceRead = summary.influenceRead.map((entry) => ({
      player: game.getPlayerById(entry.player).color,
      total: entry.total,
      agendaStep: entry.agendaStep,
      track: entry.track,
      sources: entry.sources.map((s) => (s.source === undefined ? {amount: s.amount} : {amount: s.amount, source: s.source})),
    }));
  }
  if (summary.discarded !== undefined) {
    model.discarded = summary.discarded.map((instance) => {
      const definition = parliament.resolutionOf(instance);
      return {instance, resolution: definition.id, party: definition.party};
    });
  }
  const outcomes = outcomeModels(game, summary.outcomes);
  if (outcomes !== undefined) {
    model.outcomes = outcomes;
  }
  if (summary.discardedEnacted !== undefined) {
    model.discardedEnacted = enactedModel(parliament, summary.discardedEnacted);
  }
  if (summary.returned !== undefined) {
    model.returned = summary.returned.map((entry) => ({owner: colorOf(game, entry.owner), count: entry.count}));
  }
  if (summary.renewal !== undefined) {
    model.renewal = summary.renewal.map((event): ParliamentRenewalEventModel => {
      switch (event.kind) {
      case 'leave': {
        const definition = parliament.resolutionOf(event.instance);
        return {
          kind: 'leave', instance: event.instance, resolution: definition.id, party: definition.party, slot: event.slot,
          returned: event.returned.map((entry) => ({owner: colorOf(game, entry.owner), count: entry.count})),
        };
      }
      case 'reject': {
        const definition = parliament.resolutionOf(event.instance);
        return {kind: 'reject', instance: event.instance, resolution: definition.id, party: definition.party, slot: event.slot, reason: event.reason};
      }
      case 'deal': {
        const definition = parliament.resolutionOf(event.instance);
        return {kind: 'deal', instance: event.instance, resolution: definition.id, party: definition.party, slot: event.slot, source: event.source};
      }
      case 'support':
        return {kind: 'support', party: event.party as ReduxParty, instance: event.instance, count: event.count};
      case 'lobby':
        return {kind: 'lobby', player: game.getPlayerById(event.player).color};
      case 'card-effect':
        return {kind: 'card-effect', player: game.getPlayerById(event.player).color, card: event.card, resource: event.resource, count: event.count, instance: event.instance};
      case 'reshuffle':
        return {kind: 'reshuffle', size: event.size};
      case 'empty':
        return {kind: 'empty', slot: event.slot};
      }
    });
  }
  return model;
}
