import {Tag} from '../../../common/cards/Tag';
import {CardType} from '../../../common/cards/CardType';
import {CardName} from '../../../common/cards/CardName';
import {CardRenderer} from '../render/CardRenderer';
import {RoboticWorkforceBase} from '../base/RoboticWorkforceBase';
import {Size} from '../../../common/cards/render/Size';
import {IPlayer} from '../../IPlayer';
import {ICard} from '../ICard';
import {Priority} from '../../deferredActions/Priority';
import {cardEffect} from '../../inputs/choiceContext';
import {ActionPreview} from '../../../common/models/ActionPreviewModel';
import * as actionPreviews from '../actionPreviews';
import {UnplayableReason} from '../../../common/cards/UnplayableReason';
import {Units} from '../../../common/Units';

export class CyberiaSystems extends RoboticWorkforceBase {
  constructor() {
    super({
      type: CardType.AUTOMATED,
      name: CardName.CYBERIA_SYSTEMS,
      cost: 16,

      behavior: {production: {steel: 1}},

      metadata: {

        infoText: [

          {text: 'Increase your steel production 1 step.', tokens: ['production(steel']},

          {text: 'Copy the production boxes of 2 of your building-tag cards.', tokens: ['production(tag-building']},

        ],
        cardNumber: 'X53',
        renderData: CardRenderer.builder((b) => {
          b.production((pb) => pb.steel(1));
          b.text('Copy', Size.SMALL, true)
            .production((pb) => pb.tag(Tag.BUILDING))
            .production((pb) => pb.tag(Tag.BUILDING))
            .br;
        }),
        description: 'Increase your steel production 1 step. Copy the PRODUCTION BOXES of 2 of your cards with building tags.',
      },
    });
  }

  /*
   * TWO COPIES, ONE AFTER THE OTHER — and the first moves the production the second is judged by (#464 · #465). It may take
   * the last energy the second needs, or bring the energy it lacks. ONE rule answers for the play, for its preview and for
   * the live picks: a card may be copied FIRST when some other card may still be copied after it, and SECOND when it may
   * be copied after that first one. The preview used to offer one list twice, read before either copy: a pair the live
   * play refuses (the second pick was asked again after the press), and never the pair that needs the first box.
   *
   * `before` — what the play has added by the moment it is asked: the card's own step of steel for the preview and for
   * «may it be played», nothing for the live picks (the step is already in the production).
   */
  private copyableFirst(player: IPlayer, before: Units): ReadonlyArray<ICard> {
    return this.getPlayableBuildingCards(player, false)
      .filter((card) => this.canCopyAfter(player, card, before) && this.copyableSecond(player, card, before).length > 0);
  }

  private copyableSecond(player: IPlayer, first: ICard, before: Units): ReadonlyArray<ICard> {
    const box = this.copiedBox(player, first);
    const after = Units.of({});
    for (const key of Units.keys) {
      after[key] = before[key] + box[key];
    }
    return this.getPlayableBuildingCards(player, false).filter((card) => card !== first && this.canCopyAfter(player, card, after));
  }

  /** The card's own production, which its play adds before the first copy. */
  private static readonly OWN_STEP: Units = Units.of({steel: 1});

  public override bespokeCanPlay(player: IPlayer): boolean {
    return this.copyableFirst(player, CyberiaSystems.OWN_STEP).length > 0;
  }

  protected override getPlayableBuildingCards(player: IPlayer, canAfford: boolean = true): ReadonlyArray<ICard> {
    return super.getPlayableBuildingCards(player, canAfford).filter((c) => c.name !== CardName.CYBERIA_SYSTEMS);
  }

  // Override the base hook: Cyberia copies TWO building cards, so the base "no
  // card to copy" (length === 0) message is wrong when exactly one exists.
  public override unplayableReason(player: IPlayer): UnplayableReason | undefined {
    if (!this.bespokeCanPlay(player)) {
      return {type: 'target', message: 'Requires two played cards with the building symbol to copy production from', tag: Tag.BUILDING};
    }
    return undefined;
  }

  public override bespokePlay(player: IPlayer) {
    const firstSet = this.copyableFirst(player, Units.EMPTY);
    const selectFirstCard = this.selectBuildingCard(player, firstSet, 'Select first builder card to copy', (card) => {
      // (The first box is in the production by now.)
      const secondSet = this.getPlayableBuildingCards(player, false).filter((c) => c !== card && this.canCopyAfter(player, c, Units.EMPTY));
      // Both deferred picks name WHO asks (a batch-divergence arrival must
      // still show the source dock).
      player.defer(this.selectBuildingCard(player, secondSet, 'Select second card to copy')
        ?.markChoiceContext(cardEffect(this, undefined, 'effect-choice')), Priority.ROBOTIC_WORKFORCE);
      return undefined;
    })?.markChoiceContext(cardEffect(this, undefined, 'effect-choice'));

    player.defer(selectFirstCard, Priority.ROBOTIC_WORKFORCE);
    return undefined;
  }

  // PRE-COLLECT both copy targets IN the play modal (no deferred picks after
  // confirm). Two card-target steps: the cards that may be copied first, and — for
  // each of them — the cards that may be copied after it (`candidatesAfter`: the
  // same rule the live picks read). The titles/labels mirror `bespokePlay`'s
  // SelectCards so the batch replays byte-for-byte. The player sees BOTH cards
  // (their production boxes) before committing.
  public cardPlayPreview(player: IPlayer): ActionPreview {
    const first = this.copyableFirst(player, CyberiaSystems.OWN_STEP);
    const byCard: Partial<Record<CardName, ReadonlyArray<CardName>>> = {};
    const second = new Set<ICard>();
    for (const card of first) {
      const after = this.copyableSecond(player, card, CyberiaSystems.OWN_STEP);
      byCard[card.name] = after.map((c) => c.name);
      after.forEach((c) => second.add(c));
    }
    return actionPreviews.playPreview(this, player, [], [
      actionPreviews.selectCardStep(player, 'Select first builder card to copy', 'Copy', first, {copyProductionBox: true}),
      actionPreviews.selectCardStep(player, 'Select second card to copy', 'Copy', this.getPlayableBuildingCards(player, false).filter((c) => second.has(c)),
        {dedupeFromSteps: [0], candidatesAfter: {step: 0, byCard}, copyProductionBox: true}),
    ]);
  }
}
