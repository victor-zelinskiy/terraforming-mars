/*
 * «КАРЬЕРА» — A CARD STEP's TAKE IS A WAIT OF THE WALK's RUN (FREEZE ZERO, stage 3 — every wait bounded and OWNED;
 * `agendaWalkDirector.ts` `runAgendaWalk` / `deliverAgendaCardStep`).
 *
 * A walk that crosses a card step waits there for the card to land in the dock: the cover lifts off the node, the card
 * stands before the player, «Взять», the card flies into the dock. While it waits, the walk's holds stand DOWN
 * (`agendaWalkMotion.awaitingCard`) — a wall clock over a player's reading is no net. That wait was a watcher nobody
 * owned: the walk's `skip()` (the tier's teardown, a walk displaced by another) and the session leaving under the walk
 * did not stop it, so the mark stood with the walk gone and its glide hold stood down — the next walk's hold was never
 * stood down for its own take (the mark never changed), and a card landing later moved a walk that was over. The take is
 * a wait of the walk's run now: whatever ends the walk ends it, the mark falls, the step's entry is let go. While the
 * card stands before the player the wait has no clock — the player reads it as long as they like.
 */
import {expect} from 'chai';
import {Color} from '@/common/Color';
import {CardName} from '@/common/cards/CardName';
import {CardModel} from '@/common/models/CardModel';
import {waitTable} from '@/client/console/kernel/flowScope';
import {beginConsoleSession, endConsoleSession} from '@/client/console/session/consoleSession';
import {resetAgendaWalkFlow} from '@/client/console/parliament/agendaWalk';
import {
  AGENDA_BEAT_GAP_MS, AGENDA_SEGMENT_MS, AgendaWalkHandle, agendaWalkMotion, deliverAgendaStepReward, runAgendaWalk,
} from '@/client/console/parliament/agendaWalkDirector';
import {resetParliamentHolds} from '@/client/console/parliament/parliamentDisplayHolds';
import {agendaCardOwed, markAgendaCardLifted, queueAgendaBonuses, resetParliamentRewards} from '@/client/console/parliament/parliamentRewardBeat';
import {resetParliamentFlow} from '@/client/console/parliament/consoleParliamentFlow';
import {enterWorkspace, resetWorkspaceStack} from '@/client/console/consoleWorkspaceStack';
import {boardCardBonusState, endBoardCardBonus, resetBoardCardBonus} from '@/client/console/boardCardBonus/consoleBoardCardBonus';
import {reconcileDrawnCards} from '@/client/components/drawnCards/drawnCardsState';
import {releaseInFlight} from '@/client/console/handDock/handDeliveryState';
import {installMotionClock, MotionClock} from '../testing/motionClock';

const BLUE = 'blue' as Color;

function resetAll(): void {
  resetAgendaWalkFlow();
  resetParliamentHolds();
  resetParliamentRewards();
  resetParliamentFlow();
  resetWorkspaceStack();
  resetBoardCardBonus();
  reconcileDrawnCards([]);
  agendaWalkMotion.awaitingCard = undefined;
}

/** The Parliament with its Agenda track ON SCREEN (the cover scene's one precondition) — its frame on stage, its section in the page. */
function trackOnScreen(): HTMLElement {
  enterWorkspace('parliament', {anchor: {type: 'always'}});
  const parl = document.createElement('div');
  parl.className = 'con-parl';
  const track = document.createElement('div');
  track.setAttribute('data-parl-agenda', '');
  parl.appendChild(track);
  document.body.appendChild(parl);
  return parl;
}

/** What of the walk stands in the kernel's wait table (its owner's kind and label, the family, the bound). */
function walkWaits(): Array<string> {
  return waitTable().filter((row) => /agenda-(walk-phrase|card-step)/.test(row.owner))
    .map((row) => `${row.owner.replace(/#[0-9]+/g, '')} · ${row.family}${row.boundMs === undefined ? '' : ` ≤${row.boundMs}ms`}`);
}

describe('«КАРЬЕРА» · a card step\'s take is a wait of the walk\'s run — it ends with the walk, and has no clock while the card is the player\'s', () => {
  let motion: MotionClock;
  let parl: HTMLElement;
  let handle: AgendaWalkHandle | undefined;
  const trail: Array<string> = [];

  beforeEach(() => {
    resetAll();
    motion = installMotionClock();
    parl = trackOnScreen();
    trail.splice(0);
    // The server dealt the card step's batch with the answer; the walk's ledger owes the step's card.
    reconcileDrawnCards([{id: 41, source: {type: 'agenda'}, segments: [{source: {type: 'agenda'}, count: 1}], cards: [{name: CardName.FISH} as CardModel]}]);
    queueAgendaBonuses([{generation: 3, player: BLUE, step: 2, kind: 'card'}]);
  });

  afterEach(() => {
    handle?.skip();
    handle = undefined;
    parl.remove();
    endConsoleSession('the spec is over');
    resetAll();
    motion.uninstall();
  });

  /** A walk 1 → 3 whose step ② pays a card; the reward of ② is the ledger's own delivery, handed the walk's run. */
  async function walkToTheCardStep(): Promise<void> {
    handle = runAgendaWalk({player: BLUE, from: 1, to: 3, steps: [{to: 2, bonus: 'card'}, {to: 3}]}, {
      onLead: (leg) => trail.push(`lead:${leg.to}`),
      glide: (leg, onLocked) => {
        trail.push(`glide:${leg.to}`);
        onLocked();
      },
      rewardStep: (leg, done, walk) => deliverAgendaStepReward(document.createElement('div'), 3, leg.to, done, walk),
      release: (onGone) => onGone(),
      onLanded: () => trail.push('landed'),
    });
    await motion.advance(AGENDA_SEGMENT_MS + 50);
    expect(trail, 'the marker locked on ②').to.deep.eq(['lead:2', 'glide:2']);
    expect(boardCardBonusState.active, 'the cover scene is armed off ②').to.eq(true);
    expect(agendaWalkMotion.awaitingCard, 'the take stands: the walk\'s holds stand down for it').to.eq(2);
  }

  it('the walk SKIPPED while its card step waits: the step ends with it — the mark falls, the entry is let go, a card landing later moves nothing', async () => {
    await walkToTheCardStep();
    handle?.skip();
    expect(agendaWalkMotion.awaitingCard, 'the walk is over: the mark its holds stood down for may not outlive it').to.eq(undefined);
    expect(agendaCardOwed(2), 'the step\'s entry is let go — whoever holds the batch presents it').to.eq(false);
    expect(walkWaits(), 'nothing of the walk stands').to.deep.eq([]);
    releaseInFlight(CardName.FISH);
    await motion.advance(AGENDA_BEAT_GAP_MS + AGENDA_SEGMENT_MS + 100);
    expect(trail, 'no leg after the skip').to.deep.eq(['lead:2', 'glide:2']);
  });

  it('the SESSION leaves under the walk (a shell that died without its hooks): the step ends with the walk, the mark falls', async () => {
    beginConsoleSession();
    await walkToTheCardStep();
    endConsoleSession('the game screen left');
    expect(agendaWalkMotion.awaitingCard, 'the walk\'s session is over: the mark may not outlive it').to.eq(undefined);
    expect(walkWaits(), 'nothing of the walk stands').to.deep.eq([]);
    expect(handle?.active(), 'a walk whose session left is over').to.eq(false);
  });

  it('the take is the walk\'s wait, the PLAYER\'s — no clock: a reading past every ceiling around it holds the walk, the card\'s landing moves it on', async () => {
    await walkToTheCardStep();
    // (The walk waits for its step's reward to report — the PLAYER's too while the card is theirs: no bound; the take
    // itself is the card step's wait, in the walk's run.)
    expect(walkWaits(), 'waits of the walk\'s run, with no bound').to.deep.eq(['scene:agenda-walk-phrase · signal', 'task:agenda-card-step · condition']);
    // The cover has lifted and the scene has handed the card over: it stands before the player, waiting for «Взять» (the
    // ledger stands down — the take is theirs).
    markAgendaCardLifted(2);
    endBoardCardBonus({kind: 'played'});
    await motion.advance(45_000);
    expect(agendaWalkMotion.awaitingCard, 'past the registry\'s 35 s ceiling and the walk\'s hold: still the player\'s take').to.eq(2);
    expect(trail, 'the walk waits for the card').to.deep.eq(['lead:2', 'glide:2']);
    releaseInFlight(CardName.FISH);
    expect(agendaWalkMotion.awaitingCard, 'the card has landed: the walk\'s holds stand up again').to.eq(undefined);
    await motion.advance(AGENDA_BEAT_GAP_MS + AGENDA_SEGMENT_MS + 100);
    expect(trail, 'the next leg goes on the card\'s landing').to.deep.eq(['lead:2', 'glide:2', 'lead:3', 'glide:3', 'landed']);
    expect(walkWaits(), 'the walk has landed: nothing of it stands').to.deep.eq([]);
  });
});
