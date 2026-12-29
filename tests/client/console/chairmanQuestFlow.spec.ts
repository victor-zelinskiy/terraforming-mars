import {expect} from 'chai';
import {computed} from 'vue';
import {mount} from '@vue/test-utils';
import {globalConfig} from '../components/getLocalVue';
import {Color} from '@/common/Color';
import {PartyName} from '@/common/turmoil/PartyName';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {ParliamentModel} from '@/common/models/ParliamentModel';
import ConsoleParliamentAgenda from '@/client/components/console/parliament/ConsoleParliamentAgenda.vue';
import {agendaViewOf, buildParliamentView} from '@/client/console/parliament/consoleParliamentModel';
import {
  armChairmanQuestFlow, chairmanQuestFlow, chairmanQuestGateOf, chairmanQuestStageKey, detectChairmanChange,
  detectChairmanQuestAdvance, releaseChairmanQuestHolds, resetChairmanQuestFlow, seedChairmanQuestHolds,
} from '@/client/console/parliament/consoleChairmanQuest';
import {parliamentBandLine} from '@/client/console/parliament/parliamentBand';
import {parliamentHolds, resetParliamentHolds} from '@/client/console/parliament/parliamentDisplayHolds';
import {
  parliamentParksReveal, parliamentRewardState, RATING_RAIL_KEY, resetParliamentRewards,
} from '@/client/console/parliament/parliamentRewardBeat';
import {clearPanelRewardHold, heldStock, takeDeclaredAnswers} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {parliamentCrumbStage, parliamentCrumbSubject, parliamentFlow, resetParliamentFlow} from '@/client/console/parliament/consoleParliamentFlow';
import {parliamentCommandsOf} from '@/client/console/parliament/parliamentCommands';
import {
  chairmanQuestRunLive, chairmanQuestStalled, killChairmanQuestBeats, noteChairmanQuestHandedBack, settleChairmanQuestBeats, startChairmanQuestBeats,
} from '@/client/console/parliament/chairmanQuestDirector';
import {collectWaitNodes} from '@/client/console/waitGraph/waitGraph';

/*
 * «ПРЕДСЕДАТЕЛЬСТВО» — the flow's PURE half (probes 6 and 7 of
 * docs/claude/prompts/parliament-chairman-quest.md §6, plus the crumb and the
 * band's reading). The marker may not stand on its new step for a single frame
 * before the beat that moves it, and the step's bonus may not tick before the
 * marker lands on it.
 */
const BLUE = 'blue' as Color;
const RED = 'red' as Color;
const A = 'RDX_GREENS_AQUIFER_CONTEST#0';

function model(over: Partial<ParliamentModel> = {}): ParliamentModel {
  return {
    slots: [{instance: A, resolution: 'RDX_GREENS_AQUIFER_CONTEST', party: PartyName.GREENS, votes: [], totalVotes: 0, isWinning: true, tiePriority: 1, viewerVotes: 0}],
    rulingParty: PartyName.GREENS, popularSupport: {}, deckSize: 10, discardSize: 0, neutralSupply: 14, botMode: 'none',
    players: [BLUE, RED].map((color) => ({
      color, participates: true, lobby: true, reserve: color === BLUE ? 5 : 6, onResolutions: 0,
      chairman: false, agenda: color === BLUE ? 1 : 0, influence: 1, access: [], partyActionUses: {}, resolutionActionUses: 0,
    })),
    ...over,
  } as unknown as ParliamentModel;
}

function view(parliament: ParliamentModel, generation = 3): PlayerViewModel {
  return {
    thisPlayer: {color: BLUE},
    players: [{color: BLUE, name: 'Blue'}, {color: RED, name: 'Red'}],
    game: {generation, parliament},
  } as unknown as PlayerViewModel;
}

/** The two views around the gate's answer: the office moves RED → BLUE and the marker 1 → 2 (a TR step). */
function answerPair(bonus?: 'tr' | 'card', answer?: {stock: Record<string, number>}) {
  const before = view(model({chairman: RED, lastAdvance: {seq: 4, player: RED, from: 0, to: 1, reason: 'quest', generation: 2}} as never));
  const after = view(model({
    chairman: BLUE,
    lastAdvance: {
      seq: 5, player: BLUE, from: 1, to: 2, bonus, reason: 'quest', generation: 3,
      ...(answer === undefined ? {} : {steps: [{to: 2, bonus, answer}]}),
    },
  } as never));
  return {before, after};
}

describe('«ПРЕДСЕДАТЕЛЬСТВО» — the chairman-quest flow', () => {
  beforeEach(() => {
    resetChairmanQuestFlow();
    resetParliamentHolds();
    resetParliamentRewards();
    resetParliamentFlow();
    clearPanelRewardHold();
    takeDeclaredAnswers();
  });
  after(() => {
    resetChairmanQuestFlow();
    resetParliamentHolds();
    resetParliamentRewards();
    resetParliamentFlow();
  });

  it('the gate is found by the SERVER\'s marker, never by a title', () => {
    expect(chairmanQuestGateOf(undefined)).is.undefined;
    expect(chairmanQuestGateOf({type: 'option', title: 'You completed the chairman quest'} as never), 'the title alone is not the gate').is.undefined;
    expect(chairmanQuestGateOf({type: 'option', title: 'anything at all', chairmanQuestPrompt: {generation: 3}} as never)).deep.eq({generation: 3});
  });

  it('ARM reads the office and the delegate\'s place as they stand BEFORE the answer', () => {
    armChairmanQuestFlow(model({chairman: RED}), BLUE);
    expect(chairmanQuestFlow.live).is.true;
    expect(chairmanQuestFlow.seatWas, 'the office is still the previous holder\'s').eq(RED);
    expect(chairmanQuestFlow.seatSource, 'the reserve first — the rulebook\'s own order').eq('reserve');
    // Every delegate out: the free one in the lobby is the source instead.
    armChairmanQuestFlow(model({chairman: RED, players: [{color: BLUE, participates: true, lobby: true, reserve: 0, onResolutions: 7, chairman: false, agenda: 1, influence: 1, access: [], partyActionUses: {}, resolutionActionUses: 0}]} as never), BLUE);
    expect(chairmanQuestFlow.seatSource).eq('lobby');
  });

  it('DETECT: only a `quest` advance whose serial GREW, and only a real change of office', () => {
    const {before, after} = answerPair('tr');
    expect(detectChairmanQuestAdvance(before, after)).deep.eq({move: {player: BLUE, from: 1, to: 2}, bonus: 'tr'});
    expect(detectChairmanQuestAdvance(after, after), 'the same record twice (an echo frame)').is.undefined;
    expect(detectChairmanQuestAdvance(undefined, after), 'a first view — a reload has nothing to move from').is.undefined;
    const phase = view(model({lastAdvance: {seq: 9, player: BLUE, from: 1, to: 2, reason: 'phase', generation: 3}} as never));
    expect(detectChairmanQuestAdvance(before, phase), 'the political phase plays its own step').is.undefined;
    expect(detectChairmanChange(before, after)).deep.eq({from: RED, to: BLUE});
    expect(detectChairmanChange(after, after), 'the sitting chairman kept the office').is.undefined;
  });

  it('A REFUSED RATING (RX42) walks the marker and holds nothing: the band strikes it, no token of it is owed', () => {
    const {before, after} = answerPair('tr');
    const advance = after.game.parliament!.lastAdvance!;
    advance.steps = [{to: 2, bonus: 'tr', vetoed: true}];
    expect(detectChairmanQuestAdvance(before, after)).deep.eq({move: {player: BLUE, from: 1, to: 2}, bonus: 'tr', vetoed: true});
    armChairmanQuestFlow(before.game.parliament, BLUE);
    seedChairmanQuestHolds(before, after);
    expect(chairmanQuestFlow.vetoed).is.true;
    expect(heldStock(RATING_RAIL_KEY)).eq(0);
  });

  it('THE QUEST\'S STEP CARRIES ITS ANSWER (the walk\'s record — the ruling Greens\' 2 M€): DETECT reads it off the step, the seed holds it with the rating and DECLARES it', () => {
    const {before, after} = answerPair('tr', {stock: {megacredits: 2}});
    expect(detectChairmanQuestAdvance(before, after)).deep.eq({move: {player: BLUE, from: 1, to: 2}, bonus: 'tr', answer: {stock: {megacredits: 2}}});
    takeDeclaredAnswers();
    armChairmanQuestFlow(before.game.parliament, BLUE);
    seedChairmanQuestHolds(before, after);
    expect(heldStock(RATING_RAIL_KEY)).eq(1);
    expect(heldStock('megacredits'), 'the answer held with its reason').eq(2);
    expect(takeDeclaredAnswers().map((spec) => `${spec.channel}:${spec.resource}+${spec.amount}`)).deep.eq(['stock:megacredits+2']);
  });

  it('PROBE 6 — the marker never stands on its new step before its beat: the seed holds it on the old one', () => {
    const {before, after} = answerPair('tr');
    // Outside the flow nothing is held (the marker's own watcher plays what it can).
    seedChairmanQuestHolds(before, after);
    expect(parliamentHolds.agendaAwaits, 'a hold nobody would consume would freeze the track for good').is.undefined;

    armChairmanQuestFlow(before.game.parliament, BLUE);
    seedChairmanQuestHolds(before, after);
    expect(parliamentHolds.agendaAwaits).deep.eq({player: BLUE, from: 1, to: 2});
    expect(parliamentHolds.chairAwaits).deep.eq({from: RED, to: BLUE});
    expect(parliamentHolds.returns.get(RED), 'the outgoing delegate is on its way HOME — the reserve keeps its old count').eq(1);

    // …and the tier READS the hold: the marker is drawn on step 1, not on 2.
    const vm = buildParliamentView(after.game.parliament!, BLUE, after.players as never);
    const wrapper = mount(ConsoleParliamentAgenda, {
      ...globalConfig,
      props: {view: vm, model: after.game.parliament, agendaVm: agendaViewOf(vm), viewerParticipates: true},
    });
    const shown = (wrapper.vm as unknown as {shown: {viewerPosition: number, steps: ReadonlyArray<{index: number, cubes: ReadonlyArray<Color>}>}}).shown;
    expect(shown.viewerPosition, 'the marker stands where it stood').eq(1);
    expect(shown.steps.find((s) => s.index === 1)?.cubes, 'the cube is still drawn on the old step').to.include(BLUE);
    expect(shown.steps.find((s) => s.index === 2)?.cubes, 'and NOT on the new one').to.not.include(BLUE);
    wrapper.unmount();
  });

  it('PROBE 7a — a TR step is held on the rail at the step the marker reached', () => {
    const {before, after} = answerPair('tr');
    armChairmanQuestFlow(before.game.parliament, BLUE);
    seedChairmanQuestHolds(before, after);
    expect(parliamentRewardState.agendaBonuses).has.lengthOf(1);
    expect(parliamentRewardState.agendaBonuses[0], 'the rating is owed at the step the marker reached')
      .includes({generation: 3, player: BLUE, step: 2, kind: 'tr'});
  });

  it('PROBE 7b — a CARD step PARKS its own reveal until the cover can lift off the step', () => {
    const {before, after} = answerPair('card');
    armChairmanQuestFlow(before.game.parliament, BLUE);
    seedChairmanQuestHolds(before, after);
    expect(parliamentRewardState.agendaBonuses[0]?.kind).eq('card');
    expect(parliamentParksReveal({type: 'agenda'}), 'the drawn card presents NOWHERE until the cover can lift off the step').is.true;
    expect(parliamentParksReveal({type: 'card'}), '…and only that batch is parked').is.false;
  });

  it('PROBE 7c — an INFLUENCE step pays nothing of its own: nothing is owed, and the marker still glides', () => {
    const {before, after} = answerPair();
    armChairmanQuestFlow(before.game.parliament, BLUE);
    seedChairmanQuestHolds(before, after);
    expect(parliamentRewardState.agendaBonuses).deep.eq([]);
    expect(parliamentHolds.agendaAwaits, 'the step itself IS the reward').is.not.undefined;
  });

  it('releasing the flow lets every hold go at once (the section unmounts, the beats have nowhere to play)', () => {
    const {before, after} = answerPair('tr');
    armChairmanQuestFlow(before.game.parliament, BLUE);
    seedChairmanQuestHolds(before, after);
    releaseChairmanQuestHolds('unmount');
    expect(parliamentHolds.agendaAwaits).is.undefined;
    expect(parliamentHolds.chairAwaits).is.undefined;
    expect(parliamentHolds.returns.size).eq(0);
    expect(parliamentRewardState.agendaBonuses).deep.eq([]);
  });

  it('THE CRUMB is continuous: «ПАРЛАМЕНТ › ПРЕДСЕДАТЕЛЬСТВО › <СТАДИЯ>», and only the tail advances', () => {
    parliamentFlow.stage = 'quest';
    expect(parliamentCrumbSubject(true)).eq('Chairmanship');
    expect(parliamentCrumbStage('', chairmanQuestStageKey('task'))).eq('Quest');
    expect(parliamentCrumbStage('', chairmanQuestStageKey('agenda'))).eq('Agenda track');
    // The delegate pick is a STAGE of the flow, not a screen of its own.
    parliamentFlow.stage = 'seat';
    expect(parliamentCrumbSubject(true), 'the subject never restarts').eq('Chairmanship');
    expect(parliamentCrumbSubject(false), 'stand-alone (a reload into the pending pick) it is the overview\'s').eq('Parliament overview');
    expect(parliamentCrumbStage('', '')).eq('Seat');
    // A submit inside the flow keeps the stage it left — the tail never blinks back.
    parliamentFlow.stage = 'submitting';
    parliamentFlow.stageBeforeSubmit = 'quest';
    expect(parliamentCrumbSubject(true)).eq('Chairmanship');
    expect(parliamentCrumbStage('', chairmanQuestStageKey('task'))).eq('Quest');
  });

  it('THE BAND reads one line per beat — never what an object on screen says itself', () => {
    const standing = {votes: 0};
    const task = parliamentBandLine({standing, quest: {beat: 'task', player: BLUE}});
    expect(task.kicker).eq('Quest');
    expect(task.committed, 'the quest is closed and the answer is already on its way').is.true;
    expect(task.chips.map((c) => c.kind)).deep.eq(['label', 'player', 'label']);
    expect(task.chips.filter((c) => c.kind === 'label').map((c) => (c as {key: string}).key))
      .deep.eq(['Completed', 'Chairmanship']);

    const seat = parliamentBandLine({standing, quest: {beat: 'seat', player: BLUE, seatWas: RED}});
    expect(seat.kicker).eq('Chairmanship');
    expect(seat.chips.some((c) => c.kind === 'label' && (c as {key: string}).key === 'The delegate returns to the reserve'),
      'the outgoing delegate\'s own fact — where it GOES, not what was lost').is.true;
    const kept = parliamentBandLine({standing, quest: {beat: 'seat', player: BLUE, seatWas: BLUE}});
    expect(kept.chips.some((c) => c.kind === 'label'), 'a sitting chairman loses nothing, and nothing is claimed').is.false;

    const agenda = parliamentBandLine({standing, quest: {beat: 'agenda', player: BLUE, move: {from: 1, to: 2, bonus: 'tr'}}});
    expect(agenda.kicker).eq('Agenda track');
    expect(agenda.chips.find((c) => c.kind === 'agenda')).deep.eq({kind: 'agenda', to: 2, bonus: 'tr'});
    expect(agenda.key, 'the crossfade fires exactly when the reading changes').not.eq(seat.key);

    const end = parliamentBandLine({standing, quest: {beat: 'agenda', player: BLUE}});
    expect(end.chips, 'at the end of the track there is no step to show, and none is invented')
      .deep.eq([{kind: 'label', key: 'end of the track', tone: 'quiet'}]);
  });

  /*
   * THE FIELD FREEZE OF 2026-10-29 — the quest closed by the seat's LAST action: the plate's A brought the player into the
   * Parliament, no beat played, A did nothing and the bar's «B На поле» did nothing. Whatever stalled the beats, the flow
   * is never a dead end: the bar is a status while it plays and a verb the moment it can no longer end by itself.
   */
  it('THE BAR NEVER STANDS EMPTY over the flow: a status while it plays and while its answer is on the wire, the verbs at its end', () => {
    parliamentFlow.stage = 'quest';
    expect(parliamentCommandsOf({quest: {done: false}} as never)).deep.eq([{control: 'confirm', label: 'Performing…', enabled: false}]);
    expect(parliamentCommandsOf({quest: {done: true}} as never)).deep.eq([
      {control: 'confirm', label: 'Close', highlight: true},
    ]);
    expect(parliamentCommandsOf({quest: {done: false, resend: true}} as never), 'a refused or silenced answer: A sends it again')
      .deep.eq([{control: 'confirm', label: 'Continue', highlight: true}]);
    parliamentFlow.stage = 'submitting';
    parliamentFlow.stageBeforeSubmit = 'quest';
    expect(parliamentCommandsOf({} as never), 'the submit is a status too — never the bare «На поле» fallback')
      .deep.eq([{control: 'confirm', label: 'Performing…', enabled: false}]);
    resetParliamentFlow();
  });

  it('A STALLED FLOW is told apart: answered with no run of the beats — and it settles honestly to «done»', () => {
    armChairmanQuestFlow(model(), BLUE);
    expect(chairmanQuestStalled(), 'not answered yet: the answer is what it waits for').is.false;
    chairmanQuestFlow.answered = true;
    expect(chairmanQuestRunLive()).is.false;
    expect(chairmanQuestStalled(), 'answered and nothing will ever play the office').is.true;
    settleChairmanQuestBeats('spec');
    expect(chairmanQuestFlow.beat).eq('done');
    expect(chairmanQuestStalled(), 'a finished flow is not stalled — A closes it').is.false;
    killChairmanQuestBeats();
    resetChairmanQuestFlow();
  });

  it('…and the bar hears it: beats that are cut under an answered flow are an edge for whoever cached «not stalled»', () => {
    armChairmanQuestFlow(model(), BLUE);
    startChairmanQuestBeats({onStage: () => undefined} as never);
    chairmanQuestFlow.answered = true;
    const stalled = computed(() => chairmanQuestStalled());
    expect(stalled.value, 'the beats run: they will end the flow').is.false;
    killChairmanQuestBeats();
    expect(stalled.value, 'nothing runs any more — the bar offers its A').is.true;
    resetChairmanQuestFlow();
  });

  /*
   * WHO IS WAITED FOR DECIDES THE WAIT (FREEZE ZERO, stage 1 — the box, seed `fz3` · `arwind-chairman-quest`,
   * 2026-11-18): the quest stood on the table's question — the pick is the player's, and the director had let its
   * hold go for that very reason — while the wait graph still read the flow as a motion with thirty seconds to end:
   * «overdue flow:chairman-quest — past its 30 s bound», a defect, over a decision the player had not made yet.
   */
  it('the quest as a wait: its beats are a bounded motion; a decision of the player and the closing A are the time of the player — unbounded, and the line names the beat', () => {
    const quest = () => collectWaitNodes(1_000).find((node) => node.id === 'flow:chairman-quest');
    expect(quest(), 'no flow, no wait').to.eq(undefined);
    chairmanQuestFlow.live = true;
    chairmanQuestFlow.beat = 'agenda';
    expect(quest()).to.deep.include({boundMs: 30_000, detail: 'agenda'});
    expect(quest()?.targets).to.deep.eq([{kind: 'motion', what: 'the beats (agenda)'}]);
    // The table asks where the step's unit goes: the next thing to happen is the player's press.
    chairmanQuestFlow.beat = 'reaction';
    chairmanQuestFlow.awaitsPlayer = true;
    expect(quest()?.targets).to.deep.eq([{kind: 'player', what: 'the player\'s decision (reaction)'}]);
    expect(quest()?.boundMs, 'a decision has no bound').to.eq(undefined);
    // …AND THE ANSWER THAT CAME BACK BEFORE THE BEATS HAD A RUN (a lost network answers in the very tick the stage opens): the player sends it again.
    resetChairmanQuestFlow();
    chairmanQuestFlow.live = true;
    chairmanQuestFlow.beat = 'task';
    expect(chairmanQuestRunLive(), 'the premise: no run of the beats yet').to.eq(false);
    noteChairmanQuestHandedBack();
    expect(quest()?.targets).to.deep.eq([{kind: 'player', what: 'A sends the answer again (it was handed back)'}]);
    expect(quest()?.boundMs).to.eq(undefined);
    resetChairmanQuestFlow();
    noteChairmanQuestHandedBack();
    expect(chairmanQuestFlow.handedBack, 'with no flow there is nothing to hand back').to.eq(false);
    chairmanQuestFlow.live = true;
    chairmanQuestFlow.beat = 'reaction';
    chairmanQuestFlow.awaitsPlayer = true;
    // The receipt of the same stage playing (no question) is the flow's own motion again.
    chairmanQuestFlow.awaitsPlayer = false;
    expect(quest()).to.deep.include({boundMs: 30_000, detail: 'reaction'});
    chairmanQuestFlow.beat = 'done';
    expect(quest()?.targets).to.deep.eq([{kind: 'player', what: 'A closes the chairmanship'}]);
    expect(quest()?.boundMs).to.eq(undefined);
    resetChairmanQuestFlow();
    expect(chairmanQuestFlow.awaitsPlayer, 'a reset flow waits for nobody').is.false;
  });
});
