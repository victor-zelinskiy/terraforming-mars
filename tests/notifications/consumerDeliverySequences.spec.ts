import {expect} from 'chai';
import {testGame} from '../TestGame';
import {cast} from '../../src/common/utils/utils';
import {Payment} from '../../src/common/inputs/Payment';
import {Color} from '../../src/common/Color';
import {CardName} from '../../src/common/cards/CardName';
import {TileType} from '../../src/common/TileType';
import {Server} from '../../src/server/models/ServerModel';
import {OrOptions} from '../../src/server/inputs/OrOptions';
import {SelectSpace} from '../../src/server/inputs/SelectSpace';
import {ResearchOutpost} from '../../src/server/cards/base/ResearchOutpost';
import {RoverConstruction} from '../../src/server/cards/base/RoverConstruction';
import {TharsisRepublic} from '../../src/server/cards/corporation/TharsisRepublic';
import {replayBatch, drainBatchTail} from '../../src/server/inputs/deferredInputBatch';
import {notificationState, PREPARING_MAX_MS} from '../../src/client/components/notifications/notificationState';
import {resetDeliveryLedgersForTesting} from '../../src/client/components/notifications/notificationDeliveryLedger';
import {SKEW_CONFIRM_READS} from '../../src/client/components/notifications/notificationIngest';

/**
 * CONSUMER DELIVERY SEQUENCES — the other half of the cross-player delivery
 * contract, and the half every previous audit stopped short of.
 *
 * The corpus specs (crossPlayerDeliveryAudit) prove the SERVER records the
 * event and `diffRootNotifications` builds the right model from the final
 * streams. But the live console never sees "the final streams" as one atomic
 * payload: the NotificationLayer ingests a SEQUENCE of fetched diffs, each
 * paired with whatever `playerView` the transport has applied by then — and
 * the poller's stream fetch legitimately RACES the transport's view apply.
 * The 2026-09-03 Research Outpost report lived entirely in that seam: the
 * server half was provably green while the viewer's console never presented
 * the band.
 *
 * Every scenario here drives the REAL game through the REAL doors
 * (takeAction → replayBatch → process/drainBatchTail — byte-identical to the
 * console submit routes), captures REAL `Server.getPlayerModel` snapshots and
 * REAL route payloads at each moment in time, and feeds them to the REAL
 * ingest module (`applyNotificationDiff` — the code NotificationLayer runs).
 * Nothing in the delivery path is mocked or re-implemented.
 */

import {consumerSnapshot as snapshot, ingest, presented, freshConsumer, logsPayload} from './consumerHarness';

/** The full recipient-semantics battery for the ONE delivered Tharsis band. */
function assertTharsisBand(rootId: number, ownerColor: Color, actorColor: Color): void {
  const bands = presented().filter((m) => m.correlationId === rootId);
  expect(bands.length,
    `exactly ONE notification for the builder's action reached the owner's consumer ` +
    `(transient: ${notificationState.transient.map((m) => m.id).join(',') || 'none'}; ` +
    `queue: ${notificationState.queue.map((m) => m.id).join(',') || 'none'}; ` +
    `preparing: ${[...notificationState.preparing.keys()].join(',') || 'none'})`).eq(1);
  const band = bands[0];
  expect(band.sign, 'the owner reads it as a personal gain').eq('positive');
  expect(band.actor, 'the actor is the builder').eq(actorColor);
  expect(band.affects, 'the owner is in the structured affects list').contains(ownerColor);
  expect(band.viewerImpact?.gains, 'the delta is exactly +1 M€ production').deep.eq(
    [{icon: 'megacredits', text: '+1', production: true}]);
  expect(band.viewerImpact?.losses ?? []).deep.eq([]);
  const cause = band.viewerImpact?.causes[0];
  expect(cause?.origin, 'the «почему» names the owner\'s Tharsis Republic').deep.include({card: CardName.THARSIS_REPUBLIC});
  expect(cause?.own, 'the corp is the VIEWER\'s own').eq(true);
  expect(cause?.trigger).eq('tile-placed');
  expect(cause?.triggerTile).eq(TileType.CITY);
  // No hostile twin, no duplicate in any channel.
  expect(presented().filter((m) => m.kind === 'negative').length).eq(0);
}

describe('consumer delivery sequences (real ingest across real update boundaries)', () => {
  afterEach(() => {
    freshConsumer();
    resetDeliveryLedgersForTesting();
  });

  /**
   * The reported production scenario, end to end: player B plays
   * «Исследовательская станция» (Research Outpost, base #020) through the real
   * console door; the city placement rides the real deferred SelectSpace; the
   * owner's Tharsis Republic hook defers the +1 M€ production. Returns the
   * game plus the captured moments.
   */
  function researchOutpostScenario() {
    const [game, actorB, ownerA] = testGame(2);
    ownerA.playedCards.push(new TharsisRepublic());
    ownerA.production.override({megacredits: 0});

    const outpost = new ResearchOutpost();
    actorB.cardsInHand = [outpost];
    actorB.megaCredits = 30;

    // The owner's console session is live from before the play.
    const preplay = snapshot(game, ownerA);

    actorB.takeAction();
    const menu = cast(actorB.getWaitingFor(), OrOptions);
    const idx = menu.options.findIndex((o) => o.title === 'Play project card');
    expect(idx, 'the play-project-card option exists').greaterThan(-1);
    // The REAL console play door (submitBatch → replayBatch).
    replayBatch(actorB, [{
      type: 'or',
      index: idx,
      response: {type: 'projectCard', card: outpost.name, payment: Payment.of({megacredits: actorB.getCardCost(outpost)})},
    }]);

    const rootId = game.events.events.find((e) =>
      e.type === 'action' && e.source !== undefined && 'card' in e.source && e.source.card === CardName.RESEARCH_OUTPOST)?.correlationId;
    expect(rootId, 'the play rooted an action chain').is.not.undefined;

    // B is now choosing the isolated cell — the owner's client observes this
    // OPEN moment (view + streams agree: the chain is open).
    const midPrompt = snapshot(game, ownerA);
    expect(midPrompt.view.game.openEventCorrelations, 'the pending placement keeps the chain open').contains(rootId);

    // B commits the cell through the REAL single-input route (process +
    // drainBatchTail — exactly ApiPlayerInput).
    const placement = cast(actorB.getWaitingFor(), SelectSpace);
    actorB.process({type: 'space', spaceId: placement.spaces[0].id});
    drainBatchTail(actorB);

    // The mutation is real: city placed, the owner's production rose by 1.
    expect(game.board.spaces.some((s) => s.tile?.tileType === TileType.CITY && s.player?.id === actorB.id), 'the city stands').eq(true);
    expect(ownerA.production.megacredits, 'Tharsis paid exactly +1 M€ production').eq(1);

    const settled = snapshot(game, ownerA);
    expect(settled.view.game.openEventCorrelations, 'the chain closed with the placement').does.not.contain(rootId);

    return {game, actorB, ownerA, rootId: rootId!, preplay, midPrompt, settled};
  }

  it('R1 — THE PRODUCTION SEQUENCE: a stream fetch that races the view apply must not freeze the band in PREPARING', () => {
    const {actorB, ownerA, rootId, preplay, midPrompt, settled} = researchOutpostScenario();
    freshConsumer();
    let now = 1_000;

    // The owner's session has been running since before the play.
    ingest(preplay.view, preplay, now); // initial silent seed (empty streams)
    ingest(midPrompt.view, midPrompt, now += 1_000); // the play arrives; chain open → atomic gate holds
    expect(presented().filter((m) => m.correlationId === rootId).length,
      'the atomic gate holds the half-story while B picks the cell').eq(0);
    expect(notificationState.preparing.has(rootId), 'the model waits in PREPARING').eq(true);

    // ⚡ The race the live console hits on every foreign placement: the WS wake
    // fires the layer's poller, which fetches the CLOSED streams while the
    // transport has not yet applied the new playerView — fresh streams, stale
    // open-correlations.
    ingest(midPrompt.view, settled, now += 1_000);

    // A beat later the transport applies the fresh view; the streams have not
    // changed since the race pass (same lengths ⇒ same ingest signature).
    ingest(settled.view, settled, now += 1_000);

    // THE CONTRACT: the chain is closed, the streams are complete — the owner
    // must now hold exactly one complete positive band.
    assertTharsisBand(rootId, ownerA.color, actorB.color);
  });

  /*
   * #282 — THE FIELD's RACE AT THE CEILING (a real campaign evening: «correlation 657 stayed open for over 90000ms —
   * releasing its prepared notification anyway (leaked open chain?) — held by unknown (no holders in the last read)»).
   * The seat thought over its prompt for a minute and a half; the answer closed the chain; the realtime wake started the
   * events read and the view fetch at once, and the pass ran on the fresh read against the OLD view. The union held the
   * chain under no name, the ceiling counted the player's minute and a half, and the card was released as a leak — one
   * view early, with a defect line that was no leak at all.
   */
  it('R1c — a chain the player held past the ceiling, closed by the wake, waits for the view BY NAME — never released as a leak (#282)', () => {
    const {actorB, ownerA, rootId, preplay, midPrompt, settled} = researchOutpostScenario();
    freshConsumer();
    const warns: Array<string> = [];
    const original = console.warn;
    console.warn = (...args: Array<unknown>) => warns.push(args.map(String).join(' '));
    try {
      let now = 1_000;
      ingest(preplay.view, preplay, now);
      ingest(midPrompt.view, midPrompt, now += 1_000); // the play: the chain open, held by B's prompt (the server names it)
      ingest(midPrompt.view, midPrompt, now += 80_000); // B thinks — the poller's reads find the same question
      // ⚡ The wake, past the ceiling of the chain's FIRST hold: the read is closed, the view is the old one.
      ingest(midPrompt.view, settled, now += PREPARING_MAX_MS - 70_000);
      expect(warns.filter((w) => w.includes(`correlation ${rootId} stayed open`)), 'no leak is said of a view on its way').to.deep.equal([]);
      expect(warns.filter((w) => w.includes('[invariant]')), 'and the chain had a name all along').to.deep.equal([]);
      expect(notificationState.preparing.has(rootId), 'held for the view that carries the payout').eq(true);
      expect(presented().filter((m) => m.correlationId === rootId).length, 'not presented one view early').eq(0);
      // The transport applies the view the read already knew: the band, once, whole.
      ingest(settled.view, settled, now += 1_000);
      assertTharsisBand(rootId, ownerA.color, actorB.color);
    } finally {
      console.warn = original;
    }
  });

  /*
   * …AND A VIEW THAT HAS NOTHING NEWER TO BRING HOLDS NOTHING (#282, the latent road): a chain that closes without a log
   * line leaves `gameAge` where it was, so the transport never fetches another view, and a stale open-set at the read's
   * own version held the chain to the ceiling every time. At the same version the read decides alone.
   */
  it('R1d — an applied view at the READ\'s own version holds nothing: the chain the read closed is released at once (#282)', () => {
    const {actorB, ownerA, rootId, preplay, midPrompt, settled} = researchOutpostScenario();
    freshConsumer();
    let now = 1_000;
    ingest(preplay.view, preplay, now);
    ingest(midPrompt.view, midPrompt, now += 1_000);
    // A view at the read's version that still lists the chain open (what the transport keeps when no line was written).
    const stale = {...midPrompt.view, game: {...midPrompt.view.game, gameAge: settled.view.game.gameAge, undoCount: settled.view.game.undoCount}};
    ingest(stale, settled, now += 1_000);
    assertTharsisBand(rootId, ownerA.color, actorB.color);
  });

  it('R2 — the PREPARING ceiling must be honoured even when the streams stay quiet (degraded mode: no meta open-set)', () => {
    const {rootId, preplay, midPrompt, settled} = researchOutpostScenario();
    freshConsumer();
    let now = 1_000;
    ingest(preplay.view, preplay, now);
    ingest(midPrompt.view, midPrompt, now += 1_000);
    // DEGRADED MODE: an older server without the coherent meta open-set — the
    // layer falls back to the playerView's copy, which is stale-open here, so
    // the race pass stashes a complete model.
    const degraded = {messages: settled.messages, events: settled.events};
    ingest(midPrompt.view, degraded, now += 1_000);
    expect(notificationState.preparing.has(rootId)).eq(true);

    // The game goes quiet (B is thinking); the poller keeps re-fetching the
    // SAME streams with the SAME stale view far past the bounded ceiling. A
    // held chain must never be swallowed forever.
    for (const quietUntil = now + PREPARING_MAX_MS + 1_000; now < quietUntil;) {
      ingest(midPrompt.view, degraded, now += 20_000);
    }
    expect(presented().filter((m) => m.correlationId === rootId).length,
      'the bounded PREPARING ceiling released the band').eq(1);
  });

  /*
   * THE NETWORK OUT IS NO LEAK (the pilot's game 315213, 2026-12-28). The read has the closed chain, the applied view is one behind — and for a minute and a half
   * nothing is heard of the server. The first read after it found the hold older than the ceiling, said «leaked open chain? — held by view-behind», and told the
   * card one view apply before the payout it was held for.
   */
  it('R2b — a chain held for the view across an OUTAGE is told whole, once the view comes: the silence is not the chain\'s time', () => {
    const {actorB, ownerA, rootId, preplay, midPrompt, settled} = researchOutpostScenario();
    freshConsumer();
    const warns: Array<string> = [];
    const original = console.warn;
    console.warn = (...args: Array<unknown>) => warns.push(args.map(String).join(' '));
    try {
      let now = 1_000;
      ingest(preplay.view, preplay, now);
      ingest(midPrompt.view, midPrompt, now += 1_000);
      ingest(midPrompt.view, settled, now += 1_000);
      expect(notificationState.preparing.has(rootId), 'the premise: held for the view').eq(true);
      // The network is lost, and comes back: the feed reads first, the view is still the old one.
      ingest(midPrompt.view, settled, now += PREPARING_MAX_MS + 15_000);
      expect(warns.filter((w) => w.includes('stayed open')), 'the outage is no leak').to.deep.equal([]);
      expect(presented().filter((m) => m.correlationId === rootId).length, 'and nothing is told by halves').eq(0);
      ingest(settled.view, settled, now += 1_000);
      assertTharsisBand(rootId, ownerA.color, actorB.color);
    } finally {
      console.warn = original;
    }
  });

  it('R3 — a RECONNECT while the actor picks the cell must not swallow the payout that lands after the seed', () => {
    const {actorB, ownerA, rootId, midPrompt, settled} = researchOutpostScenario();
    freshConsumer();
    let now = 1_000;

    // The owner's console (re)connects mid-prompt: the first seed observes the
    // OPEN chain. Its already-recorded part is old news; its FUTURE impacts —
    // the Tharsis payout that has not happened yet — are not.
    ingest(midPrompt.view, midPrompt, now); // first seed
    expect(presented().length, 'the seed itself presents nothing').eq(0);

    // B places; the owner's client observes the settled state.
    ingest(settled.view, settled, now += 1_000);

    assertTharsisBand(rootId, ownerA.color, actorB.color);
  });

  it('R4 — the clean sequence (view and streams advance together) delivers exactly one band', () => {
    const {actorB, ownerA, rootId, preplay, midPrompt, settled} = researchOutpostScenario();
    freshConsumer();
    let now = 1_000;
    ingest(preplay.view, preplay, now);
    ingest(midPrompt.view, midPrompt, now += 1_000);
    ingest(settled.view, settled, now += 1_000);
    assertTharsisBand(rootId, ownerA.color, actorB.color);
    // Re-ingesting the same settled state never duplicates.
    ingest(settled.view, settled, now += 1_000);
    expect(presented().filter((m) => m.correlationId === rootId).length).eq(1);
  });

  it('R5 — the ACTOR\'s own consumer never hears the foreign corp\'s payout as its own gain', () => {
    const {game, actorB, rootId, settled} = researchOutpostScenario();
    freshConsumer();
    let now = 1_000;
    // B's own console across the same moments (B's view of the same game).
    const settledB = {view: Server.getPlayerModel(actorB), messages: logsPayload(game, actorB, settled.view.game.generation), events: settled.events};
    ingest(settledB.view, settledB, now); // first seed
    ingest(settledB.view, settledB, now += 1_000);
    expect(presented().filter((m) => m.correlationId === rootId).length,
      'the actor\'s own ordinary action never presents on their screen').eq(0);
  });

  /**
   * THE SECOND PRODUCTION REPORT (2026-09-04): player A opens the game with
   * «Rover Construction» («Создание вездехода»); player B's Tharsis Republic
   * owes its MANDATORY FIRST ACTION (place a city) and performs it on their
   * first turn. Same born-open chain topology as a card play — the chain roots
   * at the first-action pick and stays open across the SelectSpace — but a
   * DIFFERENT door (`Player.takeAction`'s pendingInitialActions branch,
   * category 'corporation-action'), which no scenario had ever driven: the
   * door census's proof string even claimed «corp actions in scope are
   * self-only today». The Rover payout (+2 M€ to A) is the counter-example.
   */
  function corpFirstActionScenario() {
    const [game, ownerA, actorB] = testGame(2);
    ownerA.megaCredits = 10;
    ownerA.playCard(new RoverConstruction()); // A's own first play (real door)

    const tharsis = new TharsisRepublic();
    actorB.playedCards.push(tharsis);
    actorB.pendingInitialActions.push(tharsis);

    const preplay = snapshot(game, ownerA);

    // B's first turn: the REAL mandatory first-action prompt.
    actorB.takeAction();
    const menu = cast(actorB.getWaitingFor(), OrOptions);
    expect(menu.startGamePrompt?.kind).eq('corporationInitialAction');
    actorB.process({type: 'or', index: 0, response: {type: 'option'}});

    const rootId = game.events.events.find((e) =>
      e.type === 'action' && e.category === 'corporation-action')?.correlationId;
    expect(rootId, 'the first action rooted a scoped chain').is.not.undefined;

    const midPrompt = snapshot(game, ownerA);
    expect(midPrompt.view.game.openEventCorrelations, 'the placement keeps the chain open').contains(rootId);

    const placement = cast(actorB.getWaitingFor(), SelectSpace);
    actorB.process({type: 'space', spaceId: placement.spaces[0].id});
    drainBatchTail(actorB);

    expect(ownerA.megaCredits, 'Rover Construction paid A exactly +2 M€').eq(12);
    const settled = snapshot(game, ownerA);
    expect(settled.view.game.openEventCorrelations).does.not.contain(rootId);
    return {game, ownerA, actorB, rootId: rootId!, preplay, midPrompt, settled};
  }

  function assertRoverBand(rootId: number, ownerColor: Color, actorColor: Color): void {
    const bands = presented().filter((m) => m.correlationId === rootId);
    expect(bands.length,
      `exactly ONE notification for the first action reached the Rover owner ` +
      `(preparing: ${[...notificationState.preparing.keys()].join(',') || 'none'})`).eq(1);
    const band = bands[0];
    expect(band.sign).eq('positive');
    expect(band.actor, 'the actor is the corp owner performing the first action').eq(actorColor);
    expect(band.affects).contains(ownerColor);
    expect(band.viewerImpact?.gains).deep.eq([{icon: 'megacredits', text: '+2'}]);
    const cause = band.viewerImpact?.causes[0];
    expect(cause?.origin, 'the «почему» names the viewer\'s own Rover Construction').deep.include({card: CardName.ROVER_CONSTRUCTION});
    expect(cause?.own).eq(true);
    expect(cause?.trigger).eq('tile-placed');
    expect(cause?.triggerTile).eq(TileType.CITY);
  }

  it('F1 — corp FIRST ACTION city (clean sequence): the Rover owner hears the +2 M€', () => {
    const {ownerA, actorB, rootId, preplay, midPrompt, settled} = corpFirstActionScenario();
    freshConsumer();
    let now = 1_000;
    ingest(preplay.view, preplay, now);
    ingest(midPrompt.view, midPrompt, now += 1_000);
    ingest(settled.view, settled, now += 1_000);
    assertRoverBand(rootId, ownerA.color, actorB.color);
  });

  it('F2 — corp FIRST ACTION city through the RACE boundary (fresh streams, stale view) still delivers', () => {
    const {ownerA, actorB, rootId, preplay, midPrompt, settled} = corpFirstActionScenario();
    freshConsumer();
    let now = 1_000;
    ingest(preplay.view, preplay, now);
    ingest(midPrompt.view, midPrompt, now += 1_000);
    ingest(midPrompt.view, settled, now += 1_000); // poller beats the transport
    ingest(settled.view, settled, now += 1_000); // same signature — must still release
    assertRoverBand(rootId, ownerA.color, actorB.color);
  });

  it('F3 — a RECONNECT while the corp owner picks the first-action cell must not swallow the Rover payout', () => {
    const {ownerA, actorB, rootId, midPrompt, settled} = corpFirstActionScenario();
    freshConsumer();
    let now = 1_000;
    ingest(midPrompt.view, midPrompt, now); // first seed observes the OPEN chain
    ingest(settled.view, settled, now += 1_000);
    assertRoverBand(rootId, ownerA.color, actorB.color);
  });

  /**
   * G — THE THREE-SOURCE COHERENCE FAMILY (the 2026-09-04 second report on a
   * FIXED build). The layer's inputs come from THREE independent moments: the
   * logs fetch, the events fetch (two concurrent HTTP requests that can land
   * on either side of a server transaction) and `openEventCorrelations` off
   * the transport's playerView. A skewed triple used to release a NEUTRAL
   * band prematurely: the chain's journal header was present, its events (or
   * the open-set entry) were not, the model froze on presentation — and the
   * gain that arrived one transaction later had no channel left (the queued-
   * upgrade net only touches the QUEUE; the standalone fallback diff is
   * loss-only). A LOSS survived that skew; a GAIN vanished.
   */
  it('G1 — logs AHEAD of events (header without chain): the band must wait, not release neutral', () => {
    const {ownerA, actorB, rootId, preplay, midPrompt, settled} = corpFirstActionScenario();
    freshConsumer();
    let now = 1_000;
    ingest(preplay.view, preplay, now);
    // The skewed fetch pair: the LOGS response was handled after B's pick
    // (the «took the first action» header is in), the EVENTS response before
    // it (no chain events, and the open-set coherent with them has no Y).
    ingest(preplay.view, {messages: midPrompt.messages, events: preplay.events, openEventCorrelations: preplay.openEventCorrelations}, now += 1_000);
    ingest(settled.view, settled, now += 1_000);
    assertRoverBand(rootId, ownerA.color, actorB.color);
  });

  /* G1's guard has a precise limit: a skew is possible only while the events read PRE-DATES the chain (a chain's id IS
   * its root event's id). A payload already carrying a NEWER event was read after that root: a header whose chain
   * holds no event there has none coming — release, never the 90 s ceiling (field 2026-10-25, «correlation 1172 stayed
   * open … held by unknown» — a planetary event nested in a card play, its root event stamped with the play's chain). */
  it('G1b — a header with NO events in a payload NEWER than its root is not a skew: it is not held to the ceiling', () => {
    const [game, viewer, actor] = testGame(2);
    freshConsumer();
    let now = 1_000;
    const pre = snapshot(game, viewer);
    ingest(pre.view, pre, now);
    game.events.beginAction(actor, {kind: 'card', card: CardName.RESEARCH_OUTPOST, owner: actor.color}, {category: 'card-play'});
    game.log('${0} played ${1}', (b) => b.player(actor).cardName(CardName.RESEARCH_OUTPOST));
    const root = game.events.captureContext()!.rootId!;
    game.events.endScope();
    // A LATER chain of another seat: its events are newer than the first chain's root.
    game.events.beginAction(viewer, {kind: 'card', card: CardName.ROVER_CONSTRUCTION, owner: viewer.color}, {category: 'card-play'});
    viewer.stock.add('megacredits' as never, 2);
    game.events.endScope();
    const post = snapshot(game, viewer);
    // The first chain's events are absent from the payload (what the field's header-only chain looked like).
    const events = post.events.filter((e) => e.correlationId !== root);
    expect(events.some((e) => e.id > root), 'the payload carries an event newer than the root of the header').to.eq(true);
    ingest(post.view, {messages: post.messages, events, openEventCorrelations: post.openEventCorrelations}, now += 1_000);
    expect(notificationState.preparing.has(root), 'not held as a skew — no event of this chain can still be on its way').to.eq(false);
  });

  /*
   * …AND A SKEW LASTS ONE PAIR OF READS (freeze zero, 2026-11-18 — the bottle's monkey on `parliament-heat-enacted`:
   * a table restored with a journal and an EMPTY event stream, «correlation 9 stayed open for over 90000ms … held by
   * unknown»). G1b's limit needs a newer event in the payload; a payload with no event at all gave the guard the same
   * answer on every pass, so the header stood for the whole ceiling and was then presented, a minute and a half late,
   * as news. The reads that FOLLOW the first sighting were made after the header was read: a chain still event-less
   * in them has no events.
   */
  const headerWithNoEvents = (): {game: ReturnType<typeof testGame>[0], viewer: ReturnType<typeof testGame>[1], root: number} => {
    const [game, viewer, actor] = testGame(2);
    game.events.beginAction(actor, {kind: 'card', card: CardName.RESEARCH_OUTPOST, owner: actor.color}, {category: 'card-play'});
    game.log('${0} played ${1}', (b) => b.player(actor).cardName(CardName.RESEARCH_OUTPOST));
    const root = game.events.captureContext()!.rootId!;
    game.events.endScope();
    return {game, viewer, root};
  };
  const eventless = (game: ReturnType<typeof testGame>[0], viewer: ReturnType<typeof testGame>[1], root: number) => {
    const read = snapshot(game, viewer);
    const events = read.events.filter((e) => e.correlationId !== root);
    expect(events.every((e) => e.id < root), 'no event of the payload is newer than the header\'s root (G1b\'s limit does not apply)').to.eq(true);
    return {view: read.view, streams: {messages: read.messages, events, openEventCorrelations: read.openEventCorrelations}};
  };

  it('G1c — a LIVE header whose chain has no event at all is held for the confirming reads, never for the ceiling', () => {
    const [game, viewer, actor] = testGame(2);
    freshConsumer();
    const warned: Array<string> = [];
    const realWarn = console.warn;
    console.warn = (...args: Array<unknown>) => warned.push(args.map(String).join(' '));
    try {
      let now = 1_000;
      const pre = snapshot(game, viewer);
      ingest(pre.view, pre, now);
      game.events.beginAction(actor, {kind: 'card', card: CardName.RESEARCH_OUTPOST, owner: actor.color}, {category: 'card-play'});
      game.log('${0} played ${1}', (b) => b.player(actor).cardName(CardName.RESEARCH_OUTPOST));
      const root = game.events.captureContext()!.rootId!;
      game.events.endScope();
      const {view, streams} = eventless(game, viewer, root);
      ingest(view, streams, now += 2_200);
      expect(notificationState.preparing.has(root), 'the first sighting may be a skewed pair: held').to.eq(true);
      // The same streams, read again (the poller) — each read confirms; the last one settles.
      for (let read = 1; read < SKEW_CONFIRM_READS; read++) {
        ingest(view, streams, now += 2_200);
        expect(notificationState.preparing.has(root), `confirming read ${read}: still held`).to.eq(true);
      }
      ingest(view, streams, now += 2_200);
      expect(notificationState.preparing.has(root), 'settled: a chain event-less in the reads that followed has no events').to.eq(false);
      expect(now, 'seconds, not the ceiling').to.be.lessThan(PREPARING_MAX_MS / 4);
      ingest(view, streams, now += PREPARING_MAX_MS + 1_000);
      expect(warned.filter((line) => line.includes('stayed open')), 'the ceiling never has to speak').to.deep.eq([]);
    } finally {
      console.warn = realWarn;
    }
  });

  it('G1d — the same header found AT THE SILENT SEED is old news: settled by the reads that follow (the log growing between them), it is never presented', () => {
    const {game, viewer, root} = headerWithNoEvents();
    freshConsumer();
    let now = 1_000;
    const seed = eventless(game, viewer, root);
    ingest(seed.view, seed.streams, now);
    expect(notificationState.preparing.has(root), 'at the seed it may be a skewed pair of a live action: stashed').to.eq(true);
    for (let read = 1; read <= SKEW_CONFIRM_READS; read++) {
      // (Another line of the journal each time: every pass is a FULL one — the rebuild's road, not the equal-signature one.)
      game.log('a line of the journal');
      const next = eventless(game, viewer, root);
      ingest(next.view, next.streams, now += 2_200);
    }
    expect(notificationState.preparing.has(root), 'settled').to.eq(false);
    expect(presented().filter((m) => m.correlationId === root), 'the feed does not replay what the journal keeps').to.deep.eq([]);
    // …and it stays settled: a later read does not take it up again.
    game.log('one more line');
    const later = eventless(game, viewer, root);
    ingest(later.view, later.streams, now += 2_200);
    expect(notificationState.preparing.has(root)).to.eq(false);
    expect(presented().filter((m) => m.correlationId === root)).to.deep.eq([]);
  });

  it('G1e — a header skewed AT THE SEED whose events arrive with the next read is a live action: it presents, complete', () => {
    const {game, viewer, root} = headerWithNoEvents();
    freshConsumer();
    let now = 1_000;
    const seed = eventless(game, viewer, root);
    ingest(seed.view, seed.streams, now);
    expect(notificationState.preparing.has(root)).to.eq(true);
    const whole = snapshot(game, viewer);
    expect(whole.events.some((e) => e.correlationId === root), 'the chain has events of its own').to.eq(true);
    ingest(whole.view, whole, now += 2_200);
    expect(notificationState.preparing.has(root), 'the events caught up: released').to.eq(false);
  });

  it('G2 — a STALE view open-set with fresh streams must not bypass the atomic gate (the open-set rides the events read)', () => {
    const {ownerA, actorB, rootId, preplay, midPrompt, settled} = corpFirstActionScenario();
    freshConsumer();
    let now = 1_000;
    ingest(preplay.view, preplay, now);
    // The transport's view is from BEFORE the pick (its open-set has no Y),
    // while the streams are mid-prompt. The open-set that gates the release
    // must be the one captured WITH the events — never the older view's.
    ingest(preplay.view, midPrompt, now += 1_000);
    ingest(settled.view, settled, now += 1_000);
    assertRoverBand(rootId, ownerA.color, actorB.color);
  });

  it('G3 — an app RESTART after the chain closed (before the band presented) must not turn the payout into «old news»', () => {
    const {ownerA, actorB, rootId, preplay, midPrompt, settled} = corpFirstActionScenario();
    freshConsumer();
    const ledgerKey = ownerA.id;
    let now = 1_000;
    ingest(preplay.view, preplay, now, false, ledgerKey);
    ingest(midPrompt.view, midPrompt, now += 1_000, false, ledgerKey); // stashed, not yet presented
    // The device sleeps / the app restarts: all in-memory consumer state is
    // gone. The persistent delivery ledger is what must survive.
    freshConsumer();
    ingest(settled.view, settled, now += 60_000, false, ledgerKey); // first seed of the new session
    assertRoverBand(rootId, ownerA.color, actorB.color);
  });

  it('G4 — «show ordinary notifications» OFF must not silence a PERSONAL gain (losses are already exempt)', () => {
    const {ownerA, actorB, rootId, preplay, midPrompt, settled} = corpFirstActionScenario();
    freshConsumer();
    notificationState.settings.showNormal = false;
    try {
      let now = 1_000;
      ingest(preplay.view, preplay, now);
      ingest(midPrompt.view, midPrompt, now += 1_000);
      ingest(settled.view, settled, now += 1_000);
      assertRoverBand(rootId, ownerA.color, actorB.color);
    } finally {
      notificationState.settings.showNormal = true;
    }
  });
});
