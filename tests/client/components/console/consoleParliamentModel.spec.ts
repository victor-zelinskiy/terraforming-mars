import {expect} from 'chai';
import {Color} from '@/common/Color';
import {CardName} from '@/common/cards/CardName';
import {PartyName} from '@/common/turmoil/PartyName';
import {ParliamentModel, PartyAccessModel, PartyActionModel, VoteOptionModel} from '@/common/models/ParliamentModel';
import {ReduxParty} from '@/common/parliament/ParliamentTypes';
import {
  accessReasonRows, agendaViewOf, buildParliamentView, grantResponse, offeredPartyActions, ParliamentPartyVm, ParliamentSlotVm, parliamentPromptBridge,
  partyActionStateOf, partyFormulaRender, partyStateOf, resolutionActionConfirmResponse, resolutionActionResponse, resolutionActionStateOf, resolutionBillOf,
  voteAccessOf, voteForecastOf, voteForecastRows, voteVerbOf,
} from '@/client/console/parliament/consoleParliamentModel';
import {parliamentCommandsOf} from '@/client/console/parliament/parliamentCommands';
import {parliamentFlow, resetParliamentFlow} from '@/client/console/parliament/consoleParliamentFlow';
import {emptyParliamentView} from '@/client/console/parliament/consoleParliamentModel';
import {ResolutionActionModel} from '@/common/models/ParliamentModel';
import {getPartyEffect} from '@/client/parliament/ClientParliamentManifest';
import {PlayerInputModel} from '@/common/models/PlayerInputModel';

/**
 * THE PARLIAMENT WORKSPACE'S READINGS (Turmoil Redux, the UI rework): a
 * party's one-line state and its access reasons, the vote forecast, the
 * Agenda reading — pure derivations over the server's own model, guarded
 * here so the workspace, the Information strip and the inspector can never
 * disagree about the same fact.
 */

function access(over: Partial<PartyAccessModel> = {}): PartyAccessModel {
  return {party: PartyName.GREENS, ruling: false, delegates: 0, byDelegates: false, granted: [], hasEffect: false, satisfiesRequirement: false, ...over};
}

function party(over: Partial<ParliamentPartyVm> = {}): ParliamentPartyVm {
  return {
    party: PartyName.GREENS, effect: getPartyEffect(PartyName.GREENS), rule: 'r', support: 0, inArea: false, ruling: false,
    access: undefined, actionId: undefined, action: undefined, bannerCubes: [], ...over,
  };
}

function action(over: Partial<PartyActionModel> = {}): PartyActionModel {
  return {id: 'reds-recycle', party: PartyName.REDS, hasAccess: true, usesLeft: 1, usesPerGeneration: 1, available: true, reason: '', preview: [], ...over};
}

describe('consoleParliamentModel — the party state', () => {
  it('the Greens rule BY THE STARTING RULE while nothing is enacted; a ruling party otherwise', () => {
    expect(partyStateOf(party({ruling: true, access: access({ruling: true, hasEffect: true})}), true).kind).to.eq('ruling-default');
    expect(partyStateOf(party({ruling: true, access: access({ruling: true, hasEffect: true})}), false).kind).to.eq('ruling');
    expect(partyStateOf(party({party: PartyName.REDS, ruling: true}), true).kind).to.eq('ruling');
  });

  it('ranks the bases the rules rank: ruling › two delegates › a grant › progress › in the vote › absent', () => {
    expect(partyStateOf(party({inArea: true, access: access({delegates: 2, byDelegates: true, hasEffect: true})}), true).kind).to.eq('delegates');
    expect(partyStateOf(party({access: access({granted: ['Card'], hasEffect: true})}), true).kind).to.eq('granted');
    const progress = partyStateOf(party({inArea: true, access: access({delegates: 1})}), true);
    expect(progress.kind).to.eq('progress');
    expect(progress.params).to.deep.eq(['1']);
    expect(partyStateOf(party({inArea: true}), true).kind).to.eq('in-area');
    expect(partyStateOf(party(), true).kind).to.eq('absent');
  });

  it('the action state reads the server verdict; the turn only ever turns «available» into «not now»', () => {
    const p = party({party: PartyName.REDS, actionId: 'reds-recycle', action: action()});
    expect(partyActionStateOf(p, true).kind).to.eq('available');
    expect(partyActionStateOf(p, false).kind).to.eq('not-now');
    expect(partyActionStateOf(party({party: PartyName.REDS, actionId: 'reds-recycle', action: action({usesLeft: 0})}), false).kind).to.eq('used');
    expect(partyActionStateOf(party({party: PartyName.REDS, actionId: 'reds-recycle', action: action({available: false, reason: 'No card'})}), true).kind).to.eq('blocked');
    expect(partyActionStateOf(party({party: PartyName.REDS, actionId: 'reds-recycle', action: action({hasAccess: false, available: false})}), true).kind).to.eq('no-access');
    expect(partyActionStateOf(party(), true).kind).to.eq('none');
  });
});

describe('consoleParliamentModel — access reasons by the CURRENT state', () => {
  it('names the starting rule for the Greens in the first generation, and the enacted resolution otherwise', () => {
    const start = accessReasonRows(access({ruling: true, hasEffect: true, satisfiesRequirement: true}), {party: PartyName.GREENS, enactedEmpty: true, enactedName: undefined, inArea: false});
    expect(start[0].key).to.contain('starting rule');
    const enacted = accessReasonRows(access({party: PartyName.REDS, ruling: true, hasEffect: true, satisfiesRequirement: true}), {party: PartyName.REDS, enactedEmpty: false, enactedName: 'Reds Motion I', inArea: false});
    expect(enacted[0].key).to.contain('${0} is enacted');
    expect(enacted[0].params).to.deep.eq(['Reds Motion I']);
  });

  it('lists EVERY live basis (no double effect — one row each) and the requirement footnote', () => {
    const rows = accessReasonRows(access({ruling: true, byDelegates: true, delegates: 2, granted: ['Septem Tribus'], hasEffect: true, satisfiesRequirement: true}),
      {party: PartyName.GREENS, enactedEmpty: false, enactedName: 'Greens Motion I', inArea: true});
    expect(rows.filter((r) => r.tone === 'holds').length).to.eq(3);
    expect(rows[rows.length - 1].key).to.eq('Card requirement of this party: met');
  });

  it('a grant holds the effect but NOT the card requirement', () => {
    const rows = accessReasonRows(access({granted: ['Septem Tribus'], hasEffect: true, satisfiesRequirement: false}), {party: PartyName.GREENS, enactedEmpty: false, enactedName: 'X', inArea: false});
    expect(rows.map((r) => r.tone)).to.deep.eq(['holds', 'note']);
    expect(rows[1].key).to.contain('does not count');
  });

  it('says what WOULD grant it: one more delegate, two delegates, or nothing while the party is out of the vote', () => {
    expect(accessReasonRows(access({delegates: 1}), {party: PartyName.GREENS, enactedEmpty: false, enactedName: 'X', inArea: true})[0].key).to.contain('one more delegate');
    expect(accessReasonRows(access(), {party: PartyName.GREENS, enactedEmpty: false, enactedName: 'X', inArea: true})[0].key).to.contain('two of your delegates');
    expect(accessReasonRows(access(), {party: PartyName.GREENS, enactedEmpty: false, enactedName: 'X', inArea: false})[0].key).to.contain('no resolution in the vote');
  });
});

describe('consoleParliamentModel — the vote forecast', () => {
  const me = 'blue' as Color;
  const vote: VoteOptionModel = {available: true, reason: '', source: 'reserve', cost: 5, projections: []};
  const slot = (over: Partial<Parameters<typeof voteForecastOf>[0]> = {}): Parameters<typeof voteForecastOf>[0] => ({
    instance: 'RDX_REDS_1#0', resolutionId: 'RDX_REDS_1', resolution: undefined, party: PartyName.REDS,
    votes: [{owner: 'red' as Color, seq: 1}], totalVotes: 1, leader: 'red' as Color, leaderVotes: 1, isWinning: false, tiePriority: 2, viewerVotes: 0, viewerEffectDelegates: 2,
    projection: {instance: 'RDX_REDS_1#0', votesAfter: 2, leaderAfter: 'red' as Color, viewerLeads: false, becomesWinning: true, unlocksEffect: false, unlocksRequirement: false, tieNote: 'slot-priority'},
    ...over,
  });

  it('reads the server projection: source, cost, before → after, lead and win changes', () => {
    const f = voteForecastOf(slot(), me, vote);
    expect(f).to.not.eq(undefined);
    expect(f?.source).to.eq('reserve');
    expect(f?.cost).to.eq(5);
    expect(f?.votesBefore).to.eq(1);
    expect(f?.votesAfter).to.eq(2);
    expect(f?.leadChange).to.eq('none');
    expect(f?.winChange).to.eq('become');
    const rows = voteForecastRows(f);
    expect(rows[0].tone).to.eq('gain');
    expect(rows[0].key).to.contain('tie');
    expect(rows.some((r) => r.key.includes('Another player still leads'))).to.eq(true);
  });

  it('a free lobby delegate costs nothing; taking the lead with the earlier delegate is named', () => {
    const f = voteForecastOf(slot({projection: {instance: 'RDX_REDS_1#0', votesAfter: 2, leaderAfter: me, viewerLeads: true, becomesWinning: false, unlocksEffect: true, unlocksRequirement: true, tieNote: 'earlier-delegate'}}),
      me, {...vote, source: 'lobby', cost: 0});
    expect(f?.cost).to.eq(0);
    expect(f?.leadChange).to.eq('take');
    expect(f?.winChange).to.eq('none');
    const keys = voteForecastRows(f).map((r) => r.key);
    expect(keys[0]).to.eq('Still not the leading resolution');
    expect(keys[1]).to.contain('first delegate came earlier');
    expect(keys).to.include('Unlocks the party effect for you (2 delegates)');
  });

  it('is undefined for a spectator / without a projection', () => {
    expect(voteForecastOf(slot(), undefined, vote)).to.eq(undefined);
    expect(voteForecastOf(slot({projection: undefined}), me, vote)).to.eq(undefined);
    expect(voteForecastRows(undefined)).to.deep.eq([]);
  });

  it('the one-line rail states the SAME facts in its compact vocabulary (same order, same tones)', () => {
    for (const projection of [
      slot().projection,
      {instance: 'RDX_REDS_1#0', votesAfter: 2, leaderAfter: me, viewerLeads: true, becomesWinning: false, unlocksEffect: true, unlocksRequirement: true, tieNote: 'earlier-delegate' as const},
    ]) {
      const f = voteForecastOf(slot({projection}), me, vote);
      const full = voteForecastRows(f);
      const compact = voteForecastRows(f, true);
      expect(compact.map((r) => r.tone)).to.deep.eq(full.map((r) => r.tone));
      expect(compact.every((r, i) => r.key !== full[i].key && r.key.length < full[i].key.length)).to.eq(true);
    }
    const tie = voteForecastRows(voteForecastOf(slot(), me, vote), true).map((r) => r.key);
    expect(tie).to.deep.eq(['leads on the tie', 'another player leads']);
  });
});

describe('consoleParliamentModel — the viewer\'s access beside the vote', () => {
  const slotWith = (viewerVotes: number): ParliamentSlotVm => ({
    instance: 'RDX_REDS_1#0', resolutionId: 'RDX_REDS_1', resolution: undefined, party: PartyName.REDS,
    votes: [], totalVotes: viewerVotes, leader: undefined, leaderVotes: 0, isWinning: false, tiePriority: 1, viewerVotes, viewerEffectDelegates: 2, projection: undefined,
  });

  it('counts the viewer\'s own delegates toward the threshold: 1 of 2 → 2 of 2 unlocks', () => {
    const a = voteAccessOf(slotWith(1), party({party: PartyName.REDS, inArea: true, access: access({party: PartyName.REDS, delegates: 1})}), 2);
    expect(a).to.deep.include({threshold: 2, before: 1, after: 2, heldByOther: false, reason: undefined});
    const b = voteAccessOf(slotWith(0), party({party: PartyName.REDS, inArea: true, access: access({party: PartyName.REDS})}), 1);
    expect(b.before).to.eq(0);
    expect(b.after).to.eq(1);
  });

  it('an effect held through the RULING party or a CARD GRANT is already the viewer\'s — the delegate changes nothing about it', () => {
    const ruling = voteAccessOf(slotWith(0), party({party: PartyName.REDS, ruling: true, access: access({party: PartyName.REDS, ruling: true, hasEffect: true})}), 1);
    expect(ruling.heldByOther).to.eq(true);
    expect(ruling.reason).to.contain('the party rules');
    const granted = voteAccessOf(slotWith(0), party({party: PartyName.REDS, access: access({party: PartyName.REDS, granted: ['Septem Tribus'], hasEffect: true})}), 1);
    expect(granted.heldByOther).to.eq(true);
    expect(granted.reason).to.contain('granted by a card');
    // …but an effect held BY DELEGATES is exactly what the vote is about.
    const byDelegates = voteAccessOf(slotWith(2), party({party: PartyName.REDS, inArea: true, access: access({party: PartyName.REDS, delegates: 2, byDelegates: true, hasEffect: true})}), 3);
    expect(byDelegates.heldByOther).to.eq(false);
    expect(byDelegates.before).to.eq(2);
  });

  it('never counts backwards: the after side is at least the before side', () => {
    const a = voteAccessOf(slotWith(2), party({party: PartyName.REDS, inArea: true}), 1);
    expect(a.after).to.eq(2);
    expect(voteAccessOf(undefined, undefined, undefined)).to.deep.include({before: 0, after: 1, heldByOther: false});
  });

  it('reads «before» from the vote mode\'s snapshot once the answer is in — the live model has already moved on', () => {
    // The live slot already counts the landed delegate (1); the snapshot taken at the submit says 0.
    expect(voteAccessOf(slotWith(1), party({party: PartyName.REDS, inArea: true}), 1, 0)).to.deep.include({before: 0, after: 1});
    // Without a snapshot the live count is the before side.
    expect(voteAccessOf(slotWith(1), party({party: PartyName.REDS, inArea: true}), 2).before).to.eq(1);
  });
});

describe('consoleParliamentModel — the Agenda reading and the view', () => {
  function model(over: Partial<ParliamentModel> = {}): ParliamentModel {
    return {
      slots: [], rulingParty: PartyName.GREENS, popularSupport: {}, deckSize: 9, discardSize: 0, neutralSupply: 14, botMode: 'none',
      players: [{
        color: 'blue' as Color, participates: true, lobby: true, reserve: 6, onResolutions: 0, chairman: false, agenda: 3, influence: 2,
        access: [], partyActionUses: {}, resolutionActionUses: 0,
      }],
      viewer: {vote: {available: true, reason: '', source: 'lobby', cost: 0, projections: []}, partyActions: []},
      ...over,
    };
  }

  it('reads the viewer\'s position as a LEVEL and names the next step\'s reward', () => {
    const view = buildParliamentView(model(), 'blue' as Color, [{color: 'blue' as Color, name: 'Blue'} as never]);
    const agenda = agendaViewOf(view);
    expect(agenda.viewerPosition).to.eq(3);
    expect(agenda.viewerLevel).to.eq(2);
    expect(agenda.viewerInfluence).to.eq(2);
    expect(agenda.nextStep).to.deep.eq({kind: 'tr'});
    expect(agenda.steps.find((s) => s.index === 3)?.viewerHere).to.eq(true);
    expect(agenda.steps.find((s) => s.index === 4)?.viewerNext).to.eq(true);
    expect(agenda.steps.find((s) => s.index === 1)?.level).to.eq(1);
  });

  it('T05 — influence beyond the Career: the reading carries the FINAL number, the level and the bonus with its giver', () => {
    const m = model();
    const view = buildParliamentView({...m, players: [{...m.players[0], influence: 3, influenceSources: [{amount: 1, source: 'Event Analysts'}]}]}, 'blue' as Color, []);
    const agenda = agendaViewOf(view);
    expect(agenda.viewerLevel, 'the cell\'s level stays the track\'s').to.eq(2);
    expect(agenda.viewerInfluence, 'the server\'s final number').to.eq(3);
    expect(agenda.viewerReading).to.deep.eq({total: 3, track: 2, bonus: 1, sources: [{amount: 1, source: 'Event Analysts'}]});
  });

  it('at the end of the track there is no next step', () => {
    const m = model();
    const view = buildParliamentView({...m, players: [{...m.players[0], agenda: 12}]}, 'blue' as Color, []);
    expect(agendaViewOf(view).nextStep).to.eq(undefined);
  });

  it('the starter quest carries its graphic from the catalog', () => {
    const view = buildParliamentView(model({quest: {definition: {goal: {kind: 'production', resource: 'heat' as never}, count: 3}, source: 'starter', generation: 1, progress: {}}}), 'blue' as Color, []);
    expect(view.quest?.text).to.eq('Raise your heat production 3 steps');
    expect(view.quest?.renderData?.rows.length).to.be.greaterThan(0);
  });

  it('a party\'s formula is ONE root — the passive rows followed by the action rows', () => {
    const scientists = getPartyEffect(PartyName.SCIENTISTS);
    expect(scientists).to.not.eq(undefined);
    if (scientists === undefined) {
      return;
    }
    const merged = partyFormulaRender(scientists);
    expect(merged.rows.length).to.eq(scientists.passiveRenderData.rows.length + (scientists.actionRenderData?.rows.length ?? 0));
    // An action-only party's ACTION rows are in `actionRenderData` (the action menu's tile draws exactly those).
    expect(getPartyEffect(PartyName.REDS)?.actionRenderData?.rows.length).to.be.greaterThan(0);
    expect(getPartyEffect(PartyName.INDUSTRIALISTS)?.actionRenderData?.rows.length).to.be.greaterThan(0);
    expect(getPartyEffect(PartyName.UNITY)?.actionRenderData?.rows.length).to.be.greaterThan(0);
  });

  it('the bridge lists the party actions the menu OFFERS right now', () => {
    const wf = {
      type: 'or', title: 'Take action', buttonLabel: '', options: [
        {type: 'option', title: 'x', buttonLabel: '', partyActionPrompt: {party: PartyName.REDS, actionId: 'reds-recycle', stage: 'confirm', usesLeft: 1, usesPerGeneration: 1}},
        {type: 'party', title: 'Vote', buttonLabel: '', parties: [PartyName.REDS], votePrompt: {source: 'lobby', cost: 0}},
      ],
    } as unknown as PlayerInputModel;
    const bridge = parliamentPromptBridge(wf);
    expect([...offeredPartyActions(bridge)]).to.deep.eq(['reds-recycle']);
    expect(bridge.vote?.menuIndex).to.eq(1);
    expect(offeredPartyActions(parliamentPromptBridge(undefined)).size).to.eq(0);
    const reds: ReduxParty = PartyName.REDS;
    expect(reds).to.eq('Reds');
  });
});

describe('consoleParliamentModel — «send the delegate» from the fullscreen inspector', () => {
  const base: Parameters<typeof voteVerbOf>[0] = {
    participates: true,
    tile: {available: true, source: 'lobby', cost: 0},
    refusalText: '',
    offered: true,
    canActNow: true,
    offeredParties: [PartyName.REDS, PartyName.GREENS],
    party: PartyName.REDS,
    turnText: 'TURN',
    notOfferedText: 'NOT OFFERED',
  };

  it('a legal vote: available, from the source the server names, at the server\'s price (free from the lobby)', () => {
    expect(voteVerbOf(base)).to.deep.eq({available: true, gate: undefined, source: 'lobby', cost: 0, reason: undefined});
  });

  it('a reserve delegate carries the server\'s cost — never a hardcoded price', () => {
    expect(voteVerbOf({...base, tile: {available: true, source: 'reserve', cost: 7}})).to.deep.include({available: true, source: 'reserve', cost: 7});
    expect(voteVerbOf({...base, tile: {available: true, source: 'lobby', cost: 7}})?.cost, 'the lobby is free whatever the tile says').to.eq(0);
  });

  it('a RULE refusal (no delegates, not enough M€) outranks the turn and speaks the server\'s own reason', () => {
    const refused = voteVerbOf({...base, canActNow: false, offered: false, tile: {available: false, source: 'none', cost: 0}, refusalText: 'No delegates left'});
    expect(refused).to.deep.eq({available: false, gate: 'rule', source: 'none', cost: 0, reason: 'No delegates left'});
  });

  it('off-turn (or the option not in the live menu) is the calm TURN gate, keeping the source and price readable', () => {
    expect(voteVerbOf({...base, canActNow: false, tile: {available: true, source: 'reserve', cost: 5}})).to.deep.eq({available: false, gate: 'turn', source: 'reserve', cost: 5, reason: 'TURN'});
    expect(voteVerbOf({...base, offered: false})).to.deep.include({available: false, gate: 'turn'});
  });

  it('a card the live prompt no longer offers is refused by name, never sent', () => {
    expect(voteVerbOf({...base, offeredParties: [PartyName.GREENS]})).to.deep.include({available: false, gate: 'rule', reason: 'NOT OFFERED'});
  });

  it('no verb at all for a seat outside the parliament or without a vote option', () => {
    expect(voteVerbOf({...base, participates: false})).to.eq(undefined);
    expect(voteVerbOf({...base, tile: undefined})).to.eq(undefined);
  });
});

describe('consoleParliamentModel — the enacted resolution\'s ACTION (Turmoil Redux — Open IP Trade)', () => {
  const LAW = 'RDX_SCIENTISTS_OPEN_IP_TRADE';
  const marker = {resolution: LAW, party: PartyName.SCIENTISTS, stage: 'choose', usesLeft: 1, usesPerGeneration: 1};
  const menu = {
    type: 'or', title: 'Take action', buttonLabel: '', options: [
      {type: 'option', title: 'x', buttonLabel: '', partyActionPrompt: {party: PartyName.REDS, actionId: 'reds-recycle', stage: 'confirm', usesLeft: 1, usesPerGeneration: 1}},
      {type: 'card', title: 'Discard any number of cards (Open IP Trade)', buttonLabel: 'Discard', cards: [{name: 'Trees'}, {name: 'Fish'}], min: 1, max: 2,
        resolutionActionPrompt: marker, discardPrompt: {min: 1, max: 2, source: {kind: 'resolution', resolution: LAW}, exchange: {icon: 'megacredits', amount: 3, perCard: true, draw: 1}}},
    ],
  } as unknown as PlayerInputModel;
  const action = (over: Partial<ResolutionActionModel> = {}): ResolutionActionModel => ({
    resolution: LAW, party: PartyName.SCIENTISTS, hasAccess: true, usesLeft: 1, usesPerGeneration: 1, available: true, reason: '', preview: [], ...over,
  });

  afterEach(() => resetParliamentFlow());

  it('the bridge finds the law\'s prompt BY ITS MARKER beside the party actions, and its response is the pick wrapped into that branch', () => {
    const bridge = parliamentPromptBridge(menu);
    expect(bridge.resolutionAction).to.deep.include({menuIndex: 1, resolution: LAW});
    expect([...offeredPartyActions(bridge)], 'the party actions are untouched').to.deep.eq(['reds-recycle']);
    expect(resolutionActionResponse(bridge, ['Trees' as CardName])).to.deep.eq({type: 'or', index: 1, response: {type: 'card', cards: ['Trees']}});
    expect(parliamentPromptBridge(undefined).resolutionAction).to.eq(undefined);
    expect(resolutionActionResponse(parliamentPromptBridge(undefined), ['Trees' as CardName]), 'no prompt, no response').to.eq(undefined);
  });

  it('the state ladder is the party action\'s: none → no access → used → blocked (the server\'s reason) → not now → available', () => {
    expect(resolutionActionStateOf(undefined, true).kind).to.eq('none');
    expect(resolutionActionStateOf(action({hasAccess: false, available: false}), true).kind).to.eq('no-access');
    expect(resolutionActionStateOf(action({usesLeft: 0, available: false}), true)).to.deep.include({kind: 'used', usesLeft: 0, usesPerGeneration: 1});
    expect(resolutionActionStateOf(action({available: false, reason: 'No cards in hand to discard'}), true)).to.deep.include({kind: 'blocked', reason: 'No cards in hand to discard'});
    expect(resolutionActionStateOf(action(), false).kind).to.eq('not-now');
    expect(resolutionActionStateOf(action(), true).kind).to.eq('available');
  });

  it('a law whose action is a CONFIRM (Trade Industries) answers its branch with a bare option; a card pick never answers as one, and vice versa', () => {
    const PAID = 'RDX_UNITY_TRADE_INDUSTRIES';
    const paidMenu = {
      type: 'or', title: 'Take action', buttonLabel: '', options: [
        {type: 'option', title: 'pass', buttonLabel: ''},
        {type: 'option', title: 'Pay 8 M€ for an extra trade fleet (Trade Industries)', buttonLabel: 'Buy fleet',
          resolutionActionPrompt: {resolution: PAID, party: PartyName.UNITY, stage: 'choose', usesLeft: 1, usesPerGeneration: 1}},
      ],
    } as unknown as PlayerInputModel;
    const bridge = parliamentPromptBridge(paidMenu);
    expect(bridge.resolutionAction).to.deep.include({menuIndex: 1, resolution: PAID});
    expect(resolutionActionConfirmResponse(bridge)).to.deep.eq({type: 'or', index: 1, response: {type: 'option'}});
    expect(resolutionActionResponse(bridge, ['Trees' as CardName]), 'a confirm is not a pick').to.eq(undefined);
    expect(resolutionActionConfirmResponse(parliamentPromptBridge(menu)), 'a pick is not a confirm').to.eq(undefined);
    expect(resolutionActionConfirmResponse(parliamentPromptBridge(undefined))).to.eq(undefined);
  });

  it('THE BILL of a paid law is found by its marker at stage `pay` on a top-level payment — never by its title, never a vote\'s bill, never a pick', () => {
    const PAID = 'RDX_UNITY_TRADE_INDUSTRIES';
    const payment = (over: Record<string, unknown>) => ({
      type: 'payment', title: 'Select how to pay 8 M€ for the trade fleet', buttonLabel: 'Pay', amount: 8, paymentOptions: {titanium: true}, ...over,
    } as unknown as PlayerInputModel);
    const ours = payment({resolutionActionPrompt: {resolution: PAID, party: PartyName.UNITY, stage: 'pay', usesLeft: 1, usesPerGeneration: 1}});
    expect(resolutionBillOf(ours)).to.deep.include({resolution: PAID});
    expect(resolutionBillOf(ours)?.model.amount).to.eq(8);
    expect(resolutionBillOf(payment({votePayment: {party: PartyName.UNITY, cost: 5}})), 'the vote\'s bill is not a law\'s').to.eq(undefined);
    expect(resolutionBillOf(payment({})), 'a plain payment with the same title').to.eq(undefined);
    expect(resolutionBillOf(payment({resolutionActionPrompt: {resolution: PAID, party: PartyName.UNITY, stage: 'choose', usesLeft: 1, usesPerGeneration: 1}})),
      'the marker at the wrong stage').to.eq(undefined);
    expect(resolutionBillOf(menu), 'the menu is not a bill').to.eq(undefined);
    expect(resolutionBillOf(undefined)).to.eq(undefined);
    // …and a standing bill registers NOTHING on the bridge: the menu is gone with it.
    expect(parliamentPromptBridge(ours).resolutionAction).to.eq(undefined);
  });

  it('«Зал» v7: the law\'s own verb rides the RULER\'s A when the ruling party has no action of its own (Y is gone) — lit only when it can be taken now, absent when no enacted law has one, never on the table, the column, the engine or the track', () => {
    const view = emptyParliamentView();
    const base = {view, canVoteNow: true, partyActionStates: []};
    parliamentFlow.stage = 'browse';
    parliamentFlow.zone = 'ruler';
    const law = (cmds: Array<{label: string}>) => cmds.find((c) => c.label === 'Resolution action');
    const lit = law(parliamentCommandsOf({...base, resolutionAction: resolutionActionStateOf(action(), true)}));
    expect(lit, 'the ruler: the law\'s action on A').to.deep.include({control: 'confirm', label: 'Resolution action', enabled: true, highlight: true});
    const dim = law(parliamentCommandsOf({...base, resolutionAction: resolutionActionStateOf(action({usesLeft: 0, available: false}), true)}));
    expect(dim, 'the ruler: a spent law stays advertised, dimmed').to.deep.include({control: 'confirm', label: 'Resolution action', enabled: false});
    expect(law(parliamentCommandsOf({...base, resolutionAction: resolutionActionStateOf(undefined, true)})), 'no enacted law with an action').to.eq(undefined);
    expect(law(parliamentCommandsOf(base)), 'no state at all').to.eq(undefined);
    for (const zone of ['parties', 'voting', 'engine', 'agenda'] as const) {
      parliamentFlow.zone = zone;
      const cmds = parliamentCommandsOf({...base, resolutionAction: resolutionActionStateOf(action(), true)});
      expect(law(cmds), `${zone}: the law's verb belongs to the ruler alone`).to.eq(undefined);
      expect(cmds.some((c) => c.control === 'inspect'), `${zone}: no Y on the browse bar`).to.eq(false);
    }
    parliamentFlow.zone = 'ruler';
    expect(parliamentCommandsOf({...base, resolutionAction: resolutionActionStateOf(action(), true)}).some((c) => c.control === 'inspect'), 'the ruler: no Y either').to.eq(false);
  });

  /*
   * THE SITTING's QUESTION LEFT BEHIND ON THE OVERVIEW (FREEZE ZERO, stage 6 — the autopilot, in the bottle and in a
   * real browser: `console-leak-detector/stranded-prompt/parliamentphase`). The player stands on the overview — opened
   * by themselves, to read — when the sitting begins. The overview serves the sitting's question IN PLACE, so the gate
   * acknowledges the beat and its plate is never shown; B then said «На поле» and LEFT: a board with no plate and no
   * way back, the stranded guard three seconds later, the arbiter after it. The law (the sheets' own): leaving a
   * screen that serves the live question SETS THE QUESTION ASIDE — the bar says so, the board offers the way back.
   */
  it('B on the overview under a question this screen serves is «Свернуть» — on every zone; with nothing asked it is the plain leave', () => {
    for (const zone of ['ruler', 'parties', 'voting', 'engine', 'agenda'] as const) {
      parliamentFlow.stage = 'browse';
      parliamentFlow.zone = zone;
      const backOf = (questionOwed: boolean | undefined) =>
        parliamentCommandsOf({view: emptyParliamentView(), canVoteNow: false, partyActionStates: [], questionOwed}).find((c) => c.control === 'back')?.label;
      expect(backOf(true), `${zone}: a question of this screen stands`).to.eq('Minimize');
      expect(backOf(false), `${zone}: nothing asked of this screen`).to.eq('To the board');
      expect(backOf(undefined), `${zone}: by default`).to.eq('To the board');
    }
  });
});

describe('the Parliament leaves for the board — the wiring of «set aside»', () => {
  const read = (...parts: Array<string>): string => {
    const fs = (globalThis as unknown as {process: {getBuiltinModule(id: string): unknown}}).process.getBuiltinModule('node:fs') as {readFileSync(p: string, enc: string): string};
    const path = (globalThis as unknown as {process: {getBuiltinModule(id: string): unknown, cwd(): string}}).process.getBuiltinModule('node:path') as {join(...p: Array<string>): string};
    return fs.readFileSync(path.join((globalThis as unknown as {process: {cwd(): string}}).process.cwd(), 'src', 'client', ...parts), 'utf8').replace(/\r\n/g, '\n');
  };

  it('the section\'s close goes through the shell\'s deferral BEFORE the leave, and the section says when a question of its own stands', () => {
    const controller = read('console', 'shell', 'parliamentController.ts');
    expect(controller).to.match(/function onParliamentClose\(\): void \{\s+shell\.deferShellTask\('board'\);\s+giveFlowBeatLoanBack\(shell\.mandatoryBeat, 'parliament'\);[^\n]*\n\s+leaveWorkspace\(\);\s+\}/);
    const shellSfc = read('components', 'console', 'ConsoleShell.vue');
    expect(shellSfc, 'the Parliament\'s close is the controller\'s — never a bare leave').to.contain('@close="onParliamentClose()" />');
    const section = read('components', 'console', 'ConsoleParliamentSection.vue');
    expect(section, 'by the stack\'s own registry — never a list of kinds kept by hand')
      .to.match(/const questionOwedHere = computed\(\(\): boolean => \{\s+const wf = props\.playerView\.waitingFor;\s+const task = taskFor\(props\.playerView\);\s+return wf !== undefined && wf\.optional !== true && task !== undefined && frameServing\(task\.kind\)\?\.kind === 'parliament';/);
    expect(section).to.contain('questionOwed: questionOwedHere.value,');
  });
});

describe('consoleParliamentModel — the DELEGATE GRANT bridge (Turmoil Redux — the Venus tile)', () => {
  const me = 'blue' as Color;
  const grant = {
    type: 'party', title: 'Add 2 delegates to a resolution', buttonLabel: 'Add', parties: [PartyName.REDS, PartyName.GREENS],
    votePrompt: {source: 'grant', cost: 0, count: 2, printed: 2},
  } as unknown as PlayerInputModel;

  it('a stand-alone party prompt marked `grant` is the bridge\'s GRANT — never the vote, never the seat', () => {
    const bridge = parliamentPromptBridge(grant);
    expect(bridge.grant).to.deep.eq({model: grant, count: 2, printed: 2});
    expect(bridge.vote).to.eq(undefined);
    expect(bridge.seat).to.eq(undefined);
  });

  it('a grant the reserve could not cover keeps both numbers (the shortfall is named, never silent)', () => {
    const short = {...grant, votePrompt: {source: 'grant', cost: 0, count: 1, printed: 2}} as unknown as PlayerInputModel;
    expect(parliamentPromptBridge(short).grant).to.deep.include({count: 1, printed: 2});
    // A marker without a count is one delegate.
    const bare = {...grant, votePrompt: {source: 'grant', cost: 0}} as unknown as PlayerInputModel;
    expect(parliamentPromptBridge(bare).grant).to.deep.include({count: 1, printed: 1});
  });

  it('its answer is the PLAIN party response, and only for a party the prompt offers', () => {
    const bridge = parliamentPromptBridge(grant);
    expect(grantResponse(bridge, PartyName.REDS)).to.deep.eq({type: 'party', partyName: PartyName.REDS});
    expect(grantResponse(bridge, PartyName.UNITY)).to.eq(undefined);
    expect(grantResponse(parliamentPromptBridge(undefined), PartyName.REDS)).to.eq(undefined);
  });

  it('the forecast counts the grant\'s cubes, and the bar speaks in the plural with «Свернуть» for B', () => {
    const slot: ParliamentSlotVm = {
      instance: 'RDX_REDS_1#0', resolutionId: 'RDX_REDS_1', resolution: undefined, party: PartyName.REDS,
      votes: [], totalVotes: 0, leader: undefined, leaderVotes: 0, isWinning: false, tiePriority: 2, viewerVotes: 0, viewerEffectDelegates: 2,
      projection: {instance: 'RDX_REDS_1#0', votesAfter: 2, leaderAfter: me, viewerLeads: true, becomesWinning: true, unlocksEffect: true, unlocksRequirement: true},
    };
    const f = voteForecastOf(slot, me, {available: true, reason: '', source: 'reserve', cost: 0, projections: []}, 2);
    expect(f?.viewerVotesAfter).to.eq(2);
    expect(f?.votesAfter).to.eq(2);
    resetParliamentFlow();
    parliamentFlow.stage = 'vote';
    const cmds = parliamentCommandsOf({view: emptyParliamentView(), canVoteNow: true, partyActionStates: [], grant: {count: 2}});
    expect(cmds.find((c) => c.control === 'confirm')?.label).to.eq('Send the delegates');
    expect(cmds.find((c) => c.control === 'back')?.label).to.eq('Minimize');
    const one = parliamentCommandsOf({view: emptyParliamentView(), canVoteNow: true, partyActionStates: [], grant: {count: 1}});
    expect(one.find((c) => c.control === 'confirm')?.label).to.eq('Send the delegate');
    const vote = parliamentCommandsOf({view: emptyParliamentView(), canVoteNow: true, partyActionStates: []});
    expect(vote.find((c) => c.control === 'back')?.label).to.eq('Back');
    resetParliamentFlow();
  });
});
