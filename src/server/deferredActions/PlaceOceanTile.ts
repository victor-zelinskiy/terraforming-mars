import {IPlayer} from '../IPlayer';
import {DeferredAction} from './DeferredAction';
import {Priority} from './Priority';
import {PlacementType} from '../boards/PlacementType';
import {Space} from '../boards/Space';
import {CardName} from '../../common/cards/CardName';
import {Message} from '../../common/logs/Message';
import {createMarsSelectSpace} from '../boards/marsSelectSpaceHelper';
import {AutomaTilePlacer} from '../automa/AutomaTilePlacer';
import {PlacementIllegalReason} from '../../common/inputs/PlacementIllegalReason';
import {PlacementContext} from '../../common/models/PlayerInputModel';
import {TileType} from '../../common/TileType';
import * as divertedGate from '../parliament/divertedTerraformingGate';
import {TerraformingOrigin} from '../parliament/resolutions/IResolution';
import {recordSkippedEffect} from './skippedEffect';
import {SKIP_REASON, skippedOcean} from '../cards/actionPreviews';

type Options = {
  title?: string | Message,
  on?: PlacementType,
  spaces?: ReadonlyArray<Space>,
  /** For Icy Impactors */
  creditedPlayer?: IPlayer,
  // Card-specific per-cell reason for cells excluded by a custom `spaces`
  // filter (e.g. PolderTech's "ocean must be adjacent to a greenery").
  customReasoner?: (space: Space) => PlacementIllegalReason | undefined,
  // Cancellability (pay-on-commit Aquifer standard project).
  placementContext?: PlacementContext,
  onCancel?: () => void,
  // The card that asks (so the preview can include its own space-dependent effect).
  sourceCard?: CardName,
  // The SAME action's later placements (the two-ocean cards: the FIRST prompt
  // announces the second) — see SelectSpace.followUpPlacements.
  followUpPlacements?: ReadonlyArray<{tileType?: TileType}>,
};

/** The default title of an `on: 'ocean'` prompt — exported so a staged ACTION
 *  preview (Aquifer Pumping, Water Import From Europa, Comet Aiming) can
 *  mirror the live prompt's title verbatim instead of copying the string. */
export const SELECT_OCEAN_SPACE_TITLE = 'Select space for ocean tile';

export class PlaceOceanTile extends DeferredAction<Space | undefined> {
  private creditedPlayer: IPlayer;
  constructor(
    player: IPlayer,
    private options: Options = {}) {
    super(player, Priority.PLACE_OCEAN_TILE);
    this.creditedPlayer = this.options.creditedPlayer ?? this.player;
  }

  public execute() {
    // Turmoil Redux (RX35): a law may REPLACE the ocean of the CREDITED player — asked FIRST, before the ceiling
    // (so Whales takes no animal: the ocean never reaches its no-ocean branch) and before any cell; the chain
    // continues as for «no ocean». A bot chooser (Icy Impactors) changes nothing: the credited seat is asked.
    if (divertedGate.divertTerraforming(this.creditedPlayer, {kind: 'tile', tile: 'ocean', count: 1}, this.origin())) {
      this.creditedPlayer.defer(this.cb(undefined));
      return undefined;
    }
    if (!this.player.game.canAddOcean()) {
      // NO SILENT LOSS, the live half: a CARD's ocean the board has no room for is named after the fact in the words
      // its preview used before the press (`OCEANS_MAXED_NOTE` / the partly-placed note — `skippedOcean`). Only a card's
      // ocean: the engine's own (the 0 °C bonus, a colony, a law, a global event) belongs to a story that names itself.
      if (this.options.sourceCard !== undefined) {
        recordSkippedEffect(this.creditedPlayer, SKIP_REASON.oceansMaxed, skippedOcean(1));
      }
      const whales = this.creditedPlayer.tableau.get(CardName.WHALES);
      if (whales !== undefined) {
        this.player.addResourceTo(whales, {qty: 1, log: true});
      }
      // The chain continues whether or not Whales paid (upstream 139f69b9c6).
      const input = this.cb(undefined);
      this.player?.defer(input);
      return undefined;
    }

    let title = this.options.title ?? this.getTitle('ocean');
    let availableSpaces: ReadonlyArray<Space> = [];
    let placementType: PlacementType | undefined;
    // The engine's derivation, re-asked on every read of the standing prompt (`SelectSpace.liveSpaces`); a card's
    // own pre-derived list keeps the generic occupancy rule.
    let derive: (() => ReadonlyArray<Space>) | undefined;
    if (this.options.spaces !== undefined) {
      availableSpaces = this.payable(this.options.spaces);
      // (A card's own list is an ocean's all the same: with no kind the board asks no dossier, and the player lays an ocean
      //  that says nothing of what it brings — PolderTECH Dutch's first action.)
      placementType = this.options.on ?? 'ocean';
    } else {
      const on = this.options?.on || 'ocean';
      // THE CELLS OF THE SEAT THE OCEAN IS FOR, whoever chooses among them: it is that seat's tile, and a Land Claim keeps a
      // cell for its owner alone — the chooser's own claim was offered for another's ocean and the pick made the engine throw,
      // while the claim of the seat itself was not offered at all (Icy Impactors; the engine fuzz, #519).
      // Oceans aren't subject to Ares hazard adjacency costs (upstream 2815fd6882).
      derive = () => this.payable(on === 'land' ?
        this.player.game.board.getAvailableSpacesOnLand(this.creditedPlayer, undefined, false) :
        on === 'ocean' ?
          this.player.game.board.getAvailableSpacesForOcean(this.creditedPlayer) :
          this.player.game.board.getAvailableSpacesForType(this.creditedPlayer, on));
      availableSpaces = derive();
      title = this.options?.title ?? this.getTitle(on);
      placementType = on;
    }

    // MarsBot cannot answer a SelectSpace (Icy Impactors: «first player chooses
    // where you must place it» with the bot as first player froze the game on
    // this prompt). The bot picks via its standard placement tiebreakers and
    // the ocean lands for the credited player in the same response.
    if (this.player.isMarsBot) {
      if (availableSpaces.length === 0) {
        this.player.defer(this.cb(undefined));
        return undefined;
      }
      const space = AutomaTilePlacer.breakTie(this.player.game, availableSpaces);
      this.player.game.log('${0} chose where ${1} must place an ocean', (b) =>
        b.player(this.player).player(this.creditedPlayer));
      this.creditedPlayer.game.addOcean(this.creditedPlayer, space);
      this.creditedPlayer.defer(this.cb(space));
      return undefined;
    }

    // AN OCEAN THE BOARD HAS NO CELL FOR IS SKIPPED, AND SAID — never a refusal. `SelectSpace` throws when it is built
    // over nothing, and this ocean is asked AFTER its card was paid and played: the answer was refused with the card
    // gone from the hand, its price taken and the rest of its chain left queued behind the restored question (the
    // engine fuzz, FREEZE ZERO stage 5 — seed 50926: Lake Marineris on a sea with no free cell and eight oceans of
    // nine). The chain continues as for «no ocean». A placement the seat may still CANCEL keeps the refusal: nothing
    // was paid yet (the Aquifer standard project pays on commit).
    if (availableSpaces.length === 0 && this.options.placementContext?.cancellable !== true) {
      const free = this.options.spaces ?? this.player.game.board.getAvailableSpacesForOcean(this.creditedPlayer);
      if (this.options.sourceCard !== undefined) {
        recordSkippedEffect(this.creditedPlayer,
          free.length > 0 ? SKIP_REASON.noPayableOceanSpace : SKIP_REASON.noOceanSpace, skippedOcean(1));
      } else if (free.length > 0) {
        // (No story of the engine's own oceans — a bonus, a colony, an event — knows that its seat could not pay.)
        this.player.game.log('${0} can pay for no ocean space: the ocean is skipped', (b) => b.player(this.creditedPlayer));
      }
      this.player.defer(this.cb(undefined));
      return undefined;
    }

    const prompt = createMarsSelectSpace(this.player, title, availableSpaces, {
      placementType,
      liveSpaces: derive,
      // An ocean can be placed `on: 'land'` (not just an ocean-reserved cell) —
      // `placementType` carries the eligibility kind, `tileType` the tile, so
      // the preview always reads the ocean parameter + TR bump.
      tileType: TileType.OCEAN,
      sourceCard: this.options.sourceCard,
      customReasoner: this.creditedPlayer === this.player ? this.options.customReasoner : (space) => this.payersReason(space),
      placementContext: this.options.placementContext,
      onCancel: this.options.onCancel,
      followUpPlacements: this.options.followUpPlacements,
    });
    if (this.creditedPlayer !== this.player) {
      prompt.creditedTo = this.creditedPlayer.color;
    }
    return prompt
      .andThen((space) => {
        this.creditedPlayer.game.addOcean(this.creditedPlayer, space);
        this.creditedPlayer.defer(this.cb(space));
        return undefined;
      });
  }

  /** The cells the seat the ocean is FOR can pay for — never the chooser's purse (`MarsBoard.payableOceans`). */
  private payable(spaces: ReadonlyArray<Space>): ReadonlyArray<Space> {
    return this.player.game.board.payableOceans(this.creditedPlayer, spaces);
  }

  /** Chosen by another seat, a cell the payer may not take or cannot pay for says so (the generic reasons read the chooser's claims and purse). */
  private payersReason(space: Space): PlacementIllegalReason | undefined {
    const own = this.options.customReasoner?.(space);
    if (own !== undefined || space.tile !== undefined) {
      return own;
    }
    if (space.player !== undefined && space.player !== this.creditedPlayer) {
      return 'owned-by-other';
    }
    const free = this.player.game.board.getAvailableSpacesForOcean(this.creditedPlayer).includes(space);
    return free && this.payable([space]).length === 0 ? 'cannot-afford' : undefined;
  }

  /** Who asks for the tile, as the prompt would name it (the card; else the placement's own source). */
  private origin(): TerraformingOrigin | undefined {
    const card = this.options.sourceCard;
    return card !== undefined ? {kind: 'card', card} : this.options.placementContext?.source;
  }

  private getTitle(type: PlacementType) {
    switch (type) {
    case 'ocean': return SELECT_OCEAN_SPACE_TITLE;
    case 'land': return 'Select a land space to place an ocean tile';
    // case '': return 'Select space reserved for ocean to place greenery tile';
    default: throw new Error('unhandled type; ' + type);
    }
  }
}
