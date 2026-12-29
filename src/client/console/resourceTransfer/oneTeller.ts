import {noteTransferTrail} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {sessionState} from '@/client/console/session/consoleSession';

/**
 * ONE UNIT, ONE TELLER (P66 · GJ — the owner, 2026-11-05: «двойной показ — критический баг, защита должна быть
 * АРХИТЕКТУРНОЙ»). A change the player is shown has exactly ONE story. Where two stories of the same response can reach
 * for the same unit, the unit is CLAIMED here for the applied view, the first teller wins, and a second claimant YIELDS —
 * it never tells — while the sentinel names the collision in every build (red on every e2e spec: `consoleTest.ts`
 * `transferEndsGuard`). A yield is never a normal path: it means an exclusion upstream (a phase gate, a host flag) let
 * two tellers through, and THAT is the bug to fix.
 *
 * The units claimed today:
 *  · `scale-step-rating` — the rating a scale step pays. The FIELD tells it in the action phase (`scaleStepRatingBeat` —
 *    one token per step off the marker's rim); the HERO tells it on the start host, where the board is covered
 *    (`seedRailReward` of a rail reward whose cause is born on a printed scale icon — `bornOn`). Never both.
 * The table's answer to a rating (the ruling Greens' M€) is single by the ANSWER LEDGER instead (`declareHeldAnswers`
 * → the card-reaction seeder ATTACHES a declared row to the host and plays no standalone chain for it): the answer is
 * always shown by the card-reaction framework (the party's emblem rises, its tokens are born there); the host only gives
 * it its moment, after its own cause has landed.
 *
 * Claims are keyed by the APPLIED VIEW object (the one the apply block hands every seeder), so they live exactly as long
 * as that response and need no reset.
 */
export const TOLD_TWICE = '[transfer] told twice';

/** The rating a scale step pays (temperature / oxygen / Venus) — see the header. */
export const SCALE_STEP_RATING_UNIT = 'scale-step-rating';

const claims = new WeakMap<object, Map<string, string>>();

/**
 * Claim `unit` of the response `view` for `teller`. True: tell it (first claim, or the same teller again). False: another
 * teller already tells it — yield, tell nothing; the collision is named (trail + sentinel). A missing view claims nothing
 * and never refuses (no response, no collision).
 */
export function claimTeller(view: object | undefined, unit: string, teller: string): boolean {
  if (view === undefined) {
    return true;
  }
  let owners = claims.get(view);
  if (owners === undefined) {
    owners = new Map();
    claims.set(view, owners);
  }
  const owner = owners.get(unit);
  if (owner === undefined || owner === teller) {
    owners.set(unit, teller);
    return true;
  }
  noteTransferTrail('teller:yield', {unit, tells: owner, yields: teller});
  console.warn(`${TOLD_TWICE} — ${unit}: ${owner} tells it; ${teller} reached for it too and yields (a second story of one change — find the exclusion that let it through)`);
  return false;
}

/** Who tells `unit` of the response `view` (a probe's / a spec's read). */
export function tellerOf(view: object | undefined, unit: string): string | undefined {
  return view === undefined ? undefined : claims.get(view)?.get(unit);
}

/**
 * THE RESPONSE'S OTHER TELLERS (FREEZE ZERO stage 8, slice 3 — the law of slice 1b: «a site becomes a door only where
 * its mismatch means that NOBODY shows the unit»). A check that is not the only teller of its rows — the played card's
 * rail answer, a rail reward — found a row moved otherwise than it promised. Alone it cannot say «untold»: the rows it
 * reads carry other tellers' units of the same response (the card-reaction stage flies a reactor's answer nobody held —
 * P63 under Business Empire, Venus Contract under Venus Shuttles), and a door there said «untold» over stories told
 * (CI 47972890760, 48024622506). So it SUSPECTS, and the apply block judges at its END, once every teller has seeded:
 * a row a teller AFTER the suspect held (its holds counted from the suspect's own moment — what the suspect itself held
 * before cannot answer for it) is told by that teller; a row nobody held after it is told by NOBODY, and the suspect's
 * story speaks — the door. Outside an open block (a check run off the apply block) the caller keeps its own say.
 *
 * ONE block at a time, opened and closed by the transport in one synchronous run (`seedRewardHolds`): a block left open
 * by a seeder that threw is dropped by the next opening, named in the trail.
 */
type HeldSnapshot = Readonly<Record<string, number>>;
type Suspect = {teller: string, rows: ReadonlyArray<string>, at: HeldSnapshot, speak: () => void, unpaid: Readonly<Record<string, number>>};
/** What the server says of the response beside the rows themselves — the debts are judged by it (below). */
export type TellerBlockFacts = {
  /** The server's running count of what the seat was paid, per row (`PlayerViewModel.railGains`); absent — it does not count. */
  gains?: Readonly<Record<string, number>>,
  /** The press's chain is over: the seat is asked nothing, or stands on its turn's menu again. */
  chainOver: boolean,
};
/** What the response's own play brought, per row: paid by it, and held by its scene. */
type PlayGains = {paid: Record<string, number>, held: Record<string, number>};
type TellerBlock = {view: object, snapshot: () => HeldSnapshot, opened: HeldSnapshot, facts: TellerBlockFacts, suspects: Array<Suspect>, play: PlayGains};
let tellerBlock: TellerBlock | undefined;

/**
 * PROMISED, AND NOT PAID YET. The server may ask a question before it pays an answer: Splice, played in the opening, gives
 * its 44 M€ with the press, asks for the bought projects, and only then pays the 4 M€ its own tag wakes. The check of
 * the first response found nothing of them and said the story untold (the bottle's game 251048) — of money that had
 * not been paid. Such a row is a DEBT: judged in the response the server's count says it was paid in, told when a teller
 * of THAT response held it; and spoken when the press's chain ends without it.
 */
type Debt = {teller: string, row: string, amount: number, from: number, speak: () => void};
let debts: ReadonlyArray<Debt> = [];

/** The held snapshot's key of a verdict row: a card resource is held by its KIND (`…:microbe@Decomposers` → `…:microbe`). */
export function heldRowKey(row: string): string {
  const at = row.indexOf('@');
  return at < 0 ? row : row.slice(0, at);
}

/** Open the block of the response `view` (the transport, before its first seeder). `snapshot` reads every row held now. */
export function openTellerBlock(view: object | undefined, snapshot: () => HeldSnapshot, facts: TellerBlockFacts = {chainOver: true}): void {
  if (tellerBlock !== undefined) {
    noteTransferTrail('teller:block-dropped', {suspects: tellerBlock.suspects.length});
  }
  tellerBlock = view === undefined ? undefined : {view, snapshot, opened: snapshot(), facts, suspects: [], play: {paid: {}, held: {}}};
}

/**
 * A check of the response `view` found `rows` (verdict row keys) moved otherwise than it promised. True: suspected —
 * the block's end judges it and calls `speak` only when nobody after the suspect held one of those rows. False: no
 * block of `view` is open (or no row to judge) — the caller keeps its own say. `unpaid` — the rows nothing of the promise
 * was applied to, with what it promised them (`RailRewardVerdict.unpaid`): a debt while the chain goes on.
 */
export function suspectUntold(
  view: object | undefined, teller: string, rows: ReadonlyArray<string>, speak: () => void, unpaid: Readonly<Record<string, number>> = {},
): boolean {
  const block = tellerBlock;
  if (block === undefined || view === undefined || block.view !== view || rows.length === 0) {
    return false;
  }
  block.suspects.push({teller, rows, at: block.snapshot(), speak, unpaid});
  return true;
}

/**
 * WHAT THE PLAY OF THIS RESPONSE BRINGS BY ITSELF — its own printed gains the server paid (`paid`), and those of them its scene holds (`held`). No debt of an
 * earlier press is paid by them: Inventrix, merged over Sagitta, brings its 45 M€, and Sagitta's own 4 were still behind the next question (campaign 9.5).
 */
export function notePlayGains(view: object | undefined, paid: Readonly<Record<string, number>>, held: Readonly<Record<string, number>>): void {
  if (tellerBlock === undefined || tellerBlock.view !== view) {
    return;
  }
  for (const [into, from] of [[tellerBlock.play.paid, paid], [tellerBlock.play.held, held]] as const) {
    for (const [row, amount] of Object.entries(from)) {
      into[row] = (into[row] ?? 0) + amount;
    }
  }
}

/** Close the open block (the transport, after its last seeder): every suspect judged against the tellers after it. */
export function closeTellerBlock(): void {
  const block = tellerBlock;
  tellerBlock = undefined;
  if (block === undefined || (block.suspects.length === 0 && debts.length === 0)) {
    return;
  }
  const now = block.snapshot();
  settleDebts(block, now);
  for (const suspect of block.suspects) {
    const nobody = suspect.rows.filter((row) => (now[heldRowKey(row)] ?? 0) === (suspect.at[heldRowKey(row)] ?? 0));
    if (nobody.length === 0) {
      noteTransferTrail('teller:another-tells', {teller: suspect.teller, rows: suspect.rows.join(' ')});
    } else if (block.facts.gains !== undefined && !block.facts.chainOver && nobody.every((row) => suspect.unpaid[row] !== undefined)) {
      const gains = block.facts.gains;
      noteTransferTrail('teller:owed', {teller: suspect.teller, rows: nobody.join(' ')});
      debts = [...debts, ...nobody.map((row) => ({
        teller: suspect.teller, row: heldRowKey(row), amount: suspect.unpaid[row], from: gains[heldRowKey(row)] ?? 0, speak: suspect.speak,
      }))];
    } else {
      noteTransferTrail('teller:nobody-tells', {teller: suspect.teller, rows: nobody.join(' ')});
      suspect.speak();
    }
  }
}

/** The debts of earlier responses against this one: paid and told, paid and told by nobody, or never paid. */
function settleDebts(block: TellerBlock, now: HeldSnapshot): void {
  const {gains, chainOver} = block.facts;
  debts = debts.map((debt) => ({...debt, from: debt.from + (block.play.paid[debt.row] ?? 0)})).filter((debt) => {
    const paid = (gains?.[debt.row] ?? 0) - debt.from;
    if (paid >= debt.amount) {
      if ((now[debt.row] ?? 0) > (block.opened[debt.row] ?? 0) + (block.play.held[debt.row] ?? 0)) {
        noteTransferTrail('teller:owed-told', {teller: debt.teller, row: debt.row});
      } else {
        noteTransferTrail('teller:nobody-tells', {teller: debt.teller, rows: debt.row});
        debt.speak();
      }
      return false;
    }
    // (A count that fell is a server that loaded the game anew: the debt cannot be read off it any more.)
    if (paid < 0 || gains === undefined) {
      return false;
    }
    if (chainOver) {
      noteTransferTrail('teller:never-paid', {teller: debt.teller, row: debt.row, amount: debt.amount});
      debt.speak();
    }
    return !chainOver;
  });
}

sessionState('one-teller-block', () => {
  tellerBlock = undefined;
  debts = [];
}, 611);
