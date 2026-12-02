import {expect} from 'chai';
import {CardName} from '@/common/cards/CardName';
import {ColonyName} from '@/common/colonies/ColonyName';
import {abortStdProjectCommit, armStdProjectCommit, stdProjectCommitState} from '@/client/console/consoleStdProjectCommit';
import {beginHydroCommit, hydroFlowState, HydroCommitRecord, rollbackHydroCommit} from '@/client/console/hydroFlow/consoleHydroFlow';
import {abortHydroMarker, armHydroMarker, hydroMarkerState} from '@/client/console/hydroMarker/consoleHydroMarker';
import {abortColonyTrade, armColonyTrade, colonyTradeState} from '@/client/console/colonyTrade/consoleColonyTrade';
import {abortStagedPlayCommit, markStagedPlayCommitting, stagedPlayState} from '@/client/console/stagedPlay';
import {pressesCanBeMade, unwindUnlandedPress} from '@/client/console/transport/pressUnwind';
import {announceSubmitTicket, SubmitSettle} from '@/client/console/transport/submitTicket';

/*
 * THE MODULES WHOSE FLOW OUTLIVES ITS PRESS (FREEZE ZERO — issue #255), each through its own arm and its own unwind:
 *  · its OWN press did not land — what it armed is undone;
 *  · its press LANDED, and a later one (the payment, the pick, the discard its flow asks) did not — nothing of it is
 *    touched: this is the field's fault, whichever module it meets;
 *  · armed again while another answer is on its way — the standing plan is not overwritten.
 *
 * The transport's part is said as it says it (a ticket, its end, the pass). Their whole flows are the replays'; what is
 * held here is that each of these modules gives its arm the right owner.
 */
const RECORD: Omit<HydroCommitRecord, 'phase'> = {
  kind: 'plain', fromPosition: 1, toPosition: 2, spend: 1, spendSteel: 0, rewardChoice: undefined, selectedCard: undefined,
  composedRepeat: false, targetBefore: undefined, rewardLines: [], vp: undefined, stageNameKey: undefined,
} as unknown as Omit<HydroCommitRecord, 'phase'>;

type Row = {
  name: string,
  arm(): void,
  /** The same module, armed for another plan. */
  armOther(): void,
  /** What stands of it — a plain snapshot. */
  standing(): unknown,
  /** …and what must stand of it once its own press did not land. */
  rest: unknown,
  clean(): void,
};

const ROWS: ReadonlyArray<Row> = [
  {
    name: 'std-project-commit',
    arm: () => armStdProjectCommit(CardName.ASTEROID_STANDARD_PROJECT),
    armOther: () => armStdProjectCommit(CardName.AQUIFER_STANDARD_PROJECT),
    standing: () => ({phase: stdProjectCommitState.phase, card: stdProjectCommitState.card}),
    rest: {phase: 'idle', card: ''},
    clean: () => abortStdProjectCommit(),
  },
  {
    name: 'hydro-commit',
    arm: () => beginHydroCommit(RECORD),
    armOther: () => beginHydroCommit({...RECORD, toPosition: 5}),
    standing: () => hydroFlowState.commit === undefined ? 'none' : {phase: hydroFlowState.commit.phase, to: hydroFlowState.commit.toPosition},
    rest: 'none',
    clean: () => rollbackHydroCommit(),
  },
  {
    name: 'hydro-marker',
    arm: () => armHydroMarker(1, 2, 'red'),
    armOther: () => armHydroMarker(1, 6, 'red'),
    standing: () => ({active: hydroMarkerState.active, phase: hydroMarkerState.phase, to: hydroMarkerState.phase === 'idle' ? 0 : hydroMarkerState.toPosition}),
    rest: {active: false, phase: 'idle', to: 0},
    clean: () => abortHydroMarker(),
  },
  {
    name: 'colony-trade',
    arm: () => armColonyTrade(ColonyName.PLUTO, 'red'),
    armOther: () => armColonyTrade(ColonyName.LUNA, 'red'),
    standing: () => ({active: colonyTradeState.active, colony: colonyTradeState.active ? colonyTradeState.colonyName : ''}),
    rest: {active: false, colony: ''},
    clean: () => abortColonyTrade(),
  },
  {
    name: 'staged-play-commit',
    arm: () => markStagedPlayCommitting(),
    armOther: () => markStagedPlayCommitting(),
    standing: () => stagedPlayState.committing,
    rest: false,
    clean: () => abortStagedPlayCommit(),
  },
];

describe('THE MODULES WHOSE FLOW OUTLIVES ITS PRESS: an unwind undoes only its own (#255)', () => {
  let serial = 0;
  let free = true;
  /** Every ticket a row announced, so it is ended with the row (`afterEach`). */
  let announced: Array<() => void> = [];

  /** A press that reaches the transport: its ticket, and how it ends. */
  function sends(): {id: string, lands: () => Promise<void>, fails: () => void} {
    const id = `submit:modules#${++serial}`;
    let settle: (result: SubmitSettle) => void = () => {};
    const settled = new Promise<SubmitSettle>((resolve) => {
      settle = resolve;
    });
    announceSubmitTicket({accepted: true, id, settled});
    announced.push(() => settle({id, status: 'refused'}));
    return {
      id,
      lands: async () => {
        settle({id, status: 'applied'});
        await settled;
        await Promise.resolve();
      },
      fails: () => unwindUnlandedPress({submit: id, answered: false}),
    };
  }

  beforeEach(() => {
    free = true;
    pressesCanBeMade(() => free);
    ROWS.forEach((row) => row.clean());
  });
  // Every ticket the row announced is ENDED with it, as the transport ends a press that did not land (it unwinds,
  // then settles; a settle only lets go). The submits on the wire are module state, and the suite is one bundle: a
  // ticket left open would stay «on the wire» for every later spec.
  afterEach(async () => {
    announced.forEach((end) => end());
    announced = [];
    await Promise.resolve();
    ROWS.forEach((row) => row.clean());
    pressesCanBeMade(undefined);
  });

  for (const row of ROWS) {
    describe(row.name, () => {
      it('its own press did not land: what it armed is undone', () => {
        row.arm();
        expect(row.standing(), 'it is armed').to.not.deep.equal(row.rest);
        sends().fails();
        expect(row.standing()).to.deep.equal(row.rest);
      });

      it('its press landed, and a LATER one did not: nothing of it is touched', async () => {
        row.arm();
        const own = sends();
        await own.lands();
        const standing = row.standing();
        expect(standing, 'it stands past its press').to.not.deep.equal(row.rest);
        sends().fails();
        expect(row.standing()).to.deep.equal(standing);
      });

      it('armed again while another answer is on its way: the standing plan is not overwritten', () => {
        row.arm();
        const own = sends();
        const standing = row.standing();
        free = false;
        row.armOther();
        expect(row.standing(), 'the second press armed nothing').to.deep.equal(standing);
        own.fails();
        expect(row.standing(), 'and the first one still undoes its own').to.deep.equal(row.rest);
      });
    });
  }
});
