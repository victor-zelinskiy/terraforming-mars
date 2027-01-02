/**
 * «ИНФОРМАЦИЯ › ДЕЙСТВИЯ» — HOW MANY TILES A PLATE HOLDS, AND IN HOW MANY COLUMNS (#378).
 *
 * The plate laid its tiles in four columns whatever its width. On the Deck's tier of four plates (a campaign table with
 * the bot and the Parliament) a plate is about 236 px wide: four columns made a tile of 50 px and its name two letters
 * («Ar…», «У…» — the Information tour's picture). A tile is read by its NAME: a plate gives each tile at least the
 * width its name needs a few words of (`minTile`), as many columns as that allows (never more than the plate's own
 * count), as many rows as its height holds, and counts the rest («+N» — the zone opened shows them all).
 *
 * Pure: the plate's box in, the layout out. The box is the plate's own (its tier sizes it; the tiles never do), so the
 * answer is a fixed point — the component re-asks it on a new box and a new count, never on its own effect.
 */
export type DossierActionsBox = {
  /** The plate's content box (px) — the grid's width, and the height the grid has under the plate's legend. */
  width: number;
  height: number;
  /** The grid's column and row gaps (px). */
  gap: number;
  rowGap: number;
  /** The narrowest a tile may stand (px) — a few words of its name at the profile's caption type. */
  minTile: number;
  /** The width a tile's name reads WHOLE at (px) — a profile that states one (the couch) gives a short list fewer, wider
   *  tiles as long as every one of them still stands; a longer list keeps the dense grid. */
  wideTile?: number;
  /** A tile's art, height over width (the handheld's art strip is wider than the base's 16 : 9). */
  artRatio: number;
  /** The height of a tile's name line (px) — the tile is its art plus that line. */
  nameH: number;
};

export type DossierActionsLayout = {columns: number, max: number};

/** A tile of a short list grows this far past the width its name reads whole at, and no further: past it the picture is a banner, not a tile. */
const WIDEST_TILE = 1.8;

/** As many columns as tiles of `tile` px stand in (never more than `cap`), and the rows the height holds of them. */
function gridOf(box: DossierActionsBox, tile: number, cap: number): {columns: number, rows: number} {
  const columns = Math.max(1, Math.min(cap, Math.floor((box.width + box.gap) / (tile + box.gap))));
  const tileW = (box.width - (columns - 1) * box.gap) / columns;
  const tileH = tileW * box.artRatio + box.nameH;
  return {columns, rows: Math.max(1, Math.floor((box.height + box.rowGap) / (tileH + box.rowGap)))};
}

export function dossierActionsFit(box: DossierActionsBox, count: number, maxColumns: number, maxTiles: number): DossierActionsLayout {
  const cap = Math.max(1, Math.floor(maxColumns));
  if (!(box.width > 0) || !(box.height > 0)) {
    return {columns: cap, max: Math.max(1, Math.floor(maxTiles))};
  }
  if (box.wideTile !== undefined && box.wideTile > box.minTile) {
    const wide = gridOf(box, box.wideTile, cap);
    // THE FEWER, THE LARGER: one or two actions stood at the plate's left in tiles of a third of it, the rest dark. The fewest columns
    // that still hold them all take it — while a tile is a tile (`WIDEST_TILE`).
    for (let columns = 1; columns <= wide.columns && maxTiles >= count; columns++) {
      const tile = (box.width - (columns - 1) * box.gap) / columns;
      const stands = tile <= box.wideTile * WIDEST_TILE && tile * box.artRatio + box.nameH <= box.height;
      if ((stands || columns === wide.columns) && columns * gridOf(box, tile, columns).rows >= count) {
        return {columns, max: Math.max(1, Math.floor(maxTiles))};
      }
    }
  }
  const {columns, rows} = gridOf(box, box.minTile, cap);
  // (At least two slots once there is more than one tile: a tile and its «+N», never a lone «+N».)
  const max = Math.max(Math.min(count, 2), Math.min(Math.floor(maxTiles), columns * rows));
  return {columns, max};
}
