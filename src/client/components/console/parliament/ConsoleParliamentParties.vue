<template>
  <div class="con-parl__parties" data-parl-parties>
    <template v-for="(p, i) in view.parties" :key="p.party">
      <ConsoleTeleport defer to="[data-parl-ruler-slot]" :disabled="p.party !== rulerShown">
        <div class="con-parl__party"
             :class="[
               'con-parl__party--' + shownStates[i].kind,
               {
                 'con-parl__party--ruler': p.party === rulerShown,
                 'con-parl__party--focus': focusedIndex === i,
                 'con-parl__party--held': shownStates[i].held,
                 'con-parl__party--pulse': accessPulse === p.party || usedPulse === p.party || allyPulse === p.party,
                 'con-parl__party--lost': accessLost === p.party,
               },
             ]"
             :data-party="p.party"
             :data-party-state="shownStates[i].kind"
             :data-action-state="partyActionStates[i].kind"
             :data-parl-ruler-tile="p.party === rulerShown ? '' : undefined"
             @animationend="onPulseEnd($event, p.party)">
          <!-- «Зал» v7: the MEDALLION — the ruler's in the government (`ruler`), the five of the column as ROWS; no formula
               on the overview (the dossier prints it, the reading line names the state). -->
          <ConsolePartyPlaque :party="p.party"
                              :bannerCubes="p.bannerCubes"
                              :bannerGhost="bannerGhost?.party === p.party ? bannerGhost.color : undefined"
                              :size="p.party === rulerShown ? 'ruler' : 'row'"
                              :state="shownStates[i]"
                              :actionState="partyActionStates[i]"
                              :support="supportShown(p)"
                              :viewerColor="viewerColor"
                              :formula="false"
                              :focused="focusedIndex === i"
                              :ruling="p.party === rulerSettled"
                              :rulesByCard="rulerSettledByCard"
                              :roll="rollOf(p.party)"
                              :pick="pickOf(p.party)"
                              :supportOutgoing="outgoingOf(p.party, i)"
                              :supportCounted="rallyCountedPlaces(p.party)"
                              reason="" />
        </div>
      </ConsoleTeleport>
    </template>
  </div>
</template>
<script setup vapor lang="ts">
/*
 * THE PARTIES — every party is ONE DOM instance (the same tile chassis
 * and size): the five OPPOSITION tiles stand in this row, the RULING
 * party's tile is TELEPORTED into the government's ruler slot (v2). A
 * change of government therefore never re-creates a tile: the new
 * ruler's element rises into the slot, the old one comes back into the
 * row — the director FLIPs both from where they stood.
 *
 * (This comment opened the template; the template starts with its root now.)
 */
import {computed, onBeforeUnmount, onMounted, PropType, ref, watch} from 'vue';
import ConsoleTeleport from '@/client/components/console/foundation/ConsoleTeleport.vue';
import {Color} from '@/common/Color';
import {ReduxParty} from '@/common/parliament/ParliamentTypes';
import ConsolePartyPlaque from '@/client/components/console/parliament/ConsolePartyPlaque.vue';
import {parliamentDelegateUp, parliamentFlow, parliamentSupportUp} from '@/client/console/parliament/consoleParliamentFlow';
import {delegateRemovalSupportStanding} from '@/client/console/parliament/delegateRemoval';
import {SupportPromptMeta} from '@/common/models/PlayerInputModel';
import {supportAreaOf} from '@/client/console/parliament/supportPickModel';
import {supportDiscardStanding} from '@/client/console/parliament/supportDiscard';
// `rallyCountedPlaces` — the recount's marks on a plaque's places (TR31), 0 outside a rally: the template calls this
// import itself (one scope: the method that only passed it through is gone).
import {rallyCountedPlaces, rallySupportIncoming, rallySupportReading} from '@/client/console/parliament/neutralRally';
import {rivalSupportIncoming} from '@/client/console/parliament/parliamentRivalVotes';
import {parliamentHolds} from '@/client/console/parliament/parliamentDisplayHolds';
import {
  accessRoadOf, alliancePartnerOf, ParliamentPartyVm, PartyActionStateVm, PartyStateVm, ParliamentViewVm,
} from '@/client/console/parliament/consoleParliamentModel';
import {rectOf, sendAllianceSpark} from '@/client/console/parliament/parliamentFlights';
import {partyAccent} from '@/client/components/premiumCard/partyEmblems';
import {
  allianceImpulseState, alliedPartiesOf, noteAllianceImpulseSeen, owedAllianceImpulses,
} from '@/client/console/parliament/allianceImpulse';
import {sittingMotion} from '@/client/console/parliament/sittingDirector';
import {transferEndVerdict} from '@/client/console/resourceTransfer/transferEndVisible';
import {PROBE_TICK_FALLBACK_MS} from '@/client/console/probeTick';
import {consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import {flowClock} from '@/client/console/kernel/flowClock';
import {FlowScope, polled} from '@/client/console/kernel/flowScope';
import {useFlowScope} from '@/client/console/session/useFlowScope';
import {beginCeilingWait, endedByBudget} from '@/client/console/waitGraph/ceilingWait';
import {motionCeilingMs} from '@/client/components/motion/motionTokens';

/**
 * How long an owed impulse waits for its two seals to be seen before it stays owed for the next mount (named, bounded)
 * — COUNTED FROM THE CHAMBER'S REST, never from the change (FLAKE ZERO Ф4, class N): the access changes the moment the
 * government has changed places, mid-enactment, and the beat's rest after it plays at the machine's pace; on a slow
 * renderer the window ran out before the chamber was ever at rest, and the activation was never shown in its sitting.
 * While the chamber is not at rest the window restarts; `ALLIANCE_IMPULSE_HARD_MAX_MS` bounds it all.
 */
const ALLIANCE_IMPULSE_WAIT_MS = 6_000;
const ALLIANCE_IMPULSE_HARD_MAX_MS = 30_000;

/**
 * The PARTIES tier: six tiles whose centre is their printed mechanic (the
 * ruler's teleported into the government), with the viewer's access state,
 * the focused party's one-line reason, and the pulses of an access gained,
 * lost or a party action used this generation.
 */
defineOptions({name: 'ConsoleParliamentParties'});
const props = defineProps({
  view: {type: Object as PropType<ParliamentViewVm>, required: true},
  partyStates: {type: Array as PropType<ReadonlyArray<PartyStateVm>>, required: true},
  partyActionStates: {type: Array as PropType<ReadonlyArray<PartyActionStateVm>>, required: true},
  viewerColor: {type: String as PropType<Color | undefined>, default: undefined},
  awaitingInput: {type: Boolean, default: false},
  /**
   * THE SUPPORT-AREA MODE's projection (TR12 Party Sanctions — the server's six areas): every plaque reads
   * «N → 0» or its refusal, the focused candidate outlines the cubes that would leave. Undefined outside the mode.
   */
  supportMeta: {type: Object as PropType<SupportPromptMeta | undefined>, default: undefined},
  /**
   * THE DELEGATE MODE's cursor on a support area (TR72): the plaque whose area the figure under the cursor stands
   * in — it takes the cursor and outlines the ONE figure the press would take. Undefined elsewhere (the cursor on a
   * bill's figure, past the press, outside the mode).
   */
  delegateArea: {type: String as PropType<ReduxParty | undefined>, default: undefined},
  /** THE BANNER MODE's ghost (Septem Tribus:redux): the viewer's cube as it will stand on the plaque under the cursor. */
  bannerGhost: {type: Object as PropType<{party: ReduxParty, color: Color} | undefined>, default: undefined},
});

const accessPulse = ref<ReduxParty | undefined>(undefined);
const accessLost = ref<ReduxParty | undefined>(undefined);
const usedPulse = ref<ReduxParty | undefined>(undefined);
/** THE ALLY's answer (TR62): raised on the ARRIVAL of the impulse from its partner's seal, never with the change. */
const allyPulse = ref<ReduxParty | undefined>(undefined);
/** An owed impulse is waiting for its seals (in the air it is its own flight — `allianceImpulseState.flying`). */
const impulseRunning = ref(false);
/** The tier is still mounted (a wait outliving it gives up — the impulse stays owed). */
const impulseAlive = ref(true);
/** The tier's own scope — the impulse's wait for its seals is a row of it, and ends with the tier (`flow` is the Parliament's flow state). */
const flowScope = useFlowScope('console-parliament-parties');
/**
 * THE ACCESS AS SHOWN — the live key, FROZEN while the sitting holds the old government: the response that carries
 * the new ruler arrives at the sitting's start, and the gain/loss pulses fired then (the 1080 storyboard: the new
 * ruler's tile flashed mint and the old one's lost-pulse ran under the Agenda beat) — they belong to the moment the
 * medallions have changed places.
 */
const accessKeyShown = ref('');
const flow = parliamentFlow;
/**
 * THE ROLL CALL's mark for a party (v3 В3 → Парламент v8 Р2 «объект вместо подписи»): while the support scene names
 * the parties, each medallion WEARS why it stands where it stands — a mark on its seal, never a phrase (a word in the
 * row's foot was cut to «НЕ ПРИНЯ…» beside the sockets on every profile but 4K, and the band already says the wave's
 * rule in full). Empty outside the scene.
 */
const rollOf = computed((): (party: ReduxParty) => string => {
  const roll = parliamentHolds.rollStatus;
  return (party: ReduxParty) => roll.get(party) ?? '';
});
/**
 * THE STATE AS SHOWN — by the ruler the plaques STAND by, not by the live view. A sitting's response already carries
 * the new government, while the walk shows the old one until the enactment's beat: the new ruler's tile still on the
 * bench must not say «ПРАВИТ» beside the old ruler's crown (the 1080 storyboard read both for the whole Agenda beat),
 * and the old ruler's keeps its ribbon until it has left the dais. At rest the two answers are one.
 */
const shownStates = computed((): ReadonlyArray<PartyStateVm> => {
  const settled = rulerSettled.value;
  if (settled === props.view.rulingParty) {
    return props.partyStates;
  }
  const byCard = rulerSettledByCard.value;
  return props.view.parties.map((p, i) => {
    const state = props.partyStates[i];
    const rules = state.kind === 'ruling' || state.kind === 'ruling-default';
    if (p.party === settled && !rules) {
      return {...state, kind: byCard ? 'ruling' : 'ruling-default', label: byCard ? 'Ruling' : 'Rules by the starting rule', params: [], tone: 'gold', ring: 'ruling'};
    }
    if (p.party !== settled && rules) {
      // Its card is the one being enacted: until the plaques change places it is a party IN THE VOTE.
      return {...state, kind: 'in-area', label: 'In the vote', params: [], tone: 'cyan', ring: state.delegates >= state.effectDelegates ? 'own' : 'none'};
    }
    return state;
  });
});
/** THE RULER AS SHOWN: the previous ruling party until the enactment's beat has changed the plaques' places. */
const rulerShown = computed((): ReduxParty => {
  return parliamentHolds.rulerBefore ?? props.view.rulingParty;
});
/**
 * THE RULER AS SETTLED — which tile WEARS the ruler's state. `rulerShown` answers WHERE each tile
 * stands (the teleport must move a frame before the FLIP, or there is nothing to invert), and the two
 * answers differ for exactly the length of the swap: a plaque in the air still shows the state of the
 * place it left, and changes in the frame it ARRIVES in («подпись не опережает объект» — the rising
 * tile keeps its empty support sockets until it has landed in the government, the descending one gets
 * its own back on the row; the cubes of a standing stock ride with the tile both ways).
 */
const rulerSettled = computed((): ReduxParty => {
  return parliamentHolds.rulerSettling ?? rulerShown.value;
});
/**
 * …AND WHETHER THAT SETTLED RULER RULES BY AN ENACTED CARD — the fact the support sockets stand on.
 * While the old ruler is still shown or still in the air, the answer is the OLD government's (seeded
 * with the sitting: `rulerBeforeByCard`); at rest it is the live one. Generation 1's starting-rule
 * Greens are the one ruler without a card: their empty sockets stay drawn, and the support step's cube
 * for them lands there.
 */
const rulerSettledByCard = computed((): boolean => {
  const holds = parliamentHolds;
  if (holds.rulerBefore !== undefined || holds.rulerSettling !== undefined) {
    return holds.rulerBeforeByCard ?? true;
  }
  return props.view.enacted !== undefined;
});
/** The focused tile's index in `view.parties`: the row's cursor, or the ruler when the government's tile is the focus zone. */
const focusedIndex = computed((): number => {
  // The overview's cursor — and the SUPPORT-AREA mode's (TR12), which walks the same six plaques by the same record.
  if (parliamentDelegateUp()) {
    return props.delegateArea === undefined ? -1 : props.view.parties.findIndex((p) => p.party === props.delegateArea);
  }
  if (parliamentFlow.stage !== 'browse' && !parliamentSupportUp()) {
    return -1;
  }
  if (parliamentFlow.zone === 'ruler') {
    return props.view.parties.findIndex((p) => p.party === rulerShown.value);
  }
  return parliamentFlow.zone === 'parties' ? parliamentFlow.partyIndex : -1;
});
const accessKey = computed((): string => {
  return (props.view.viewer?.access ?? []).filter((a) => a.hasEffect).map((a) => a.party).join('|');
});
/** The sitting still shows a government other than the live one (the swap has not settled). */
const swapHeld = computed((): boolean => {
  return rulerSettled.value !== props.view.rulingParty;
});
const usedKey = computed((): string => {
  return props.view.parties.filter((_, i) => props.partyActionStates[i]?.kind === 'used').map((p) => p.party).join('|');
});

function accessOf(party: ReduxParty) {
  return props.view.viewer?.access.find((a) => a.party === party);
}
/** A party's seal on screen — on the bench, or on the dais (the ruler's tile is teleported there). */
function sealRect(party: ReduxParty) {
  return rectOf(document.querySelector(`.con-parl__party[data-party="${party}"] .con-pseal__seal`));
}
/**
 * Is `party`'s seal SEEN — painted, at least half opaque, on screen, and the topmost thing at its centre (a vote
 * panel over the benches is in the chamber's own band surface, so the shared verdict alone cannot tell)?
 */
function sealSeen(party: ReduxParty): boolean {
  const tile = document.querySelector(`.con-parl__party[data-party="${party}"]`);
  const seal = tile?.querySelector('.con-pseal__seal');
  if (tile === null || tile === undefined || seal === null || seal === undefined || !transferEndVerdict(seal).visible) {
    return false;
  }
  const r = seal.getBoundingClientRect();
  const top = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2).find((e) => e.closest('.con-parl-flightlayer, .con-transfer') === null);
  return top !== undefined && tile.contains(top);
}
/** The chamber at REST: no beat of a sitting playing, no old government still standing in for the new one. */
function chamberAtRest(): boolean {
  return sittingMotion.beat === '' && parliamentHolds.rulerBefore === undefined && parliamentHolds.rulerSettling === undefined &&
    parliamentHolds.govBefore === undefined;
}
/**
 * THE ALLIANCE'S ACTIVATION (TR62): ONE impulse of light leaves the PARTNER's seal for the ally's, and the ally's
 * borrowed ring answers on its arrival (`allyPulse`, the same one-shot family as an access gained) — played the
 * first time BOTH seals are seen with the chamber at rest (never over a panel, never before the beat that caused
 * it), one party at a time; owed again on the next mount if the chamber leaves first (`allianceImpulse.ts`).
 */
function playOwedAllianceImpulses(): void {
  // (One at a time: waiting for its seals, or in the air. A spark torn down in the air frees the next one.)
  if (impulseRunning.value || allianceImpulseState.flying > 0) {
    return;
  }
  const owed = owedAllianceImpulses(alliedPartiesOf(props.view.viewer?.access));
  const party = owed[0];
  if (party === undefined) {
    return;
  }
  const partner = alliancePartnerOf(accessOf(party));
  if (partner === undefined || consoleReducedMotionActive()) {
    noteAllianceImpulseSeen(party);
    return;
  }
  impulseRunning.value = true;
  // ONE IMPULSE IS ONE RUN OF THE TIER's scope: it stands exactly while its seals are waited for, and its end — by
  // whatever path the wait ends, the tier's unmount among them — lets the next one play.
  void flowScope.run('the alliance impulse', (impulse) => {
    impulse.defer(() => {
      impulseRunning.value = false;
    });
    return awaitImpulseSeals(impulse, party, partner, (still) => playImpulse(party, partner, still));
  });
}
/** The impulse's seals were seen and still (`still`) — the spark leaves; or never in the window — it stays owed. */
function playImpulse(party: ReduxParty, partner: ReduxParty, still: boolean): void {
  if (!still) {
    // Never seen in the window (the chamber stayed covered) — or the tier left: still owed, the next mount or change
    // plays it.
    if (impulseAlive.value) {
      allianceImpulseState.prospect = 'covered';
    }
    return;
  }
  noteAllianceImpulseSeen(party);
  sendAllianceSpark({
    from: sealRect(partner),
    to: sealRect(party),
    accent: partyAccent(partner),
    onLanded: () => {
      if (impulseAlive.value) {
        allyPulse.value = party;
        playOwedAllianceImpulses();
      }
    },
  });
}
/**
 * THE TWO SEALS SEEN AND STANDING STILL, WITH THE CHAMBER AT REST — the impulse's wait, a wait of the tier's own scope
 * and a node of the wait graph while it stands (FREEZE ZERO, stage 3: it was a look that re-armed itself on the probe
 * tick, owned by nobody). `told` is called EXACTLY ONCE, however the wait ends — `true`: the spark may leave (told in
 * the very look that saw the seals still, as the probe tick's look sent it: the flight's proxy registers on the flush
 * that follows); `false`: never in the window, or the tier left.
 *
 * THE WINDOW COUNTS FROM THE CHAMBER'S REST (`ALLIANCE_IMPULSE_WAIT_MS`, restarted while a sitting's beat plays — a
 * budget inside the hard ceiling `ALLIANCE_IMPULSE_HARD_MAX_MS`, both ceilings never scaled down). Its end is the
 * player's screen, not a defect: the impulse stays owed to the next mount or change, and the line says so (`planned`).
 * THE SEALS STAND STILL (П6): «at rest» is also the chamber's own ENTRY — on the first open after the play the seals are
 * visible while the surface still rises, and a spark aimed then was born ~80 px off its seal. Two equal looks in a row
 * (the cursor's settle rule, TR58 — `stableRect`'s own cadence: two looks never inside one step of a fit) cover the
 * entry, a FLIP and a late re-fit alike.
 */
async function awaitImpulseSeals(impulse: FlowScope, party: ReduxParty, partner: ReduxParty, told: (still: boolean) => void): Promise<void> {
  let telling = true;
  const tell = (still: boolean): void => {
    if (telling) {
      telling = false;
      told(still);
    }
  };
  const clock = flowClock();
  const start = clock.now();
  const budget = motionCeilingMs(ALLIANCE_IMPULSE_WAIT_MS);
  const hard = start + motionCeilingMs(ALLIANCE_IMPULSE_HARD_MAX_MS);
  let deadline = Math.min(hard, start + budget);
  const node = beginCeilingWait({
    id: 'parliament:alliance-impulse', owner: 'ConsoleParliamentParties',
    what: `the seals of ${partner} and ${party} seen and standing still, the chamber at rest`,
    maxMs: motionCeilingMs(ALLIANCE_IMPULSE_HARD_MAX_MS), detail: `the alliance impulse ${partner} → ${party}`,
  });
  let lastRects = '';
  const sealsStill = (): boolean => {
    const atRest = chamberAtRest();
    const seen = atRest && sealSeen(partner) && sealSeen(party);
    // (Said every look: the enactment's tail waits on this prospect — a chamber that cannot show it is waited for by nobody.)
    allianceImpulseState.prospect = !atRest ? 'resting' : seen ? 'arming' : 'covered';
    const rects = seen ? [sealRect(partner), sealRect(party)].map((r) => r === undefined ? '-' : `${Math.round(r.left)},${Math.round(r.top)}`).join('|') : '';
    const still = seen && rects === lastRects;
    lastRects = rects;
    if (!atRest) {
      const now = clock.now();
      deadline = Math.min(hard, Math.max(deadline, now + budget));
    }
    node.update(`the alliance impulse ${partner} → ${party} · the chamber ${atRest ? 'at rest' : 'busy'} · the seals ${seen ? 'seen' : 'out of sight'}`);
    return still;
  };
  try {
    for (;;) {
      const left = deadline - clock.now();
      if (left <= 0) {
        node.ceiling(chamberAtRest() ? 'the chamber stood at rest with a seal out of sight — the impulse stays owed to the next look' :
          'the chamber never came to rest — the impulse stays owed to the next mount', endedByBudget(budget, clock.now() - start, {deadline, hard}));
        return;
      }
      const result = await impulse.wait(polled('the two seals seen and standing still, the chamber at rest', sealsStill, PROBE_TICK_FALLBACK_MS), {
        bound: {ms: left, quiet: 'said by the ceiling line'},
        // THE SPARK LEAVES ON THE LOOK THAT SAW THE SEALS STILL — told in that very call.
        onSettle: (settled) => {
          if (settled.status === 'met') {
            node.met();
            tell(impulseAlive.value);
          }
        },
      });
      if (result.status === 'met') {
        return;
      }
      if (result.status !== 'bound' || !impulseAlive.value) {
        // The tier left under it: nobody waits any more, nothing is said.
        node.end();
        return;
      }
    }
  } finally {
    tell(false);
  }
}
/** A plaque's one-shot pulse played out — clear exactly the flag that raised it (one plaque may run two). */
function onPulseEnd(event: AnimationEvent, party: ReduxParty): void {
  if (event.animationName === 'con-parl-access-gain') {
    if (accessPulse.value === party) {
      accessPulse.value = undefined;
    }
    if (allyPulse.value === party) {
      allyPulse.value = undefined;
    }
    if (usedPulse.value === party) {
      usedPulse.value = undefined;
    }
  } else if (event.animationName === 'con-parl-access-lost' && accessLost.value === party) {
    accessLost.value = undefined;
  }
}
/**
 * A party's popular support as SHOWN: what the sitting still keeps on the plaque (a cube the renewal's beat
 * has not moved onto its fresh card yet) and minus what has not ARRIVED yet (the support beat's cubes in the air).
 */
function supportShown(p: ParliamentPartyVm): number {
  // …PLUS the cubes a support-area pick (TR12) emptied that have not LIFTED off this plaque yet, and MINUS the
  // cubes a card's rally (TR31) granted that have not LANDED here yet (each touchdown lands one).
  return Math.max(0, Math.min(3, p.support + (parliamentHolds.support.get(p.party) ?? 0) - (parliamentHolds.supportIncoming.get(p.party) ?? 0) +
    supportDiscardStanding(p.party) + delegateRemovalSupportStanding(p.party) - rallySupportIncoming(p.party) - rivalSupportIncoming(p.party)));
}
/** The support-area mode's reading of a plaque — the server's row (undefined outside the mode); the rally's reading of an area it reached (TR31). */
function pickOf(party: ReduxParty): {current: number, resulting: number, available: boolean, reason?: string} | undefined {
  const rally = rallySupportReading(party);
  if (rally !== undefined) {
    return rally;
  }
  if (props.supportMeta === undefined || !parliamentSupportUp()) {
    return undefined;
  }
  const area = supportAreaOf(props.supportMeta, party);
  return area === undefined ? undefined :
    {current: area.current, resulting: area.resulting, available: area.available, ...(area.reason === undefined ? {} : {reason: area.reason})};
}
/** The cubes the FOCUSED candidate would send away — outlined while the pick is open, never past the press. */
function outgoingOf(party: ReduxParty, index: number): number {
  if (props.delegateArea !== undefined) {
    return party === props.delegateArea ? 1 : 0;
  }
  if (index !== focusedIndex.value || parliamentFlow.stage !== 'support' || parliamentFlow.supportCommitted) {
    return 0;
  }
  const area = supportAreaOf(props.supportMeta, party);
  return area?.available === true ? Math.max(0, area.current - area.resulting) : 0;
}

watch(() => accessKey.value, (now: string): void => {
  if (!swapHeld.value) {
    accessKeyShown.value = now;
  }
});
watch(() => swapHeld.value, (held: boolean): void => {
  if (!held) {
    accessKeyShown.value = accessKey.value;
  }
});
watch(() => accessKeyShown.value, (now: string, was: string): void => {
  const before = new Set(was.split('|').filter((s) => s !== ''));
  const after = new Set(now.split('|').filter((s) => s !== ''));
  const gainedAll = [...after].filter((p) => !before.has(p)) as Array<ReduxParty>;
  // THE ALLIANCE (TR62): a party gained by the alliance road answers only when the impulse from its PARTNER's
  // seal ARRIVES — «реагирует только то, чего коснулись»: the partner's change is the cause, the ally its effect.
  const allied = gainedAll.find((p) => accessRoadOf(accessOf(p)) === 'alliance');
  // THE ACCESS SCENE (2026-10-25): a gain the viewer's own vote is winning is answered when its SEAL LANDS in
  // «ВАШИ ЭФФЕКТЫ» (`accessBeat`, below) — under the vote layer the one-shot would play to nobody.
  const gained = gainedAll.find((p) => p !== allied && p !== parliamentFlow.accessExpected);
  const lost = [...before].find((p) => !after.has(p)) as ReduxParty | undefined;
  // CSS one-shots (`con-parl-access-gain` / `-lost`): each flag is cleared
  // by its own animation's end, never by a timer guessing its length.
  accessPulse.value = gained;
  accessLost.value = lost;
  if (allied !== undefined) {
    playOwedAllianceImpulses();
  }
});
// NO SPARK IN THE AIR ANY MORE, however it ended: the next one owed is played. A landing has asked already (`onLanded`:
// this asks again and finds it running, or nobody owed). A spark torn down silently never lands, and nobody else would
// have asked: with two owed, the second never left its seal under a chamber that stood.
watch(() => allianceImpulseState.flying, (now: number, was: number): void => {
  if (now === 0 && was > 0 && impulseAlive.value) {
    playOwedAllianceImpulses();
  }
});
watch(() => flow.accessBeat, (beat: string): void => {
  if (beat === 'landed' && parliamentFlow.accessParty !== undefined) {
    accessPulse.value = parliamentFlow.accessParty;
  }
});
watch(() => usedKey.value, (now: string, was: string): void => {
  const before = new Set(was.split('|').filter((s) => s !== ''));
  const used = now.split('|').find((p) => p !== '' && !before.has(p)) as ReduxParty | undefined;
  if (used === undefined) {
    return;
  }
  usedPulse.value = used;
});

// The `created` body — AFTER the watchers, where the Options API ran it: the watcher of `accessKeyShown` already
// stands on the initial '' and hears this first write as a change.
accessKeyShown.value = accessKey.value;

onMounted(() => {
  allianceImpulseState.prospect = 'idle';
  // An activation that happened where the chamber was not on screen (the card played from the hand, the vote panel
  // over the benches) is OWED to the first time the seals are seen.
  playOwedAllianceImpulses();
});
onBeforeUnmount(() => {
  impulseAlive.value = false;
  allianceImpulseState.prospect = 'unmounted';
});
</script>
