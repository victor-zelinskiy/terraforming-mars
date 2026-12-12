/*
 * A TASK BEAT WHOSE HOME LEAVES WITHOUT THE ANSWER — the endings × the question kinds, in the bottle (FREEZE ZERO; the
 * meeting of #216 and #200 — `consoleMandatoryGate` § THE ACKNOWLEDGEMENT IS A LOAN).
 *
 * THE QUESTION. An interruptive question is held behind its plate until it is opened — by the plate's A, by the player
 * standing in its own home (#216, acknowledged in place), or by the colonies' own door. A FLOW beat's acknowledgement is
 * a loan to what its door stood up (#200); a TASK beat's was a latch for as long as the question is asked. When the
 * question's home leaves WITHOUT the answer, is there still a way back on screen?
 *
 * WHAT THE STATE SAID, read on the code as it stood, WITH THE GENERATION OPEN (the turn's rule on parked frames cannot
 * act there — it is judged apart, below):
 *  · B on the question standing in its home — parked whole with its record, the restore card. Served (the controls).
 *  · B INSIDE THE HAND's OPENING (60 – 600 ms after the plate's A, or after the wheel's «Карты») — STRANDED: the press
 *    reversed the opening and closed the hand with nothing set aside, while the bar said «B Свернуть»
 *    (`goBoardHome › truncate:0 drops hand/always` — no park, no anchor rule). Frames and park empty, the beat still
 *    acknowledged: no plate, no restore card, until the leak detector's `STRANDED PROMPT`. The same press on a HOSTED
 *    hand was cured before (inventory R15 — the hosted step's B is the host's own); a hand standing alone was not.
 *  · A REMOVER THAT IS NO NAVIGATION (planted — the stack dropped behind the product's back) — stranded, for every kind
 *    but the colony, which its own level door stands up again.
 *  · B BEFORE THE QUESTION IS ALIVE IN ITS HOME (a scene holds it; the bar says «На поле») — not stranded: the
 *    question opens at the end of the scene (the foreground's edge). Pinned as it stands.
 *
 * THE CURE — as #200's: THE CAUSE WHERE IT IS MADE, AND THE LOAN AS THE NET.
 *  · The cause: B inside the opening of a hand the question is answered in does what B does there (`padRouterController.
 *    handleSectionBack` — R15's branch, said of the question as of the host). «Свернуть» is «свернуть».
 *  · The net: a task beat's acknowledgement is lent to the surface its question came alive on. It ENDS by the player's own
 *    set-aside and by an answer sent; what is left — a home gone with the question alive in it, nothing set aside and
 *    nothing sent — RETURNS it: the beat is held again, its plate is the way back, and the line names the ending.
 * SO THE LEGITIMATE ENDINGS FILE NOTHING, by construction: every B (settled, or inside the opening, or before the
 * question is alive), a navigation that sets the question aside, an answer (landed or not), the question over, a reload.
 *
 * THE TURN's RULE IS ANOTHER ENDING AND NOT THIS ONE: B parks a home whose root carries `always`, and the rule drops a
 * parked frame of the turn once the viewer passed or the generation left its action phase. It strands questions that
 * never had a beat (Established Methods in the preludes), so it is no evidence for a loan. The last test only pins that
 * the two stay apart: the player's park ends the loan, and no B ever files the loan's line.
 *
 * HOW EACH KIND IS REACHED. Off-turn, the scope has one rule road to a colony: the finale's greenery on a colony cell
 * (`bootFinaleColony`, issue #216's table). Every other row raises the engine's own question for the seat
 * (`seatIsAskedOffTurn` — a seam, never a rule: the question, its model and its validation are the server's own).
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, loanReturnsFiled} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {armFault} from './monkeyWalk';

type El = {textContent: string | null};
type PageWindow = {
  document: {querySelector(q: string): El | null},
  __conOwnerNow?: () => string,
  __conScreenControl?: {dropStack(): void},
};
const pageWindow = (): PageWindow => (globalThis as unknown as {window: PageWindow}).window;
const sees = (selector: string): boolean => pageWindow().document.querySelector(selector) !== null;

type Kind = 'colony' | 'discard' | 'play' | 'standardProject';
/** `look` — in the home before the question; `wheel` — at the plate, then into the home; `plate` — A on it. */
type Arrival = 'look' | 'wheel' | 'plate';
type WayBack = 'plate' | 'restore' | 'surface' | 'none';

const HOME: Record<Kind, {frame: 'colonies' | 'hand' | 'standard-projects', wheel: BottleKey, slot: BottleKey, verb: RegExp}> = {
  colony: {frame: 'colonies', wheel: 'Period', slot: 'ArrowRight', verb: /Colonies.*Select/},
  discard: {frame: 'hand', wheel: 'Period', slot: 'Enter', verb: /Hand.*Discard/},
  play: {frame: 'hand', wheel: 'Period', slot: 'Enter', verb: /Hand.*Play now/},
  standardProject: {frame: 'standard-projects', wheel: 'Comma', slot: 'Enter', verb: /Standard Projects.*Select/},
};
/** The nets begin at four seconds of a screen that serves nothing: what the player has on screen is read before them. */
const BEFORE_THE_NETS_MS = 1_500;
/** Past the leak detector, the wait graph and the arbiter's ladder. */
const JUDGED_MS = 12_000;

describe('A TASK BEAT WHOSE HOME LEAVES WITHOUT THE ANSWER — the way back, ending by ending, kind by kind', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let bottle: ConsoleBottle | undefined;

  afterEach(async () => {
    await bottle?.dispose();
    bottle = undefined;
  });

  const server = bottleServer();
  const gate = (live: ConsoleBottle) => live.pageModules.consoleMandatoryGate.mandatoryGateState;
  const aside = (live: ConsoleBottle): string | undefined => live.pageModules.setAside.setAsideRecord()?.what;
  const parked = (live: ConsoleBottle): Array<string> => live.pageModules.consoleWorkspaceStack.workspaceStackState.parked.map((frame) => frame.kind);
  const stands = (live: ConsoleBottle, kind: Kind): boolean => live.frames().some((frame) => frame.startsWith(`${HOME[kind].frame}:`));
  const epochOf = (live: ConsoleBottle, kind: Kind): number => live.pageModules.consoleWorkspaceStack.workspaceFrameEpoch(HOME[kind].frame);
  const told = (live: ConsoleBottle): string => {
    const truth = server.seatTruth(live.seatId);
    return `frames [${live.frames().join(';')}] parked [${parked(live).join(';')}] acknowledged «${gate(live).acknowledgedKey !== ''}» held ${gate(live).held} ` +
      `lent «${gate(live).loanKey !== ''}» aside «${aside(live) ?? '-'}» plate ${sees('.con-mandatory')} bar «${live.bar().slice(0, 80)}» ` +
      `server ${truth.phase}/${truth.waitingFor}#${truth.promptId} · the function «${(pageWindow().__conOwnerNow?.() ?? '').replace('\n', ' — ').slice(0, 120)}»`;
  };

  /** THE WAY BACK ON SCREEN, read off the screen and the gate's own state. */
  function wayBack(live: ConsoleBottle, kind: Kind): WayBack {
    if (aside(live) !== undefined) {
      return sees('.con-mandatory') && /A\s*Return to/.test(live.bar()) ? 'restore' : 'none';
    }
    if (stands(live, kind)) {
      return HOME[kind].verb.test(live.bar()) ? 'surface' : 'none';
    }
    return gate(live).held && sees('.con-mandatory') && /A\s*Open/.test(live.bar()) ? 'plate' : 'none';
  }

  async function press(live: ConsoleBottle, key: BottleKey, ms: number): Promise<void> {
    await live.press(key);
    await live.advance(ms);
  }

  /** The player opens the question's home themselves — the quick wheel and its slot. */
  async function openHome(live: ConsoleBottle, kind: Kind, settle = 2_500): Promise<void> {
    await press(live, HOME[kind].wheel, 600);
    await press(live, HOME[kind].slot, settle);
  }

  async function bootTable(): Promise<ConsoleBottle> {
    const live = await bootBottle(await server.bootFixture('pluto-settlements-foreign'), {query: 'screenControl=1'});
    bottle = live;
    await live.advance(4_000);
    return live;
  }

  async function ask(live: ConsoleBottle, kind: Kind): Promise<void> {
    expect(server.seatIsAskedOffTurn(live.seatId, kind), 'the server asks the seat').to.not.equal(undefined);
    expect(await live.until(() => live.view()?.waitingFor !== undefined, 15_000, 50), 'the page holds the question').to.equal(true);
  }

  /** The question asked off-turn, its plate standing on the board. */
  async function announced(kind: Kind, live: ConsoleBottle): Promise<void> {
    await ask(live, kind);
    await live.advance(2_500);
    expect(wayBack(live, kind), `the plate announces the question · ${told(live)}`).to.equal('plate');
  }

  /** The question asked off-turn and opened by `arrival` — the player stands where it is answered. */
  async function standWhereItIsAnswered(kind: Kind, arrival: Arrival, live: ConsoleBottle): Promise<void> {
    if (arrival === 'look') {
      await openHome(live, kind);
      expect(stands(live, kind), `the player's own look · ${told(live)}`).to.equal(true);
      await ask(live, kind);
      await live.advance(2_500);
    } else {
      await announced(kind, live);
      if (arrival === 'wheel') {
        await openHome(live, kind);
      } else {
        await press(live, 'Enter', 2_500);
      }
    }
    expect({way: wayBack(live, kind), held: gate(live).held}, `the question is answered where the player stands · ${told(live)}`)
      .to.deep.equal({way: 'surface', held: false});
  }

  /** The way back stands before any net and after all of them; nothing but `returns` of the loan is filed. */
  async function holdsTheWayBack(live: ConsoleBottle, kind: Kind, way: WayBack, returns: number): Promise<void> {
    await live.advance(BEFORE_THE_NETS_MS);
    expect(wayBack(live, kind), `the way back, before any net · ${told(live)}`).to.equal(way);
    await live.advance(JUDGED_MS);
    expect(wayBack(live, kind), `…and it stands · ${told(live)}`).to.equal(way);
    const filed = live.liveness().defects.map((defect) => defect.cls).filter((cls) => !cls.startsWith('mandatory-gate/loan-returned/'));
    expect({standing: live.liveness().standing, filed}, `nothing stranded, no net acted · ${told(live)}`).to.deep.equal({standing: [], filed: []});
    expect(loanReturnsFiled(live).length, `the loan's returns filed: ${loanReturnsFiled(live).join(' · ')}`).to.equal(returns);
  }

  /** THE LINE ITSELF, whole (the journal's title is cut for display) — it names the kind and the ending that took the home. */
  function returnsSaid(live: ConsoleBottle): Array<string> {
    return live.lines().filter((line) => line.includes('[mandatory-gate] the loan of «') && line.includes('is returned'));
  }

  async function aLeadsToTheAnswer(live: ConsoleBottle, kind: Kind): Promise<void> {
    await press(live, 'Enter', 2_500);
    expect({way: wayBack(live, kind), held: gate(live).held}, `A leads to the answer · ${told(live)}`).to.deep.equal({way: 'surface', held: false});
  }

  const ROADS: ReadonlyArray<{kind: Kind, arrival: Arrival}> = [
    {kind: 'colony', arrival: 'look'},
    {kind: 'discard', arrival: 'look'}, {kind: 'discard', arrival: 'wheel'}, {kind: 'discard', arrival: 'plate'},
    {kind: 'play', arrival: 'look'}, {kind: 'play', arrival: 'wheel'}, {kind: 'play', arrival: 'plate'},
    {kind: 'standardProject', arrival: 'wheel'}, {kind: 'standardProject', arrival: 'plate'},
  ];

  // ── THE CAUSE — B inside the hand's opening ──────────────────────────────────────────────────────────────────────────
  for (const kind of ['discard', 'play'] as const) {
    for (const arrival of ['plate', 'wheel'] as const) {
      for (const at of [60, 150, 300, 600]) {
        it(`B INSIDE THE OPENING · ${kind} · ${arrival} · +${at} ms: «свернуть» is «свернуть» — the restore card, A leads back, nothing filed`, async () => {
          const live = await bootTable();
          await announced(kind, live);
          if (arrival === 'wheel') {
            await openHome(live, kind, at);
          } else {
            await press(live, 'Enter', at);
          }
          expect(live.bar(), `the bar says what B does · ${told(live)}`).to.match(/B\s*Minimize/);
          await live.press('Escape');
          await holdsTheWayBack(live, kind, 'restore', 0);
          await aLeadsToTheAnswer(live, kind);
          expect(loanReturnsFiled(live), 'a B is no defect').to.deep.equal([]);
        });
      }
    }
  }

  // ── THE NET — a remover that is no navigation (planted: `__conScreenControl.dropStack`) ──────────────────────────────
  for (const {kind, arrival} of ROADS.filter((road) => road.kind !== 'colony')) {
    it(`REMOVED · ${kind} · ${arrival}: the plate is back at once, the line names the ending, A opens the home and lends it anew — once, no loop`, async () => {
      const live = await bootTable();
      await standWhereItIsAnswered(kind, arrival, live);
      pageWindow().__conScreenControl?.dropStack();
      await holdsTheWayBack(live, kind, 'plate', 1);
      expect(returnsSaid(live)[0], 'the ending is named, and the question by its kind').to.contain('goBoardHome').and.match(/the loan of «(handSelect|projectCard)»/);
      await aLeadsToTheAnswer(live, kind);
      expect(gate(live).loanKey, 'lent anew to the home that stands').to.equal(gate(live).acknowledgedKey);
      await live.advance(JUDGED_MS);
      expect(loanReturnsFiled(live).length, 'one class').to.equal(1);
      expect(loanReturnsFiled(live)[0], 'one removal, one return — no loop').to.match(/ ×1: /);
    });
  }
  it('REMOVED · colony · look: its own level door stands the question up again — the removal is named once, no loop', async () => {
    const live = await bootTable();
    await standWhereItIsAnswered('colony', 'look', live);
    pageWindow().__conScreenControl?.dropStack();
    await holdsTheWayBack(live, 'colony', 'surface', 1);
    expect(returnsSaid(live)[0]).to.contain('goBoardHome').and.contain('the loan of «colony»');
    expect(loanReturnsFiled(live)[0], 'one removal, one return').to.match(/ ×1: /);
    expect(gate(live).held, 'served in place again').to.equal(false);
  });

  // ── CONTROLS — served before the cure and after it, and none of them returns a loan ─────────────────────────────────
  for (const {kind, arrival} of ROADS) {
    it(`CONTROL · B · ${kind} · ${arrival}: parked whole, the restore card, A brings the SAME frame back`, async () => {
      const live = await bootTable();
      await standWhereItIsAnswered(kind, arrival, live);
      const epoch = epochOf(live, kind);
      await live.press('Escape');
      await holdsTheWayBack(live, kind, 'restore', 0);
      expect(parked(live), 'the home stands in the park').to.deep.equal([HOME[kind].frame]);
      await aLeadsToTheAnswer(live, kind);
      expect(epochOf(live, kind), 'the SAME frame — collapse is no close').to.equal(epoch);
      expect(loanReturnsFiled(live), 'a B is no defect').to.deep.equal([]);
    });
  }

  for (const kind of ['discard', 'play'] as const) {
    it(`CONTROL · B BEFORE THE QUESTION IS ALIVE · ${kind}: the look closes, and the question opens by itself at the end of the scene`, async () => {
      const live = await bootTable();
      await openHome(live, kind);
      const scene = live.pageModules.animationHold.beginAnimationHold('replay:a scene before the question', {maxHoldMs: 30_000, waitsFor: 'server'});
      await ask(live, kind);
      await live.advance(1_000);
      expect(live.bar(), 'the question is not alive: B closes the player\'s look').to.match(/To the board/);
      await press(live, 'Escape', BEFORE_THE_NETS_MS);
      expect({frames: live.frames(), lent: gate(live).loanKey}, `the look left, nothing was lent · ${told(live)}`).to.deep.equal({frames: [], lent: ''});
      scene.release();
      await holdsTheWayBack(live, kind, 'surface', 0);
    });
  }

  it('CONTROL · ANSWERED ON SCREEN · discard: the hand leaves with the card — no plate at any moment, nothing filed', async () => {
    const live = await bootTable();
    await standWhereItIsAnswered('discard', 'plate', live);
    const asked = server.seatTruth(live.seatId).promptId;
    let heldAgain = 0;
    await live.press('Enter');
    for (let i = 0; i < 160; i++) {
      await live.advance(50);
      heldAgain += gate(live).held || sees('.con-mandatory') ? 1 : 0;
    }
    expect(server.seatTruth(live.seatId).promptId, `the discard was answered · ${told(live)}`).to.not.equal(asked);
    expect(heldAgain, 'an answered question is never held again — not for one look').to.equal(0);
    await live.advance(JUDGED_MS);
    expect({frames: live.frames(), held: gate(live).held, lent: gate(live).loanKey, returns: loanReturnsFiled(live), why: live.liveness().why},
      `the question is over, the loan with it · ${told(live)}`).to.deep.equal({frames: [], held: false, lent: '', returns: [], why: []});
  });

  it('CONTROL · THE ANSWER DID NOT LAND · discard: refused — the question keeps its way back, nothing of the loan is filed', async () => {
    const live = await bootTable();
    await standWhereItIsAnswered('discard', 'plate', live);
    const asked = server.seatTruth(live.seatId).promptId;
    armFault(live, 'refused', 'submit');
    await press(live, 'Enter', 3_000);
    expect(live.wire.faulted.map((f) => f.fault), 'the submit took the fault').to.deep.equal(['refused']);
    expect(server.seatTruth(live.seatId).promptId, 'the move was not made').to.equal(asked);
    for (let i = 0; i < 3 && /OK/.test(live.bar()); i++) {
      await press(live, 'Enter', 1_500);
    }
    await live.advance(BEFORE_THE_NETS_MS);
    expect(['surface', 'plate'], `the question has its way back · ${told(live)}`).to.include(wayBack(live, 'discard'));
    await live.advance(JUDGED_MS);
    expect({returns: loanReturnsFiled(live), standing: live.liveness().standing}, told(live)).to.deep.equal({returns: [], standing: []});
  });

  for (const {kind, arrival} of [{kind: 'colony', arrival: 'look'}, {kind: 'discard', arrival: 'wheel'}, {kind: 'standardProject', arrival: 'plate'}] as const) {
    it(`CONTROL · SET ASIDE, THEN OVER · ${kind}: the park, the record and the loan go with the question`, async () => {
      const live = await bootTable();
      await standWhereItIsAnswered(kind, arrival, live);
      await press(live, 'Escape', BEFORE_THE_NETS_MS);
      expect(wayBack(live, kind), `set aside · ${told(live)}`).to.equal('restore');
      server.seatIsAskedNothing(live.seatId);
      expect(await live.until(() => live.view()?.waitingFor === undefined, 20_000, 100), 'the page knows').to.equal(true);
      await live.advance(JUDGED_MS);
      expect({frames: live.frames(), parked: parked(live), held: gate(live).held, lent: gate(live).loanKey, plate: sees('.con-mandatory'), aside: aside(live), returns: loanReturnsFiled(live)},
        `nothing is left of it · ${told(live)}`)
        .to.deep.equal({frames: [], parked: [], held: false, lent: '', plate: false, aside: undefined, returns: []});
    });
  }

  it('CONTROL · RELOAD · discard: a fresh page announces the question that was set aside on the old one', async () => {
    let live = await bootTable();
    await standWhereItIsAnswered('discard', 'plate', live);
    await press(live, 'Escape', BEFORE_THE_NETS_MS);
    expect(wayBack(live, 'discard'), told(live)).to.equal('restore');
    live = await live.reload();
    bottle = live;
    await live.advance(5_000);
    expect(wayBack(live, 'discard'), told(live)).to.equal('plate');
    await aLeadsToTheAnswer(live, 'discard');
  });

  it('CONTROL · THE FINALE (the rule road of issue #216): the colonies\' door opens the greenery\'s colony, B parks it, the restore card, A brings it back', async () => {
    const live = await bootBottle(await server.bootFinaleColony(2));
    bottle = live;
    await live.advance(5_000);
    for (let i = 0; i < 12 && !/Select cell/.test(live.bar()); i++) {
      await press(live, 'Enter', 1_200);
    }
    expect(live.bar(), `the finale's pick is out · ${told(live)}`).to.match(/Select cell/);
    await press(live, 'Enter', 800);
    expect(live.bar()).to.match(/Confirm placement/);
    await live.press('Enter');
    expect(await live.until(() => wayBack(live, 'colony') === 'surface' && /Minimize/.test(live.bar()), 15_000, 100),
      `the greenery's colony is asked, and answered where the player stands · ${told(live)}`).to.equal(true);
    expect(server.seatTruth(live.seatId), 'outside anybody\'s action phase').to.include({phase: 'production', waitingFor: 'colony'});
    await live.press('Escape');
    await holdsTheWayBack(live, 'colony', 'restore', 0);
    await aLeadsToTheAnswer(live, 'colony');
  });

  // ── THE TURN's RULE STAYS APART — whatever it does to a parked home, the loan takes no part in it ────────────────────
  for (const {kind, arrival} of [{kind: 'discard', arrival: 'plate'}, {kind: 'play', arrival: 'wheel'}, {kind: 'standardProject', arrival: 'plate'}] as const) {
    it(`APART FROM THE TURN's RULE · ${kind} · a PASSED seat's B: the player's park ends the loan — no loan stands, none is returned, nothing is held again`, async () => {
      const live = await bootTable();
      server.passSeat(live.seatId);
      await live.advance(3_000);
      await standWhereItIsAnswered(kind, arrival, live);
      await press(live, 'Escape', BEFORE_THE_NETS_MS);
      expect({lent: gate(live).loanKey, held: gate(live).held, returns: loanReturnsFiled(live)}, `the loan took no part · ${told(live)}`)
        .to.deep.equal({lent: '', held: false, returns: []});
    });
  }
});
