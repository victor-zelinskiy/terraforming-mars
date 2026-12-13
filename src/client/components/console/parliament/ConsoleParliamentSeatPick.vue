<template>
  <div class="con-parl__delegate con-parl__delegate--live con-parl__delegate--seat" data-parl-stage="seat" data-parl-seat-pick :data-seat-party="slot.party">
    <div class="con-parl__delegate-stage">
      <transition name="con-parl-xfade">
        <div :key="slot.instance" class="con-parl__delegate-body" data-parl-seat-reading>
          <div class="con-parl__delegate-who">
            <span class="con-parl__delegate-figure" aria-hidden="true">
              <PlayerDelegate v-if="viewerColor !== undefined" :color="viewerColor" :size="figure" :glow="false" />
            </span>
            <span class="con-parl__delegate-id">
              <span class="con-parl__info-kicker con-parl__delegate-kicker">{{ $t('Chairman seat') }}</span>
              <b class="con-parl__delegate-name">{{ $t('Your delegate') }}</b>
              <span class="con-parl__delegate-place">
                <img class="con-parl__delegate-emblem" :src="emblem" alt="" />
                <span data-parl-seat-from>{{ placeLine }}</span>
              </span>
              <span class="con-parl__delegate-dest">
                <span class="con-parl__fact-arrow" aria-hidden="true">→</span>{{ $t('To the chairman seat') }}
              </span>
              <span v-if="seatCandidates.length === 1" class="con-parl__delegate-sole" data-seeded-mark>{{ $t('The only target') }}</span>
            </span>
          </div>
          <div class="con-parl__delegate-read">
            <p class="con-parl__delegate-lead">{{ $t('All your delegates are on resolutions. Choose which one gives a delegate up for the seat.') }}</p>
            <div class="con-parl__facts con-parl__delegate-facts" data-parl-seat-facts>
              <ConsoleVoteFactRow v-for="fact in facts" :key="fact.id + ':' + fact.before.key" :fact="fact" :figurePx="factFigure" />
            </div>
          </div>
        </div>
      </transition>
    </div>
    <div class="con-parl__cta con-parl__delegate-cta" :class="{'con-parl__cta--ready': flow.stage === 'seat', 'con-parl__cta--busy': flow.stage === 'submitting'}" data-parl-cta @click="submit()">
      <GamepadGlyph v-if="flow.stage === 'seat'" control="confirm" class="con-parl__cta-glyph" />
      <span class="con-parl__cta-label">{{ $t(flow.stage === 'submitting' ? 'Performing…' : 'Take the delegate') }}</span>
    </div>
  </div>
</template>
<script setup vapor lang="ts">
/*
 * CHAIRMAN SEAT — the mandatory pick: every delegate of the viewer's is on
 * a resolution; ◀ ▶ walk the candidate resolutions ON THE TABLE, A takes the
 * delegate off the one under the cursor for the seat.
 *
 * THE TABLE STAYS (every candidate in view — invariant 3): the panel is the
 * reading of the figure under the cursor, over the CAREER's row — the delegate
 * mode's own grammar («ИЗГНАНИЕ»). A stage that covered the table named one
 * resolution at a time and drew none of them.
 */
import {computed, PropType} from 'vue';
import {$t, translateText, translateTextWithParams} from '@/client/directives/i18n';
import {Color} from '@/common/Color';
import {DelegateTargetProjection} from '@/common/models/PlayerInputModel';
import {DelegateOwner, ReduxParty} from '@/common/parliament/ParliamentTypes';
import {PartyName} from '@/common/turmoil/PartyName';
import ConsoleVoteFactRow from '@/client/components/console/parliament/ConsoleVoteFactRow.vue';
import {partyEmblemUrl} from '@/client/components/premiumCard/partyEmblems';
import {partyNameKey} from '@/client/console/parliament/partyNames';
import {delegateFactsOf, delegateReadingOf} from '@/client/console/parliament/delegatePickModel';
import {VoteFactVm} from '@/client/console/parliament/voteInfoModel';
import PlayerDelegate from '@/client/components/playerToken/PlayerDelegate.vue';
import GamepadGlyph from '@/client/components/gamepad/GamepadGlyph.vue';
import {GamepadIntent} from '@/client/gamepad/gamepadPollModel';
import {consoleActionOf} from '@/client/console/composables/consoleActionModel';
import {delegateFigurePx} from '@/client/components/playerToken/delegateFigureSize';
import {parliamentFlow, parliamentRootEl} from '@/client/console/parliament/consoleParliamentFlow';
import {ParliamentSlotVm, ParliamentViewVm, resolutionTitleOf} from '@/client/console/parliament/consoleParliamentModel';
import {ParliamentInspectRequest, slotFaceOf} from '@/client/console/parliament/parliamentInspect';
import {rectOf} from '@/client/console/parliament/parliamentFlights';
import type {Rect} from '@/client/console/parliament/consoleParliamentVoteMotion';

/**
 * The chairman SEAT stage. It owns its own grammar (◀ ▶ over the candidates, X
 * inspects, A submits — with the rect of the cube that leaves the card, the
 * flight's source); the send itself is the section's, because the delegate
 * flies from the card only once the server has answered.
 */
defineOptions({name: 'ConsoleParliamentSeatPick'});
const props = defineProps({
  view: {type: Object as PropType<ParliamentViewVm>, required: true},
  /** The focused candidate slot. */
  slot: {type: Object as PropType<ParliamentSlotVm>, required: true},
  viewerColor: {type: String as PropType<Color | undefined>, default: undefined},
  /** The candidate slots (indices) the server offers. */
  seatCandidates: {type: Array as PropType<ReadonlyArray<number>>, default: () => []},
  /** The server's projection of each candidate (`votePrompt.targets`) — nothing of it is computed here. */
  targets: {type: Array as PropType<ReadonlyArray<DelegateTargetProjection>>, default: () => []},
  /** A seat's display name by its colour. */
  ownerName: {type: Function as PropType<(owner: DelegateOwner) => string>, default: (owner: DelegateOwner) => String(owner)},
});
const emit = defineEmits(['submit', 'inspect']);

const flow = parliamentFlow;

const figure = computed((): number => {
  return delegateFigurePx(52);
});
const factFigure = computed((): number => {
  return delegateFigurePx(18);
});
const emblem = computed((): string => {
  return partyEmblemUrl(props.slot.party as ReduxParty);
});
const placeLine = computed((): string => {
  return translateTextWithParams('From the resolution «${0}»', [translateText(resolutionTitleOf(props.view, props.slot.resolutionId))]);
});
/** WHAT THE ANSWER COSTS — the delegate mode's own rows: the votes left, the leader, the winner, a party effect lost. */
const facts = computed((): Array<VoteFactVm> => {
  const target = props.targets.find((row) => row.party === props.slot.party);
  const reading = delegateReadingOf(target === undefined ? undefined : {zone: 'table', target}, props.seatCandidates.length);
  return reading === undefined ? [] : delegateFactsOf(reading, {
    owner: props.ownerName,
    resolution: (party: PartyName) => props.view.slots.find((slot) => slot.party === party)?.resolution?.text.name ?? partyNameKey(party),
  });
});
/** The stage's own verbs: ◀ ▶ over the candidates, X inspects the focused card, A takes the delegate. */
function handleIntent(intent: GamepadIntent): void {
  if (intent.kind === 'nav') {
    const candidates = props.seatCandidates;
    if (candidates.length > 0) {
      const at = candidates.indexOf(parliamentFlow.slotIndex);
      const next = intent.dir === 'left' ? Math.max(0, at - 1) : intent.dir === 'right' ? Math.min(candidates.length - 1, at + 1) : at;
      parliamentFlow.slotIndex = candidates[next < 0 ? 0 : next];
    }
    return;
  }
  const action = consoleActionOf(intent);
  if (action === 'inspect') {
    inspect();
  } else if (action === 'primary') {
    submit();
  }
}
/** A: the cube that leaves the card for the seat is the viewer's newest one on it — its rect rides the submit. */
function submit(): void {
  const slot = props.slot;
  const me = props.viewerColor;
  const mine = slot.votes.filter((v) => v.owner === me).map((v) => v.seq);
  const seq = mine.length > 0 ? Math.max(...mine) : undefined;
  const cube = seq === undefined ? null : parliamentRootEl()?.querySelector<HTMLElement>(`.con-parl__slot[data-instance="${slot.instance}"] [data-seq="${seq}"]`) ?? null;
  const from: Rect | undefined = rectOf(cube);
  emit('submit', from);
}
function inspect(): void {
  const slot = props.slot;
  const request: ParliamentInspectRequest = {kind: 'resolution', ids: [slot.resolutionId], index: 0, origin: () => slotFaceOf(parliamentRootEl(), slot.instance)};
  emit('inspect', request);
}

defineExpose({handleIntent});
</script>
