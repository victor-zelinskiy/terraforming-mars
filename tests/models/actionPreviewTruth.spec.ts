import {expect} from 'chai';
import {ALL_MODULE_MANIFESTS} from '../../src/server/cards/AllManifests';
import {ICard, isIActionCard} from '../../src/server/cards/ICard';
import {IProjectCard} from '../../src/server/cards/IProjectCard';
import {OrOptions} from '../../src/server/inputs/OrOptions';
import {SelectCard} from '../../src/server/inputs/SelectCard';
import {SelectColony} from '../../src/server/inputs/SelectColony';
import {SelectPayment} from '../../src/server/inputs/SelectPayment';
import {SelectPlayer} from '../../src/server/inputs/SelectPlayer';
import {SelectSpace} from '../../src/server/inputs/SelectSpace';
import {actionPreview} from '../../src/server/models/actionPreview';
import {effectForecastForAction} from '../../src/server/models/effectForecast';
import {GameModule} from '../../src/common/cards/GameModule';
import {CardName} from '../../src/common/cards/CardName';
import {PREMIUM_SCOPE_MODULES, inPremiumScope} from '../../src/common/cards/premiumScope';
import {ColonyName} from '../../src/common/colonies/ColonyName';
import {Payment} from '../../src/common/inputs/Payment';
import {ActionPreviewBranch} from '../../src/common/models/ActionPreviewModel';
import {SelectPaymentModel} from '../../src/common/models/PlayerInputModel';
import {runAllActions} from '../TestingUtils';
import {TitaniumMine} from '../../src/server/cards/base/TitaniumMine';
import {SelfReplicatingRobots} from '../../src/server/cards/promo/SelfReplicatingRobots';
import {midGame} from './midGameTable';
import {Rows, cellRows, chipRows, furnishedTable, rowsOf, seatHolders, sum} from './previewTruth';

/**
 * WHAT THE ACTION'S SET-UP SAYS IS WHAT THE ACTION DOES — every branch of every card action of the scope, ACTIVATED.
 *
 * The twin of `cardPlayPreviewTruth.spec` (a card's play): the branch is previewed on the furnished table, the action run
 * through the card's own `action`, its questions answered (the branch, the price, the cell, a target), and every row of
 * the rail it moved is accounted for by the branch's chips, its payment step, the table's answers («Сработает», read as
 * the chosen branch settles them) and the facts of the chosen cell. An action that stops at a question of its own is
 * judged by what it moved before it.
 */
const SCOPE = PREMIUM_SCOPE_MODULES;
const CARD_COLONIES: ReadonlySet<ColonyName> = new Set([ColonyName.PLUTO, ColonyName.PLUTO_REDUX]);

/** The price a branch asks through its own payment step, where its chips do not state it. */
function paymentRows(branch: ActionPreviewBranch): Rows {
  if (chipRows(branch.effects)['stock:megacredits'] !== undefined) {
    return {};
  }
  return sum(...branch.steps.map((step): Rows => step.kind === 'input' && step.input.type === 'payment' ?
    {'stock:megacredits': -(step.input as SelectPaymentModel).amount} : {}));
}

/** A state only this card's action asks for — where neither the furnished table nor the middle of a game lets a branch act. */
const OWN_STATE: Partial<Record<CardName, typeof midGame>> = {
  // «If you have no energy resources, +1 energy production».
  [CardName.FACTORUM]: (_game, player) => {
    player.stock.override({megacredits: 60});
  },
  // «Double the resources on a card here»: a card hosted before.
  [CardName.SELF_REPLICATING_ROBOTS]: (_game, _player, card) => {
    const hosted = new TitaniumMine();
    hosted.resourceCount = 2;
    (card as SelfReplicatingRobots).targetCards.push(hosted);
  },
  // The first step of the Hydronetwork: the tags its path asks for.
  [CardName.DELTA_PROJECT]: (_game, player) => {
    player.tagsForTest = {building: 2, power: 2, earth: 2, space: 2, science: 2};
  },
};

/** Branches no table lets act, each with its reason. */
const NOT_JUDGED: Readonly<Record<string, string>> = {};

/** What a pick of cards pays, said in the pick itself («+2 M€ for each» — Ceres Tech Market), for the one card answered. */
function pickRows(branch: ActionPreviewBranch): Rows {
  return sum(...branch.steps.map((step): Rows => {
    const gain = step.kind === 'input' ? step.multiSelect?.revealGain : undefined;
    return gain === undefined ? {} : {[`stock:${gain.resource}`]: gain.amount};
  }));
}

type Verdict = {branches: number, judged: boolean, wrong: Array<string>};

function activate(card: ICard, module: GameModule, position: number, furnish?: typeof midGame): Verdict {
  const [game, player] = furnishedTable(module);
  seatHolders(game, player, card);
  if (card.resourceType !== undefined) {
    card.resourceCount = 8;
  }
  player.playedCards.push(card as IProjectCard);
  furnish?.(game, player, card);
  if (!isIActionCard(card)) {
    return {branches: 0, judged: false, wrong: []};
  }
  const preview = actionPreview(player, card);
  const branch = preview.branches[position];
  if (branch === undefined || branch.available === false || !card.canAct(player)) {
    return {branches: preview.branches.length, judged: false, wrong: []};
  }
  const forecast = effectForecastForAction(player, card, preview);
  const facts = [...forecast.facts, ...(forecast.byBranch?.[branch.index] ?? [])].filter((fact) => fact.recipient.kind === 'you');
  const before = rowsOf(player);
  player.defer(card.action(player));
  runAllActions(game);

  let cells: Rows = {};
  let visited = false;
  let picked = branch.index < 0;
  for (let i = 0; i < 6; i++) {
    const asked = player.getWaitingFor();
    const answer = (response: unknown) => {
      player.popWaitingFor();
      player.defer((asked as {process(input: unknown, player: unknown): undefined}).process(response, player));
      runAllActions(game);
    };
    if (asked instanceof OrOptions && !picked && asked.options[branch.index]?.type === 'option') {
      picked = true;
      answer({type: 'or', index: branch.index, response: {type: 'option'}});
    } else if (asked instanceof SelectPayment) {
      answer({type: 'payment', payment: Payment.of({megacredits: asked.amount})});
    } else if (asked instanceof SelectSpace) {
      const bare = asked.spaces.find((s) => s.bonus.length === 0 && game.board.getAdjacentSpaces(s).every((n) => n.tile === undefined));
      const space = bare ?? asked.spaces[0];
      const {own, tile, rest} = cellRows(player, asked, space, card);
      cells = sum(cells, own, tile, rest);
      visited = true;
      answer({type: 'space', spaceId: space.id});
    } else if (asked instanceof SelectColony && asked.colonies.some((c) => CARD_COLONIES.has(c.name))) {
      // (What a colony pays is its own table's to say: only one that pays in cards is taken, else the action stops here.)
      answer({type: 'colony', colonyName: asked.colonies.find((c) => CARD_COLONIES.has(c.name))!.name});
    } else if (asked instanceof SelectCard && asked.config.min <= 1 && asked.cards.length > 0) {
      answer({type: 'card', cards: asked.config.min === 0 ? [] : [asked.cards[0].name]});
    } else if (asked instanceof SelectPlayer) {
      answer({type: 'player', player: asked.players[0].color});
    } else {
      break;
    }
  }
  const stopped = player.getWaitingFor() !== undefined;
  const after = rowsOf(player);
  const table = sum(...facts.filter((fact) => {
    // (An option's fact is «depends» until the option is chosen; here it is.)
    const certainty = fact.condition?.chosen?.certainty ?? fact.certainty;
    return certainty === 'exact' || (certainty === 'deferred' && !visited);
  }).map((fact) => chipRows(fact.effects)));
  const told = sum(chipRows(branch.effects), paymentRows(branch), pickRows(branch), table, cells);
  const wrong = Object.keys(before).flatMap((row) => {
    const moved = after[row] - before[row];
    return (told[row] ?? 0) === moved || (stopped && moved === 0) ? [] : [`${row}: told ${told[row] ?? 0}, moved ${moved}`];
  });
  return {branches: preview.branches.length, judged: true, wrong};
}

describe('action-preview truth', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(120_000);

  it('every branch of every card action moves on the rail exactly what its set-up says', () => {
    const wrong: Array<string> = [];
    const unjudged: Array<string> = [];
    let judged = 0;
    for (const manifest of ALL_MODULE_MANIFESTS.filter((m) => SCOPE.includes(m.module))) {
      for (const [name, entry] of Object.entries({...manifest.projectCards, ...manifest.corporationCards, ...manifest.preludeCards})) {
        const Factory = (entry as {Factory: new () => ICard}).Factory;
        if (!inPremiumScope({module: manifest.module, name}, SCOPE) || !isIActionCard(new Factory())) {
          continue;
        }
        for (let position = 0, branches = 1; position < branches; position++) {
          // (A branch this table refuses is asked again in the middle of a game, then in its card's own state: what none
          // of them lets act is NAMED below.)
          let verdict = activate(new Factory(), manifest.module, position);
          for (const furnish of [midGame, OWN_STATE[name as CardName]]) {
            if (!verdict.judged && furnish !== undefined) {
              verdict = activate(new Factory(), manifest.module, position, furnish);
            }
          }
          if (!verdict.judged) {
            unjudged.push(`${name} · branch ${position}`);
          }
          branches = Math.max(branches, verdict.branches);
          judged += verdict.judged ? 1 : 0;
          wrong.push(...verdict.wrong.map((row) => `${name} · branch ${position} — ${row}`));
        }
      }
    }
    expect(wrong, `told one number, moved another:\n  ${wrong.join('\n  ')}`).to.deep.eq([]);
    expect(unjudged, 'branches no table lets act — judged by nobody').to.deep.eq(Object.keys(NOT_JUDGED));
    expect(judged, 'the sweep is not vacuous').to.be.greaterThan(190);
  });
});
