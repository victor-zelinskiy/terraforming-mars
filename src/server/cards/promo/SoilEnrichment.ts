import {IProjectCard} from '../IProjectCard';
import {Tag} from '../../../common/cards/Tag';
import {Card} from '../Card';
import {CardType} from '../../../common/cards/CardType';
import {CardName} from '../../../common/cards/CardName';
import {CardRenderer} from '../render/CardRenderer';
import {digit} from '../Options';
import {IPlayer} from '../../IPlayer';
import {CardResource} from '../../../common/CardResource';
import {SelectCard} from '../../inputs/SelectCard';
import {Resource} from '../../../common/Resource';
import {ActionPreview} from '../../../common/models/ActionPreviewModel';
import * as actionPreviews from '../actionPreviews';
import {UnplayableReason} from '../../../common/cards/UnplayableReason';
import * as reason from '../actionReasons';

export class SoilEnrichment extends Card implements IProjectCard {
  constructor() {
    super({
      type: CardType.EVENT,
      name: CardName.SOIL_ENRICHMENT,
      tags: [Tag.MICROBE, Tag.PLANT],
      cost: 6,

      metadata: {
        description: 'Spend 1 microbe from ANY of your cards to gain 5 plants',
        cardNumber: 'X67',
        renderData: CardRenderer.builder((b) => {
          b.minus().resource(CardResource.MICROBE).asterix().nbsp.plus().plants(5, {digit});
        }),
      },
    });
  }

  /** «Spend 1 microbe from any of your cards» — what `play` takes, said to whoever prices the play. */
  public readonly takesOffACard = {resource: CardResource.MICROBE, count: 1, from: 'self'} as const;

  private eligibleCards(player: IPlayer) {
    return player.getCardsWithResources(CardResource.MICROBE);
  }

  public override bespokeCanPlay(player: IPlayer) {
    return this.eligibleCards(player).length > 0;
  }

  public unplayableReason(player: IPlayer): UnplayableReason | undefined {
    if (this.eligibleCards(player).length === 0) {
      return reason.targetReason('No card has a microbe to remove');
    }
    return undefined;
  }

  public override play(player: IPlayer) {
    const cards = this.eligibleCards(player);

    // Per the fork's no-autoselect principle, ALWAYS ask which card the microbe is
    // taken from — even when only one card holds a microbe.
    return new SelectCard('Select card to remove 1 microbe from', 'Select', cards)
      .andThen(([card]) => {
        player.removeResourceFrom(card);
        player.stock.add(Resource.PLANTS, 5);
        player.game.log('${0} removed 1 microbe from ${1} to gain 5 plants', (b) => b.player(player).card(card));
        return undefined;
      });
  }

  // The on-play preview: SoilEnrichment overrides `play()` directly (not
  // `behavior`/`bespokePlay`), so the modal needs an explicit hook. Show the fixed
  // +5 plants result AND the "which card to take a microbe from" target picker —
  // the SAME `SelectCard` `play()` builds, so the pre-collected pick lines up with
  // the live follow-up. Per the no-autoselect principle the picker shows whenever
  // at least one card holds a microbe (even a single candidate).
  //
  // THE PICK NAMES WHAT IT TAKES (#386 · #387 — the Autopilot's game 240007, the bottle and the browser): the −1 rode the
  // picker's per-card impact with no card resource named, so the client's spend links (`spendLinkSpecs` — a source step
  // that takes its `cardResource` off the chosen card, Ants' shape) found nothing: the play's ledger never knew it took
  // a microbe off the chosen card, and when that card was Decomposers — which answers this very play's tags — the
  // answer's check read +1 against a promised +2. Named, the price is a link the landing scene flies (off the chosen
  // card's row, into the printed microbe) and a known move beside the table's answer.
  public cardPlayPreview(player: IPlayer): ActionPreview {
    const cards = this.eligibleCards(player);
    const pick = cards.length >= 1 ?
      actionPreviews.selectCardStep(player, 'Select card to remove 1 microbe from', 'Select', cards, {amount: -1}) :
      undefined;
    const step = pick !== undefined ? {...pick, cardResource: actionPreviews.cardResourceIcon(CardResource.MICROBE)} : undefined;
    return actionPreviews.playPreview(this, player, [actionPreviews.stockGain(player, Resource.PLANTS, 5)], [step]);
  }
}
