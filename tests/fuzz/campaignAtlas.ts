/*
 * THE ATLAS OF THE CAMPAIGNS — one real place for every KIND of screen a campaign has and a single game never does: its map between two
 * missions, the end of a mission where the lots are bid for and the cards are carried over, the start of a mission that begins with a legacy.
 * Whole campaigns are played by the fuzz over the real manager (`campaignFuzz.ts`); the place of the first screen of each kind is kept — the
 * campaign's seed and the moment's name — and the same campaign played again stands there, its database, its games and its manager behind the page.
 *
 * A KIND is what the screen SHOWS (`skeleton`): the marks and the readings it carries, how many of each — never the names or the amounts.
 */
import {biddingTurnSeat} from '../../src/common/campaign/tenders';
import {IGame} from '../../src/server/IGame';
import {PlayerId} from '../../src/common/Types';
import {GameLoader} from '../../src/server/database/GameLoader';
import {CampaignMoment, playCampaign} from './campaignFuzz';
import {AtlasPage, kindAsked, MENU_KIND, skeleton} from './questionAtlas';

export const CAMPAIGN = 'campaign ';

const seatName = (seat: number): string => `Seat ${seat + 1}`;

/** The map as `seat` reads it. */
function mapKind({manager, document}: CampaignMoment, seat: number): string {
  const model = manager.getModel(document, seatName(seat));
  const mine = <T>(bySeat: Record<number, T> | undefined): T | undefined => bySeat?.[seat];
  const marks = [
    model.phase, ...(model.canLaunch ? ['may launch'] : []), ...(model.launchBlockers.length > 0 ? ['blocked'] : []),
    ...(model.bidding === undefined ? [] : [model.bidding.done ? 'bids done' : biddingTurnSeat(model.bidding) === seat ? 'my bid' : 'their bid']),
    ...(model.progression.botHoldings !== undefined && model.progression.botHoldings.length > 0 ? ['the bot holds'] : []),
    ...((mine(model.progression.titlePoints) ?? 0) > 0 ? ['titled'] : []), ...((mine(model.progression.pendingBonuses) ?? 0) > 0 ? ['a bonus'] : []),
    ...(model.championSeats !== undefined ? ['a champion'] : []),
  ];
  return `${CAMPAIGN}map {${marks.join(',')}} ${skeleton({
    carryover: model.carryover, holdings: mine(model.progression.tenders)?.map(({status}) => ({[status]: true})),
    missions: model.missions.map(({modifiers, yourCarried}) => ({modifiers, yourCarried})).filter((mission) => mission.modifiers !== undefined || mission.yourCarried !== undefined),
  }, 3)}`;
}

/** The end of the mission before, as `seat` left it: the lots, the cards to carry. */
function endKind({manager, document}: CampaignMoment, seat: number): string {
  const model = manager.getModel(document, seatName(seat));
  const bids = model.bidding === undefined ? '' : model.bidding.done ? 'bids done' : biddingTurnSeat(model.bidding) === seat ? 'my bid' : 'their bid';
  return `${CAMPAIGN}end {${bids}} ${skeleton({carryover: model.carryover, holdings: model.progression.tenders?.[seat]?.map(({status}) => ({[status]: true}))}, 3)}`;
}

/** The atlas of a range of campaigns: the first place of each kind. */
export async function campaignAtlas(seeds: ReadonlyArray<number>): Promise<Array<AtlasPage>> {
  const pages = new Map<string, AtlasPage>();
  for (const seed of seeds) {
    const keep = (kind: string, page: Omit<AtlasPage, 'kind' | 'seed'>): void => {
      if (kind !== '' && !pages.has(kind)) {
        pages.set(kind, {kind, seed, ...page});
      }
    };
    /** The seats of a mission past their start: what they are asked then, every game asks. */
    const begun = new Set<string>();
    await playCampaign(seed, {viewEvery: 1_000_000, look: (moment) => {
      const {document, mission, at, game} = moment;
      if (game !== undefined) {
        lookAtTheStart(game, mission, at, begun, keep);
        return;
      }
      document.seats.filter((seat) => seat.kind === 'human').forEach(({seat}) => {
        keep(mapKind(moment, seat), {step: 0, seat: document.id, moment: at, name: seatName(seat)});
        const bearer = document.missions[document.pointer - 1]?.playerIds?.[seat];
        if (bearer !== undefined) {
          keep(endKind(moment, seat), {step: 0, seat: bearer, moment: at, name: seatName(seat)});
        }
      });
    }});
  }
  return [...pages.values()];
}

function lookAtTheStart(game: IGame, mission: number, at: string, begun: Set<string>, keep: (kind: string, page: Omit<AtlasPage, 'kind' | 'seed'>) => void): void {
  for (const player of game.players) {
    if (mission === 0 || player.isMarsBot || begun.has(player.id)) {
      continue;
    }
    const kind = kindAsked(player);
    if (kind === MENU_KIND) {
      begun.add(player.id);
    } else if (kind !== '') {
      keep(`${CAMPAIGN}start ${kind}`, {step: 0, seat: player.id, moment: at, name: player.name});
    }
  }
}

/** Play the campaign of `page` again and leave it standing there: its world is the server's from now on (`leaveCampaign` takes it down). */
export async function standOnCampaign(page: AtlasPage): Promise<void> {
  let there = 'the campaign never came to it';
  await playCampaign(page.seed, {viewEvery: 1_000_000, stand: page.moment, look: (moment) => {
    if (moment.at !== page.moment) {
      return;
    }
    const seat = moment.document.seats.find((one) => one.kind === 'human' && seatName(one.seat) === page.name)?.seat;
    const player = moment.game?.players.find((one) => one.id === page.seat);
    there = player !== undefined ? `${CAMPAIGN}start ${kindAsked(player)}` : seat === undefined ? 'no such seat' : isMap(page) ? mapKind(moment, seat) : endKind(moment, seat);
  }});
  // (The cards of the past are taken, as on every table of the atlases: `questionAtlas.takeThePast`.)
  if (!isMap(page)) {
    const game = await GameLoader.getInstance().getGame(page.seat as PlayerId);
    game?.players.forEach((one) => one.acknowledgeCardDrawReveals('all'));
  }
  if (there !== page.kind) {
    throw new Error(`the atlas's campaign is not where it was: seed ${page.seed}, ${page.moment}, ${page.name} — «${page.kind}» became «${there}»`);
  }
}

/** Is it the map — opened by the campaign's own address — or a seat's page? */
export const isMap = (page: Pick<AtlasPage, 'kind'>): boolean => page.kind.startsWith(`${CAMPAIGN}map `);
