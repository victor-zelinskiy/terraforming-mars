import * as titles from '../../common/inputs/SelectInitialCards';
import * as constants from '../../common/constants';
import {ICorporationCard} from '../cards/corporation/ICorporationCard';
import {IPlayer} from '../IPlayer';
import {SelectCard} from './SelectCard';
import {Merger} from '../cards/promo/Merger';
import {CardName} from '../../common/cards/CardName';
import {SelectInitialCardsModel} from '../../common/models/PlayerInputModel';
import {InputError} from './InputError';
import {OptionsInput} from './OptionsPlayerInput';
import {InputResponse, isSelectInitialCardsResponse, isTenderResponse} from '../../common/inputs/InputResponse';
import {PlayerInput} from '../PlayerInput';
import {campaignPreludePickCount, campaignSelectionSkipsCorpStep, campaignStartingBudget, campaignTendersOf, campaignTenderWindowOpen, executeTender, grantCarriedPreludes, projectTagCounts, tenderExchangeDeckLeft, tenderStartRefusal} from '../campaign/CampaignMissionSetup';
import {tenderDef} from '../../common/campaign/tenders';

type Inputs = {
  corp: PlayerInput | undefined,
  project: PlayerInput | undefined,
  prelude: PlayerInput | undefined,
  ceo: PlayerInput | undefined
}
/**
 * THE OPENING'S PURSE — what the seat may spend on its starting hand, and the price of a card: ONE reading, asked by the
 * opening's own check (`completed`) and by every reader that must answer it (the engine fuzz's generator). `undefined` —
 * no limit (Beginner Corporation takes its hand free). A campaign human's budget is the WHOLE starting stack the
 * corp-play sequence will actually grant (every lineage corp's starting M€ + the new pick's + the comeback bonus, less
 * the merger fees — `campaignStartingBudget`), and the card cost stacks the way `playCorporationCardScoped` stacks it:
 * the check never promises a purchase the deployment cannot afford, nor forbids one it can.
 */
export function openingBudget(player: IPlayer, corporation: ICorporationCard | undefined): {megaCredits: number, cardCost: number} | undefined {
  if (corporation?.name === CardName.BEGINNER_CORPORATION) {
    return undefined;
  }
  const game = player.game;
  const campaign = game.gameOptions.campaign !== undefined && player.campaignSeat !== undefined;
  const budget = campaign ? campaignStartingBudget(player, corporation) : undefined;
  const cardCost = budget !== undefined ? budget.cardCost :
    (corporation?.cardCost !== undefined ? corporation.cardCost : player.cardCost);
  const megaCredits = game.gameOptions.testMode ?
    constants.TEST_MODE_STARTING_RESOURCE_COUNT :
    (budget !== undefined ? budget.megaCredits : (corporation?.startingMegaCredits ?? 0));
  return {megaCredits, cardCost};
}

export class SelectInitialCards extends OptionsInput<undefined> {
  public readonly inputs: Inputs = {
    corp: undefined,
    project: undefined,
    prelude: undefined,
    ceo: undefined,
  };

  private push(name: keyof Inputs, input: PlayerInput) {
    this.inputs[name] = input;
    this.options.push(input);
  }

  constructor(private player: IPlayer, cb: (corporation: ICorporationCard | undefined) => undefined) {
    super('initialCards', '', []);
    const game = player.game;
    let corporation: ICorporationCard | undefined = undefined;
    this.title = ' ';
    this.buttonLabel = 'Start';

    // A FINAL campaign mission deals no corporations — the player deploys the
    // accumulated lineage instead («Штаб»), so the corp step is omitted
    // entirely. Every other step (preludes / CEOs / projects) is untouched.
    if (!campaignSelectionSkipsCorpStep(player)) {
      this.push('corp',
        new SelectCard<ICorporationCard>(
          titles.SELECT_CORPORATION_TITLE, undefined, player.dealtCorporationCards, {min: 1, max: 1}).andThen(
          (cards) => {
            if (cards.length !== 1) {
              throw new InputError('Only select 1 corporation card');
            }
            corporation = cards[0];
            return undefined;
          }),
      );
    }

    // Give each player Merger in this variant
    if (game.gameOptions.twoCorpsVariant) {
      player.dealtPreludeCards.push(new Merger());
    }

    if (game.gameOptions.preludeExtension) {
      // The pick count is READ at answer time: a campaign «Дополнительный
      // пролог» executed mid-selection raises it (`syncPreludePick`).
      const pickCount = () => campaignPreludePickCount(player);
      this.push('prelude',
        new SelectCard(titles.SELECT_PRELUDE_TITLE, undefined, player.dealtPreludeCards, {min: pickCount(), max: pickCount()})
          .andThen((preludeCards) => {
            if (preludeCards.length !== pickCount()) {
              throw new InputError(`Only select ${pickCount()} preludes`);
            }
            player.preludeCardsInHand.push(...preludeCards);
            return undefined;
          }));
    }

    if (game.gameOptions.ceoExtension) {
      this.push('ceo',
        new SelectCard(titles.SELECT_CEO_TITLE, undefined, player.dealtCeoCards, {min: 1, max: 1}).andThen((ceoCards) => {
          if (ceoCards.length !== 1) {
            throw new InputError('Only select 1 CEO');
          }
          player.ceoCardsInHand.add(ceoCards[0]);
          return undefined;
        }));
    }

    const maxProjectCards = game.gameOptions.testMode ? constants.TEST_MODE_PROJECT_CARDS_DEALT_PER_PLAYER : 10;
    this.push('project',
      new SelectCard(titles.SELECT_PROJECTS_TITLE, undefined, player.dealtProjectCards, {
        min: 0,
        max: maxProjectCards,
        // The starting hand is bought FOR LATER, exactly like a draft pick —
        // so it gets the SAME structured reasons the draft and the research
        // buy already carry (`Draft.ts` / `ChooseCards`), and the client shows
        // them in the same DRAFT voice: only PRINTED REQUIREMENTS speak
        // («требование пока не выполнено» amber / «уже не выполнить» red).
        // The M€ line the engine also produces is filtered out client-side —
        // the player has no corporation and no money YET, and that is not
        // what this decision is about.
        //
        // Computed here, the global parameters ARE the ones the game will
        // start at: the board is built and every card is dealt before this
        // input exists, and nothing moves a track until the deployment plays
        // the first prelude. So «требуется 0 °C · сейчас −30 °C» is the honest
        // start-of-game reading, not a leftover from anywhere else.
        showUnplayableReasons: true,
      })
        .andThen((cards) => {
          player.cardsInHand.push(...cards);
          return undefined;
        }),
    );
    this.andThen(() => {
      this.completed(corporation);
      // TODO(kberg): This is probably broken. Stop subclassing AndOptions.
      cb(corporation);
      return undefined;
    });
  }

  private completed(corporation: ICorporationCard | undefined) {
    const player = this.player;
    const game = player.game;
    const purse = openingBudget(player, corporation);
    if (purse !== undefined && player.cardsInHand.length * purse.cardCost > purse.megaCredits) {
      player.cardsInHand = [];
      player.preludeCardsInHand = [];
      throw new InputError('Too many cards selected');
    }

    for (const card of player.dealtProjectCards) {
      if (player.cardsInHand.includes(card) === false) {
        game.projectDeck.discard(card);
      }
    }

    for (const card of player.dealtCorporationCards) {
      if (card.name !== corporation?.name) {
        game.corporationDeck.discard(card);
      }
    }

    for (const card of player.dealtPreludeCards) {
      if (player.preludeCardsInHand.includes(card) === false) {
        game.preludeDeck.discard(card);
      }
    }
    // Campaign «Продление программы»: the carried preludes join the picked ones
    // here — reserved from the deck at creation, never dealt, played with them.
    grantCarriedPreludes(player);

    for (const card of player.dealtCeoCards) {
      if (player.ceoCardsInHand.has(card) === false) {
        game.ceoDeck.discard(card);
      }
    }
  }

  public toModel(player: IPlayer): SelectInitialCardsModel {
    const model: SelectInitialCardsModel = {
      title: this.title,
      buttonLabel: this.buttonLabel,
      type: 'initialCards',
      options: this.options.map((option) => option.toModel(player)),
    };
    // Campaign «Тендеры», the finale: the player's tenders ride the selection
    // (structural — the start's «НАСЛЕДИЕ › ТЕНДЕРЫ» page reads them here).
    const tenders = campaignTendersOf(player);
    if (tenders.length > 0) {
      model.tenders = tenders.map((t) => {
        // The SERVER names why a held tender cannot go now (invariant 2) — the certificate prints the reason as it is.
        const blocked = t.status === 'held' ? tenderStartRefusal(player, t) : undefined;
        return {
          instance: t.instance,
          id: t.id,
          status: t.status,
          window: tenderDef(t.id).window,
          ...(blocked !== undefined ? {blocked} : {}),
          ...(t.offer !== undefined ? {offer: [...t.offer]} : {}),
          // A held «Целевой запрос» decides on the deck's own numbers — counted here, never on the client.
          ...(t.id === 'targetedRequest' && t.status === 'held' ? {tagCounts: projectTagCounts(player.game)} : {}),
          // A held «Замена» caps the cards returned at what its pool's deck can still give — the server's count.
          ...(t.status === 'held' && tenderExchangeDeckLeft(player, t.id) !== undefined ? {deckLeft: tenderExchangeDeckLeft(player, t.id)} : {}),
        };
      });
    }
    return model;
  }

  /** A campaign «Дополнительный пролог» changed the pick count under the standing step. */
  private syncPreludePick(player: IPlayer): void {
    const prelude = this.inputs.prelude;
    if (prelude instanceof SelectCard) {
      const count = campaignPreludePickCount(player);
      prelude.config.min = count;
      prelude.config.max = count;
    }
  }

  public process(input: InputResponse, player: IPlayer) {
    if (isTenderResponse(input)) {
      // CAMPAIGN «ТЕНДЕРЫ»: a tender executed from inside the selection. The
      // effect lands on the player's deal; the SAME selection is served again
      // (a fresh prompt identity — the client applies the returned view), and
      // the selection itself stays unanswered.
      if (!campaignTenderWindowOpen(player)) {
        throw new InputError('No tender can be executed now');
      }
      executeTender(player, input);
      this.syncPreludePick(player);
      player.setWaitingFor(this);
      return undefined;
    }
    if (!isSelectInitialCardsResponse(input)) {
      throw new InputError('Not a valid SelectInitialCardsResponse');
    }
    if (input.responses.length !== this.options.length) {
      throw new InputError('Incorrect options provided');
    }
    // Each response is processed individually. This provides a rollback on failure,
    // preventing a bad state with extra cards in hand, good for cheating.
    const saved = {
      cards: [...player.cardsInHand],
      preludeCards: [...player.preludeCardsInHand],
      ceoCards: new Set(player.ceoCardsInHand),
    };

    try {
      for (let i = 0; i < input.responses.length; i++) {
        player.defer(this.options[i].process(input.responses[i], player));
      }
      return this.cb(undefined);
    } catch (error) {
      player.cardsInHand = saved.cards;
      player.preludeCardsInHand = saved.preludeCards;
      player.ceoCardsInHand = saved.ceoCards;
      throw error;
    }
  }
}
