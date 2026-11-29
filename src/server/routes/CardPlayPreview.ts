import * as responses from '../server/responses';
import {isPlayerId} from '../../common/Types';
import {Handler} from './Handler';
import {Context} from './IHandler';
import {Request} from '../Request';
import {Response} from '../Response';
import {CardName} from '../../common/cards/CardName';
import {previewableCard} from '../models/cardPlayPreview';
import {playPreviewWithTableQuestions} from '../models/tableQuestions';
import {tilesOfPlay} from '../models/effectForecast';
import {cardVictoryPointsAtPlay} from '../game/calculateVictoryPoints';
import {ParliamentHandler} from '../parliament/ParliamentHandler';

/**
 * READ-ONLY preview of PLAYING a project card, fetched by the client when the
 * "РАЗЫГРАТЬ КАРТУ" modal opens. Returns the card's on-play effects + the
 * interactive choice steps so the player makes every choice INSIDE the modal,
 * before the final batch submit. GET-only; NEVER mutates game state —
 * `cardPlayPreview()` only reads + builds plain models.
 *
 * The card is resolved from `getPlayableCards()` (the player's hand PLUS cards
 * hosted on Self-replicating Robots, filtered by `canPlay`) — NOT the tableau —
 * a play preview is for a card the player can play right now. A card that isn't
 * currently playable returns `notFound`, which correctly gates an illegal preview.
 *
 * Four START-OF-GAME sources resolve too — all played straight from the
 * opening ceremony (no play modal), all previewed by the console's start scene
 * so they carry the same premium on-play reward beat:
 *   - PRELUDES in the player's own prelude hand;
 *   - a PRELUDE OFFERED BY THE LIVE PROMPT (the drew-N pick — New Partner /
 *     Valley Trust deal their candidates straight from the deck into the
 *     `preludeSelection` prompt, so they are in neither the prelude hand nor
 *     the tableau and the prompt is the only handle on them);
 *   - the CHOSEN but not-yet-played CORPORATION (`pickedCorporationCard` — the
 *     deferred `corporationPlay` window);
 *   - a corporation OFFERED BY THE LIVE PROMPT (Merger's `corporationSelection`
 *     — its dealt corps are local to `bespokePlay`, so the ONLY honest handle
 *     is the prompt the server is showing this player right now; and the
 *     campaign's `corporationMerge` press, whose lineage corporations are built
 *     for that prompt alone).
 * All are the player's OWN cards (the id check above already authorized them),
 * the two prompt-sourced paths are gated on their explicit `startGamePrompt`
 * marker + the card type, and the preview is read-only — so this leaks nothing.
 */
export class CardPlayPreview extends Handler {
  public static readonly INSTANCE = new CardPlayPreview();

  private constructor() {
    super();
  }

  public override async get(req: Request, res: Response, ctx: Context): Promise<void> {
    const playerId = ctx.url.searchParams.get('id');
    const cardName = ctx.url.searchParams.get('card');
    // A play THROUGH an enacted law (RX36 Live Experiments — «play a card ignoring all global requirements»): the
    // preview is read with the law's waiver standing, for the law named and only while its action is the seat's.
    const law = ctx.url.searchParams.get('law');
    if (playerId === null || cardName === null) {
      responses.badRequest(req, res, 'missing id or card parameter');
      return;
    }
    if (!isPlayerId(playerId)) {
      responses.badRequest(req, res, 'invalid player id');
      return;
    }
    const game = await ctx.gameLoader.getGame(playerId);
    if (game === undefined) {
      responses.notFound(req, res, 'game not found');
      return;
    }
    try {
      const player = game.getPlayerById(playerId);
      if (!this.isUser(player.user, ctx)) {
        responses.notAuthorized(req, res);
        return;
      }
      const probe = law === null ? undefined : ParliamentHandler.resolutionPlayProbe(player, law);
      const run = probe ?? (<T>(fn: () => T): T => fn());
      const built = run(() => {
        const card = previewableCard(player, cardName as CardName);
        if (card === undefined) {
          return undefined;
        }
        const preview = playPreviewWithTableQuestions(player, card);
        return {...preview, cardVictoryPoints: cardVictoryPointsAtPlay(player, card, tilesOfPlay(player, card, preview))};
      });
      if (built === undefined) {
        // Expired subject, not an error — see `responses.noPreview`.
        responses.noPreview(res, 'playable card not found');
        return;
      }
      // THE EFFECT FORECAST rides INSIDE the preview (same route, same cache,
      // same version key — zero new requests): what the rest of the table does
      // in answer to this play, computed by the same code the live hooks read.
      // The card's own VP projection rides the same way (a «per tags» card, or
      // «per own city of a named place» counted over the tiles THIS play puts
      // down — the forecast's own list; see `cardVictoryPointsAtPlay`).
      // The table's QUESTIONS ride it too (TR51 — `models/tableQuestions.ts`): a reaction that asks the player is one
      // more step of the composer, answered before the press and posted in the play's one batch.
      responses.writeJson(res, ctx, built);
    } catch (err) {
      console.warn(`unable to build card play preview for ${playerId}`, err);
      responses.notFound(req, res, 'player not found');
    }
  }
}
