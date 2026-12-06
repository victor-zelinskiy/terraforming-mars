import * as responses from '../server/responses';
import {Handler} from './Handler';
import {Context} from './IHandler';
import {isPlayerId, isSpectatorId} from '../../common/Types';
import {Request} from '../Request';
import {Response} from '../Response';
import {GameEvent} from '../../common/events/GameEvent';

/**
 * Bounded data bridge for the premium journal's event-driven children. Returns
 * ONLY the structured {@link GameEvent}s of the REQUESTED generation (sliced
 * exactly like `/api/game/logs`), so the client can render children as
 * source → impact without ever pulling the full game-long event stream.
 *
 * The in-scope event types are public economy facts (resource/production/
 * card-resource/TR/draw/discount/payment/tile/effect-triggered/copied-action),
 * so no per-player redaction is needed — unlike text logs, no GameEvent is
 * reserved-for a single player. The one event that names CARDS, `deck-searched`
 * (PL-033), names only a SEARCH's thrown-away cards — public by the rules, the
 * public log line names them too; a plain private draw never records one.
 */
export class ApiGameJournalEvents extends Handler {
  public static readonly INSTANCE = new ApiGameJournalEvents();
  private constructor() {
    super();
  }

  public override async get(req: Request, res: Response, ctx: Context): Promise<void> {
    const id = ctx.url.searchParams.get('id');
    if (!id) {
      responses.badRequest(req, res, 'missing id parameter');
      return;
    }
    if (!isPlayerId(id) && !isSpectatorId(id)) {
      responses.badRequest(req, res, 'invalid player id');
      return;
    }
    const game = await ctx.gameLoader.getGame(id);
    if (game === undefined) {
      responses.notFound(req, res, 'game not found');
      return;
    }
    const generation = ctx.url.searchParams.get('generation');
    // `resource-payment` events are ANALYTICS-only for the Эффекты overlay (a card
    // resource spent as M€, attributed to the source card for its "used as payment"
    // stat). The actual spend is ALREADY shown in the journal's "Оплата" row, so
    // these would duplicate it / mislead (e.g. "Углеродные наносистемы → −12 M€").
    // The overlay uses a SEPARATE route (`/api/game/effect-stats`), so excluding
    // them here doesn't affect it. `payment-bonus` (steel/titanium worth more) and
    // `colony-track` (Trading Colony advancing a track — already logged as text)
    // are likewise overlay-analytics only and excluded for the same reason.
    const ANALYTICS_ONLY_TAGS = ['resource-payment', 'payment-bonus', 'colony-track', 'trade-discount', 'global-parameter', 'reveal'] as const;
    const generationNumber = generation === null ? NaN : Number(generation);
    let events: ReadonlyArray<GameEvent> = [];
    if (generation !== null) {
      // Events append chronologically, so `generation` is non-decreasing —
      // find the requested generation's window from the END instead of
      // filtering the whole stream. The hot request is the CURRENT generation
      // (the notification layer polls it), which sits at the tail; the old
      // full-stream filter cost O(total events) per poll, growing all game.
      const all = game.events.events;
      let end = all.length;
      while (end > 0 && all[end - 1].generation > generationNumber) {
        end--;
      }
      let start = end;
      while (start > 0 && all[start - 1].generation === generationNumber) {
        start--;
      }
      events = all.slice(start, end).filter((e) =>
        !ANALYTICS_ONLY_TAGS.some((t) => e.tags?.includes(t) === true));
    }
    // meta=1 — the notification layer's COHERENT pair: the open-correlation
    // set captured in the SAME read as the events. The layer's three inputs
    // (logs, events, the playerView's open-set) otherwise come from three
    // different moments, and an open-set older than the events let a chain
    // release before its payout arrived (the 2026-09-04 stream-skew audit).
    // The bare-array response stays for older clients.
    if (ctx.url.searchParams.get('meta') === '1') {
      // The HOLDERS ride along (diagnostics): a chain that outlives the client's ceiling names what kept it open.
      // …and the read's VERSION (#282): the client's applied view may be older than this read — a chain this read closed
      // is held for the view only while the view is behind it, never by a view that has nothing newer to bring.
      responses.writeJson(res, ctx, {
        events, openEventCorrelations: game.openEventCorrelations(), openEventCorrelationHolders: game.openEventCorrelationHolders(),
        gameAge: game.gameAge, undoCount: game.undoCount,
      });
      return;
    }
    responses.writeJson(res, ctx, events);
  }
}
