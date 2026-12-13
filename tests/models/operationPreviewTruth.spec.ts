import {expect} from 'chai';
import {ALL_MODULE_MANIFESTS} from '../../src/server/cards/AllManifests';
import {SecurityFleet} from '../../src/server/cards/base/SecurityFleet';
import {StandardProjectCard} from '../../src/server/cards/StandardProjectCard';
import {Dirigibles} from '../../src/server/cards/venusNext/Dirigibles';
import {ALL_COLONIES_TILES, getColonyModule} from '../../src/server/colonies/ColonyManifest';
import {buildColonyTradePreview} from '../../src/server/colonies/colonyTradePreview';
import {IColony} from '../../src/server/colonies/IColony';
import {SelectCard} from '../../src/server/inputs/SelectCard';
import {SelectColony} from '../../src/server/inputs/SelectColony';
import {SelectSpace} from '../../src/server/inputs/SelectSpace';
import {IGame} from '../../src/server/IGame';
import {buildStandardProjectPreview} from '../../src/server/models/standardProjectPreview';
import {CardName} from '../../src/common/cards/CardName';
import {GameModule} from '../../src/common/cards/GameModule';
import {PREMIUM_SCOPE_MODULES, inPremiumScope} from '../../src/common/cards/premiumScope';
import {ColonyBenefit} from '../../src/common/colonies/ColonyBenefit';
import {tradeBenefitAt, tradeFixedIncome} from '../../src/common/colonies/ColonyMetadata';
import {ColonyName} from '../../src/common/colonies/ColonyName';
import {Payment} from '../../src/common/inputs/Payment';
import {EffectForecastFact} from '../../src/common/models/EffectForecastModel';
import {Resource} from '../../src/common/Resource';
import {TestPlayer} from '../TestPlayer';
import {runAllActions} from '../TestingUtils';
import {Rows, cellRows, chipRows, furnishedTable, rowsOf, seatHolders, sum} from './previewTruth';

/**
 * WHAT A STANDARD PROJECT AND A TRADE SAY IS WHAT THEY DO — the third and fourth doors of the preview's truth, beside a
 * card's play (`cardPlayPreviewTruth.spec`) and its action (`actionPreviewTruth.spec`): every standard project of the
 * scope, and a trade with every colony of the scope at every position of its track, with and without a settlement of the
 * trader's, previewed on the furnished table and then made. Every row of the rail it moved is what was said.
 */
const SCOPE = PREMIUM_SCOPE_MODULES;
const CARD_COLONIES: ReadonlySet<ColonyName> = new Set([ColonyName.PLUTO, ColonyName.PLUTO_REDUX]);

/** Answer what the operation asks after its press: the cell, a colony that pays in cards, a target. `said` — its own chips. */
function answerAll(game: IGame, player: TestPlayer, name: string, said: Rows): {cells: Rows, visited: boolean} {
  let cells: Rows = {};
  let visited = false;
  for (let i = 0; i < 6; i++) {
    const asked = player.getWaitingFor();
    const answer = (response: unknown) => {
      player.popWaitingFor();
      player.defer((asked as unknown as {process(input: unknown, player: unknown): undefined}).process(response, player));
      runAllActions(game);
    };
    if (asked instanceof SelectSpace) {
      const bare = asked.spaces.find((s) => s.bonus.length === 0 && game.board.getAdjacentSpaces(s).every((n) => n.tile === undefined));
      const space = bare ?? asked.spaces[0];
      // (What the TILE always does stands among the project's own chips, and so may what the project itself pays: the
      // dossier restates both beside the cell's own.)
      const {own, rest} = cellRows(player, asked, space, {name});
      cells = sum(cells, rest, Object.fromEntries(Object.entries(own).filter(([row]) => said[row] === undefined)));
      visited = true;
      answer({type: 'space', spaceId: space.id});
    } else if (asked instanceof SelectColony && asked.colonies.some((c) => CARD_COLONIES.has(c.name))) {
      answer({type: 'colony', colonyName: asked.colonies.find((c) => CARD_COLONIES.has(c.name))!.name});
    } else if (asked instanceof SelectCard && asked.config.min <= 1 && asked.cards.length > 0) {
      answer({type: 'card', cards: [asked.cards[0].name]});
    } else {
      break;
    }
  }
  return {cells, visited};
}

/** The table's answers the viewer was shown: the certain ones, and those to a tile unless the chosen cell resolved them. */
function tableRows(facts: ReadonlyArray<EffectForecastFact> | undefined, visited: boolean): Rows {
  return sum(...(facts ?? [])
    .filter((fact) => fact.recipient.kind === 'you' && (fact.certainty === 'exact' || (fact.certainty === 'deferred' && !visited)))
    .map((fact) => chipRows(fact.effects)));
}

function differences(before: Rows, after: Rows, told: Rows): Array<string> {
  return Object.keys(before).flatMap((row) => {
    const moved = after[row] - before[row];
    return (told[row] ?? 0) === moved ? [] : [`${row}: told ${told[row] ?? 0}, moved ${moved}`];
  });
}

describe('operation-preview truth', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(120_000);

  it('every standard project moves on the rail exactly what it says', () => {
    const wrong: Array<string> = [];
    let judged = 0;
    for (const manifest of ALL_MODULE_MANIFESTS.filter((m) => SCOPE.includes(m.module))) {
      for (const [name, entry] of Object.entries(manifest.standardProjects)) {
        // (On the project's own table, and under the Redux parties' effects.)
        for (const module of new Set<GameModule>([manifest.module, 'turmoilRedux'])) {
          const [game, player] = furnishedTable(module);
          const card = new (entry as unknown as {Factory: new () => StandardProjectCard}).Factory();
          seatHolders(game, player, card);
          const price = card.getAdjustedCost(player);
          if (name === CardName.SELL_PATENTS_STANDARD_PROJECT || !inPremiumScope({module: manifest.module, name}, SCOPE) || !card.canAct(player)) {
            continue; // (a sale asks its cards first: its M€ are the pick's own sum)
          }
          const preview = buildStandardProjectPreview(player, card, price);
          const before = rowsOf(player);
          card.payAndExecute(player, Payment.of({megacredits: price}));
          runAllActions(game);
          const {cells, visited} = answerAll(game, player, name, chipRows(preview.effects));
          judged++;
          wrong.push(...differences(before, rowsOf(player), sum(chipRows(preview.effects), tableRows(preview.forecast?.facts, visited), cells))
            .map((row) => `${name} [${module}] — ${row}`));
        }
      }
    }
    expect(wrong, `told one number, moved another:\n  ${wrong.join('\n  ')}`).to.deep.eq([]);
    expect(judged, 'the sweep is not vacuous').to.be.greaterThan(12);
  });

  it('every trade pays on the rail exactly what its stage says, at every position of the track', () => {
    const wrong: Array<string> = [];
    let judged = 0;
    for (const {colonyName, Factory} of ALL_COLONIES_TILES.filter((tile) => SCOPE.includes(getColonyModule(tile.colonyName)))) {
      for (let position = 0; position <= 6; position++) {
        for (const settlements of [0, 1]) {
          const colony: IColony = new Factory();
          const [game, player] = furnishedTable(getColonyModule(colonyName) === 'turmoilRedux' ? 'turmoilRedux' : 'colonies');
          player.playedCards.push(new Dirigibles(), new SecurityFleet()); // (Venus and Vesta trade only with one who can hold their income)
          game.colonies.length = 0;
          game.colonies.push(colony);
          colony.isActive = true;
          colony.trackPosition = position;
          colony.colonies.push(...Array.from({length: settlements}, () => player.id));
          if (colony.tradeBlockedReason(player) !== undefined) {
            continue; // (refused by name: the stage offers no such trade)
          }
          const preview = buildColonyTradePreview(player, colony);
          const income = tradeBenefitAt(colony.metadata, preview.track.effective);
          const own = colony.metadata.colony;
          const fixed = tradeFixedIncome(colony.metadata);
          const stated = (type: ColonyBenefit, quantity: number, resource: Resource | undefined): Rows => {
            switch (type) {
            case ColonyBenefit.GAIN_RESOURCES: return {[`stock:${resource}`]: quantity};
            case ColonyBenefit.GAIN_PRODUCTION: return {[`production:${resource}`]: quantity};
            case ColonyBenefit.LOSE_RESOURCES: return {[`stock:${resource ?? Resource.MEGACREDITS}`]: -quantity};
            case ColonyBenefit.INCREASE_VENUS_SCALE: return {'stock:tr': quantity};
            default: return {}; // (cards, card resources, delegates: no row of the rail)
            }
          };
          const told = sum(
            stated(income.type, preview.rewardQuantity, income.resource),
            ...Array.from({length: settlements}, () => stated(own.type, own.quantity ?? 1, own.resource)),
            fixed === undefined ? {} : stated(fixed.type, fixed.quantity, undefined),
            ...(preview.flatBonuses ?? []).map((bonus): Rows => ({[`stock:${bonus.resource}`]: bonus.amount})),
            tableRows(preview.forecast?.facts, false));
          const before = rowsOf(player);
          colony.trade(player);
          runAllActions(game);
          answerAll(game, player, '', {});
          judged++;
          wrong.push(...differences(before, rowsOf(player), told).map((row) => `${colonyName} at ${position}, ${settlements} settled — ${row}`));
        }
      }
    }
    expect(wrong, `told one number, moved another:\n  ${wrong.join('\n  ')}`).to.deep.eq([]);
    expect(judged, 'the sweep is not vacuous').to.be.greaterThan(150);
  });
});
