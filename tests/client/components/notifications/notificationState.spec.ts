import {expect} from 'chai';
import {nextTick} from 'vue';
import {Color} from '@/common/Color';
import {causeOf} from '@/common/diagnostics/cause';
import {NotificationModel, NotificationKind, NOTIFICATION_PRIORITY, MAX_VISIBLE_TRANSIENT} from '@/client/components/notifications/notificationTypes';
import {
  notificationState,
  pushTransient,
  pushMany,
  setTurn,
  setNotificationViewer,
  dismiss,
  toggleExpanded,
  clearTransient,
  resetNotifications,
  stashPreparing,
  takePreparedModels,
  noteOpenCorrelationHolders,
  preparingIds,
  dropPreparing,
  PREPARING_MAX_MS,
  acknowledgeFlowHoldingCards,
  drainQueueToJournal,
  pendingSummary,
  notificationsSettled,
  notificationFeedReadForDecision,
  DECISION_READ_BEAT_MS,
  noteNotificationLeaveStart,
  noteNotificationLeaveEnd,
  registerNotificationCornerProbe,
  notificationCornerTaken,
  claimNotificationCorner,
} from '@/client/components/notifications/notificationState';
import {computed, reactive} from 'vue';
import {setNotificationFeedMode} from '@/client/components/notifications/notificationFeedMode';
import {resetPresentationLeases, acquireForegroundLease} from '@/client/components/presentation/presentationFlow';
import {closeRevealViewer, revealViewerState} from '@/client/components/notifications/revealViewerState';
import {botTurnReviewState, resetBotTurnReview} from '@/client/components/marsbot/botTurnReviewState';
import {drawnCardsState} from '@/client/components/drawnCards/drawnCardsState';
import {setBotAckViewer, resetBotTurnAckForTesting} from '@/client/components/marsbot/botTurnAck';

function model(id: string, kind: NotificationKind = 'normal', extra: Partial<NotificationModel> = {}): NotificationModel {
  return {
    id,
    kind,
    variant: 'event',
    priority: NOTIFICATION_PRIORITY[kind],
    sign: 'neutral',
    importance: 'ambient',
    typeLabelKey: 'Event',
    pills: [],
    detailCount: 0,
    generation: 1,
    ttl: kind === 'your-turn' || kind === 'action-required' ? 0 : 8000,
    persistent: kind === 'your-turn' || kind === 'action-required',
    createdAt: 1,
    ...extra,
  };
}

describe('notificationState (lifecycle)', () => {
  beforeEach(() => {
    resetNotifications();
    // Presentation flow: no blocking foreground — delivery is open.
    resetPresentationLeases();
    resetBotTurnReview();
    closeRevealViewer();
    drawnCardsState.events = [];
    notificationState.seeded = true;
  });

  describe('transient queue (serial FIFO — the presentation-flow rework)', () => {
    it('shows ONE card at a time and queues the rest', () => {
      pushMany([model('a'), model('b'), model('c'), model('d')]);
      expect(notificationState.transient.map((n) => n.id)).to.deep.eq(['a']);
      expect(notificationState.queue.map((n) => n.id)).to.deep.eq(['b', 'c', 'd']);
      expect(MAX_VISIBLE_TRANSIENT).to.eq(1);
    });

    it('promotes from the queue FIFO when the visible card is dismissed', () => {
      pushMany([model('a'), model('b'), model('c')]);
      dismiss('a');
      expect(notificationState.transient.map((n) => n.id)).to.deep.eq(['b']);
      dismiss('b');
      expect(notificationState.transient.map((n) => n.id)).to.deep.eq(['c']);
      expect(notificationState.queue).to.have.length(0);
    });

    it('de-dupes by id across visible + queue', () => {
      pushMany([model('a'), model('b')]);
      pushTransient(model('b')); // already queued
      pushTransient(model('a')); // already visible
      expect(notificationState.transient).to.have.length(1);
      expect(notificationState.queue).to.have.length(1);
    });

    it('a higher-priority (negative) arrival NEVER evicts the visible card — it jumps the QUEUE instead', () => {
      // The old eviction was a backward lifecycle edge (presented → queued):
      // the card being read vanished and returned with a fresh entrance and a
      // fresh lifetime. Presented is monotonic; priority acts inside the queue.
      pushMany([model('a'), model('b')]); // a visible, b queued
      pushTransient(model('hit', 'negative'));
      expect(notificationState.transient.map((n) => n.id)).to.deep.eq(['a']);
      dismiss('a');
      // …and at the hand-over the hostile card outranks the earlier ordinary one.
      expect(notificationState.transient.map((n) => n.id)).to.deep.eq(['hit']);
      expect(notificationState.queue.map((n) => n.id)).to.deep.eq(['b']);
    });

    it('within the queue, promotion is priority-first, FIFO within a priority', () => {
      pushMany([model('a'), model('b'), model('loss', 'negative'), model('c')]);
      dismiss('a');
      // The hostile loss jumps the ordinary queue.
      expect(notificationState.transient.map((n) => n.id)).to.deep.eq(['loss']);
      dismiss('loss');
      expect(notificationState.transient.map((n) => n.id)).to.deep.eq(['b']);
    });

    it('respects the showNormal setting', () => {
      notificationState.settings.showNormal = false;
      pushTransient(model('a'));
      expect(notificationState.transient).to.have.length(0);
      notificationState.settings.showNormal = true;
    });
  });

  describe('the card’s corner (FK — a viewer standing where the card would)', () => {
    it('a NEW card waits in the queue while the corner is taken, presents on the free edge; a delivered one stays', async () => {
      const corner = reactive({taken: false});
      const release = registerNotificationCornerProbe(() => corner.taken);
      try {
        pushTransient(model('a'));
        expect(notificationState.transient.map((n) => n.id), 'delivered before the viewer').to.deep.eq(['a']);
        corner.taken = true;
        dismiss('a');
        pushTransient(model('b'));
        expect(notificationState.transient, 'never over the viewer').to.have.length(0);
        expect(notificationState.queue.map((n) => n.id), 'the tail is the beacon').to.deep.eq(['b']);
        corner.taken = false;
        await nextTick();
        expect(notificationState.transient.map((n) => n.id), 'the free edge re-drives the queue').to.deep.eq(['b']);
      } finally {
        release();
      }
    });
  });

  it('a computed that read the corner BEFORE the shell registered its probe still follows it (no latch — FL)', () => {
    const yieldNow = computed(() => notificationCornerTaken());
    expect(yieldNow.value, 'no probe yet').to.eq(false);
    const corner = reactive({taken: true});
    const release = registerNotificationCornerProbe(() => corner.taken);
    try {
      expect(yieldNow.value, 'the late registration reaches the cached reader').to.eq(true);
      corner.taken = false;
      expect(yieldNow.value).to.eq(false);
    } finally {
      release();
    }
  });

  it('a surface CLAIMS the corner itself (the standalone reveal — FL): new cards queue, the release presents them', () => {
    claimNotificationCorner('reveal', true);
    try {
      expect(notificationCornerTaken()).to.eq(true);
      pushTransient(model('r1'));
      expect(notificationState.transient, 'never over the reveal').to.have.length(0);
      expect(notificationState.queue.map((n) => n.id)).to.deep.eq(['r1']);
    } finally {
      claimNotificationCorner('reveal', false);
    }
    expect(notificationState.transient.map((n) => n.id), 'the release re-drives the queue').to.deep.eq(['r1']);
  });

  describe('presentation-flow delivery gate', () => {
    it('a blocking foreground (result modal) sends fresh cards to the queue — never on top', () => {
      revealViewerState.open = true;
      pushTransient(model('a'));
      expect(notificationState.transient).to.have.length(0);
      expect(notificationState.queue.map((n) => n.id)).to.deep.eq(['a']);
    });

    // THE FEED KEEPS FLOWING WHILE THE PLAYER WORKS. A `mandatory-choice` lease
    // means a decision surface / workspace is up (the start flow, the draft, a
    // payment) — not that the screen is telling a story of its own. Silencing
    // the feed for it piled the game's events up as «СОБЫТИЯ В ОЧЕРЕДИ +N» for
    // most of a turn; the bot's moves are exactly what a player must keep
    // hearing while they work.
    it('a mandatory-choice lease does NOT silence the feed (the player is working, not watching)', () => {
      const release = acquireForegroundLease('mandatory-choice');
      pushTransient(model('a'));
      pushTransient(model('b'));
      expect(notificationState.transient.map((n) => n.id)).to.deep.eq(['a']);
      expect(notificationState.queue.map((n) => n.id)).to.deep.eq(['b']);
      release();
    });

    it('a ceremony BEHIND a mandatory lease still silences it (every raised reason counts)', () => {
      const release = acquireForegroundLease('mandatory-choice');
      const ceremony = acquireForegroundLease('ceremony');
      pushTransient(model('a'));
      expect(notificationState.transient).to.have.length(0);
      expect(notificationState.queue.map((n) => n.id)).to.deep.eq(['a']);
      ceremony();
      release();
    });

    it('the open theater blocks delivery too (no toasts over the narration)', () => {
      botTurnReviewState.open = true;
      pushTransient(model('a'));
      expect(notificationState.transient).to.have.length(0);
      expect(notificationState.queue).to.have.length(1);
      botTurnReviewState.open = false;
    });

    // ── THE DELIVERY GATE IS NOT A VISIBILITY GATE (2026-09 atomic rework) ──
    // A presented card is DELIVERED: it leaves only by its own timer or the
    // player's explicit close. Blockers gate exactly one transition —
    // queued → presented. The old holdVisibleTransient (re-queue visible cards
    // when a blocker opens) restarted TTLs, replayed entrances and — because
    // the bot card's own delivery triggers the bot's tile animation — made the
    // card evict ITSELF: the «two versions of one event» defect.
    it('a blocker OPENING leaves the already-presented card visible (presented is monotonic)', async () => {
      pushMany([model('a'), model('b')]);
      expect(notificationState.transient.map((n) => n.id)).to.deep.eq(['a']);
      // A silencing foreground (an animation / reveal / ceremony) opens.
      revealViewerState.open = true;
      await nextTick();
      // The active card STAYS; the queued one keeps waiting.
      expect(notificationState.transient.map((n) => n.id)).to.deep.eq(['a']);
      expect(notificationState.queue.map((n) => n.id)).to.deep.eq(['b']);
      // A fresh event delivered during the blocker queues (delivery gate).
      pushTransient(model('c'));
      expect(notificationState.transient.map((n) => n.id)).to.deep.eq(['a']);
      expect(notificationState.queue.map((n) => n.id)).to.deep.eq(['b', 'c']);
      // The player closes the active card mid-blocker: it goes, and the NEXT
      // one does NOT present until the blocker clears.
      dismiss('a');
      expect(notificationState.transient).to.have.length(0);
      expect(notificationState.queue.map((n) => n.id)).to.deep.eq(['b', 'c']);
      closeRevealViewer();
      await nextTick();
      expect(notificationState.transient.map((n) => n.id)).to.deep.eq(['b']);
    });

    it('the visible card keeps its identity object across a blocker (no remount, no TTL restart)', async () => {
      pushTransient(model('a'));
      const live = notificationState.transient[0];
      revealViewerState.open = true;
      await nextTick();
      closeRevealViewer();
      await nextTick();
      // Same LiveNotification object — the card was never re-created, so its
      // entrance cannot replay and its CSS lifetime cannot re-arm.
      expect(notificationState.transient[0]).to.eq(live);
    });
  });

  describe('the PREPARING stage (atomic presentation)', () => {
    it('an open-correlation model waits in preparing, never in the queue', () => {
      stashPreparing(model('g7', 'normal', {correlationId: 7}), 1000);
      expect(notificationState.queue).to.have.length(0);
      expect(notificationState.transient).to.have.length(0);
      expect([...preparingIds()]).to.deep.eq([7]);
    });

    it('release happens exactly when the chain closes, with the LATEST rebuild', () => {
      stashPreparing(model('g7', 'normal', {correlationId: 7}), 1000);
      // A later diff rebuilt the model richer (the chain grew server-side).
      stashPreparing(model('g7', 'negative', {correlationId: 7, sign: 'negative'}), 2000);
      expect(takePreparedModels(new Set([7]), 3000, new Map([[7, ['view-behind']]]))).to.have.length(0);
      const released = takePreparedModels(new Set(), 4000);
      expect(released).to.have.length(1);
      expect(released[0].sign).to.eq('negative');
      expect([...preparingIds()]).to.deep.eq([]);
    });

    it('a leaked open chain releases at the ceiling with a warn, never silently swallows', () => {
      stashPreparing(model('g9', 'normal', {correlationId: 9}), 1000);
      const held = new Map([[9, ['view-behind']]]);
      expect(takePreparedModels(new Set([9]), 1000 + PREPARING_MAX_MS - 1, held)).to.have.length(0);
      const released = takePreparedModels(new Set([9]), 1000 + PREPARING_MAX_MS, held);
      expect(released).to.have.length(1);
    });

    it('the ceiling warn NAMES what held the chain (the holders the server named — PL-297)', () => {
      const warns: Array<string> = [];
      const original = console.warn;
      console.warn = (...args: Array<unknown>) => warns.push(args.map(String).join(' '));
      try {
        noteOpenCorrelationHolders([{id: 9, holder: 'deferred:Y@blue'}, {id: 4, holder: 'deferred:X@red'}]);
        stashPreparing(model('g9', 'normal', {correlationId: 9}), 1000);
        takePreparedModels(new Set([9]), 1000 + PREPARING_MAX_MS);
      } finally {
        console.warn = original;
        noteOpenCorrelationHolders(undefined);
      }
      expect(warns.some((w) => w.includes('correlation 9') && w.includes('held by deferred:Y@blue') && !w.includes('X@red'))).is.true;
    });

    /*
     * WHO HOLDS IT DECIDES (freeze zero, stage 1 — the bottle's monkey on `field-start-sbp-triton`: Ecology Experts'
     * own «play a card» step unanswered for a minute and a half, its chain called a leak and its card released
     * half-told). A chain the server names as held only by a player's prompt is that player's time.
     */
    it('a chain held by a player\'s prompt is not released at the ceiling — and nothing is said (the player\'s time is no event); the answer releases it', () => {
      const warns: Array<string> = [];
      const original = console.warn;
      console.warn = (...args: Array<unknown>) => warns.push(args.map(String).join(' '));
      try {
        noteOpenCorrelationHolders([{id: 9, holder: 'prompt:projectCard@blue'}]);
        stashPreparing(model('g9', 'normal', {correlationId: 9}), 1000);
        expect(takePreparedModels(new Set([9]), 1000 + PREPARING_MAX_MS), 'the player is still asked: held').to.have.length(0);
        expect(takePreparedModels(new Set([9]), 2000 + PREPARING_MAX_MS), 'still held a second later').to.have.length(0);
        expect(takePreparedModels(new Set([9]), 1000 + 2 * PREPARING_MAX_MS), 'another ceiling of the player\'s thinking: held').to.have.length(0);
        expect(warns.filter((w) => w.includes('correlation 9')), 'a player thinking is no line of the log').to.deep.equal([]);
        // The answer came: the chain closed, the card is released whole.
        expect(takePreparedModels(new Set(), 1000 + 2 * PREPARING_MAX_MS + 500)).to.have.length(1);
        // WHAT QUEUES BEHIND THE QUESTION WAITS FOR THE SAME PLAYER: the server's queue is one, and it stands while the question does (the pilot's game
        // 314026: Philares owed two bonuses, the first was asked, and the city's card was released half-told while the player thought).
        noteOpenCorrelationHolders([{id: 5, holder: 'deferred:X@red'}, {id: 5, holder: 'prompt:resources@blue'}]);
        stashPreparing(model('g5', 'normal', {correlationId: 5}), 1000);
        expect(takePreparedModels(new Set([5]), 1000 + PREPARING_MAX_MS), 'a question of the chain stands: held').to.have.length(0);
        expect(warns.filter((w) => w.includes('correlation 5'))).to.deep.equal([]);
        // …answered: from here on the deferred action holds the chain by itself, and the ceiling is its own.
        noteOpenCorrelationHolders([{id: 5, holder: 'deferred:X@red'}]);
        expect(takePreparedModels(new Set([5]), 2000 + PREPARING_MAX_MS), 'its own time has just begun').to.have.length(0);
        expect(takePreparedModels(new Set([5]), 1000 + 2 * PREPARING_MAX_MS)).to.have.length(1);
        expect(causeOf(warns[warns.length - 1], 'warn')).to.deep.include({tier: 'defect'});
      } finally {
        console.warn = original;
        noteOpenCorrelationHolders(undefined);
      }
    });

    /*
     * #282 — EVERY CHAIN HELD HAS A NAMED HOLDER. The field's «held by unknown (no holders in the last read)» was a chain
     * held by the client's own union (an applied view older than the read) that nobody named, found ninety seconds late.
     */
    it('a chain held with NO holder breaks the contract — said once, when it is held, never found at the ceiling (#282)', () => {
      const warns: Array<string> = [];
      const original = console.warn;
      console.warn = (...args: Array<unknown>) => warns.push(args.map(String).join(' '));
      try {
        stashPreparing(model('g11', 'normal', {correlationId: 11}), 1000);
        expect(takePreparedModels(new Set([11]), 2000)).to.have.length(0);
        expect(takePreparedModels(new Set([11]), 3000)).to.have.length(0);
        const said = warns.filter((w) => w.includes('notifications:anonymous-hold'));
        expect(said, 'once, at the hold').to.have.length(1);
        expect(said[0]).to.contain('correlation 11');
        expect(causeOf(said[0], 'warn')).to.deep.include({tier: 'defect'});
        // A named holder — the server's or the client's — is the contract kept: nothing is said.
        warns.length = 0;
        stashPreparing(model('g12', 'normal', {correlationId: 12}), 1000);
        // (Chain 11, still held, is named now too — the contract kept for both.)
        expect(takePreparedModels(new Set([11, 12]), 2000, new Map([[11, ['skew']], [12, ['skew']]]))).to.have.length(0);
        expect(warns.filter((w) => w.includes('[invariant]'))).to.deep.equal([]);
      } finally {
        console.warn = original;
      }
    });

    it('the ceiling names the CLIENT\'s holder as it names the server\'s — a view that never came is the transport\'s, by name (#282)', () => {
      const warns: Array<string> = [];
      const original = console.warn;
      console.warn = (...args: Array<unknown>) => warns.push(args.map(String).join(' '));
      try {
        stashPreparing(model('g13', 'normal', {correlationId: 13}), 1000);
        expect(takePreparedModels(new Set([13]), 1000 + PREPARING_MAX_MS, new Map([[13, ['view-behind']]]))).to.have.length(1);
      } finally {
        console.warn = original;
      }
      const line = warns.find((w) => w.includes('correlation 13')) ?? '';
      expect(line).to.contain('held by view-behind');
      expect(causeOf(line, 'warn')?.cls, 'a class with no number in it').to.match(/correlation-ceiling\/view-behind$/);
    });

    it('the PLAYER\'s time is given back at every pass: a chain the prompt held for 80 s, then a view on its way for 15 s, is not a leak (#282)', () => {
      const warns: Array<string> = [];
      const original = console.warn;
      console.warn = (...args: Array<unknown>) => warns.push(args.map(String).join(' '));
      try {
        noteOpenCorrelationHolders([{id: 14, holder: 'prompt:space@blue'}]);
        stashPreparing(model('g14', 'normal', {correlationId: 14}), 1000);
        expect(takePreparedModels(new Set([14]), 81_000), 'the player is asked: held').to.have.length(0);
        // The answer closed the chain on the server; the view that carries it is still on its way.
        noteOpenCorrelationHolders([]);
        expect(takePreparedModels(new Set([14]), 96_000, new Map([[14, ['view-behind']]])), 'held for the view').to.have.length(0);
        expect(warns.filter((w) => w.includes('correlation 14')), 'the player\'s eighty seconds are not the view\'s').to.deep.equal([]);
        expect(takePreparedModels(new Set(), 97_000), 'the view came: released').to.have.length(1);
      } finally {
        console.warn = original;
        noteOpenCorrelationHolders(undefined);
      }
    });

    // A skew is bounded by READS (`notificationIngest.skewBook`: two more of them settle it). With the network out there are none, and the first read after
    // it found the hold ninety seconds old: the card was released half-told one read before its events came (the pilot's game 314010).
    it('a chain held only until its events are READ is bounded by the reads, never by the ceiling: an outage is no leak', () => {
      const warns: Array<string> = [];
      const original = console.warn;
      console.warn = (...args: Array<unknown>) => warns.push(args.map(String).join(' '));
      try {
        noteOpenCorrelationHolders([]);
        stashPreparing(model('g15', 'normal', {correlationId: 15}), 1000);
        expect(takePreparedModels(new Set([15]), 5000 + PREPARING_MAX_MS, new Map([[15, ['skew']]])), 'the first read after the outage: held for its pair').to.have.length(0);
        expect(warns).to.deep.equal([]);
        expect(takePreparedModels(new Set(), 6000 + PREPARING_MAX_MS), 'the next read settled it').to.have.length(1);
        // Held for the view as well, it is the view's own time: that ceiling stands.
        stashPreparing(model('g16', 'normal', {correlationId: 16}), 1000);
        expect(takePreparedModels(new Set([16]), 1000 + PREPARING_MAX_MS, new Map([[16, ['skew', 'view-behind']]]))).to.have.length(1);
        expect(warns).to.have.length(1);
      } finally {
        console.warn = original;
        noteOpenCorrelationHolders(undefined);
      }
    });

    it('dropPreparing forgets an undone event', () => {
      stashPreparing(model('g5', 'normal', {correlationId: 5}), 1000);
      dropPreparing(5);
      expect(takePreparedModels(new Set(), 9999)).to.have.length(0);
    });
  });

  describe('flow-holding cards + the pending summary', () => {
    it('acknowledgeFlowHoldingCards dismisses only the visible holding card', () => {
      pushTransient(model('bot', 'important', {holdsFlow: true, variant: 'bot-turn'}));
      pushTransient(model('b'));
      acknowledgeFlowHoldingCards();
      // The holding card is gone; the queued ordinary card promotes.
      expect(notificationState.transient.map((n) => n.id)).to.deep.eq(['b']);
    });

    it('acknowledgeFlowHoldingCards soft-acks the bot turn (server stops extending the next turn)', () => {
      // Regression: playing on used to drop the card WITHOUT telling the server,
      // so `unacked` never cleared and every subsequent paced bot turn hit the
      // max extension. Acting must fire the same ack as a manual dismiss/TTL.
      const originalFetch = global.fetch;
      const urls: Array<string> = [];
      global.fetch = ((url: string) => {
        urls.push(url);
        return Promise.resolve({ok: true} as Response);
      }) as typeof fetch;
      try {
        setBotAckViewer('viewer-1');
        pushTransient(model('bot', 'important', {holdsFlow: true, variant: 'bot-turn', botTurnKey: 'red:2:7'}));
        acknowledgeFlowHoldingCards();
        expect(urls).to.have.length(1);
        expect(urls[0]).to.contain('key=red%3A2%3A7');
      } finally {
        global.fetch = originalFetch;
        resetBotTurnAckForTesting();
      }
    });

    it('pendingSummary reports the backlog + critical content', () => {
      expect(pendingSummary()).to.deep.eq({count: 0, critical: false});
      pushMany([model('a'), model('b'), model('c')]);
      expect(pendingSummary()).to.deep.eq({count: 2, critical: false});
      // A blocked flow-holding AI-turn card waits in the queue → critical.
      // Silenced by a REVEAL (something that owns the screen): a mandatory
      // lease no longer queues anything, and the card would simply present.
      revealViewerState.open = true;
      pushTransient(model('bot', 'important', {holdsFlow: true}));
      expect(pendingSummary().count).to.eq(3);
      expect(pendingSummary().critical).to.eq(true);
      closeRevealViewer();
    });

    it('drainQueueToJournal drops ordinary cards, KEEPS hostile + flow-holding + PERSONAL-sign ones', () => {
      revealViewerState.open = true; // everything queues
      pushMany([
        model('a'), model('gen', 'important'),
        model('loss', 'negative'),
        model('bot', 'important', {holdsFlow: true}),
        // A viewer GAIN from another player's action (the Ares owner benefit
        // class) — a personal delta must present, never be silently drained
        // into «go read the journal».
        model('gain', 'normal', {sign: 'positive'}),
      ]);
      drainQueueToJournal();
      expect(notificationState.queue.map((n) => n.id)).to.deep.eq(['loss', 'bot', 'gain']);
      closeRevealViewer();
    });
  });

  describe('quick-toast feed mode («Только связанные со мной»)', () => {
    const RED = 'red' as Color;
    const BLUE = 'blue' as Color;

    beforeEach(() => {
      setNotificationViewer(BLUE);
      setNotificationFeedMode('personal');
    });

    afterEach(() => {
      // Module state is bundle-shared — restore the default mode for the rest
      // of the suite (the outer beforeEach's resetNotifications clears viewer).
      setNotificationFeedMode('all');
    });

    it('an ambient event never enters the feed — no toast, no queue, no auto-close wait', () => {
      pushTransient(model('amb', 'normal', {actor: RED, affects: [RED]}));
      expect(notificationState.transient).to.have.length(0);
      expect(notificationState.queue).to.have.length(0);
      // A hidden toast owns NO lifetime: the feed reads settled immediately,
      // so a following mandatory prompt never waits a phantom five seconds.
      expect(notificationsSettled()).to.eq(true);
    });

    it('an event that involves the viewer presents normally', () => {
      pushTransient(model('mine', 'normal', {actor: RED, affects: [RED, BLUE]}));
      expect(notificationState.transient.map((n) => n.id)).to.deep.eq(['mine']);
    });

    it('hostile losses and warnings are exempt from the mode', () => {
      pushTransient(model('loss', 'negative', {variant: 'steal', actor: RED}));
      pushTransient(model('warn', 'warning', {variant: 'warning'}));
      expect([...notificationState.transient, ...notificationState.queue].map((n) => n.id))
        .to.have.members(['loss', 'warn']);
    });

    it('filters by the LOCAL viewer identity — re-pointing the viewer flips the decision', () => {
      const forYellow = model('y', 'normal', {actor: RED, affects: ['yellow' as Color]});
      pushTransient(forYellow);
      expect(notificationState.transient, 'blue is a bystander').to.have.length(0);
      setNotificationViewer('yellow' as Color);
      pushTransient({...forYellow, id: 'y2'});
      expect(notificationState.transient.map((n) => n.id), 'yellow is the target').to.deep.eq(['y2']);
    });

    it('the singleton turn card ignores the feed mode (mandatory signals never filter)', () => {
      setTurn(model('turn:action-required', 'action-required'));
      expect(notificationState.turn?.id).to.eq('turn:action-required');
    });

    it('switching to personal re-checks the QUEUE; the visible card finishes its own lifecycle', async () => {
      setNotificationFeedMode('all');
      pushMany([
        model('amb-visible', 'normal', {actor: RED, affects: [RED]}),
        model('amb-queued', 'normal', {actor: RED, affects: [RED]}),
        model('mine-queued', 'normal', {actor: RED, affects: [BLUE]}),
      ]);
      expect(notificationState.transient.map((n) => n.id)).to.deep.eq(['amb-visible']);
      setNotificationFeedMode('personal');
      await nextTick(); // the mode watcher reconciles the queue
      // The on-screen card is NOT yanked; the queued ambient card is dropped.
      expect(notificationState.transient.map((n) => n.id)).to.deep.eq(['amb-visible']);
      expect(notificationState.queue.map((n) => n.id)).to.deep.eq(['mine-queued']);
      dismiss('amb-visible');
      expect(notificationState.transient.map((n) => n.id)).to.deep.eq(['mine-queued']);
    });

    it('switching back to «Все события» replays nothing', async () => {
      pushTransient(model('amb', 'normal', {actor: RED, affects: [RED]})); // filtered, never stored
      setNotificationFeedMode('all');
      await nextTick();
      expect(notificationState.transient).to.have.length(0);
      expect(notificationState.queue).to.have.length(0);
    });
  });

  describe('toggle / expand', () => {
    it('toggles a transient card expanded flag', () => {
      pushTransient(model('a'));
      toggleExpanded('a');
      expect(notificationState.transient[0].expanded).to.eq(true);
      toggleExpanded('a');
      expect(notificationState.transient[0].expanded).to.eq(false);
    });
  });

  describe('turn card', () => {
    it('sets and replaces the singleton turn card', () => {
      setTurn(model('turn:your-turn', 'your-turn'));
      expect(notificationState.turn?.id).to.eq('turn:your-turn');
      setTurn(model('turn:action-required', 'action-required'));
      expect(notificationState.turn?.id).to.eq('turn:action-required');
      setTurn(undefined);
      expect(notificationState.turn).to.eq(undefined);
    });

    it('keeps an acknowledged turn hidden until the prompt id changes', () => {
      setTurn(model('turn:your-turn', 'your-turn'));
      dismiss('turn:your-turn'); // acknowledge
      expect(notificationState.turn).to.eq(undefined);
      // Same prompt re-asserted → stays hidden.
      setTurn(model('turn:your-turn', 'your-turn'));
      expect(notificationState.turn).to.eq(undefined);
      // A DIFFERENT prompt → shows again.
      setTurn(model('turn:action-required', 'action-required'));
      expect(notificationState.turn?.id).to.eq('turn:action-required');
    });

    it('preserves the expanded flag when the same turn updates in place', () => {
      setTurn(model('turn:action-required', 'action-required'));
      toggleExpanded('turn:action-required');
      expect(notificationState.turn?.expanded).to.eq(true);
      setTurn(model('turn:action-required', 'action-required'));
      expect(notificationState.turn?.expanded).to.eq(true);
    });
  });

  describe('the SETTLED signal (the mandatory-action presentation boundary)', () => {
    it('settled = nothing visible, nothing queued, no card still leaving', () => {
      expect(notificationsSettled()).to.eq(true);
      pushTransient(model('a'));
      expect(notificationsSettled(), 'a visible card is not settled').to.eq(false);
      pushTransient(model('b'));
      dismiss('a');
      expect(notificationsSettled(), 'a queued card promoted into the slot').to.eq(false);
      dismiss('b');
      expect(notificationsSettled(), 'feed empty again').to.eq(true);
    });

    it('a leave animation keeps the feed unsettled until its own end event', () => {
      // Identity is all the pairing needs — keep the spec DOM-free so it runs
      // under the fast server runner too.
      const el = {} as unknown as Element;
      noteNotificationLeaveStart(el);
      expect(notificationsSettled(), 'exit animation still playing').to.eq(false);
      // The start hook is per-element idempotent (a re-fired hook cannot
      // double-count one card).
      noteNotificationLeaveStart(el);
      expect(notificationState.leaving).to.eq(1);
      noteNotificationLeaveEnd(el);
      expect(notificationsSettled()).to.eq(true);
      // An unmatched end (already counted down / never counted) is absorbed.
      noteNotificationLeaveEnd(el);
      expect(notificationState.leaving).to.eq(0);
    });

    it('the singleton turn card does NOT block settling (it mirrors waitingFor itself)', () => {
      setTurn(model('turn:action-required', 'action-required'));
      expect(notificationsSettled(), 'waiting on the turn card would deadlock the presentation').to.eq(true);
    });

    it('resets zero the leaving count (a torn-down layer never fires after-leave)', () => {
      const el = {} as unknown as Element;
      noteNotificationLeaveStart(el);
      resetNotifications();
      expect(notificationState.leaving).to.eq(0);
      // A late end hook for a pre-reset element stays absorbed at zero.
      noteNotificationLeaveEnd(el);
      expect(notificationState.leaving).to.eq(0);
      noteNotificationLeaveStart({} as unknown as Element);
      clearTransient();
      expect(notificationState.leaving).to.eq(0);
    });
  });

  // PL-290: the field's last generation stood 23 s on «Бот сыграл…», «Бот спасовал», «player2 спасовал» before the
  // final-greenery plate — the decision waited for the whole serialized feed. It waits for ONE read beat now.
  describe('the DECISION READ BEAT (a decision never waits for the feed\'s tail)', () => {
    it('an empty screen is read — and a QUEUE behind the visible card is never a term', () => {
      expect(notificationFeedReadForDecision()).to.eq(true);
      pushMany([model('a'), model('b'), model('c')]);
      const shownAt = notificationState.transient[0].presentedAt ?? 0;
      expect(shownAt, 'a visible card is stamped when it presents').to.be.greaterThan(0);
      expect(notificationFeedReadForDecision(shownAt), 'the card the player is looking at gets its beat').to.eq(false);
      expect(notificationFeedReadForDecision(shownAt + DECISION_READ_BEAT_MS - 1)).to.eq(false);
      expect(notificationFeedReadForDecision(shownAt + DECISION_READ_BEAT_MS),
        'one beat on screen — the two cards queued behind it do not hold the decision').to.eq(true);
      expect(notificationsSettled(), 'the feed itself is still busy (the e2e quiet is unchanged)').to.eq(false);
    });

    it('a PROMOTED card is stamped when it becomes visible, not when it was queued', () => {
      pushMany([model('a'), model('b')]);
      dismiss('a');
      const b = notificationState.transient[0];
      expect(b.id).to.eq('b');
      expect(b.presentedAt, 'promotion stamps the card').to.be.a('number');
      expect(notificationFeedReadForDecision((b.presentedAt ?? 0) + 10), 'the promoted card gets its own beat').to.eq(false);
    });

    it('an EXPANDED card holds the decision — the player is reading it', () => {
      pushTransient(model('a'));
      const card = notificationState.transient[0];
      card.expanded = true;
      expect(notificationFeedReadForDecision((card.presentedAt ?? 0) + 60_000)).to.eq(false);
      card.expanded = false;
      expect(notificationFeedReadForDecision((card.presentedAt ?? 0) + 60_000)).to.eq(true);
    });

    it('a flow-holding bot card is held to the same beat — and acknowledged by the player playing on', () => {
      pushTransient(model('bot:1', 'normal', {holdsFlow: true, botTurnKey: 'red:1'}));
      const card = notificationState.transient[0];
      expect(notificationFeedReadForDecision(card.presentedAt ?? 0)).to.eq(false);
      expect(notificationFeedReadForDecision((card.presentedAt ?? 0) + DECISION_READ_BEAT_MS)).to.eq(true);
      acknowledgeFlowHoldingCards();
      expect(notificationState.transient, 'the press on the plate dismisses it').to.have.length(0);
    });
  });

  describe('reset', () => {
    it('clears everything', () => {
      pushMany([model('a'), model('b')]);
      setTurn(model('turn:your-turn', 'your-turn'));
      clearTransient();
      expect(notificationState.transient).to.have.length(0);
      expect(notificationState.queue).to.have.length(0);
      expect(notificationState.turn?.id).to.eq('turn:your-turn'); // clearTransient keeps the turn
      resetNotifications();
      expect(notificationState.turn).to.eq(undefined);
      expect(notificationState.seenRootIds.size).to.eq(0);
    });
  });
});
