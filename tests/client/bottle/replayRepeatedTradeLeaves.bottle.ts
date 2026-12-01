/*
 * A COPIED TRADE ENDS ITS ACTION — #166 (the autopilot's browser game 175020, 2026-12-01: «card-actions:executing» stood
 * 5 672 ms with nothing in flight, then A on a live «Подтвердить выполнение» did nothing).
 *
 * R&D Funding repeats an action of one of the seat's cards. Titan Floating Launch-pad's is a trade for a floater, and a
 * REPEATED trade is asked by the SERVER (a colony pick, a step of «Действия карт») — nothing like the trade the card's
 * own action opens (its colony step is the player's own door, and its confirm is the whole move). The answer came, the
 * turn was free again, the colonies brought their result home and left, and the action workspace stayed: its composer
 * still offering «Confirm action», its frame in the executing beat with no claim, nothing flying, nobody to end it. With
 * no press the liveness arbiter tore it down eleven seconds later (`workspace-stall`, `liveness/stall/unserved`).
 *
 * The cause: the step's end let the host go through the outcome CLAIM's host (`foldWorkspaceAfterResult()` with no kind),
 * and a copied trade raises no claim — so nothing was concluded.
 */
import {expect} from 'chai';
import {bootBottle, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {CardName} from '@/common/cards/CardName';
import {ColonyName} from '@/common/colonies/ColonyName';

/** What the fixture's seat lacks: the card whose action is repeated, with floaters on it, and that action used once. */
type EditedSeat = {id: string, color: string, playedCards?: Array<unknown>, tableau?: Array<unknown>, actionsThisGeneration: Array<string>, pendingInitialActions: Array<string>};

const ADD_FLOATER = 'Add 1 floater to ANY JOVIAN CARD';
const TRADE = 'trade for free';
type EditedColony = {name: string, colonies: Array<string>};
/** How long a finished action's workspace may stand after its last step left (its own leave, and a margin). */
const LEAVES_WITHIN_MS = 2_500;

describe('A COPIED TRADE ENDS ITS ACTION (#166)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let restoreRandom: (() => void) | undefined;

  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(0.42);
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
  });

  const asked = (live: ConsoleBottle): string => live.view()?.waitingFor?.type ?? 'nothing';
  const tiles = (): Array<HTMLElement> => Array.from(document.querySelectorAll<HTMLElement>('.con-cardactions')).slice(-1)
    .flatMap((workspace) => Array.from(workspace.querySelectorAll<HTMLElement>('.con-cardactions__tile')));
  const composers = (): number => document.querySelectorAll('.con-composer').length;
  const focusedTile = (): string => tiles().filter((el) => el.className.includes('--focused')).map((el) => el.textContent ?? '').join(' ');
  const focusedColony = (): string =>
    document.querySelector('.con-coltile--focused [data-colony-trade-source]')?.getAttribute('data-colony-trade-source') ?? '';
  const where = (live: ConsoleBottle): string => `${live.frames().join(' > ') || 'no frame'} · asked ${asked(live)} · «${live.bar()}»`;

  /**
   * «Действия карт» open on the law, its repeat list open on `option`: Titan Floating Launch-pad's, by its own words.
   * `ownPluto`: Pluto (it pays cards) stands in for Vesta, with a colony of the seat's own (its bonus: draw one, then
   * discard one), so a trade there goes on into a draw and a discard.
   */
  async function repeatList(option: string, ownPluto = false): Promise<ConsoleBottle> {
    const table = await bottleServer().bootFixture('parliament-rdfunding-enacted', (game) => {
      const seat = game.players.find((player) => player.color === 'red') as unknown as EditedSeat;
      if (ownPluto) {
        const vesta = (game.colonies as unknown as Array<EditedColony>).find((colony) => colony.name === ColonyName.VESTA);
        expect(vesta, 'the table has a Vesta to replace').to.not.equal(undefined);
        vesta!.name = ColonyName.PLUTO;
        vesta!.colonies = [seat.id];
      }
      (seat.tableau ?? seat.playedCards)!.push({name: CardName.TITAN_FLOATING_LAUNCHPAD, resourceCount: 2});
      seat.actionsThisGeneration.push(CardName.TITAN_FLOATING_LAUNCHPAD);
      // (The corporation's first action would stand before the action menu: another subject.)
      seat.pendingInitialActions = [];
    });
    const live = await bootBottle(table, {seat: table.seats.findIndex((seat) => seat.color === 'red')});
    await live.advance(6_000);
    expect(asked(live), `the seat has its turn — ${where(live)}`).to.equal('or');
    await live.press('Period');
    await live.advance(1_200);
    await live.press('ArrowUp');
    await live.advance(2_000);
    expect(live.frames(), where(live)).to.deep.equal(['card-actions:browse']);
    expect(document.querySelectorAll('.con-cardactions__tile--focused[data-action-resolution="RDX_SCIENTISTS_RD_FUNDING"]').length,
      'the law\'s tile has the focus').to.equal(1);
    await live.press('Enter');
    await live.advance(2_000);
    expect(composers(), `the law's stage — ${where(live)}`).to.equal(1);
    await live.press('Enter');
    await live.advance(2_000);
    expect(live.frames().some((frame) => frame.startsWith('repeat-pick')), `the repeat list — ${where(live)}`).to.equal(true);
    for (let i = 0; i < 12 && !focusedTile().includes(option); i++) {
      await live.press(i % 3 === 2 ? 'ArrowRight' : 'ArrowDown');
      await live.advance(400);
    }
    expect(focusedTile(), `the list stands on «${option}»`).to.contain(option);
    return live;
  }

  /** The option is picked in the list, its card's setup is accepted, and the law's own CTA commits. */
  async function commitTheRepeat(live: ConsoleBottle): Promise<void> {
    for (const step of ['into its card\'s setup', 'picked', 'committed']) {
      await live.press('Enter');
      await live.advance(step === 'committed' ? 800 : 2_000);
    }
  }

  /**
   * What a net or an arbiter had to end. ONE record is another question: a card with no place to lift from. The Pluto
   * road below says it on the code before the fix too, word for word and before anything leaves. Whether that is this
   * world without a layout or a defect of the hand's intake is not judged here, so it is left out by its exact name.
   */
  const stalls = (live: ConsoleBottle): Array<string> => [
    ...live.lines().filter((line) => /\[workspace-stall\]|\[liveness\]|\[workspace-conclusion\]/.test(line)),
    ...live.journal().filter((entry) => entry.kind === 'stall').map((entry) => `${entry.family}: ${entry.title}`),
  ].filter((said) => !said.startsWith('net-ended: hand-intake:no-source'));

  it('R&D Funding repeats the trade: once its colonies have left, the workspace leaves with them', async () => {
    const live = await repeatList(TRADE);
    await commitTheRepeat(live);
    expect(await live.until(() => asked(live) === 'colony' && live.frames().some((frame) => frame.startsWith('colonies')), 8_000, 50),
      `the server asks for the colony, inside the action — ${where(live)}`).to.equal(true);
    expect(live.frames()[0], where(live)).to.match(/^card-actions:/);
    await live.advance(1_500);
    await live.press('Enter');
    await live.advance(1_500);
    expect(live.bar(), 'the colony\'s own stage offers the trade').to.match(/Trade/);
    await live.press('Enter');
    expect(await live.until(() => asked(live) === 'or', 6_000, 16), `the trade is made, the turn is free — ${where(live)}`).to.equal(true);
    expect(await live.until(() => !live.frames().some((frame) => frame.startsWith('colonies')), 12_000, 16),
      `the colonies bring their result home — ${where(live)}`).to.equal(true);

    // THE LAST STEP OF THE ACTION HAS LEFT. Nothing is owed and nothing flies: the whole workspace goes with it.
    const left = await live.until(() => live.frames().length === 0, LEAVES_WITHIN_MS, 16);
    expect(left, `the finished action's workspace left — ${where(live)}`).to.equal(true);
    // (The surface plays its leave out: its composer is gone with it, not a beat after the frame.)
    expect(await live.until(() => composers() === 0, LEAVES_WITHIN_MS, 16),
      `no composer is left offering the action that was performed — ${where(live)}`).to.equal(true);
    // …and it was its own ending, not a net's: nothing is judged to be standing still.
    await live.advance(14_000);
    expect(live.frames(), `nothing came back — ${where(live)}`).to.deep.equal([]);
    expect(stalls(live), 'no net had to end anything').to.deep.equal([]);
  });

  it('CONTROL — the same card\'s other action (a floater) leaves as it does today: no step, no net', async () => {
    const live = await repeatList(ADD_FLOATER);
    await commitTheRepeat(live);
    expect(await live.until(() => live.frames().length === 0, 8_000, 50), `the action's workspace left — ${where(live)}`).to.equal(true);
    expect(asked(live), 'the turn goes on').to.equal('or');
    await live.advance(14_000);
    expect(live.frames(), where(live)).to.deep.equal([]);
    expect(stalls(live), 'no net had to end anything').to.deep.equal([]);
  });

  it('a copied trade that still owes a draw and a discard keeps its workspace for both, and THEN it leaves', async () => {
    const live = await repeatList(TRADE, true);
    await commitTheRepeat(live);
    expect(await live.until(() => asked(live) === 'colony' && focusedColony() !== '', 8_000, 50), where(live)).to.equal(true);
    await live.advance(1_500);
    for (let i = 0; i < 8 && focusedColony() !== ColonyName.PLUTO; i++) {
      await live.press('ArrowRight');
      await live.advance(400);
    }
    expect(focusedColony(), where(live)).to.equal(ColonyName.PLUTO);
    await live.press('Enter');
    await live.advance(1_500);
    expect(live.bar(), 'the stage of the colony offers the trade').to.match(/Trade/);
    await live.press('Enter');
    expect(await live.until(() => asked(live) === 'card', 8_000, 16), `the trade is made, a discard is asked — ${where(live)}`).to.equal(true);

    // The cards are taken, a card is discarded: pressed by what the screen offers, the workspace standing all the while.
    const without: Array<string> = [];
    for (let i = 0; i < 24 && asked(live) === 'card'; i++) {
      if (live.offered().some((offer) => offer.key === 'Enter')) {
        await live.press('Enter');
      }
      for (let step = 0; step < 10 && asked(live) === 'card'; step++) {
        await live.advance(150);
        if (!live.frames()[0]?.startsWith('card-actions')) {
          without.push(where(live));
        }
      }
    }
    expect(asked(live), `the discard is answered — ${where(live)}`).to.equal('or');
    expect(without, 'the action kept its workspace for as long as it owed something').to.deep.equal([]);

    expect(await live.until(() => live.frames().length === 0, 12_000, 16), `…and it left when nothing was owed — ${where(live)}`).to.equal(true);
    await live.advance(14_000);
    expect(live.frames(), `nothing came back — ${where(live)}`).to.deep.equal([]);
    expect(stalls(live), 'no net had to end anything').to.deep.equal([]);
  });
});
