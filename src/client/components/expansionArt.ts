import {GameModule} from '@/common/cards/GameModule';

/**
 * THE EMBLEM OF AN EXPANSION — one source for every screen that shows one: the menus (the creator, the launch, the table of a game) and the stamp on a
 * card's face.
 *
 * The expansions the product is made of are DRAWN (`assets/expansion_icons/premium/*.svg`): the official shape and colour in one material — a dark plate
 * with a fine lit edge and an ivory sign. The old art is a palette picture of 80 px with a ragged white border, and on a 4K page eight of them stood in a
 * row of eight different hands. The modules outside the product keep it.
 */
const DRAWN: Partial<Record<GameModule, string>> = {
  corpera: 'corpera', promo: 'promo', venus: 'venus', colonies: 'colonies', prelude: 'prelude', prelude2: 'prelude2', community: 'community',
  ares: 'ares', deltaProject: 'deltaProject', turmoil: 'turmoil',
  // (Turmoil Redux wears the emblem of Turmoil: the same Parliament.)
  turmoilRedux: 'turmoil',
};
/** (The stems do not all match the module's key.) */
const PICTURES: Partial<Record<GameModule, string>> = {
  moon: 'themoon', pathfinders: 'pathfinders', ceo: 'ceo', starwars: 'starwars', underworld: 'underworld',
};

/** The emblem's file; undefined for the base game, which has none. */
export function expansionArtUrl(module: GameModule): string | undefined {
  const drawn = DRAWN[module];
  if (drawn !== undefined) {
    return `assets/expansion_icons/premium/${drawn}.svg`;
  }
  const picture = PICTURES[module];
  return picture === undefined ? undefined : `assets/expansion_icons/expansion_icon_${picture}.png`;
}
