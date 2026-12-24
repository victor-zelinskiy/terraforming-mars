import {Tag} from '../../../common/cards/Tag';
import {CardType} from '../../../common/cards/CardType';
import {Resource} from '../../../common/Resource';
import {IPlayer} from '../../IPlayer';
import {CardName} from '../../../common/cards/CardName';
import {Priority} from '../../deferredActions/Priority';
import {DiscardCards, DiscardCardsOptions} from '../../deferredActions/DiscardCards';
import {CardRenderer} from '../render/CardRenderer';
import {DrawCards} from '../../deferredActions/DrawCards';
import {ExternalDrawIntake} from '../../deferredActions/ExternalDrawIntake';
import {Card} from '../Card';
import {all, digit} from '../Options';
import {IProjectCard} from '../IProjectCard';
import {ActionPreview} from '../../../common/models/ActionPreviewModel';
import * as actionPreviews from '../actionPreviews';
import {UnplayableReason} from '../../../common/cards/UnplayableReason';
import * as reason from '../actionReasons';
import {cardSource, discardForCards} from '../../inputs/discardPrompt';

/** «MarsBot gains 1 M€ instead of the free card draw» (Automa FAQ, rulebook p.11). */
const MARSBOT_MEGACREDITS = 1;

export class SponsoredAcademies extends Card implements IProjectCard {
  constructor() {
    super({
      name: CardName.SPONSORED_ACADEMIES,
      type: CardType.AUTOMATED,
      tags: [Tag.EARTH, Tag.SCIENCE],
      cost: 9,

      victoryPoints: 1,

      metadata: {

        infoText: [
          {text: 'Discard 1 card from your hand.', tokens: ['cards']},
          {text: 'Draw 3 cards.', tokens: ['cards']},
          {text: 'All opponents draw 1 card.', tokens: ['cards']},
        ],
        cardNumber: '247',
        renderData: CardRenderer.builder((b) => {
          b.minus().cards(1).br;
          b.plus().cards(3, {digit}).asterix().nbsp.plus().cards(1, {all}).asterix();
        }),
        description: 'Discard 1 card from your hand and THEN draw 3 cards. All OPPONENTS draw 1 card.',
      },
    });
  }
  public override bespokeCanPlay(player: IPlayer): boolean {
    return player.cardsInHand.length >= 2;
  }

  // Needs a second card (besides this one) to discard before drawing 3.
  public unplayableReason(player: IPlayer): UnplayableReason | undefined {
    if (player.cardsInHand.length < 2) {
      return reason.ruleReason('No card in hand to discard');
    }
    return undefined;
  }

  public override bespokePlay(player: IPlayer) {
    player.game.defer(new DiscardCards(player, 1, 1, undefined, this.discardOptions()), Priority.SPONSORED_ACADEMIES).andThen(() => {});
    player.game.defer(DrawCards.keepAll(player, 3), Priority.SPONSORED_ACADEMIES);
    for (const p of player.opponents) {
      // Automa FAQ (rulebook p.11): "MarsBot gains 1 M€ instead of the free card draw."
      if (p.isMarsBot) {
        p.stock.add(Resource.MEGACREDITS, MARSBOT_MEGACREDITS, {log: true});
        continue;
      }
      // A human opponent's draw is EXTERNAL — it lands outside their own flow,
      // so it goes through the mandatory intake (drawn at this deferred step,
      // deck order identical to the old keepAll; taken when they answer).
      // Deferred at the same queue position the plain draw used to hold.
      p.defer(() => {
        ExternalDrawIntake.grant(p, 1, {
          effectCard: this,
          effectCardOwner: 'initiator',
          initiator: player,
        });
        return undefined;
      }, Priority.DRAW_CARDS);
    }
    return undefined;
  }

  /** What MarsBot is paid by this play — its corporation may answer the gain (Mining Guild's bank). */
  public paysMarsBot(player: IPlayer): number {
    return player.opponents.some((p) => p.isMarsBot) ? MARSBOT_MEGACREDITS : 0;
  }

  /** THE discard this card asks — ONE source + exchange for the live `DiscardCards` and the preview's marker. */
  private discardOptions(): {source: NonNullable<DiscardCardsOptions['source']>, exchange: DiscardCardsOptions['exchange']} {
    return {source: cardSource(this), exchange: discardForCards(3)};
  }

  // PRE-COLLECT the "discard 1 card" choice IN the play modal: a −1 card (discard)
  // + +3 cards (draw) RESULT, and the hand-card pick. The live DiscardCards reads
  // the hand AFTER this card has left it → exclude self; with only one card left it
  // AUTO-discards (no prompt), so emit the pick step only when ≥2 remain. The draw
  // of 3 is automatic (hidden cards), shown as the gain chip. Built read-only.
  public cardPlayPreview(player: IPlayer): ActionPreview {
    const hand = player.cardsInHand.filter((c) => c.name !== this.name);
    const discardStep = hand.length > 1 ?
      actionPreviews.selectCardStep(player, 'Select 1 card to discard', 'Discard', hand, {
        // Self rides the disabled channel with the concrete reason, so a
        // picker showing the WHOLE hand never leaves it a mute grey card.
        disabled: [{card: this, reason: 'This card is being played'}],
        // The live prompt is `DiscardCards` — a DISCARD of this card's (its
        // `discardPrompt` marker): the answer is addressed to exactly that, so
        // no other question of the play (Olympus Conference on the science
        // tag) ever meets it, and the discard itself never asks twice.
        for: {role: 'discard', source: cardSource(this)},
        // …and the live discard's own marker, from the ONE builder below: the hand album the console opens for this
        // pick wears the discard's skin (what it buys: three cards) before the press exactly as the live prompt would.
        discard: {min: 1, max: 1, ...this.discardOptions()},
      }) :
      undefined;
    return actionPreviews.playPreview(this, player, [
      {direction: 'cost', icon: 'cards', amount: 1},
      actionPreviews.drawGain(3),
    ], [discardStep]);
  }
}
