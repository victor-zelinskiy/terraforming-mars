import {Color} from '../../src/common/Color';
import {IClientResolution} from '../../src/common/parliament/IClientResolution';
import {ParliamentModel} from '../../src/common/models/ParliamentModel';
import {getResolution} from '../../src/client/parliament/ClientParliamentManifest';
import {colonyLedgerOf} from '../../src/client/console/parliament/colonyLedgerModel';
import {enactedYieldsOf, resolvingYieldsOf} from '../../src/client/console/parliament/influenceYieldModel';
import {sittingPagesOf} from '../../src/client/console/parliament/consoleSittingFlow';
import {IGame} from '../../src/server/IGame';
import {getParliamentModel} from '../../src/server/parliament/ParliamentModel';

/*
 * WHAT THE REWARD PAGE SHOWS IS WHAT THE SITTING PAYS (the owner, 2026-12-11: «ты гоняешь сотни прогонов — такие явные баги
 * отображения тоже должны замечаться»). A sitting pays its seats in turn. Until a seat's own record is written its page
 * reads «this payout» off the seat's influence and counts; from the record on it reads the record. Two readings of ONE
 * number: the owner's game of 2026-12-10 showed «Ganymede +1 × 0 = 0» while another seat answered its picks, and the
 * engine then paid five plants.
 *
 * The judge stands a seat's page at every answer of a live sitting — the CLIENT's own pure readings over the model the
 * server would send that seat — keeps what it showed, and holds the record to it the moment it is written.
 *
 * SHOWED is the word: the page has to be there. A chain paused before the law's effects (the winner's marker wakes a card that asks) has the verdict and the
 * enactment to read and no reward yet, and the rating may still rise on the way to it: thirty was read off a page nobody could open, and thirty-two were paid
 * (the fuzz's 2081600337, #561).
 */
export type ShownFinding = {parts: ReadonlyArray<string>, what: string, seat: Color};

/** What one seat's reward page reads for one resolution: the amounts of its effects, the ledger's multiplier and rows. */
export type PageReading = Readonly<Record<string, number>>;
export type PageReader = (resolution: IClientResolution, model: ParliamentModel, seat: Color) => PageReading;

/** The page's reading BEFORE the seat's record (`recorded: false`) and after it — the reward page's own calls. */
export function rewardPageReading(resolution: IClientResolution, model: ParliamentModel, seat: Color, recorded: boolean): PageReading {
  const out: Record<string, number> = {};
  const yields = recorded ? enactedYieldsOf(resolution, model, seat, {live: true}) : resolvingYieldsOf(resolution, model, seat);
  for (const reading of yields) {
    if (reading.context === 'resolving' && reading.amount !== undefined && reading.skipped === undefined) {
      out[`yield:${reading.effect.id}`] = reading.amount;
    }
  }
  const ledger = colonyLedgerOf(resolution, model, seat, {enacted: true, live: true});
  if (ledger !== undefined && !ledger.empty) {
    out['ledger:multiplier'] = ledger.multiplier;
    for (const row of ledger.rows) {
      if (row.state !== 'skipped') {
        out[`ledger:${row.colony}`] = row.total;
      }
    }
  }
  return out;
}

export class ShownIsPaid {
  /** What each seat's page showed at its last look before its record: `<seat>` → the sitting it is of, and its reading. */
  private readonly shown = new Map<Color, {sitting: string, reading: PageReading}>();
  /** How many numbers were compared — a judge that compared nothing is no judge. */
  public compared = 0;
  /** …and how many pages were read while the seat waited. */
  public looks = 0;

  constructor(private readonly before: PageReader = (resolution, model, seat) => rewardPageReading(resolution, model, seat, false)) {}

  /** After an accepted answer: the pages of a live sitting, and every record written since the last look. */
  public judge(game: IGame): Array<ShownFinding> {
    const out: Array<ShownFinding> = [];
    // (A seat's model is the judge's whole cost: read only while a sitting is live, or a seat's record is awaited.)
    if (game.parliament === undefined || (game.parliament.phase === undefined && this.shown.size === 0)) {
      return out;
    }
    for (const player of game.players) {
      if (player.isMarsBot) {
        continue;
      }
      const model = getParliamentModel(game, player);
      const summary = model?.phase ?? model?.lastPhase;
      const instance = model?.phase !== undefined ? model.phase.winner?.instance : model?.lastPhase?.winner.instance;
      const resolution = instance === undefined ? undefined : getResolution(instance.split('#')[0] as Parameters<typeof getResolution>[0]);
      if (model === undefined || summary === undefined || resolution === undefined) {
        continue;
      }
      const sitting = `${summary.generation}|${instance}`;
      const seat = player.color;
      const recorded = (summary.outcomes ?? []).some((o) => o.player === seat && o.kind !== 'reaction');
      if (!recorded) {
        if (model.phase !== undefined && sittingPagesOf(model.phase.step, model.phase.final).includes('reward')) {
          this.looks++;
          this.shown.set(seat, {sitting, reading: this.before(resolution, model, seat)});
        }
        continue;
      }
      const showed = this.shown.get(seat);
      this.shown.delete(seat);
      if (showed === undefined || showed.sitting !== sitting) {
        continue;
      }
      const paid = rewardPageReading(resolution, model, seat, true);
      for (const [row, amount] of Object.entries(showed.reading)) {
        if (paid[row] === undefined) {
          continue; // (its own step is not recorded yet, or it was skipped with its reason)
        }
        this.compared++;
        if (paid[row] !== amount) {
          out.push({seat, parts: [resolution.id, row], what: `the reward page showed ${row} = ${amount} and the sitting paid ${paid[row]} (${resolution.id})`});
        }
      }
    }
    return out;
  }
}
