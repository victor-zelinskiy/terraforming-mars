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
  /** A tile's art, height over width (the handheld's art strip is wider than the base's 16 : 9). */
  artRatio: number;
  /** The height of a tile's name line (px) — the tile is its art plus that line. */
  nameH: number;
};

export type DossierActionsLayout = {columns: number, max: number};

export function dossierActionsFit(box: DossierActionsBox, count: number, maxColumns: number, maxTiles: number): DossierActionsLayout {
  const cap = Math.max(1, Math.floor(maxColumns));
  if (!(box.width > 0) || !(box.height > 0)) {
    return {columns: cap, max: Math.max(1, Math.floor(maxTiles))};
  }
  const columns = Math.max(1, Math.min(cap, Math.floor((box.width + box.gap) / (box.minTile + box.gap))));
  const tileW = (box.width - (columns - 1) * box.gap) / columns;
  const tileH = tileW * box.artRatio + box.nameH;
  const rows = Math.max(1, Math.floor((box.height + box.rowGap) / (tileH + box.rowGap)));
  // (At least two slots once there is more than one tile: a tile and its «+N», never a lone «+N».)
  const max = Math.max(Math.min(count, 2), Math.min(Math.floor(maxTiles), columns * rows));
  return {columns, max};
}
