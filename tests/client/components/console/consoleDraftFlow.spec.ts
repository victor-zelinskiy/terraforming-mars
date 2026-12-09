import {expect} from 'chai';
import {Phase} from '@/common/Phase';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {CardName} from '@/common/cards/CardName';
import {
  DRAFT_DEFAULT_SERVES, DRAFT_PAYMENT_SERVES, draftPaymentPending,
  betweenGenResearchLive, betweenGenDraftLive, draftVariantOn, draftStageOf, draftPickInput, draftBuyInput, draftPacketKey,
  draftJourneyPhases, draftCrumb, draftCompactContext, draftFlowPresentation,
  requirementHeadsUp, observeDraftWorkspace, draftWorkspaceState, resetDraftWorkspace,
  draftPicksKey, rememberDraftPicks, recallDraftPicks,
  beginDraftCompletion, markDraftCompletionFlightsDone, finishDraftCompletion,
  draftCompletionHolding, draftNeighbor, draftMandatoryFlowBeat, draftClaimsPrompt,
} from '@/client/console/draft/consoleDraftFlow';
import type {ConsoleTask} from '@/client/console/consoleTaskRouter';
import {draftCommands} from '@/client/console/draft/consoleDraftUi';
import {commandKeeps, defaultDropPriority, planCommandRun} from '@/client/console/consoleCommandModel';
import {phaseWorkspaceConcluding} from '@/client/console/draft/phaseWorkspaceConcluding';
import {pushWorkspaceFrame, resetWorkspaceStack} from '@/client/console/consoleWorkspaceStack';

/** A minimal PlayerViewModel for the pure flow derivations. */
function view(overrides: {
  phase?: Phase,
  generation?: number,
  draftVariant?: boolean,
  needsToResearch?: boolean,
  drafted?: Array<CardName>,
  waitingFor?: unknown,
} = {}): PlayerViewModel {
  return {
    id: 'p-test',
    game: {
      phase: overrides.phase ?? Phase.DRAFTING,
      generation: overrides.generation ?? 2,
      gameOptions: {draftVariant: overrides.draftVariant ?? true},
    },
    thisPlayer: {
      color: 'red',
      needsToResearch: overrides.needsToResearch ?? true,
      cardCost: 3,
    },
    players: [
      {color: 'red', name: 'Я'},
      {color: 'blue', name: 'Сосед'},
    ],
    draftedCards: (overrides.drafted ?? []).map((name) => ({name})),
    waitingFor: overrides.waitingFor,
  } as unknown as PlayerViewModel;
}

const MARKER = {
  draftType: 'standard' as const,
  direction: 'after' as const,
  givingTo: 'blue',
  takingFrom: 'blue',
  total: 4,
};

function pickPrompt(cards: Array<CardName>, opts: {optional?: boolean, total?: number} = {}) {
  return {
    type: 'card',
    cards: cards.map((name) => ({name})),
    min: 1, max: 1,
    optional: opts.optional,
    draftPrompt: {...MARKER, total: opts.total ?? MARKER.total},
  };
}

function buyPrompt(cards: Array<CardName>) {
  return {
    type: 'card',
    cards: cards.map((name) => ({name})),
    min: 0, max: cards.length,
    buyMode: true,
  };
}

describe('consoleDraftFlow', () => {
  afterEach(() => {
    resetDraftWorkspace();
  });

  it('classifies the stages structurally', () => {
    expect(draftStageOf(view({waitingFor: pickPrompt([CardName.FISH])}))).eq('pick');
    expect(draftStageOf(view({waitingFor: pickPrompt([CardName.FISH], {optional: true})}))).eq('wait');
    expect(draftStageOf(view({waitingFor: undefined}))).eq('wait');
    expect(draftStageOf(view({phase: Phase.RESEARCH, waitingFor: buyPrompt([CardName.FISH])}))).eq('buy');
    expect(draftStageOf(view({phase: Phase.RESEARCH, waitingFor: undefined}))).eq('idle');
  });

  it('pick/buy inputs are marker-scoped, never title-scoped', () => {
    expect(draftPickInput(view({waitingFor: pickPrompt([CardName.FISH])}))).is.not.undefined;
    expect(draftPickInput(view({waitingFor: pickPrompt([CardName.FISH], {optional: true})}))).is.undefined;
    expect(draftPickInput(view({waitingFor: {type: 'card', cards: [{name: CardName.FISH}]}}))).is.undefined;
    expect(draftBuyInput(view({phase: Phase.RESEARCH, waitingFor: buyPrompt([CardName.FISH])}))).is.not.undefined;
    expect(draftBuyInput(view({phase: Phase.DRAFTING, waitingFor: buyPrompt([CardName.FISH])}))).is.undefined;
  });

  it('the flow is alive for the between-generations RESEARCH — the draft picks and buy, or the buy alone without a draft (TR61)', () => {
    expect(betweenGenResearchLive(view({}))).is.true;
    // WITHOUT the draft variant the DRAFTING phase never comes, but the buy of generation 2+ is the same flow.
    expect(betweenGenResearchLive(view({draftVariant: false, phase: Phase.RESEARCH, needsToResearch: true}))).is.true;
    expect(betweenGenResearchLive(view({draftVariant: false, phase: Phase.RESEARCH, needsToResearch: false}))).is.false;
    expect(betweenGenResearchLive(view({draftVariant: false, phase: Phase.ACTION}))).is.false;
    expect(draftVariantOn(view({}))).is.true;
    expect(draftVariantOn(view({draftVariant: false}))).is.false;
    expect(betweenGenDraftLive, 'the older name is the same predicate').eq(betweenGenResearchLive);
    // Generation 1 RESEARCH is the INITIAL CARDS selection — never this flow.
    expect(betweenGenDraftLive(view({phase: Phase.RESEARCH, generation: 1}))).is.false;
    expect(betweenGenDraftLive(view({phase: Phase.RESEARCH, needsToResearch: true}))).is.true;
    expect(betweenGenDraftLive(view({phase: Phase.RESEARCH, needsToResearch: false}))).is.false;
    expect(betweenGenDraftLive(view({phase: Phase.ACTION}))).is.false;
    expect(betweenGenDraftLive(view({phase: Phase.INITIALDRAFTING, generation: 1}))).is.false;
  });

  it('the pending mandatory action mirrors the live flow, ONE key per generation', () => {
    // Registration = derivation: idempotent by construction (same view → same
    // key), gone the moment the flow stops being live (invalidation), and
    // restored by any reconnect that re-derives the same live state.
    const beat = draftMandatoryFlowBeat(view({}));
    expect(beat).deep.eq({key: 'draft:gen2', taskKind: 'cardSelect', flow: 'draft'});
    // The key is the WHOLE flow's identity — stable from the pick rounds
    // through the research buy (the generation does not change between them),
    // so the flow is announced and opened exactly once.
    expect(draftMandatoryFlowBeat(view({phase: Phase.RESEARCH, needsToResearch: true}))).deep.eq(beat);
    // The NEXT generation's draft is a NEW pending action.
    expect(draftMandatoryFlowBeat(view({generation: 3}))?.key).eq('draft:gen3');
    // Not live → no pending action (never a stale plate).
    expect(draftMandatoryFlowBeat(view({phase: Phase.RESEARCH, needsToResearch: false}))).is.undefined;
    // WITHOUT a draft the research buy of generation 2+ is the same pending action (TR61); the action phase is not.
    expect(draftMandatoryFlowBeat(view({draftVariant: false, phase: Phase.RESEARCH, needsToResearch: true}))).deep.eq(beat);
    expect(draftMandatoryFlowBeat(view({draftVariant: false, phase: Phase.ACTION}))).is.undefined;
    expect(draftMandatoryFlowBeat(view({phase: Phase.RESEARCH, generation: 1}))).is.undefined;
  });

  /**
   * The POST-BUY PAYMENT (Helion heat / Luna titanium) is a STAGE of the
   * flow. Structural: in phase RESEARCH the only `payment` a drafting player
   * can face is the research buy's — and the server withholds the bought
   * cards behind it, so the flow is not over (`needsToResearch` stays true).
   * Deliberately FREE of the client's completion latch: a reload mid-payment
   * must still land in the pay stage.
   */
  it('the post-buy payment is a stage of the flow, reload included', () => {
    const payment = {type: 'payment'};
    expect(draftPaymentPending(view({phase: Phase.RESEARCH, waitingFor: payment}))).is.true;
    // The flow itself is still alive through the payment window.
    expect(betweenGenDraftLive(view({phase: Phase.RESEARCH, waitingFor: payment}))).is.true;
    // Never outside RESEARCH, never for another prompt shape.
    expect(draftPaymentPending(view({phase: Phase.DRAFTING, waitingFor: payment}))).is.false;
    expect(draftPaymentPending(view({phase: Phase.ACTION, waitingFor: payment}))).is.false;
    expect(draftPaymentPending(view({phase: Phase.RESEARCH, waitingFor: buyPrompt([CardName.FISH])}))).is.false;
    expect(draftPaymentPending(view({phase: Phase.RESEARCH, waitingFor: undefined}))).is.false;
  });

  it('the pay stage never reads «готово» — the tail only moves forward', () => {
    // While the payment stands, the client's own completion beats may already
    // be 'done' (the refuted intake resolves fast) — but the purchase is NOT
    // paid for: the crumb says «Оплата», the rail keeps the purchase current,
    // and the presentation stays expanded. ПОКУПКА → ОПЛАТА → ГОТОВО.
    expect(draftCrumb({stage: 'idle', inspecting: false, completion: 'done', paying: true}))
      .deep.eq({subject: 'Purchase', stage: 'Payment', committed: true});
    expect(draftCrumb({stage: 'idle', inspecting: false, completion: 'done'}))
      .deep.eq({subject: 'Purchase', stage: 'Ready', committed: true});
    const paying = draftJourneyPhases({total: 4, picked: 4, stage: 'idle', completion: 'done', paying: true});
    expect(paying[1].state).eq('current');
    expect(paying[1].items[0].state).eq('current');
    const paid = draftJourneyPhases({total: 4, picked: 4, stage: 'idle', completion: 'done'});
    expect(paid[1].state).eq('completed');
    expect(draftFlowPresentation({completion: 'done', inspecting: false, paying: true})).eq('expanded');
    expect(draftFlowPresentation({completion: 'done', inspecting: false})).eq('complete');
  });

  it('the runtime serves grant is the defaults plus `payment`, nothing dropped', () => {
    // The leak detector / foreground watchdog derive the draft's serving
    // surface from the frame's serves — the grant must EXTEND the defaults
    // (dropping cardSelect would strand the buy prompt it still serves).
    expect(DRAFT_PAYMENT_SERVES).to.include.members([...DRAFT_DEFAULT_SERVES]);
    expect(DRAFT_PAYMENT_SERVES).to.include('payment');
    expect(DRAFT_DEFAULT_SERVES).to.not.include('payment');
  });

  it('packet identity folds the card names (rounds reuse one prompt identity)', () => {
    const a = draftPacketKey(view({waitingFor: pickPrompt([CardName.FISH, CardName.CAPITAL])}));
    const b = draftPacketKey(view({waitingFor: pickPrompt([CardName.CAPITAL, CardName.FISH])}));
    const c = draftPacketKey(view({waitingFor: pickPrompt([CardName.FISH, CardName.DECOMPOSERS])}));
    expect(a).eq(b);
    expect(a).not.eq(c);
    expect(draftPacketKey(view({waitingFor: undefined}))).eq('');
  });

  it('the journey rail mirrors the REAL pick state', () => {
    const phases = draftJourneyPhases({total: 4, picked: 1, stage: 'pick', completion: 'none'});
    expect(phases).has.length(2);
    expect(phases[0].state).eq('current');
    expect(phases[0].items.map((i) => i.state)).deep.eq(['completed', 'current', 'locked', 'locked']);
    expect(phases[1].state).eq('locked');
    expect(phases[1].items[0].id).eq('ready');

    const waiting = draftJourneyPhases({total: 4, picked: 2, stage: 'wait', completion: 'none'});
    expect(waiting[0].state).eq('waiting');
    expect(waiting[0].items.filter((i) => i.state === 'current')).is.empty;

    const buy = draftJourneyPhases({total: 4, picked: 4, stage: 'buy', completion: 'none'});
    expect(buy[0].state).eq('completed');
    expect(buy[0].items.every((i) => i.state === 'completed')).is.true;
    expect(buy[1].state).eq('current');

    const done = draftJourneyPhases({total: 4, picked: 4, stage: 'idle', completion: 'done'});
    expect(done[1].state).eq('completed');
    expect(done[1].items[0].state).eq('completed');
  });

  it('without a draft the rail is ONE chapter — the purchase, ordinal 01, no picks to walk (TR61)', () => {
    const buy = draftJourneyPhases({total: 0, picked: 0, stage: 'buy', completion: 'none', draft: false});
    expect(buy).has.length(1);
    expect(buy[0]).to.deep.include({id: 'purchase', ordinal: '01', state: 'current'});
    const done = draftJourneyPhases({total: 0, picked: 0, stage: 'idle', completion: 'done', draft: false});
    expect(done[0].state).eq('completed');
    // The drafting table keeps its two chapters, the purchase second.
    expect(draftJourneyPhases({total: 4, picked: 4, stage: 'buy', completion: 'none', draft: true})[1].ordinal).eq('02');
  });

  it('the substep count follows the marker, never a hardcoded 4', () => {
    const five = draftJourneyPhases({total: 5, picked: 0, stage: 'pick', completion: 'none'});
    expect(five[0].items).has.length(5);
  });

  it('the crumb keeps stable context before the mutable stage', () => {
    expect(draftCrumb({stage: 'pick', inspecting: false, completion: 'none'}))
      .deep.eq({subject: 'Card selection', stage: '', committed: false});
    expect(draftCrumb({stage: 'wait', inspecting: false, completion: 'none'}))
      .deep.eq({subject: 'Card selection', stage: 'Handover', committed: true});
    expect(draftCrumb({stage: 'buy', inspecting: false, completion: 'none'}))
      .deep.eq({subject: 'Purchase', stage: '', committed: false});
    expect(draftCrumb({stage: 'buy', inspecting: true, completion: 'none'}))
      .deep.eq({subject: 'Drafted', stage: 'Inspection', committed: false});
    expect(draftCrumb({stage: 'idle', inspecting: false, completion: 'done'}).committed).is.true;
  });

  it('presentation: compact while inspecting, complete at the terminal', () => {
    expect(draftFlowPresentation({completion: 'none', inspecting: false})).eq('expanded');
    expect(draftFlowPresentation({completion: 'none', inspecting: true})).eq('compact');
    expect(draftFlowPresentation({completion: 'done', inspecting: false})).eq('complete');
    expect(draftCompactContext({total: 4, picked: 1, stage: 'pick', completion: 'none'}).ordinal).eq('01');
    expect(draftCompactContext({total: 4, picked: 4, stage: 'buy', completion: 'none'}).ordinal).eq('02');
  });

  it('the heads-up shows PRINTED REQUIREMENTS only — never a situational block', () => {
    expect(requirementHeadsUp(undefined)).is.undefined;
    expect(requirementHeadsUp({name: CardName.FISH} as never)).is.undefined;
    const card = {
      name: CardName.FISH,
      unplayableReasons: [
        {type: 'megacredits', message: 'Need ${0} more M€', params: ['3']},
        {type: 'globalParameter', message: 'Requires ${0}°C', params: ['2'], requirement: true},
      ],
    } as never;
    expect(requirementHeadsUp(card)?.type).eq('globalParameter');

    // A card blocked only by THIS MOMENT (a bespoke rule — Project
    // Inspection's «no card action was used this generation», a missing
    // target, no space for its tile) says NOTHING here: it is being taken
    // for later, and the block describes the moment, not the card.
    const situational = {
      name: CardName.FISH,
      unplayableReasons: [
        {type: 'rule', message: 'No card action was used this generation'},
        {type: 'target', message: 'No target to reduce production'},
        {type: 'placement', message: 'No space available for the tile'},
        {type: 'megacredits', message: 'Need ${0} more M€', params: ['9']},
      ],
    } as never;
    expect(requirementHeadsUp(situational)).is.undefined;

    // …and a REQUIREMENT of the same `type` as a situational reason is still
    // told apart (both paths emit `production` / `party`).
    const production = {
      name: CardName.FISH,
      unplayableReasons: [
        {type: 'production', message: 'Cannot reduce production'},
        {type: 'production', message: 'Requires ${0} production', params: ['1'], requirement: true},
      ],
    } as never;
    expect(requirementHeadsUp(production)?.message).eq('Requires ${0} production');
  });

  it('observeDraftWorkspace latches the marker and resets per generation', () => {
    const v1 = view({waitingFor: pickPrompt([CardName.FISH], {total: 4})});
    observeDraftWorkspace(view({phase: Phase.ACTION}), v1);
    expect(draftWorkspaceState.total).eq(4);
    expect(draftWorkspaceState.meta?.givingTo).eq('blue');
    expect(draftWorkspaceState.sawDraftStart).is.true;

    // A LOWER total never shrinks the latch inside one generation.
    observeDraftWorkspace(v1, view({waitingFor: pickPrompt([CardName.FISH], {total: 3})}));
    expect(draftWorkspaceState.total).eq(4);

    // The next generation starts clean.
    const v3 = view({generation: 3, waitingFor: pickPrompt([CardName.FISH], {total: 5})});
    observeDraftWorkspace(v1, v3);
    expect(draftWorkspaceState.total).eq(5);
    expect(draftWorkspaceState.generation).eq(3);

    // Out of the flow entirely → the latches clear.
    observeDraftWorkspace(v3, view({phase: Phase.ACTION, needsToResearch: false}));
    expect(draftWorkspaceState.total).eq(0);
    expect(draftWorkspaceState.meta).is.undefined;
  });

  describe('THE SEAT’S ADMISSION to the generation (Turmoil Redux soft gates — P89 · EA)', () => {
    function withSitting(v: PlayerViewModel, standing: boolean): PlayerViewModel {
      (v.game as {parliament?: unknown}).parliament = standing ? {phase: {generation: 1}} : {};
      return v;
    }

    it('the sitting stood in DRAFTING → its close is the live entry', () => {
      const during = withSitting(view({waitingFor: undefined}), true);
      observeDraftWorkspace(withSitting(view({phase: Phase.PRODUCTION}), true), during);
      expect(draftWorkspaceState.sawDraftStart, 'the pass answered with the sitting standing — no entry yet').is.false;
      observeDraftWorkspace(during, withSitting(view({waitingFor: pickPrompt([CardName.FISH])}), false));
      expect(draftWorkspaceState.sawDraftStart).is.true;
    });

    it('…and its research twin (no draft): the buy is dealt live', () => {
      const research = (standing: boolean) => withSitting(view({phase: Phase.RESEARCH, draftVariant: false}), standing);
      observeDraftWorkspace(research(true), research(false));
      expect(draftWorkspaceState.sawResearchStart).is.true;
    });

    it('a reload into the draft after the close claims nothing (PL-924)', () => {
      observeDraftWorkspace(undefined, withSitting(view({waitingFor: pickPrompt([CardName.FISH])}), false));
      expect(draftWorkspaceState.sawDraftStart).is.false;
    });
  });

  describe('THE DRAFT CLAIMS ITS PROMPTS while its entry is OWED (the «К драфту» handoff — no legacy browser between)', () => {
    const pick: ConsoleTask = {kind: 'cardSelect', mode: 'draft'} as ConsoleTask;
    const buy: ConsoleTask = {kind: 'cardSelect', mode: 'buy'} as ConsoleTask;
    const wait: ConsoleTask = {kind: 'draftWait'};

    it('the entry waiting for the screen handoff claims the pick, the buy and the wait — the host never rises', () => {
      for (const task of [pick, buy, wait]) {
        expect(draftClaimsPrompt(task, {mounted: false, entryOwed: true}), task.kind).is.true;
        expect(draftClaimsPrompt(task, {mounted: true, entryOwed: false}), task.kind).is.true;
      }
    });

    it('no frame and no owed entry → nothing is claimed (a reload’s plate stands for the prompt)', () => {
      expect(draftClaimsPrompt(pick, {mounted: false, entryOwed: false})).is.false;
    });

    it('a prompt the draft does not present natively stays host-served (the post-buy payment, a target pick)', () => {
      const payment = {kind: 'payment'} as ConsoleTask;
      const target = {kind: 'cardSelect', mode: 'target'} as ConsoleTask;
      expect(draftClaimsPrompt(payment, {mounted: true, entryOwed: true})).is.false;
      expect(draftClaimsPrompt(target, {mounted: false, entryOwed: true})).is.false;
      expect(draftClaimsPrompt(undefined, {mounted: true, entryOwed: true})).is.false;
    });
  });

  it('hydration: a first view already mid-draft never claims a live entry', () => {
    observeDraftWorkspace(undefined, view({waitingFor: pickPrompt([CardName.FISH])}));
    expect(draftWorkspaceState.sawDraftStart).is.false;
  });

  /*
   * THE CLOSING BEAT HOLDS THE SCREEN — ONE answer for the one function and the board's announcement (CI #153 · #154):
   * the research's frame on the stack, its completion beats running, its phase over. Each condition alone is not it.
   */
  it('a phase workspace telling its conclusion: the draft frame, its closing beats, its phase over — nothing less', () => {
    const after = view({phase: Phase.ACTION, needsToResearch: false});
    try {
      expect(phaseWorkspaceConcluding(after), 'no frame, no beat').eq('');
      beginDraftCompletion({bought: 0, spent: 0});
      expect(phaseWorkspaceConcluding(after), 'the beat with no frame on the stack').eq('');
      pushWorkspaceFrame({kind: 'draft', subject: '', stage: '', phase: 'browse', serves: [], anchor: {type: 'phase', phase: 'drafting'}});
      expect(phaseWorkspaceConcluding(after), 'the frame, its flights, the phase over').eq('draft');
      markDraftCompletionFlightsDone();
      expect(phaseWorkspaceConcluding(after), '…and its «ГОТОВО»').eq('draft');
      expect(phaseWorkspaceConcluding(view({phase: Phase.RESEARCH, needsToResearch: true})), 'the research still live is the draft\'s own question').eq('');
      finishDraftCompletion();
      expect(phaseWorkspaceConcluding(after), 'the beat over — the screen is the next question\'s').eq('');
    } finally {
      resetWorkspaceStack();
    }
  });

  it('completion beats extend the frame lifetime', () => {
    expect(draftCompletionHolding()).is.false;
    beginDraftCompletion();
    expect(draftCompletionHolding()).is.true;
    markDraftCompletionFlightsDone();
    expect(draftWorkspaceState.completion).eq('done');
    finishDraftCompletion();
    expect(draftCompletionHolding()).is.false;
  });

  it('the marked picks SURVIVE a collapse → restore, keyed by the set', () => {
    const gen = 4;
    const buyKey = draftPicksKey('buy', gen, [CardName.FISH, CardName.CAPITAL]);
    rememberDraftPicks(buyKey, [CardName.FISH]);
    // The surface unmounts while parked; a fresh one asks the same question.
    expect(recallDraftPicks(buyKey)).deep.eq([CardName.FISH]);
    // Card ORDER is not identity — the same set is the same question.
    expect(recallDraftPicks(draftPicksKey('buy', gen, [CardName.CAPITAL, CardName.FISH])))
      .deep.eq([CardName.FISH]);
    // A different set / stage / generation inherits NOTHING.
    expect(recallDraftPicks(draftPicksKey('buy', gen, [CardName.FISH]))).is.empty;
    expect(recallDraftPicks(draftPicksKey('pick', gen, [CardName.FISH, CardName.CAPITAL]))).is.empty;
    expect(recallDraftPicks(draftPicksKey('buy', gen + 1, [CardName.FISH, CardName.CAPITAL]))).is.empty;
    // …and the flow ending clears it outright.
    resetDraftWorkspace();
    expect(recallDraftPicks(buyKey)).is.empty;
  });

  it('resolves circle neighbors by color', () => {
    const v = view({});
    expect(draftNeighbor(v, 'blue' as never)?.name).eq('Сосед');
    expect(draftNeighbor(v, undefined)).is.undefined;
  });
});

describe('consoleDraftUi — the command contract', () => {
  const BASE = {
    beatActive: false,
    beatSkips: false,
    singlePick: true,
    focusedPicked: false,
    canPickFocused: true,
    setValid: false,
    hasCards: true,
    hasCollected: true,
    buyingNothing: false,
    buyCount: 0,
  };

  it('a beat a press SKIPS swallows everything into Skip', () => {
    const cmds = draftCommands({...BASE, zone: 'pick', beatActive: true, beatSkips: true});
    expect(cmds).deep.eq([{control: 'confirm', label: 'Skip'}]);
  });

  /*
   * #360 — the scheduled Autopilot 48382632700 (games 235002 and 235014): «Skip» offered enabled over the draft, pressed
   * and taken three to five times, and nothing moved — the pick's hero had LANDED and its answer was not in yet
   * (`processing`), so the press reached `skipDraftPickBeat` with nothing in the air to skip. The same for the packet
   * passing on (the workspace absorbs a press there and does nothing).
   */
  it('a beat a press CANNOT skip offers no Skip — A stands disabled, the beat\'s status', () => {
    const cmds = draftCommands({...BASE, zone: 'pick', beatActive: true, beatSkips: false});
    expect(cmds).deep.eq([{control: 'confirm', label: 'Performing…', enabled: false}]);
  });

  it('the single pick: A takes, X inspects, LT opens the drafted cards', () => {
    const cmds = draftCommands({...BASE, zone: 'pick'});
    expect(cmds.map((c) => `${c.control}:${c.label}`)).deep.eq([
      'confirm:Take', 'secondary:Inspect', 'triggerL:Drafted', 'back:Minimize',
    ]);
  });

  it('a keep-2 round adds the RT commit', () => {
    const cmds = draftCommands({...BASE, zone: 'pick', singlePick: false, setValid: true});
    expect(cmds.some((c) => c.control === 'triggerR' && c.label === 'Confirm' && c.enabled === true)).is.true;
  });

  it('the wait offers only the drafted cards and the minimize', () => {
    const cmds = draftCommands({...BASE, zone: 'wait'});
    expect(cmds.map((c) => c.control)).deep.eq(['triggerL', 'back']);
  });

  it('the buy: toggle, inspect, RT counts what it buys — «Купить 0» at zero picks, nothing glowing (T10 · CE)', () => {
    const zero = draftCommands({...BASE, zone: 'buy', singlePick: false, setValid: true, buyingNothing: true, buyCount: 0});
    const rt0 = zero.find((c) => c.control === 'triggerR');
    expect([rt0?.label, rt0?.labelParams, rt0?.highlight]).deep.eq(['Buy ${0}', ['0'], false]);
    const some = draftCommands({...BASE, zone: 'buy', singlePick: false, setValid: true, focusedPicked: true, buyCount: 2});
    expect(some.find((c) => c.control === 'confirm')?.label).eq('Deselect');
    const rt2 = some.find((c) => c.control === 'triggerR');
    expect([rt2?.label, rt2?.labelParams, rt2?.highlight]).deep.eq(['Buy ${0}', ['2'], true]);
  });

  it('the RT of the buy and of the pick NEVER LEAVES A NARROW BAR — kept like A and B (the bottle on CI, game 538, the handheld bar)', () => {
    const buy = draftCommands({...BASE, zone: 'buy', singlePick: false, setValid: true, focusedPicked: true, buyCount: 2});
    const pick = draftCommands({...BASE, zone: 'pick', singlePick: false, setValid: true});
    for (const cmds of [buy, pick]) {
      const rt = cmds.find((c) => c.control === 'triggerR');
      expect(commandKeeps({control: rt!.control, priority: rt!.priority}), 'the commit is kept by the fit').eq(true);
      // Room for two and a half commands: the hints go, the commit stays beside A and B.
      const entries = cmds.map((c) => ({width: 8, keep: commandKeeps({control: c.control, priority: c.priority}),
        dropPriority: c.priority ?? defaultDropPriority(c.control)}));
      expect(planCommandRun(entries, 10, 10).kept.map((i) => cmds[i].control)).to.include('triggerR');
    }
  });

  it('the inspect sub-stage is read-only: X and Back, nothing else', () => {
    const cmds = draftCommands({...BASE, zone: 'inspect'});
    expect(cmds.map((c) => c.control)).deep.eq(['secondary', 'back']);
    expect(cmds.find((c) => c.control === 'back')?.label).eq('Back');
  });

  it('the terminal beat asks nothing', () => {
    expect(draftCommands({...BASE, zone: 'done'})).is.empty;
  });
});
