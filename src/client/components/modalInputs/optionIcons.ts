/**
 * Maps an icon-key (as supplied by the server in OptionMetadata / SelectAmount)
 * to the CSS class family that renders it. Shared by the modern input modals
 * (ModernOptionPicker, ModernAmountSelector, …) so every surface resolves an
 * icon the same way:
 *
 *   - standard resources (megacredits / steel / titanium / plants / energy /
 *     heat)        → `resource_icon resource_icon--<key>`
 *   - terraform rating (`tr`) → `resource_icon resource_icon--rating` (the real
 *     tr.png), and "a card" (`cards`) → `resource_icon resource_icon--cards` (the
 *     real card.png) — so preview chips reuse the canonical art, not a drawn glyph
 *   - global parameters (temperature / venus / oxygen / ocean)
 *                  → `wgt-icon wgt-icon--<key>`
 *   - everything else (card resources: microbe / animal / science / floater /…)
 *                  → `card-resource card-resource-<key>`
 *
 * `modal_inputs.less` normalises the size of all three families via the shared
 * `.modal-input__option-icon` class, so the caller only needs the family class.
 */

const STANDARD_RESOURCE_ICONS: ReadonlySet<string> = new Set(['megacredits', 'steel', 'titanium', 'plants', 'energy', 'heat']);
// `greenery` / `city` (TR69 — a holder whose action buys a TILE): the printed tile's own art, the ocean's family.
const GLOBAL_PARAMETER_ICONS: ReadonlySet<string> = new Set(['temperature', 'venus', 'oxygen', 'ocean', 'greenery', 'city']);
// Pseudo-icons that map onto the global `resource_icon` sprite family (the same
// art the card renderer uses, but its own classes are scoped under `.card-container`).
// `rating` is the rail's own key for the terraform rating (the parliament's Agenda bonus rides it as a chip).
// `delegate` / `neutral-delegate` (Turmoil Redux): a player's own delegate and the dark neutral one — the
// REAL figures, as assets of their own (the console strips `filter`, so a dimmed copy would not paint).
// `agenda` / `influence` (Turmoil Redux TR04): one step of the Career (Agenda) track — the career insignia — and the
// influence badge — the SAME assets the card face and the track's node draw, so a preview chip, a journal chip
// and the track speak one symbol.
const RESOURCE_ICON_ALIASES: Readonly<Record<string, string>> = {
  'tr': 'rating', 'rating': 'rating', 'cards': 'cards', 'delegate': 'delegate', 'neutral-delegate': 'neutral-delegate',
  'agenda': 'agenda-step', 'influence': 'influence',
  // `chair` (Turmoil Redux TR76): the CHAIRMAN'S SEAT — the very chair the requirement plate and the hall's seat print.
  'chair': 'chair',
  // `colony-tile` (Turmoil Redux TR07): the printed COLONY TILE pill — the journal's «a track moved» chip.
  'colony-tile': 'colony-tile',
  // A free TRADE (TR66 Automated Convoys' role, its target-step tag — PL-219): the printed trade fleet, the card faces' own art.
  // Without it 'trade' fell through to a card-resource sprite that does not exist and the chip drew an empty box.
  'trade': 'trade',
  // An EXTRA trade fleet (RX28 Trade Industries' action preview, `trade-fleet`): the same printed fleet — the card-resource
  // sprite of that name is a `.card` face's (inverted by a `filter` the console strips), and the chip drew nothing.
  'trade-fleet': 'trade',
  // The printed «?» (TR54) — «any one standard resource», the face's own `wild.png` (the hand plate's ceiling).
  'wild': 'wild',
  // «A resource, whichever the card takes» — the print draws it as the same «?». Without a sprite of its own the key fell through to a
  // class no stylesheet has, and the reading kept an empty place before «1 → 2» (Applied Science's candidates).
  'resource': 'wild', 'resources': 'wild',
};
// The `GlobalParameter` enum uses the PLURAL 'oceans', but the icon class is the
// singular `wgt-icon--ocean` (the ocean TILE art). Normalise here — the single
// resolution point — so both the journal's `impact` chips (which pass
// `EventImpact.globalParameter.parameter`) AND the RESOURCE log token resolve
// the ocean sprite instead of falling through to a non-existent card-resource.
const GLOBAL_PARAMETER_ALIASES: Readonly<Record<string, string>> = {oceans: 'ocean'};

/**
 * Keys with NO sprite in any of the three families, resolved to '' on purpose.
 *
 * Victory points are drawn as the card's own printed badge — there is no inline
 * icon for them anywhere in the game's art. Left to fall through, `vp` would
 * resolve to `card-resource-vp`, a class no stylesheet defines, and every
 * consumer would reserve a 22px hole with nothing in it. Returning '' routes
 * them through the callers' existing "no honest sprite" path instead.
 *
 * A MarsBot TRACK step (`track` — the effect forecast's «MarsBot advances its
 * event track» chip) has no sprite either: the mat's tracks are drawn by the
 * bot board, never as an inline icon, so the chip carries its note instead.
 */
const NO_SPRITE_ICONS: ReadonlySet<string> = new Set(['vp', 'track']);

/**
 * Printed PLATES that are neither a resource nor a parameter — the ACTION-REPLAY plate
 * (`assets/misc/action-replay.svg`: Project Inspection's block, TR61 Cargo Mechs' repeat
 * good). Their class is `.con-plate-icon` (console.less): the card renderer's own
 * `.card-action-replay-icon` is scoped under `.card-container` and paints nowhere else.
 */
const MISC_ICON_CLASSES: Readonly<Record<string, string>> = {
  'action-replay': 'con-plate-icon con-plate-icon--action-replay',
};

export function iconClassFor(icon: string | undefined): string {
  if (icon === undefined || icon === '' || NO_SPRITE_ICONS.has(icon)) {
    return '';
  }
  if (icon in MISC_ICON_CLASSES) {
    return MISC_ICON_CLASSES[icon];
  }
  if (STANDARD_RESOURCE_ICONS.has(icon)) {
    return 'resource_icon resource_icon--' + icon;
  }
  if (icon in RESOURCE_ICON_ALIASES) {
    return 'resource_icon resource_icon--' + RESOURCE_ICON_ALIASES[icon];
  }
  if (icon in GLOBAL_PARAMETER_ALIASES) {
    return 'wgt-icon wgt-icon--' + GLOBAL_PARAMETER_ALIASES[icon];
  }
  if (GLOBAL_PARAMETER_ICONS.has(icon)) {
    return 'wgt-icon wgt-icon--' + icon;
  }
  // Card resources: the global `.card-resource-<key>` classes are generated from
  // `@card_resource_types` (lowercase, spaces→hyphens). A caller may pass either
  // the already-normalised key (the optionMetadata factories) OR the raw
  // `CardResource` enum value ('Microbe', 'Hydroelectric resource', …) — e.g. the
  // journal's `impactChips` forwards `cardResource` verbatim. Normalise here (the
  // single resolution point) so both forms resolve to a real sprite; lowercasing
  // an already-normalised key is idempotent.
  return 'card-resource card-resource-' + icon.toLowerCase().replace(/\s+/g, '-');
}
