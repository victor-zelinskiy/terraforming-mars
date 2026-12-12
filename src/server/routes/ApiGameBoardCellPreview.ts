import * as responses from '../server/responses';
import {Handler} from './Handler';
import {Context} from './IHandler';
import {isPlayerId, isSpectatorId, isSpaceId} from '../../common/Types';
import {Request} from '../Request';
import {Response} from '../Response';
import {Color, PLAYER_COLORS} from '../../common/Color';
import {CanAffordOptions, IPlayer} from '../IPlayer';
import {boardCellInfo, boardCellPreviewFor} from '../boards/BoardInformationEngine';
import {previewableCard} from '../models/cardPlayPreview';
import {isIProjectCard} from '../cards/IProjectCard';
import {CardType} from '../../common/cards/CardType';
import {BoardPlacementKind} from '../../common/boards/BoardInformationFacts';
import {TileType} from '../../common/TileType';
import {CardName} from '../../common/cards/CardName';
import {PlacementEffect} from '../../common/models/PlayerInputModel';
import {Space} from '../boards/Space';
import {movableCities} from '../boards/cityMove';
import {movableOceans} from '../boards/oceanMove';

const PLACEMENT_KINDS: ReadonlyArray<BoardPlacementKind> = [
  'land', 'ocean', 'greenery', 'city', 'away-from-cities', 'isolated',
  'volcanic', 'upgradeable-ocean', 'upgradeable-ocean-new-holland', 'city-tier', 'ocean-removal', 'city-move', 'ocean-move',
  'city-over-ocean',
];

const PLACEMENT_EFFECTS: ReadonlyArray<PlacementEffect> = ['tile', 'bonus-only', 'marker', 'remove', 'move'];

const CARD_NAMES: ReadonlySet<string> = new Set(Object.values(CardName));

function isCardName(value: string): value is CardName {
  return CARD_NAMES.has(value);
}

/**
 * The unpaid card's own affordability plan for a STAGED placement request, or
 * undefined when the gate fails (the perspective player is not the requester,
 * or `card` does not name one of their currently previewable, cost-bearing
 * project cards — preludes and corporations have no price to fold in, mirroring
 * `cardPlayPreview.stagedForBehavior`). Read-only.
 */
function stagedCanAffordOptions(player: IPlayer, requesterId: string, card: CardName | undefined): CanAffordOptions | undefined {
  if (card === undefined || player.id !== requesterId) {
    return undefined;
  }
  const previewable = previewableCard(player, card);
  if (previewable === undefined || !isIProjectCard(previewable) || previewable.type === CardType.PRELUDE) {
    return undefined;
  }
  return player.affordOptionsForCard(previewable);
}

/**
 * Bounded read-only bridge for the premium BoardInformation layer. Returns the
 * explainable facts for ONE cell — `BoardCellInfo` (hover, no `kind`) or
 * `BoardPlacementPreview` (active placement, with `kind`). Deterministic; NEVER
 * mutates game state (`BoardInformationEngine` only reads + builds plain models).
 *
 * `id` is the VIEWER's own player/spectator id (auth, like every other game
 * route). `color` picks WHOSE perspective the facts are computed for (the
 * displayed player / the placing player) — defaults to the requesting player.
 * The board is OPEN information, so any player's perspective is fetchable; no
 * per-player redaction is needed.
 */
export class ApiGameBoardCellPreview extends Handler {
  public static readonly INSTANCE = new ApiGameBoardCellPreview();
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
    const spaceId = ctx.url.searchParams.get('space');
    if (spaceId === null || !isSpaceId(spaceId)) {
      responses.badRequest(req, res, 'missing or invalid space parameter');
      return;
    }
    const game = await ctx.gameLoader.getGame(id);
    if (game === undefined) {
      responses.notFound(req, res, 'game not found');
      return;
    }

    const colorParam = ctx.url.searchParams.get('color');
    let player = (colorParam !== null && (PLAYER_COLORS as ReadonlyArray<string>).includes(colorParam)) ?
      game.players.find((p) => p.color === colorParam as Color) :
      (isPlayerId(id) ? game.players.find((p) => p.id === id) : undefined);
    if (player === undefined) {
      player = game.players[0];
    }
    if (player === undefined) {
      responses.notFound(req, res, 'player not found');
      return;
    }

    let space;
    try {
      space = game.board.getSpaceOrThrow(spaceId);
    } catch {
      // A space id that is not on THIS board (a hover carried across a game
      // switch) — expired subject, not an error. See `responses.noPreview`.
      responses.noPreview(res, 'space not on this board');
      return;
    }

    const kindParam = ctx.url.searchParams.get('kind');
    if (kindParam !== null && PLACEMENT_KINDS.includes(kindParam as BoardPlacementKind)) {
      // `cleared=1` → a remove-and-replace placement (KaguyaTech): the cell's
      // existing tile is removed before the new tile is placed, so the preview
      // grants the cell bonus + is shown as legal (see boardCellPreview).
      const cleared = ctx.url.searchParams.get('cleared') === '1';
      // `tile=<TileType>` → the concrete tile, so a composite over-ocean tile's
      // city VP can be shown (the placement kind alone can't identify it).
      const tileParam = ctx.url.searchParams.get('tile');
      const tileNum = tileParam === null ? NaN : Number(tileParam);
      const tileType = Number.isInteger(tileNum) && TileType[tileNum] !== undefined ?
        tileNum as TileType : undefined;
      // `card=<CardName>` → the card driving the placement (from
      // `SelectSpaceModel.sourceCard`), so its co-located `placementPreview` hook
      // can explain what IT does about this cell. Validated against the real card
      // registry — an unknown name simply yields no card facts, never a throw.
      const cardParam = ctx.url.searchParams.get('card');
      const sourceCard = cardParam !== null && isCardName(cardParam) ? cardParam : undefined;
      // `effect=<PlacementEffect>` → what picking this cell actually DOES
      // (`SelectSpaceModel.placementEffect`). Without it every prompt defaulted
      // to `'tile'` and a claim's cell promised the placement bonus, Ares
      // adjacency, VP and milestone progress that the commit grants to nobody.
      // An unknown value falls back to the default — never a throw.
      const effectParam = ctx.url.searchParams.get('effect');
      const placementEffect = effectParam !== null && PLACEMENT_EFFECTS.includes(effectParam as PlacementEffect) ?
        effectParam as PlacementEffect : undefined;
      // `staged=1` → a STAGED placement (docs/TILE_PLAY_STAGED_COMMIT.md): the
      // player picks the cell BEFORE paying for `card`, so affordability must
      // fold the card's own unpaid cost in (`affordOptionsForCard` — the exact
      // plan `StandardProjectPlacement` prices its pay-on-commit targets with).
      // Gated on the REQUESTING player's own currently-previewable project card
      // (the `previewableCard` gate the card-play-preview route uses — `color`
      // must not let anyone price a preview against another player's hand).
      // When the gate fails, answer exactly as without the flag: an expired
      // subject is not an error (see `responses.noPreview` doctrine).
      const canAffordOptions = ctx.url.searchParams.get('staged') === '1' ?
        stagedCanAffordOptions(player, id, sourceCard) : undefined;
      // `from=<spaceId>` → a MOVE's destination reading (`kind=city-move`,
      // Turmoil Redux TR14; `kind=ocean-move`, TR39): the cell the tile LEAVES,
      // `space` being the cell it would come to. Without it the same kind reads
      // `space` as the SOURCE — the tile under the cursor. The tile named is a
      // SUBJECT resolved against live state: once it can no longer move (the
      // board changed under a version-keyed prefetch) the answer is «no
      // preview», never an error.
      let movedFrom: Space | undefined;
      const fromParam = ctx.url.searchParams.get('from');
      if ((kindParam === 'city-move' || kindParam === 'ocean-move') && fromParam !== null) {
        if (!isSpaceId(fromParam)) {
          responses.badRequest(req, res, 'invalid from parameter');
          return;
        }
        movedFrom = game.board.spaces.find((candidate) => candidate.id === fromParam);
        const sources = kindParam === 'ocean-move' ? movableOceans(player, canAffordOptions) : movableCities(player, canAffordOptions);
        if (movedFrom === undefined || !sources.some((source) => source.from.id === fromParam)) {
          responses.noPreview(res, kindParam === 'ocean-move' ? 'the ocean named cannot move' : 'the city named cannot move');
          return;
        }
      }
      // `bonus=<N>` → the prompt's `printedBonusMultiplier` (TR79 Ferrus Academy's first city): the cell's printed
      // bonus pays N times on the commit. Bounded small integer; anything else reads as the default 1.
      const bonusParam = Number(ctx.url.searchParams.get('bonus'));
      const printedBonusMultiplier = Number.isInteger(bonusParam) && bonusParam > 1 && bonusParam <= 4 ? bonusParam : undefined;
      // `government=1` → the WORLD GOVERNMENT places the tile (P67 · GK — a card's action, staged before its press):
      // the cell pays nobody (`StagedPlacementModel.government`).
      const government = ctx.url.searchParams.get('government') === '1';
      // `credited=<color>` → this seat only CHOOSES the cell (`SelectSpaceModel.creditedTo` — Icy Impactors): the tile and
      // all it pays are that seat's, and the lines are addressed to it. An unknown colour reads as one's own tile.
      const creditedParam = ctx.url.searchParams.get('credited');
      const credited = game.players.find((p) => p.color === creditedParam) ?? player;
      responses.writeJson(res, ctx, boardCellPreviewFor(player, credited, space, kindParam as BoardPlacementKind,
        {cleared, tileType, sourceCard, placementEffect, canAffordOptions, movedFrom, printedBonusMultiplier, government}));
    } else {
      responses.writeJson(res, ctx, boardCellInfo(player, space));
    }
  }
}
