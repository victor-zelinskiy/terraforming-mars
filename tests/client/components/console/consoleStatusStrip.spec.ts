import {mount} from '@vue/test-utils';
import {globalConfig} from '../getLocalVue';
import {expect} from 'chai';
import ConsoleStatusStrip from '@/client/components/console/ConsoleStatusStrip.vue';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {Phase} from '@/common/Phase';
import {boardBeatParkState, registerBoardWatchableProbe, resetBoardBeatPark} from '@/client/console/boardBeatPark';
import {nextTick, ref} from 'vue';

/*
 * THE STRIP'S CLOCKS ARE THE ROW'S: its debounces and beats run on the kernel's clock (and GSAP's), and every row drives
 * them (`motionClock`) — never the wall clock.
 */
let motion: MotionClock;

/** `ms` of the motion clock, frame by frame. */
function sleep(ms: number): Promise<void> {
  return motion.advance(ms);
}

/** `awaited` = the server is waiting on the VIEWER (their chip reads active). */
function view(opts: {awaited?: boolean, isTerraformed?: boolean} = {}): PlayerViewModel {
  const awaited = opts.awaited ?? true;
  const players = [
    {color: 'red', name: 'Вы', actionsTakenThisRound: 0, isActive: awaited, isWaitingForInput: awaited},
    {color: 'green', name: 'Оппонент', actionsTakenThisRound: 0, isActive: !awaited, isWaitingForInput: !awaited},
  ];
  return {
    thisPlayer: players[0],
    players,
    runId: '',
    game: {
      temperature: -20,
      oxygenLevel: 3,
      oceans: 2,
      venusScaleLevel: 0,
      generation: 3,
      deckSize: 100,
      phase: Phase.ACTION,
      passedPlayers: [],
      isTerraformed: opts.isTerraformed ?? false,
      lastSoloGeneration: 14,
      gameOptions: {expansions: {venus: false}},
    },
  } as unknown as PlayerViewModel;
}

function mountStrip(engageMs: number, opts: {awaited?: boolean, isTerraformed?: boolean} = {}) {
  return mount(ConsoleStatusStrip, {
    global: {
      ...globalConfig.global,
      stubs: {AnimatedMetricValue: true, ConsoleFlipValue: true, ConsoleProjectDeck: true},
    },
    props: {playerView: view(opts), attentionPending: false, attentionEngageMs: engageMs},
  });
}

describe('ConsoleStatusStrip attention beacon', () => {
  beforeEach(() => {
    motion = installMotionClock();
  });
  afterEach(() => {
    motion.uninstall();
  });
  it('idle: no attention class, no beacon', () => {
    const w = mountStrip(5);
    expect(w.find('.con-status__player--attention').exists()).to.be.false;
    expect(w.find('.con-status__beacon').exists()).to.be.false;
  });

  it('engages only after the debounce, on the VIEWER chip only', async () => {
    const w = mountStrip(5);
    await w.setProps({attentionPending: true});
    // Immediately after the raw signal: still off (debounce pending).
    expect(w.find('.con-status__player--attention').exists()).to.be.false;
    await sleep(25);
    await w.vm.$nextTick();
    const chips = w.findAll('.con-status__player');
    expect(chips[0].classes()).to.include('con-status__player--attention');
    expect(chips[1].classes()).to.not.include('con-status__player--attention');
    // The beacon badge lives inside the viewer chip.
    expect(chips[0].find('.con-status__beacon').exists()).to.be.true;
    expect(chips[1].find('.con-status__beacon').exists()).to.be.false;
  });

  it('releases INSTANTLY when the raw signal drops (the CTA card took over)', async () => {
    const w = mountStrip(5);
    await w.setProps({attentionPending: true});
    await sleep(25);
    await w.vm.$nextTick();
    expect(w.find('.con-status__player--attention').exists()).to.be.true;
    await w.setProps({attentionPending: false});
    expect(w.find('.con-status__player--attention').exists()).to.be.false;
  });

  it('a transient flicker shorter than the debounce never engages', async () => {
    const w = mountStrip(50);
    await w.setProps({attentionPending: true});
    await sleep(5);
    await w.setProps({attentionPending: false});
    await sleep(80);
    await w.vm.$nextTick();
    expect(w.find('.con-status__player--attention').exists()).to.be.false;
    expect(w.find('.con-status__beacon').exists()).to.be.false;
  });

  // A decision can be OWED while the table is still busy elsewhere (the corp
  // first action during another player's preludes; a minimized start
  // workspace). The player is then free to walk the interface, and an alarm
  // would demand something they cannot do — while the chip's own pill says
  // «ОЖИДАЕТ», which the flash flatly contradicted.
  it('stays silent while the viewer\'s status is NOT answerable', async () => {
    const w = mountStrip(5, {awaited: false});
    await w.setProps({attentionPending: true});
    await sleep(25);
    await w.vm.$nextTick();
    expect(w.find('.con-status__player--attention').exists()).to.be.false;
    expect(w.find('.con-status__beacon').exists()).to.be.false;
  });

  it('lights the INSTANT the status turns answerable (the debounce is spent)', async () => {
    const w = mountStrip(5, {awaited: false});
    await w.setProps({attentionPending: true});
    await sleep(25);
    await w.vm.$nextTick();
    expect(w.find('.con-status__beacon').exists()).to.be.false;
    // The server hands the viewer their turn: no second debounce — the pending
    // half has been engaged all along.
    await w.setProps({playerView: view({awaited: true})});
    await w.vm.$nextTick();
    expect(w.find('.con-status__player--attention').exists()).to.be.true;
    expect(w.find('.con-status__beacon').exists()).to.be.true;
  });

  it('goes quiet again if the status stops being answerable', async () => {
    const w = mountStrip(5);
    await w.setProps({attentionPending: true});
    await sleep(25);
    await w.vm.$nextTick();
    expect(w.find('.con-status__beacon').exists()).to.be.true;
    await w.setProps({playerView: view({awaited: false})});
    await w.vm.$nextTick();
    expect(w.find('.con-status__beacon').exists()).to.be.false;
  });
});

// The FINAL generation is signalled by COLOUR ONLY (the --final gold on the
// same element): the label stays the ordinary «GEN.» — same text, same box,
// zero layout shift, never an added word/badge/icon. The English key IS the
// i18n key, so asserting the raw label also pins every locale: a locale can
// only translate the ONE ordinary key.
describe('ConsoleStatusStrip — the status pill stands while a phase lasts (its sizers)', () => {
  beforeEach(() => {
    motion = installMotionClock();
  });
  afterEach(() => {
    motion.uninstall();
  });
  /** A sizer's words — the `data-sizer` of its members (it carries no text of its own). */
  const sizersOf = (w: ReturnType<typeof mountStrip>) => w.findAll('.con-status__pstatus').map((pill) =>
    pill.findAll('[data-status-sizer]').map((s) => s.findAll('[data-sizer]').map((m) => m.attributes('data-sizer')).join(' ')));

  it('CONTROL: a sizer puts NO TEXT in the document — what reads the strip\'s text meets only what each seat shows', () => {
    const w = mountStrip(5, {awaited: true});
    const pills = w.findAll('.con-status__pstatus');
    expect(pills).to.have.length(2);
    for (const pill of pills) {
      const face = pill.find('.con-status__pstatus-face').element.textContent ?? '';
      expect(pill.element.textContent, 'the pill reads as its face').to.equal(face);
      expect(pill.findAll('[data-status-sizer]').length, 'and it does carry sizers').to.be.greaterThan(0);
      for (const sizer of pill.findAll('[data-status-sizer]')) {
        expect(sizer.element.textContent, 'no text node in a sizer').to.equal('');
      }
    }
    // The waiting seat's pill holds the sizer of «done»-less turn loop — and the strip's text never says «passed».
    expect(sizersOf(w)[1].join(' | '), 'the words are there to be measured').to.match(/passed/i);
    expect(w.find('.con-status__players').element.textContent ?? '', 'but nobody reading the strip sees them').to.not.match(/passed/i);
  });

  it('every pill carries the SAME sizers — the labels of the phase the table is in — whoever is on the turn', () => {
    const mine = sizersOf(mountStrip(5, {awaited: true}));
    const theirs = sizersOf(mountStrip(5, {awaited: false}));
    expect(mine, 'two pills, one list').to.have.length(2);
    expect(mine[0]).to.deep.equal(mine[1]);
    expect(mine[0].length, 'the turn loop: action · waiting · passed').to.equal(3);
    expect(theirs, 'the handoff changes no sizer of any pill').to.deep.equal(mine);
  });

  it('the face keeps its hooks to itself: one status text per pill, the sizers wear classes of their own', () => {
    const w = mountStrip(5);
    for (const pill of w.findAll('.con-status__pstatus')) {
      expect(pill.findAll('.con-status__pstatus-text'), 'one text hook').to.have.length(1);
      expect(pill.findAll('.con-status__pstatus-glyph'), 'one glyph hook').to.have.length(1);
      expect(pill.find('.con-status__pstatus-face .con-status__pstatus-text').exists(), 'inside the face').to.be.true;
    }
    expect(w.findAll('.con-status__pstatus-counter'), 'one live counter — the seat on its turn').to.have.length(1);
  });

  it('a crowded ribbon (four seats and more) carries none — its pills are content-wide on purpose', () => {
    const crowded = view();
    const seats = ['red', 'green', 'blue', 'yellow'].map((color, i) => ({color, name: `P${i}`, actionsTakenThisRound: 0, isActive: i === 0, isWaitingForInput: i === 0}));
    const w = mount(ConsoleStatusStrip, {
      global: {...globalConfig.global, stubs: {AnimatedMetricValue: true, ConsoleFlipValue: true, ConsoleProjectDeck: true}},
      props: {playerView: {...crowded, thisPlayer: seats[0], players: seats} as unknown as PlayerViewModel, attentionPending: false, attentionEngageMs: 5},
    });
    expect(w.findAll('.con-status__pstatus'), 'four pills').to.have.length(4);
    expect(w.findAll('[data-status-sizer]')).to.have.length(0);
  });

  it('A CROWDED TABLE HAS ROOM FOR SO MANY WORDS (five seats — two, six — one): more act at once — a sitting — and the viewer alone says it, the others by a lit pill', () => {
    const seated = (count: number, acting: ReadonlyArray<number>, me: number) => {
      const seats = ['red', 'green', 'blue', 'yellow', 'purple', 'orange'].slice(0, count)
        .map((color, i) => ({color, name: `P${i}`, actionsTakenThisRound: 0, isActive: acting.includes(i), isWaitingForInput: acting.includes(i)}));
      const w = mount(ConsoleStatusStrip, {
        global: {...globalConfig.global, stubs: {AnimatedMetricValue: true, ConsoleFlipValue: true, ConsoleProjectDeck: true}},
        props: {playerView: {...view(), thisPlayer: seats[me], players: seats} as unknown as PlayerViewModel, attentionPending: false, attentionEngageMs: 5},
      });
      return w.findAll('.con-status__pstatus').map((pill) => [pill.classes().includes('con-status__pstatus--active'), pill.find('.con-status__pstatus-text').exists()]);
    };
    const lit = (rows: Array<Array<boolean>>) => rows.flatMap(([active], i) => active ? [i] : []);
    const worded = (rows: Array<Array<boolean>>) => rows.flatMap(([, word], i) => word ? [i] : []);
    const two = seated(6, [0, 5], 5);
    expect([lit(two), worded(two)], 'both are lit, the viewer says the word').to.deep.equal([[0, 5], [5]]);
    expect(worded(seated(6, [0], 5)), 'a lone actor keeps the word, whoever it is').to.deep.equal([0]);
    expect(worded(seated(5, [0, 4], 4)), 'five seats have room for two').to.deep.equal([0, 4]);
    const sitting = seated(5, [0, 1, 2, 3, 4], 2);
    expect([lit(sitting), worded(sitting)], 'five in one sitting').to.deep.equal([[0, 1, 2, 3, 4], [2]]);
    expect(worded(seated(4, [0, 1, 2, 3], 2)), 'four keep every word').to.deep.equal([0, 1, 2, 3]);
  });
});

describe('ConsoleStatusStrip generation label', () => {
  beforeEach(() => {
    motion = installMotionClock();
  });
  afterEach(() => {
    motion.uninstall();
  });
  it('ordinary generation: the «GEN.» label without the final marker class', () => {
    const w = mountStrip(5);
    const gen = w.find('.con-status__gen');
    expect(gen.exists()).to.be.true;
    expect(gen.find('.con-status__gen-label').text()).to.equal('GEN.');
    expect(gen.classes()).to.not.include('con-status__gen--final');
  });

  it('FINAL generation: the SAME «GEN.» label — colour class is the whole signal', () => {
    const w = mountStrip(5, {isTerraformed: true});
    const gen = w.find('.con-status__gen');
    expect(gen.classes()).to.include('con-status__gen--final');
    // Same text, no added word — «ФИНАЛЬНОЕ» (or any other marker) may not
    // reappear in any locale: the one key rendered is the ordinary one.
    expect(gen.find('.con-status__gen-label').text()).to.equal('GEN.');
    expect(gen.text()).to.not.match(/FINAL/i);
    // No extra badge/icon nodes joined the block for the final state.
    expect(gen.findAll('.con-status__gen-label').length).to.equal(1);
  });
});


// ── The GENERIC PENDING-EVENTS SIGNAL (the permanent top-bar slot) ───────────
// A PERMANENT compact instrument after «ПКЛ.»: dormant low-contrast «0» at
// all times, the waiting contrast + the real count ONLY after the backlog has
// waited CONTINUOUSLY through the 500 ms dwell (no active card + non-empty
// queue + delivery genuinely blocked). Purely presentational — the real
// delivery/FIFO never waits on it.
import {notificationState, resetNotifications, pushTransient} from '@/client/components/notifications/notificationState';
import {NOTIFICATION_PRIORITY} from '@/client/components/notifications/notificationTypes';
import {closeRevealViewer, revealViewerState} from '@/client/components/notifications/revealViewerState';
import {resetPresentationLeases} from '@/client/components/presentation/presentationFlow';
import {setStatusEventCounter} from '@/client/components/notifications/statusEventCounter';

function queuedModel(id: string) {
  return {
    id, kind: 'normal' as const, variant: 'event' as const,
    priority: NOTIFICATION_PRIORITY['normal'], sign: 'neutral' as const,
    importance: 'ambient' as const, typeLabelKey: 'Event', pills: [],
    detailCount: 0, generation: 1, ttl: 6800, persistent: false, createdAt: 1,
  };
}

describe('ConsoleStatusStrip pending-events signal (.con-status__evq)', () => {
  beforeEach(() => {
    motion = installMotionClock();
  });
  beforeEach(() => {
    resetNotifications();
    resetPresentationLeases();
    closeRevealViewer();
    notificationState.seeded = true;
    // The instrument is an OPT-IN since 2026-10-13 (statusEventCounter.ts) — these cases are about the instrument.
    setStatusEventCounter(true);
  });
  afterEach(() => {
    closeRevealViewer();
    resetNotifications();
    setStatusEventCounter(false);
    motion.uninstall();
  });

  it('is OFF by default — the top bar spends no slot on it unless the setting asks', () => {
    setStatusEventCounter(false);
    const w = mountEvq();
    expect(w.find('.con-status__evq').exists(), 'no slot at all').to.be.false;
    w.unmount();
  });

  function mountEvq(dwellMs = 20, coalesceMs = 20) {
    return mount(ConsoleStatusStrip, {
      global: {
        ...globalConfig.global,
        stubs: {AnimatedMetricValue: true, ConsoleFlipValue: true, ConsoleProjectDeck: true},
      },
      props: {playerView: view(), attentionPending: false, pendingEngageMs: dwellMs, pendingCoalesceMs: coalesceMs},
    });
  }

  function countText(w: ReturnType<typeof mountEvq>): string {
    return w.find('.con-status__evq-count').text().trim();
  }

  it('the slot is PERMANENT: dormant «0» with the glyph, never hidden, never resized', () => {
    const w = mountEvq();
    const evq = w.find('.con-status__evq');
    expect(evq.exists(), 'the slot is always in the DOM').to.be.true;
    expect(evq.classes()).to.not.include('con-status__evq--on');
    expect(countText(w)).to.equal('0');
    expect(w.find('.con-status__evq-glyph').text()).to.equal('◈');
  });

  it('a backlog that waits out the FULL dwell (blocked, no active card) shows the real count', async () => {
    const w = mountEvq(20);
    revealViewerState.open = true; // delivery genuinely blocked
    notificationState.queue.push(queuedModel('q1'), queuedModel('q2'));
    await w.vm.$nextTick();
    // Inside the dwell: still dormant «0».
    expect(w.find('.con-status__evq--on').exists()).to.be.false;
    expect(countText(w)).to.equal('0');
    await sleep(45);
    await w.vm.$nextTick();
    expect(w.find('.con-status__evq--on').exists()).to.be.true;
    // Engagement shows the ACTUAL count at once — never a 0→1→2 replay.
    expect(countText(w)).to.equal('2');
  });

  it('a blocker shorter than the dwell NEVER lights the slot (the timer is cancelled)', async () => {
    const w = mountEvq(60);
    revealViewerState.open = true;
    notificationState.queue.push(queuedModel('q1'));
    await w.vm.$nextTick();
    await sleep(15);
    // The blocker clears BEFORE the dwell expires — the raw state falls
    // (promoteFromQueue presents the card on the freed broadcast).
    closeRevealViewer();
    await w.vm.$nextTick();
    await sleep(90);
    await w.vm.$nextTick();
    expect(w.find('.con-status__evq--on').exists(), 'no post-hoc flash after the boundary').to.be.false;
    expect(countText(w)).to.equal('0');
    // …and the delivery itself was never delayed by the visual dwell.
    expect(notificationState.transient.map((n) => n.id)).to.deep.eq(['q1']);
  });

  it('the dwell expiry RE-CHECKS the live conditions — a queue that emptied stays dormant', async () => {
    const w = mountEvq(25);
    revealViewerState.open = true;
    notificationState.queue.push(queuedModel('q1'));
    await w.vm.$nextTick();
    // The event leaves the queue before the dwell fires (drained elsewhere).
    notificationState.queue.splice(0);
    await w.vm.$nextTick();
    await sleep(50);
    await w.vm.$nextTick();
    expect(w.find('.con-status__evq--on').exists()).to.be.false;
    expect(countText(w)).to.equal('0');
  });

  it('while a card is ACTIVE the slot rests at «0» — the backlog belongs to «ДАЛЬШЕ +N»', async () => {
    const w = mountEvq(15);
    pushTransient(queuedModel('shown')); // presents (delivery open at this point)
    revealViewerState.open = true; // a blocker rises AFTER the card is up
    notificationState.queue.push(queuedModel('q1'));
    await sleep(40);
    await w.vm.$nextTick();
    expect(notificationState.transient.length, 'a card is active').to.be.greaterThan(0);
    expect(w.find('.con-status__evq--on').exists()).to.be.false;
    expect(countText(w)).to.equal('0');
  });

  it('rapid enqueues COALESCE: one calm update to the latest truth, never 1→2→3 churn', async () => {
    const w = mountEvq(15, 40);
    revealViewerState.open = true;
    notificationState.queue.push(queuedModel('q1'));
    await sleep(35);
    await w.vm.$nextTick();
    expect(countText(w)).to.equal('1');
    // Two more land in quick succession — the display holds, then jumps once.
    notificationState.queue.push(queuedModel('q2'));
    await w.vm.$nextTick();
    notificationState.queue.push(queuedModel('q3'));
    await w.vm.$nextTick();
    expect(countText(w), 'inside the coalescing window the digit holds').to.equal('1');
    await sleep(60);
    await w.vm.$nextTick();
    expect(countText(w)).to.equal('3');
  });

  it('delivery resuming returns the slot to dormant «0» IMMEDIATELY (no coalesce lag)', async () => {
    const w = mountEvq(15, 500);
    revealViewerState.open = true;
    notificationState.queue.push(queuedModel('q1'));
    await sleep(35);
    await w.vm.$nextTick();
    expect(w.find('.con-status__evq--on').exists()).to.be.true;
    closeRevealViewer(); // freed → the card presents in the same broadcast
    await w.vm.$nextTick();
    expect(w.find('.con-status__evq--on').exists()).to.be.false;
    expect(countText(w), 'the return to dormant never waits on the coalescing window').to.equal('0');
    expect(notificationState.transient.map((n) => n.id)).to.deep.eq(['q1']);
  });

  it('caps the readable count at 9+ (fixed cell, tabular — no width change)', async () => {
    const w = mountEvq(15);
    revealViewerState.open = true;
    for (let i = 0; i < 12; i++) {
      notificationState.queue.push(queuedModel(`q${i}`));
    }
    await sleep(35);
    await w.vm.$nextTick();
    expect(countText(w)).to.equal('9+');
    expect((w.vm as unknown as {pendingCountText: string}).pendingCountText).to.equal('9+');
  });

  it('the glyph is the notification diamond — never a card/deck metaphor', () => {
    const w = mountEvq();
    expect(w.find('.con-status__evq-glyph').text()).to.equal('◈');
  });

  it('the visual layer never mutates the queue or delays FIFO (read-only by construction)', async () => {
    const w = mountEvq(500); // a dwell far longer than the test
    revealViewerState.open = true;
    notificationState.queue.push(queuedModel('q1'), queuedModel('q2'));
    await w.vm.$nextTick();
    closeRevealViewer();
    await w.vm.$nextTick();
    // The queue promoted on the freed broadcast — with the dwell still armed
    // and the slot silent: the indicator observed, it never gated.
    expect(notificationState.transient.map((n) => n.id)).to.deep.eq(['q1']);
    expect(notificationState.queue.map((n) => n.id)).to.deep.eq(['q2']);
    expect(w.find('.con-status__evq--on').exists()).to.be.false;
  });
});

/*
 * STATE DELIVERY (2026-10-28 — the owner: «состояния в top bar должны меняться сразу же, как только на сервере
 * поменялось»): the strip's parameters read the APPLIED view even while the board-beat park holds the board's
 * presented values for its story — the HUD is an instrument and reads true; the board is a stage and tells the
 * story when it is uncovered. (Until 2026-10-28 the strip merged the park's held snapshot and read stale for up to
 * 30 s.) The ONE merge kept is a parameter SWING's peak (TR47 — the applied view's net change is zero).
 */
describe('ConsoleStatusStrip reads the TRUTH while the board-beat park holds the board story', () => {
  beforeEach(() => {
    motion = installMotionClock();
  });
  afterEach(() => {
    registerBoardWatchableProbe(undefined);
    resetBoardBeatPark();
  });

  it('a parked oxygen change shows on the strip at once', () => {
    boardBeatParkState.heldParams = {oxygenLevel: 1};
    const w = mountStrip(5);
    expect((w.vm as unknown as {game: {oxygenLevel: number}}).game.oxygenLevel, 'the applied 3 %, never the held 1 %').to.eq(3);
    motion.uninstall();
  });

  it('a parameter swing peak is still presented until its leg (the applied net change is zero)', () => {
    boardBeatParkState.swingParams = {temperature: -18};
    const w = mountStrip(5);
    expect((w.vm as unknown as {game: {temperature: number}}).game.temperature).to.eq(-18);
  });

  it('…and only in its scene: with the board covered the strip says what is, and takes the peak up when the board is back', async () => {
    const covered = ref(true);
    registerBoardWatchableProbe(() => !covered.value);
    boardBeatParkState.swingParams = {temperature: -18};
    const w = mountStrip(5);
    const shown = () => (w.vm as unknown as {game: {temperature: number}}).game.temperature;
    expect(shown(), 'a hand over the board').to.eq(-20);
    covered.value = false;
    await nextTick();
    expect(shown(), 'the scene is on').to.eq(-18);
  });
});

describe('ConsoleStatusStrip — the PLANET dial (EW, 2026-11-03: the total is a dial, never a rail over the dials)', () => {
  beforeEach(() => {
    motion = installMotionClock();
  });
  afterEach(() => {
    motion.uninstall();
  });
  it('the terraforming total is the group\'s FIRST parameter, its ring bound to the percent, its value the percent', () => {
    const w = mountStrip(5);
    const params = w.findAll('.con-status__terra > .con-status__param');
    expect(params[0].classes()).to.include('con-status__param--planet');
    expect(params.slice(1).map((p) => p.classes().find((c) => c.startsWith('con-status__param--')))).deep.eq([
      'con-status__param--temperature', 'con-status__param--oxygen', 'con-status__param--oceans',
    ]);
    // temperature −20 → 5 of 19 steps, oxygen 3 of 14, oceans 2 of 9 → the shared progress module's average.
    const fill = Number((params[0].element as HTMLElement).style.getPropertyValue('--con-param-fill'));
    expect(fill).to.be.greaterThan(0).and.lessThan(1);
    expect(params[0].find('.con-status__terra-pct').exists(), 'the value keeps the percent hook').to.be.true;
  });

  it('no rail is drawn under the trio any more', () => {
    const w = mountStrip(5);
    expect(w.find('.con-status__terra-rail').exists()).to.be.false;
    expect(w.find('.con-status__terra-fill').exists()).to.be.false;
  });

  it('Venus wears the same dial (0…30 %)', () => {
    const v = view();
    (v.game as {gameOptions: {expansions: {venus: boolean}}}).gameOptions.expansions.venus = true;
    (v.game as {venusScaleLevel: number}).venusScaleLevel = 15;
    const w = mount(ConsoleStatusStrip, {
      global: {...globalConfig.global, stubs: {AnimatedMetricValue: true, ConsoleFlipValue: true, ConsoleProjectDeck: true}},
      props: {playerView: v, attentionPending: false, attentionEngageMs: 5},
    });
    const venus = w.find('.con-status__param--venus');
    expect(Number((venus.element as HTMLElement).style.getPropertyValue('--con-param-fill'))).eq(0.5);
  });
});

/*
 * THE SEAT'S INTAKE (T06 — `console/statusIntake.ts`): a plaque hangs from ITS seat's chip, measured inside the
 * ribbon the strip finds through its own template ref (`playersEl` — docs/claude/vapor/RECIPES.md R11: the strip is
 * `<script setup>`, and the ref is read by a function the template calls). jsdom lays nothing out, so «on the chip»
 * reads `left: 0px`; «no chip to hang from» is `display: none`.
 */
import {resetStatusIntakes, statusIntakeState} from '@/client/console/statusIntake';
import {installMotionClock, MotionClock} from '../../testing/motionClock';

describe('ConsoleStatusStrip — a seat\'s intake plaque hangs from that seat\'s chip', () => {
  beforeEach(() => {
    motion = installMotionClock();
  });
  afterEach(() => resetStatusIntakes());

  it('a plaque opened under a standing strip is placed on its chip and prints its items; a seat with no chip is never drawn', async () => {
    const w = mountStrip(5);
    expect(w.find('.con-status__intake').exists(), 'no plaque while nothing is on its way').to.be.false;

    statusIntakeState.intakes = [
      {seat: 'green', items: [{resource: 'steel', expected: 2, received: 0}, {resource: 'energy', production: true, expected: 1, received: 1}], phase: 'expecting', seq: 1},
      {seat: 'blue', items: [{resource: 'steel', expected: 1, received: 0}], phase: 'expecting', seq: 1},
    ];
    await w.vm.$nextTick();

    const plaque = w.find('.con-status__intake[data-intake-seat="green"]');
    expect(plaque.exists()).to.be.true;
    expect(plaque.classes()).to.include('con-status__intake--expecting');
    expect((plaque.element as HTMLElement).style.display, 'the chip was found under the strip\'s own ribbon').to.not.eq('none');
    expect((plaque.element as HTMLElement).style.left).to.eq('0px');
    const items = plaque.findAll('.con-status__intake-item');
    expect(items.map((i) => i.attributes('data-intake-resource'))).to.deep.eq(['steel', 'energy']);
    expect(items.map((i) => i.find('.con-status__intake-num').text()), '«…» until a unit lands, «+N» after').to.deep.eq(['…', '+1']);
    expect(items[0].find('.con-status__intake-prod').exists(), 'stock wears no production frame').to.be.false;
    expect(items[1].find('.con-status__intake-prod > .con-status__intake-icon').exists(), 'production wears it').to.be.true;

    // No seat «blue» at this table: nothing to hang the plaque from — it is not drawn.
    const orphan = w.find('.con-status__intake[data-intake-seat="blue"]');
    expect((orphan.element as HTMLElement).style.display).to.eq('none');
    motion.uninstall();
  });
});
