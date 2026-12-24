import {IPlayer} from '../IPlayer';
import {Resource} from '../../common/Resource';
import {OrOptions} from '../inputs/OrOptions';
import {SelectOption} from '../inputs/SelectOption';
import {DeferredAction} from './DeferredAction';
import {Priority} from './Priority';
import {CardName} from '../../common/cards/CardName';
import {Message} from '../../common/logs/Message';
import {message} from '../logs/MessageBuilder';
import {ChoiceContextSource} from '../../common/models/PlayerInputModel';
import {disabledPlayerTarget, removeCorpPlantsFromBot, stealResourceFromPlayer, skip} from '../inputs/optionMetadata';
import {AutomaTargeting} from '../automa/AutomaTargeting';
// Runtime-only reads (a late-bound circular import, like AddResourcesToCard's).
import {SKIP_REASON, SKIPPED_LABEL, skippedAttackChip, stockGain} from '../cards/actionPreviews';
import {recordSkippedEffect} from './skippedEffect';
import {LogHelper} from '../LogHelper';

export class StealResources extends DeferredAction {
  constructor(
    player: IPlayer,
    public resource: Resource,
    public count: number = 1,
    public title: string | Message = message('Select player to steal up to ${0} ${1} from', (b) => b.number(count).string(resource)),
    public mandatory: boolean = false,
    /** WHO caused this attack — see `inputs/choiceContext.ts`. */
    private cause?: ChoiceContextSource,
  ) {
    super(player, Priority.ATTACK_OPPONENT);
  }

  public static getCandidates(
    player: IPlayer,
    resource: Resource,
    count: number,
    mandatory: boolean = false): Array<IPlayer> {
    return player.opponents.filter((p) => {
      const minimum = mandatory ? count : 1;
      // MarsBot's stealable stock = the matching storage area + its M€-supply proxy.
      const amt = AutomaTargeting.attackableStock(p, resource);
      if (amt < minimum) {
        return false;
      }
      if (resource === Resource.PLANTS) {
        if (p.plantsAreProtected()) {
          return false;
        }
        if (p.tableau.has(CardName.BOTANICAL_EXPERIENCE)) {
          if (amt < minimum * 2) {
            return false;
          }
        }
      }
      if ((resource === Resource.STEEL || resource === Resource.TITANIUM)) {
        if (p.alloysAreProtected()) {
          return false;
        }
      }
      return true;
    });
  }

  public execute() {
    if (this.player.game.isSoloMode()) {
      this.player.stock.add(this.resource, this.count);
      LogHelper.logStealFromNeutralPlayer(this.player, this.resource, this.count);
      this.player.resolveInsuranceInSoloGame();
      return undefined;
    }
    const options = this.buildOptions();
    if (options === undefined) {
      // No silent loss: nobody could be stolen from — the steal names itself in the record.
      recordSkippedEffect(this.player, SKIP_REASON.noTarget, {
        label: SKIPPED_LABEL.stealResources,
        effect: skippedAttackChip(this.resource, this.count),
      });
    }
    return options;
  }

  /**
   * SIDE-EFFECT-FREE construction of the steal OrOptions (each option's attack
   * lives in its `andThen`, so building it mutates nothing). Shared by `execute()`
   * and the read-only preview (`previewOptions`), so the live prompt and the
   * pre-collected play-modal step can't drift. Returns `undefined` when there's no
   * valid target.
   */
  public buildOptions(): OrOptions | undefined {
    const candidates = StealResources.getCandidates(this.player, this.resource, this.count, this.mandatory);
    const corpPlantOptions = this.corpPlantStealOptions();

    if (candidates.length === 0 && corpPlantOptions.length === 0) {
      return undefined;
    }

    const stealOptions = candidates.map((target) => {
      const stealable = AutomaTargeting.attackableStock(target, this.resource);
      let qtyToSteal = Math.min(stealable, this.count);

      // Botanical Experience hook.
      if (this.resource === Resource.PLANTS && target.tableau.has(CardName.BOTANICAL_EXPERIENCE)) {
        qtyToSteal = Math.ceil(qtyToSteal / 2);
      }

      return new SelectOption(
        message('Steal ${0} ${1} from ${2}', (b) => b.number(qtyToSteal).string(this.resource).player(target)),
        'Steal')
        .withMetadata(stealResourceFromPlayer(target, this.resource, qtyToSteal, stealable))
        .andThen(() => {
          target.attack(this.player, this.resource, qtyToSteal, {log: true, stealing: true});
          return undefined;
        });
    });

    stealOptions.push(...corpPlantOptions);

    if (!this.mandatory) {
      stealOptions.push(new SelectOption('Do not steal').withMetadata(skip()));
    }

    // Surface opponents we can't steal from as greyed cards with a reason. A
    // mandatory steal needs the FULL `count` (Air Raid: 5 M€), so a player with
    // SOME but fewer than that reads "Not enough to steal" — not the misleading
    // "Nothing to steal" (which is only true at 0).
    const disabled = this.player.opponents
      .filter((p) => !candidates.includes(p))
      .map((p) => {
        const protectedResource =
          (this.resource === Resource.PLANTS && p.plantsAreProtected()) ||
          ((this.resource === Resource.STEEL || this.resource === Resource.TITANIUM) && p.alloysAreProtected());
        let reason: string;
        if (protectedResource) {
          reason = 'Resources are protected';
        } else if (AutomaTargeting.attackableStock(p, this.resource) === 0) {
          reason = 'Nothing to steal';
        } else {
          reason = 'Not enough to steal';
        }
        return disabledPlayerTarget(p, this.resource, reason);
      });

    const orOptions = new OrOptions(...stealOptions).setDisabledOptions(disabled);
    return this.cause === undefined ?
      orOptions :
      orOptions.markChoiceContext({source: this.cause, mode: 'attack'});
  }

  /**
   * The Ecoline corporation-card plant as a SEPARATE, additional steal target
   * (RB-B FAQ "you may target the resource(s) on the corporation card"): the
   * thief receives exactly what the card holds (up to the demand); the excess
   * is LOST — never topped up from the bot's M€ supply. Offered even when the
   * bot's generic pool is empty or below a mandatory demand (the FAQ's
   * excess-is-lost rule IS the shortfall rule).
   */
  private corpPlantStealOptions(): Array<SelectOption> {
    if (this.resource !== Resource.PLANTS) {
      return [];
    }
    const options: Array<SelectOption> = [];
    for (const target of this.player.opponents) {
      const pool = target.isMarsBot ? AutomaTargeting.corpPlantPool(target.game) : 0;
      if (pool === 0 || target.plantsAreProtected()) {
        continue;
      }
      const taken = Math.min(pool, this.count);
      const optionMessage = taken >= this.count ?
        message('Steal ${0} plants from the corporation card of ${1}', (b) => b.number(taken).player(target)) :
        message('Steal ${0} of ${1} plants from the corporation card of ${2} — the excess is lost', (b) => b.number(taken).number(this.count).player(target));
      options.push(new SelectOption(optionMessage, 'Steal')
        .withMetadata(removeCorpPlantsFromBot(target, this.count, pool, /* stealing= */ true))
        .andThen(() => {
          AutomaTargeting.removeCorpPlants(target, this.player, this.count, {log: true, stealing: true});
          return undefined;
        }));
    }
    return options;
  }

  /**
   * THE THIEF'S OWN GAIN, for a composer that hosts the pick (`previewOptions`): one number where every target pays the same;
   * where they part — a corporation card of MarsBot's holding three of the four — none, and each option says its own take beside
   * the target's loss. A constant «+4» over a target that gives three was a promise nobody kept.
   */
  public previewTake(options: OrOptions): number | undefined {
    const targets = options.options.flatMap((option) => option instanceof SelectOption && option.metadata?.kind === 'steal' ? [{option, metadata: option.metadata}] : []);
    const takes = new Set(targets.map(({metadata}) => metadata.amount ?? 0));
    if (takes.size <= 1) {
      return [...takes][0] ?? this.count;
    }
    for (const {option, metadata} of targets) {
      const pool = metadata.player;
      const taken = metadata.amount ?? 0;
      option.withMetadata({...metadata, effects: [
        {direction: 'cost', icon: this.resource, amount: taken, ofTarget: true, ...(pool === undefined ? {} : {current: pool.current, resulting: pool.resulting})},
        stockGain(this.player, this.resource, taken),
      ]});
    }
    return undefined;
  }

  /** READ-ONLY preview of the steal OrOptions (no solo-mode mutation) — for the
   *  play modal to host the SAME picker the live follow-up would. */
  public previewOptions(): OrOptions | undefined {
    if (this.player.game.isSoloMode()) {
      return undefined;
    }
    return this.buildOptions();
  }
}
