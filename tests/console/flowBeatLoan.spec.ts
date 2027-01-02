import {expect} from 'chai';
import {computed} from 'vue';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {dumpFlowTree} from '@/client/console/kernel/flowScope';
import {
  acknowledgeMandatoryBeat, endTaskBeatLoan, FlowBeatWorkspace, heldBeatServedInPlace, isMandatoryBeatHeld, MandatoryBeat, mandatoryGateState,
  markMandatoryBeatPresented, giveFlowBeatLoanBack, noteFlowBeatLoan, noteMandatoryBeatIdentity, noteTaskBeatLoan, registerAnnounceDoor, registerFlowBeatHolder,
  registerTaskBeatHome, resetMandatoryGate, settleReturnedFlowBeatLoan,
} from '@/client/console/consoleMandatoryGate';
import {announceSubmitTicket} from '@/client/console/transport/submitTicket';
import {TaskKind} from '@/client/console/consoleTaskRouter';
import {causeOf} from '@/common/diagnostics/cause';

const draft: MandatoryBeat = {key: 'draft:gen2', taskKind: 'cardSelect', flow: 'draft'};
const sitting: MandatoryBeat = {key: 'parliament:gen1', taskKind: 'parliamentPhase', flow: 'parliament-phase'};
const discard: MandatoryBeat = {key: 'task:card|discard', taskKind: 'handSelect'};
const runOf = (key: string) => dumpFlowTree().find((line) => line.includes(`announce:${key}#`));
/** What took the workspace, as the shell hands the stack's trail over (`workspaceVerbTrail`). */
const ENDING = '−0.20s closeWorkspaceRoot:draft@1 › −0.20s closeWorkspaceRoot:draft › truncate:0 drops draft/phase@1';
const elsewhere = {servedInPlace: false, ending: ENDING};

/**
 * THE ACKNOWLEDGEMENT OF A FLOW's BEAT IS A LOAN TO WHAT THE DOOR STOOD UP (FREEZE ZERO · #200 — the box's game 120:
 * the draft entered over a sitting root whose phase was over, B parked the two and the park was cut at its dead root —
 * `frames [], parked []`, the draft's beat still ACKNOWLEDGED, no plate, no door). Read by state: the holder is a set the
 * spec writes (the shell's word — the flow's workspace in some home, or its entry owed).
 */
describe('mandatory gate · the loan of a flow beat (#200)', () => {
  let clock: ManualFlowClock;
  let warn: typeof console.warn;
  let warned: Array<string>;
  const standing = new Set<FlowBeatWorkspace>();
  const said = (key = 'draft:gen2') => warned.filter((line) => line.startsWith(`[mandatory-gate] the loan of «${key}» is returned`));

  beforeEach(() => {
    resetMandatoryGate();
    clock = createManualClock(0);
    setFlowClock(clock);
    warned = [];
    warn = console.warn;
    console.warn = (...args: Array<unknown>) => {
      warned.push(String(args[0]));
    };
    registerAnnounceDoor(() => undefined);
    standing.clear();
    registerFlowBeatHolder((workspace) => standing.has(workspace));
  });
  afterEach(() => {
    resetMandatoryGate();
    registerAnnounceDoor(undefined);
    registerFlowBeatHolder(undefined);
    setFlowClock(undefined);
    console.warn = warn;
  });

  /** The plate's door: acknowledged, the workspace stood up — and the gate's opening takes the loan. */
  function openedByItsDoor(beat: MandatoryBeat, workspace: FlowBeatWorkspace): void {
    noteMandatoryBeatIdentity(beat.key);
    markMandatoryBeatPresented(beat.key);
    acknowledgeMandatoryBeat(beat.key);
    standing.add(workspace);
    noteFlowBeatLoan(beat);
  }

  it('a flow beat opened by its door stays opened while its workspace stands — in any home', () => {
    openedByItsDoor(draft, 'draft');
    expect(mandatoryGateState.loanKey, 'the loan is taken').to.equal('draft:gen2');
    expect(isMandatoryBeatHeld(draft)).to.equal(false);
  });

  it('THE FIELD\'S PICTURE: the workspace goes without its answer — the beat reads HELD again (its plate is the way back)', () => {
    openedByItsDoor(draft, 'draft');
    standing.delete('draft');
    expect(isMandatoryBeatHeld(draft), 'the loan is returned: held').to.equal(true);
    // …and the workspace standing again (the plate's A opened it anew) holds it once more.
    standing.add('draft');
    expect(isMandatoryBeatHeld(draft)).to.equal(false);
  });

  it('the settle: a returned loan becomes a PLAIN held beat — not acknowledged, not lent, its run started again (presented: its plate met the player), said once', () => {
    openedByItsDoor(draft, 'draft');
    expect(runOf('draft:gen2')).to.contain('acknowledged');
    standing.delete('draft');
    expect(settleReturnedFlowBeatLoan(draft, elsewhere), 'it settles').to.equal(true);
    expect({ack: mandatoryGateState.acknowledgedKey, loan: mandatoryGateState.loanKey}).to.deep.equal({ack: '', loan: ''});
    expect(isMandatoryBeatHeld(draft), 'held — plainly now').to.equal(true);
    expect(runOf('draft:gen2'), 'the run stands again, at its presented plate').to.contain('presented');
    expect(settleReturnedFlowBeatLoan(draft, elsewhere), 'nothing to settle twice').to.equal(false);
    expect(said().length, 'said once').to.equal(1);
    expect(causeOf(said()[0], 'warn')?.cls, 'the line is the class of its flow, a defect').to.equal('mandatory-gate/loan-returned/draft');
    expect(causeOf(said()[0], 'warn')?.tier).to.equal('defect');
    // The player's A opens it anew — acknowledged, lent again by the workspace it stands up.
    acknowledgeMandatoryBeat(draft.key);
    standing.add('draft');
    noteFlowBeatLoan(draft);
    expect({held: isMandatoryBeatHeld(draft), loan: mandatoryGateState.loanKey}).to.deep.equal({held: false, loan: 'draft:gen2'});
  });

  it('the player leaves the look that held it before the flow rose there: given back, plainly held, and not a word', () => {
    openedByItsDoor(draft, 'draft');
    giveFlowBeatLoanBack(draft, 'parliament');
    expect(mandatoryGateState.loanKey, 'another workspace closes: the draft\'s loan is the draft\'s').to.equal(draft.key);
    giveFlowBeatLoanBack(draft, 'draft');
    standing.delete('draft');
    expect(settleReturnedFlowBeatLoan(draft, elsewhere), 'nothing is left to settle').to.equal(false);
    expect({ack: mandatoryGateState.acknowledgedKey, loan: mandatoryGateState.loanKey, held: isMandatoryBeatHeld(draft), said: said()})
      .to.deep.equal({ack: '', loan: '', held: true, said: []});
    giveFlowBeatLoanBack(draft, 'draft');
    expect(runOf('draft:gen2'), 'a beat on no loan is not touched').to.not.contain('acknowledged');
  });

  it('THE LINE NAMES THE ENDING that took the workspace — the stack\'s trail, as the shell hands it over (the next sighting says who)', () => {
    openedByItsDoor(draft, 'draft');
    standing.delete('draft');
    settleReturnedFlowBeatLoan(draft, elsewhere);
    expect(said()[0], 'the trail rides the line').to.contain('closeWorkspaceRoot:draft › truncate:0 drops draft/phase');
    expect(causeOf(said()[0], 'warn')?.cls, 'the trail does not split the class').to.equal('mandatory-gate/loan-returned/draft');
  });

  it('a beat that never met its plate comes back PENDING — the plate\'s bound is the beat\'s again', () => {
    noteMandatoryBeatIdentity(draft.key);
    acknowledgeMandatoryBeat(draft.key); // a scene that opens the next flow itself — the plate never rose
    standing.add('draft');
    noteFlowBeatLoan(draft);
    standing.delete('draft');
    settleReturnedFlowBeatLoan(draft, elsewhere);
    expect(runOf('draft:gen2')).to.contain('pending');
  });

  /*
   * ONE MUTATION — ONE REACTION (#216's predicate, `heldBeatServedInPlace`): after a return the gate reads held, and two
   * rows of the shell act on that one mutation — the settle (row 128) and the in-place edge (row 131). Which of them Vue
   * wakes first is not a contract; if the edge acknowledged first, a settle that clears the acknowledgement erased it and
   * nothing woke the edge again (a held plate over a home that serves it — the cycle left to the wait graph). The settle
   * owns the order: it reads the same predicate and keeps the acknowledgement where the question's own home serves it.
   */
  it('THE SETTLE OWNS THE ORDER (#216): the question\'s own home serving it in place keeps the acknowledgement, whichever row ran first — and nothing loops', () => {
    openedByItsDoor(draft, 'draft');
    standing.delete('draft');
    acknowledgeMandatoryBeat(draft.key); // the in-place edge ran first (the same key — nothing changes)
    expect(settleReturnedFlowBeatLoan(draft, {servedInPlace: true, ending: ENDING}), 'the return is settled').to.equal(true);
    expect({ack: mandatoryGateState.acknowledgedKey, loan: mandatoryGateState.loanKey, held: isMandatoryBeatHeld(draft)},
      'acknowledged in place — no loan, nothing held').to.deep.equal({ack: 'draft:gen2', loan: '', held: false});
    expect(runOf('draft:gen2'), 'the run is the acknowledged one — no plate is presented again').to.contain('acknowledged');
    expect(said()[0], 'said, with where it is served').to.contain('serves it in place');
    // NO LOOP — acknowledged in place → returned → acknowledged …: the edge and the door read nothing held, the gate's
    // opening finds no holder and lends nothing, so nothing can be returned again.
    expect(heldBeatServedInPlace(draft, true), 'the edge / the door: nothing held to serve').to.equal(undefined);
    noteFlowBeatLoan(draft);
    expect(mandatoryGateState.loanKey, 'no holder — no loan').to.equal('');
    expect(settleReturnedFlowBeatLoan(draft, {servedInPlace: true, ending: ENDING}), 'nothing to return').to.equal(false);
    expect(isMandatoryBeatHeld(draft)).to.equal(false);
    expect(said().length, 'said once').to.equal(1);
  });

  it('AN ACKNOWLEDGEMENT NO WORKSPACE EVER HELD IS NO LOAN — the plate\'s A that sends the player to the board for the sitting\'s tile stands as it did', () => {
    noteMandatoryBeatIdentity(sitting.key);
    acknowledgeMandatoryBeat(sitting.key);
    noteFlowBeatLoan(sitting); // the Parliament stands nowhere: the tile is the board's
    expect(mandatoryGateState.loanKey, 'nothing to lend to').to.equal('');
    expect(isMandatoryBeatHeld(sitting), 'opened, as it always was').to.equal(false);
    expect(settleReturnedFlowBeatLoan(sitting, elsewhere)).to.equal(false);
    // …and when the sitting's own frame stands for it later (the router's re-entry at the server's step), it lends.
    standing.add('parliament');
    noteFlowBeatLoan(sitting);
    expect(mandatoryGateState.loanKey, 'lent to the frame that stands').to.equal('parliament:gen1');
  });

  it('an entry still OWED is a holder (the shell\'s word): the beat stays opened while the screen is handed over', () => {
    noteMandatoryBeatIdentity(draft.key);
    acknowledgeMandatoryBeat(draft.key);
    standing.add('draft'); // (the shell reads `handoffPendingEntries` and the stack alike)
    noteFlowBeatLoan(draft);
    expect(isMandatoryBeatHeld(draft)).to.equal(false);
  });

  it('a TASK beat is lent nothing on a FLOW\'s word, and the sitting\'s loan is its own workspace\'s', () => {
    noteMandatoryBeatIdentity(discard.key);
    acknowledgeMandatoryBeat(discard.key);
    noteFlowBeatLoan(discard);
    expect({loan: mandatoryGateState.loanKey, held: isMandatoryBeatHeld(discard)}).to.deep.equal({loan: '', held: false});
    noteMandatoryBeatIdentity(sitting.key);
    acknowledgeMandatoryBeat(sitting.key);
    standing.add('parliament');
    noteFlowBeatLoan(sitting);
    standing.add('draft');
    standing.delete('parliament');
    expect(isMandatoryBeatHeld(sitting), 'a draft standing holds no sitting').to.equal(true);
  });

  it('the loan is as durable as its beat — a new identity ends it; the gate\'s reset clears it', () => {
    openedByItsDoor(draft, 'draft');
    noteMandatoryBeatIdentity('draft:gen3');
    expect(mandatoryGateState.loanKey).to.equal('');
    openedByItsDoor({...draft, key: 'draft:gen3'}, 'draft');
    resetMandatoryGate();
    expect(mandatoryGateState.loanKey).to.equal('');
  });

  /*
   * INVARIANT 17 — the holder is a slot the shell fills at its MOUNT, and the rows that take a loan are `immediate`: they
   * run at the shell's set-up, before it. A loan taken there was taken against nobody's word, and the holder registered a
   * moment later could return it at once.
   */
  it('NO HOLDER, NO LOAN: a beat opened before the shell gives its word takes no loan — and a holder registered after it returns nothing', () => {
    registerFlowBeatHolder(undefined);
    noteMandatoryBeatIdentity(draft.key);
    acknowledgeMandatoryBeat(draft.key);
    noteFlowBeatLoan(draft); // an immediate row at the shell's set-up
    expect(mandatoryGateState.loanKey, 'nobody\'s word — no loan').to.equal('');
    expect(isMandatoryBeatHeld(draft), 'opened, as it always was').to.equal(false);
    registerFlowBeatHolder((workspace) => standing.has(workspace)); // the shell's mount — nothing stands yet
    expect(isMandatoryBeatHeld(draft), 'nothing was lent, nothing is returned').to.equal(false);
  });

  it('the holder\'s word is a REACTIVE edge — a cache of «held» follows its registration (invariant 17)', () => {
    openedByItsDoor(draft, 'draft');
    const held = computed(() => isMandatoryBeatHeld(draft));
    expect(held.value).to.equal(false);
    registerFlowBeatHolder(() => false); // the shell's word replaced: nothing stands
    expect(held.value, 'the cache woke on the new word').to.equal(true);
    registerFlowBeatHolder(undefined); // the shell left: without its word a loan never returns
    expect(held.value).to.equal(false);
  });
});

/**
 * …AND A TASK BEAT's ACKNOWLEDGEMENT IS LENT TO THE HOME ITS QUESTION CAME ALIVE IN (the meeting of #216 and #200 — the
 * roads are replayed whole in `tests/client/bottle/replayTaskBeatLoan.bottle.ts`). The same key, the same return, the
 * same settle; the holder is a set of kinds the spec writes (the shell's word — a frame that serves the kind, in any home).
 */
describe('mandatory gate · the loan of a task beat', () => {
  let clock: ManualFlowClock;
  let warn: typeof console.warn;
  let warned: Array<string>;
  const served = new Set<TaskKind>();
  const said = () => warned.filter((line) => line.startsWith('[mandatory-gate] the loan of «'));
  const none = {servedInPlace: false, ending: ENDING};

  beforeEach(() => {
    resetMandatoryGate();
    clock = createManualClock(0);
    setFlowClock(clock);
    warned = [];
    warn = console.warn;
    console.warn = (...args: Array<unknown>) => {
      warned.push(String(args[0]));
    };
    registerAnnounceDoor(() => undefined);
    served.clear();
    registerTaskBeatHome((kind) => served.has(kind));
    noteMandatoryBeatIdentity(discard.key);
    markMandatoryBeatPresented(discard.key);
    acknowledgeMandatoryBeat(discard.key);
  });
  afterEach(() => {
    resetMandatoryGate();
    registerAnnounceDoor(undefined);
    registerTaskBeatHome(undefined);
    setFlowClock(undefined);
    console.warn = warn;
  });

  /** The question came alive in its home: lent. */
  function aliveInItsHome(): void {
    served.add('handSelect');
    noteTaskBeatLoan(discard);
    expect(mandatoryGateState.loanKey, 'lent').to.equal(discard.key);
  }

  it('lent to its home, the beat stays opened while a home stands; gone without an ending of its own, it is HELD again and settles once — a defect by KIND', () => {
    aliveInItsHome();
    expect(isMandatoryBeatHeld(discard)).to.equal(false);
    served.delete('handSelect');
    expect(isMandatoryBeatHeld(discard), 'its plate is the way back').to.equal(true);
    expect(settleReturnedFlowBeatLoan(discard, none)).to.equal(true);
    expect({ack: mandatoryGateState.acknowledgedKey, loan: mandatoryGateState.loanKey, held: isMandatoryBeatHeld(discard)})
      .to.deep.equal({ack: '', loan: '', held: true});
    expect(runOf(discard.key), 'its plate met the player: it stands at once').to.contain('presented');
    expect(settleReturnedFlowBeatLoan(discard, none), 'nothing to settle twice').to.equal(false);
    expect(said().length, 'said once').to.equal(1);
    expect(said()[0], 'the kind, the ending').to.contain('«handSelect»').and.contain(ENDING);
    expect(said()[0], 'never the prompt\'s title (it is in the player\'s language)').to.not.contain('|discard');
    expect(causeOf(said()[0], 'warn')?.tier).to.equal('defect');
  });

  it('A SET-ASIDE ENDS IT WITHOUT A RETURN: whatever becomes of the park afterwards, the acknowledgement is plain — nothing is held again, nothing said', () => {
    aliveInItsHome();
    endTaskBeatLoan(); // the player's park / a navigation that defers it
    served.delete('handSelect'); // …and the park goes by a law of its own (the turn's rule)
    expect(isMandatoryBeatHeld(discard)).to.equal(false);
    expect(settleReturnedFlowBeatLoan(discard, none)).to.equal(false);
    expect(said()).to.deep.equal([]);
  });

  it('AN ANSWER ENDS IT IN THE PRESS\'s OWN TASK: a press that answers and takes its home in one write never reads held — not for one look', () => {
    aliveInItsHome();
    const looks: Array<boolean> = [];
    const held = computed(() => isMandatoryBeatHeld(discard));
    looks.push(held.value);
    announceSubmitTicket({accepted: true, id: 'submit#1', settled: new Promise(() => {})});
    looks.push(held.value);
    served.delete('handSelect'); // the surface leaves with its answer
    looks.push(held.value);
    expect({looks, loan: mandatoryGateState.loanKey}).to.deep.equal({looks: [false, false, false], loan: ''});
    expect(said()).to.deep.equal([]);
  });

  it('a press the funnel REFUSED is no answer: nothing was sent, the loan stands and still returns', () => {
    aliveInItsHome();
    announceSubmitTicket({accepted: false, id: '', reason: 'busy', settled: new Promise(() => {})});
    expect(mandatoryGateState.loanKey).to.equal(discard.key);
    served.delete('handSelect');
    expect(isMandatoryBeatHeld(discard)).to.equal(true);
  });

  it('nothing is lent before it can be: no home, no word of the shell, an unopened beat, another beat — and a flow\'s loan never ends with a task\'s', () => {
    noteTaskBeatLoan(discard);
    expect(mandatoryGateState.loanKey, 'no home stands').to.equal('');
    served.add('handSelect');
    registerTaskBeatHome(undefined);
    noteTaskBeatLoan(discard);
    expect(mandatoryGateState.loanKey, 'nobody\'s word').to.equal('');
    registerTaskBeatHome((kind) => served.has(kind));
    noteTaskBeatLoan({key: 'task:card|another', taskKind: 'handSelect'});
    expect(mandatoryGateState.loanKey, 'another beat is not the opened one').to.equal('');
    noteTaskBeatLoan(draft);
    expect(mandatoryGateState.loanKey, 'a flow is lent by its own verb').to.equal('');
    mandatoryGateState.loanKey = draft.key;
    endTaskBeatLoan();
    expect(mandatoryGateState.loanKey, 'a flow\'s endings are its workspace\'s').to.equal(draft.key);
  });

  it('the home\'s word is a REACTIVE edge, and the loan is as durable as its beat', () => {
    aliveInItsHome();
    const held = computed(() => isMandatoryBeatHeld(discard));
    expect(held.value).to.equal(false);
    registerTaskBeatHome(() => false);
    expect(held.value, 'the cache woke on the new word').to.equal(true);
    registerTaskBeatHome(undefined);
    expect(held.value, 'without a word a loan never returns').to.equal(false);
    noteMandatoryBeatIdentity('task:card|the next');
    expect(mandatoryGateState.loanKey).to.equal('');
  });
});
