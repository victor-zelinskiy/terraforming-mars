/*
 * THE ATLAS OF THE PRESSES — one real table for every KIND of sheet a turn can open: a card played from the hand, an action of a card on the
 * table, the plan of the Hydronetwork, the stage of a colony. The gallery of the questions passes the turn's own menu by (every game stands on it), and what the menu opens — the play sheet, the
 * action's setup — was looked at only where a pilot's game happened to press. Here random legal games are played by the engine, and at every
 * menu the cards it offers are asked for the very preview the console fetches for the sheet. The place of the first sheet of each kind is
 * kept; the gallery stands the seat there and opens it (`tests/e2e/console-question-gallery.spec.ts`).
 *
 * A KIND is what the sheet DRAWS (`skeleton`): its branches, their steps, chips and warnings, the table's answers — never names or amounts.
 */
import {CardName} from '../../src/common/cards/CardName';
import {PlayerInputModel} from '../../src/common/models/PlayerInputModel';
import {IGame} from '../../src/server/IGame';
import {IPlayer} from '../../src/server/IPlayer';
import {isIActionCard} from '../../src/server/cards/ICard';
import {DeltaProjectExpansion} from '../../src/server/delta/DeltaProjectExpansion';
import {Server} from '../../src/server/models/ServerModel';
import {previewsOf} from './chipsArePaid';
import {runFuzzGame} from './engineFuzz';
import {atlasConfig, AtlasPage, MENU_KIND, questionKind, skeleton} from './questionAtlas';

export const PLAY = 'play ';
export const ACTION = 'action ';
/** …and the Hydronetwork's section: its plan is one for the seat, and no card names it. */
export const HYDRO = 'hydro ';
/** …and a colony's stage — its trade where the turn offers one: `card` is the colony's name. */
export const COLONY = 'colony ';
type Press = typeof PLAY | typeof ACTION;

/** How often a card is asked for its sheet over a whole atlas: its kinds come of the table round it, and a preview is not free. */
const LOOKS_A_CARD = 24;

type Sheet = {card: CardName, kind: string};

/** The menu `player` stands on, or nothing. */
function menuOf(player: IPlayer): (PlayerInputModel & {type: 'or'}) | undefined {
  const asked = player.isMarsBot ? undefined : player.getWaitingFor();
  const model: PlayerInputModel | undefined = asked === undefined ? undefined : Server.getWaitingFor(player, asked);
  return model !== undefined && model.type === 'or' && questionKind(model) === MENU_KIND ? model : undefined;
}

/** What the menu `player` stands on offers to open — the cards to play, the actions to take. */
function offered(player: IPlayer): Array<{card: CardName, press: Press}> {
  const model = menuOf(player);
  if (model === undefined) {
    return [];
  }
  return model.options.flatMap((option): Array<{card: CardName, press: Press}> => option.type === 'projectCard' ? option.cards.map(({name}) => ({card: name, press: PLAY})) :
    option.type !== 'card' ? [] : option.cards.filter(({name}) => {
      const standing = player.tableau.get(name);
      return standing !== undefined && isIActionCard(standing);
    }).map(({name}) => ({card: name, press: ACTION})));
}

function sheetOf(player: IPlayer, card: CardName, press: Press): Sheet | undefined {
  const told = previewsOf(player, card);
  const preview = press === PLAY ? told.play : told.action;
  return preview === undefined ? undefined : {card, kind: `${press}${skeleton(preview, 3)}`};
}

/** The Hydronetwork's plan as this seat would open it now — where it stands, what each stage answers, whether the turn offers a move. */
function hydroOf(player: IPlayer): string | undefined {
  const model = player.game.gameOptions.deltaProjectExpansion !== true ? undefined : menuOf(player);
  if (model === undefined) {
    return undefined;
  }
  const {currentPosition, destinations, ...plan} = DeltaProjectExpansion.getPreview(player);
  // (Thirteen stages, each with marks of its own: the plan is told by the marks that stand on it at all, never by which stage wears which.)
  const marks = new Set(destinations.flatMap((stage) => [
    stage.legal ? 'legal' : stage.missingTags.length > 0 ? 'tags' : stage.energyDeficit > 0 ? 'energy' : 'refused',
    ...(stage.occupied ? ['occupied'] : []), ...(stage.wildCoveredTags.length > 0 ? ['wild'] : []), ...(stage.movementBonuses !== undefined ? ['bonus'] : []),
    ...(stage.traversal ?? []).map((step) => step.skipped ?? (step.rewarded ? 'on the way' : 'passed')),
    ...(stage.forecast !== undefined ? ['answers'] : []), ...(stage.forecastOptions !== undefined ? ['answers by the choice'] : []),
  ]));
  return `${HYDRO}@${currentPosition}${model.options.some((option) => option.type === 'deltaProject') ? '' : ' (no move)'} {${[...marks].sort().join(',')}} ${skeleton(plan, 1)}`;
}

/** Every colony of the table as this seat would open it now: whose cubes stand there, who is visiting, and by how many purses it may trade. */
function coloniesOf(player: IPlayer): Array<{colony: string, kind: string, marks: string}> {
  const menu = player.game.colonies.length === 0 ? undefined : menuOf(player);
  if (menu === undefined) {
    return [];
  }
  const trade = menu.options.flatMap((option) => option.type !== 'and' ? [] : option.options.some((part) => part.type === 'colony') ? [option.options] : [])[0] ?? [];
  const open = new Set(trade.flatMap((part) => part.type === 'colony' ? part.coloniesModel.map((colony) => colony.name) : []));
  const purses = trade.reduce((sum, part) => sum + (part.type === 'or' ? part.options.length : 0), 0);
  return player.game.colonies.filter((colony) => colony.isActive).map((colony) => {
    const mine = colony.colonies.filter((id) => id === player.id).length;
    const marks = [
      ...(open.has(colony.name) ? [`trade by ${purses}`] : []), ...(mine > 0 ? [mine > 1 ? 'mine, twice' : 'mine'] : []), ...(colony.colonies.length > mine ? ['theirs'] : []),
      ...(colony.colonies.length >= 3 ? ['full'] : []), ...(colony.visitor !== undefined ? ['visited'] : []), ...(colony.trackPosition >= 6 ? ['the end of the track'] : []),
    ];
    return {colony: colony.name, kind: `${COLONY}${colony.name} {${marks.join(',')}}`, marks: marks.join(',')};
  });
}

/** The sheets of a range of games: where the first of each kind opens, in the order the games offered them. */
export function pressAtlas(seeds: ReadonlyArray<number>): Array<AtlasPage> {
  const pages = new Map<string, AtlasPage>();
  const looks = new Map<string, number>();
  const coloniesSeen = new Set<string>();
  for (const seed of seeds) {
    const inThisGame = new Set<string>();
    runFuzzGame(atlasConfig(seed), {afterAnswer: (game: IGame, step: number): void => {
      for (const player of game.players) {
        if (!inThisGame.has(`colonies|${player.id}|${game.generation}`)) {
          const colonies = coloniesOf(player);
          if (colonies.length > 0) {
            inThisGame.add(`colonies|${player.id}|${game.generation}`);
          }
          // (A page for every colony, idle and open to a trade, and for every set of marks — not for each colony under each set.)
          for (const {colony, kind, marks} of colonies) {
            const news = [`${colony}|${marks.startsWith('trade')}`, marks].filter((one) => !coloniesSeen.has(one));
            if (news.length > 0) {
              news.forEach((one) => coloniesSeen.add(one));
              pages.set(kind, {kind, seed, step, seat: player.id, card: colony});
            }
          }
        }
        const plan = inThisGame.has(`hydro|${player.id}|${game.generation}`) ? undefined : hydroOf(player);
        if (plan !== undefined) {
          inThisGame.add(`hydro|${player.id}|${game.generation}`);
          if (!pages.has(plan)) {
            pages.set(plan, {kind: plan, seed, step, seat: player.id});
          }
        }
        for (const {card, press} of offered(player)) {
          const key = `${press}${card}`;
          // (Twice a game at most: the table round a card changes slowly, another game changes it at once.)
          const now = `${key}|${player.id}|${game.generation < 5 ? 'early' : 'late'}`;
          if (inThisGame.has(now) || (looks.get(key) ?? 0) >= LOOKS_A_CARD) {
            continue;
          }
          inThisGame.add(now);
          looks.set(key, (looks.get(key) ?? 0) + 1);
          const sheet = sheetOf(player, card, press);
          if (sheet !== undefined && !pages.has(sheet.kind)) {
            pages.set(sheet.kind, {kind: sheet.kind, seed, step, seat: player.id, card});
          }
        }
      }
    }});
  }
  return [...pages.values()];
}

/** Is `page`'s sheet still the one this table opens? — the words of the difference, or nothing. */
export function sheetMoved(page: AtlasPage, player: IPlayer): string | undefined {
  if (page.kind.startsWith(HYDRO)) {
    const plan = hydroOf(player);
    return plan === page.kind ? undefined : plan ?? 'no plan';
  }
  if (page.kind.startsWith(COLONY)) {
    const there = coloniesOf(player).find(({colony}) => colony === page.card)?.kind;
    return there === page.kind ? undefined : there ?? 'no such colony';
  }
  const press = page.kind.startsWith(PLAY) ? PLAY : ACTION;
  const there = offered(player).some((one) => one.card === page.card && one.press === press) ? sheetOf(player, page.card as CardName, press)?.kind : 'not offered';
  return there === page.kind ? undefined : there ?? 'no preview';
}

export const isPress = (kind: string): boolean => kind.startsWith(PLAY) || kind.startsWith(ACTION) || kind.startsWith(HYDRO) || kind.startsWith(COLONY);
