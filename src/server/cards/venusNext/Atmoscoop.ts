import {IProjectCard} from '../IProjectCard';
import {Tag} from '../../../common/cards/Tag';
import {CardType} from '../../../common/cards/CardType';
import {IPlayer} from '../../IPlayer';
import {IGame} from '../../IGame';
import {OrOptions} from '../../inputs/OrOptions';
import {effectChoice} from '../../inputs/choiceContext';
import {SelectOption} from '../../inputs/SelectOption';
import {CardResource} from '../../../common/CardResource';
import {CardName} from '../../../common/cards/CardName';
import {PartyHooks} from '../../turmoil/parties/PartyHooks';
import {CardRenderer} from '../render/CardRenderer';
import {Size} from '../../../common/cards/render/Size';
import {Card} from '../Card';
import {LogHelper} from '../../LogHelper';
import {globalParameter} from '../../inputs/optionMetadata';
import {ActionPreview} from '../../../common/models/ActionPreviewModel';
import {effectsForBehavior, stepsForBehavior} from '../../models/actionPreview';
import * as actionPreviews from '../actionPreviews';
import {venusLevelAfterSteps} from '../../venusNext/venusScale';

export class Atmoscoop extends Card implements IProjectCard {
  constructor() {
    super({
      type: CardType.AUTOMATED,
      name: CardName.ATMOSCOOP,
      cost: 22,
      tags: [Tag.JOVIAN, Tag.SPACE],

      requirements: {tag: Tag.SCIENCE, count: 3},
      victoryPoints: 1,

      behavior: {
        addResourcesToAnyCard: {count: 2, type: CardResource.FLOATER},
      },

      metadata: {

        infoText: [

          {text: 'Raise the temperature 2 steps, or raise Venus 2 steps.', tokens: ['temperature']},

          {text: 'Add 2 floaters to any card.', tokens: ['res-floater']},

        ],
        cardNumber: '217',
        description: 'Requires 3 science tags. Either raise the temperature 2 steps, or raise Venus 2 steps. Add 2 floaters to ANY card.',
        renderData: CardRenderer.builder((b) => {
          b.temperature(2).or(Size.SMALL).venus(2).br;
          b.resource(CardResource.FLOATER, 2).asterix();
        }),
      },
    });
  }

  public override bespokeCanPlay(player: IPlayer): boolean {
    if (PartyHooks.reds01PolicyInEffect(player)) {
      const cost = player.getCardCost(this);
      if (!player.canAfford({cost, titanium: true})) {
        return false;
      }
      // TODO(kberg): this is not correct, because the titanium can't be used for the reds cost.
      return player.canAfford({cost, tr: {temperature: 2}, titanium: true}) ||
        player.canAfford({cost, tr: {venus: 2}, titanium: true});
    }

    return true;
  }

  public override bespokePlay(player: IPlayer) {
    const game = player.game;
    if (this.temperatureIsMaxed(game) && this.venusIsMaxed(game)) {
      return undefined;
    }

    if (!this.temperatureIsMaxed(game) && this.venusIsMaxed(game)) {
      player.game.increaseTemperature(player, 2);
      LogHelper.logTemperatureIncrease(player, 2);
    } else if (this.temperatureIsMaxed(game) && !this.venusIsMaxed(game)) {
      player.game.increaseVenusScaleLevel(player, 2);
      LogHelper.logVenusIncrease(player, 2);
    } else {
      return this.buildParameterChoice(player);
    }
    return undefined;
  }

  // SIDE-EFFECT-FREE construction of the temperature-or-Venus OrOptions (the
  // parameter is raised in each option's `andThen`): its two options in this order are the two variants of `cardPlayPreview`.
  private buildParameterChoice(player: IPlayer): OrOptions {
    const game = player.game;
    const tempNow = game.getTemperature();
    const venusNow = game.getVenusScaleLevel();
    const increaseTemp = new SelectOption('Raise temperature 2 steps', 'Raise temperature')
      .withMetadata(globalParameter('temperature', 2, tempNow, Math.min(player.game.max.temperature, tempNow + 4), '°C'))
      .andThen(() => {
        game.increaseTemperature(player, 2);
        LogHelper.logTemperatureIncrease(player, 2);
        return undefined;
      });
    const increaseVenus = new SelectOption('Raise Venus 2 steps', 'Raise Venus')
      .withMetadata(globalParameter('venus', 2, venusNow, Math.min(player.game.max.venus, venusLevelAfterSteps(venusNow, 2)), '%'))
      .andThen(() => {
        game.increaseVenusScaleLevel(player, 2);
        LogHelper.logVenusIncrease(player, 2);
        return undefined;
      });
    return new OrOptions(increaseTemp, increaseVenus)
      .setTitle('Choose global parameter to raise')
      .markChoiceContext(effectChoice(this));
  }

  // The on-play preview: where both parameters are open, TWO VARIANTS — each with what it raises and what the table answers to it. (The choice was a
  // STEP of one variant that promised nothing of itself: no rating, and no word of the 4 M€ the ruling Greens pay for it — «−18» on the sheet,
  // −14 on the rail; the display-truth reader, 2026-12-26.) A lone open parameter is raised by itself and stands as a plain chip. The «+2 floaters»
  // and their target are every variant's (the generic behavior walker, its silent-loss warning included); the parameter defers first (DEFAULT)
  // before the floaters (GAIN_RESOURCE_OR_PRODUCTION), and a variant's pick is answered before its steps. Built read-only.
  public cardPlayPreview(player: IPlayer): ActionPreview {
    const game = player.game;
    const steps = stepsForBehavior(player, this, this.behavior ?? {});
    const temperature = this.temperatureIsMaxed(game) ? undefined : actionPreviews.globalGain(player, 'temperature', 2);
    const venus = this.venusIsMaxed(game) ? undefined : actionPreviews.globalGain(player, 'venus', 2);
    if (temperature !== undefined && venus !== undefined) {
      const floaters = effectsForBehavior(player, this, this.behavior ?? {});
      return actionPreviews.orBranches(this, [
        {title: 'Raise temperature 2 steps', available: true, effects: [temperature, ...floaters], steps},
        {title: 'Raise Venus 2 steps', available: true, effects: [venus, ...floaters], steps},
      ]);
    }
    return actionPreviews.playPreview(this, player, [temperature, venus].filter((effect) => effect !== undefined), steps);
  }

  private temperatureIsMaxed(game: IGame) {
    return game.getTemperature() === game.max.temperature;
  }

  private venusIsMaxed(game: IGame) {
    return game.getVenusScaleLevel() === game.max.venus;
  }
}
