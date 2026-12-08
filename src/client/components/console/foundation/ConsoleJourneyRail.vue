<template>
  <div ref="root"
       class="con-jrail"
       :class="[
         'con-jrail--presentation-' + shown,
         {'con-jrail--committing': committing},
       ]"
       :data-presentation="shown"
       :data-rail-crowded="crowded ? '' : undefined"
       role="group"
       :aria-label="$t('Stages')">
    <div class="con-jrail__viewport">
      <div class="con-jrail__view con-jrail__view--expanded"
           :aria-hidden="shown === 'expanded' ? undefined : 'true'">
        <template v-for="(phase, phaseIndex) in phases" :key="phase.id">
          <span v-if="phaseIndex > 0"
                class="con-jrail__bridge"
                :class="{'con-jrail__bridge--passed': phase.state !== 'locked'}"
                aria-hidden="true">
            <i class="con-jrail__bridge-line"></i>
            <i class="con-jrail__bridge-tip"></i>
          </span>
          <section class="con-jrail__phase"
                   :class="[
                     'con-jrail__phase--' + phase.state,
                     'con-jrail__phase--' + phase.mode,
                     {'con-jrail__phase--open': phase.state === 'current' || phase.state === 'waiting'},
                   ]"
                   :data-phase="phase.id"
                   :data-mode="phase.mode">
            <div class="con-jrail__phase-head">
              <!-- A chapter plate, deliberately NOT the step-number grammar.
                   The phase keeps its two-digit campaign ordinal while the
                   inner track uses single figures inside physical nodes. -->
              <span class="con-jrail__phase-index">
                <span class="con-jrail__phase-num">{{ phase.ordinal }}</span>
                <span class="con-jrail__phase-state" aria-hidden="true">{{ phaseMark(phase) }}</span>
              </span>
              <span class="con-jrail__phase-label">{{ $t(phase.label) }}</span>
            </div>

            <!-- Every phase keeps its detailed map mounted. A non-current
                 phase clips that SAME body and leaves only its named chapter
                 head; state never teleports between two trees. -->
            <!-- A CONDITIONAL stage can JOIN a flow that is already running
                 (a merger acquiring a corp that owes its first action adds
                 «ПЕРВОЕ ДЕЙСТВИЕ» in the middle of the deployment): items
                 that appear AFTER the initial composition carry `--arrived`
                 for one entrance beat (see the phases watcher) — the node and
                 its connector MATERIALIZE instead of popping. The initial
                 mount stays silent, exactly as before. -->
            <!-- THE FOLD — the body's width is ITS CONTENT's, whatever the flow's composition: the fold's one track
                 opens from nothing to the map's own width (`0fr → 1fr`), never to a cap. (It was a `max-width`
                 ridden to 36 rem: a campaign's opening has seven chapters, and the cap took the last of them — the
                 one the player stood on.) -->
            <div class="con-jrail__phase-fold">
            <div class="con-jrail__phase-body"
                 :role="phase.mode === 'tabs' ? 'tablist' : 'list'"
                 :aria-hidden="phase.state === 'current' || phase.state === 'waiting' ? undefined : 'true'">
              <span class="con-jrail__phase-lead" aria-hidden="true">
                <i class="con-jrail__phase-lead-line"></i>
                <i class="con-jrail__phase-lead-tip"></i>
              </span>
              <template v-for="(item, itemIndex) in phase.items" :key="item.id">
                <span v-if="itemIndex > 0"
                      class="con-jrail__connector"
                      :class="[
                        'con-jrail__connector--' + connectorState(phase, itemIndex),
                        {'con-jrail__connector--arrived': hasArrived(phase, item)},
                      ]"
                      aria-hidden="true">
                  <i class="con-jrail__connector-line"></i>
                  <i class="con-jrail__connector-tip"></i>
                </span>
                <span class="con-jrail__item"
                      :class="{
                        'con-jrail__item--current': item.state === 'current',
                        'con-jrail__item--done': item.state === 'completed',
                        'con-jrail__item--available': item.state === 'available',
                        'con-jrail__item--locked': item.state === 'locked',
                        'con-jrail__item--endpoint': isEndpoint(phaseIndex, phase, itemIndex),
                        'con-jrail__item--anticipate': anticipated(phase, item),
                        'con-jrail__item--from-left': anticipated(phase, item) && pulseDir >= 0,
                        'con-jrail__item--from-right': anticipated(phase, item) && pulseDir < 0,
                        'con-jrail__item--arrived': hasArrived(phase, item),
                      }"
                      :data-item="item.id"
                      :role="phase.mode === 'tabs' ? 'tab' : 'listitem'"
                      :aria-selected="phase.mode === 'tabs' ? (item.state === 'current' ? 'true' : 'false') : undefined"
                      :aria-disabled="item.state === 'locked' ? 'true' : undefined">
                  <span class="con-jrail__item-node" aria-hidden="true">
                    <span class="con-jrail__num">{{ itemMark(item, itemIndex) }}</span>
                  </span>
                  <span class="con-jrail__label">{{ $t(item.label) }}</span>
                  <i v-if="anticipated(phase, item)" :key="pulseKey" class="con-jrail__pulse" aria-hidden="true"></i>
                </span>
              </template>
            </div>
            </div>

          </section>
        </template>
        <!-- The final light pass is scoped to the actual content-sized view,
             not to the wider invisible geometry reserve around it. -->
        <i class="con-jrail__commit-beam" aria-hidden="true"></i>
      </div>

      <div class="con-jrail__view con-jrail__view--compact"
           :aria-hidden="shown === 'compact' ? undefined : 'true'">
        <span class="con-jrail__compact-index">
          <span class="con-jrail__compact-num">{{ compactShown.ordinal }}</span>
        </span>
        <span class="con-jrail__compact-phase">{{ $t(compactShown.phaseLabel) }}</span>
        <span class="con-jrail__compact-track" aria-hidden="true">
          <i class="con-jrail__compact-line"></i>
          <i class="con-jrail__compact-node"></i>
        </span>
        <span class="con-jrail__compact-swap">
          <transition name="con-jrail-context">
            <span :key="compactShown.itemLabel" class="con-jrail__compact-item">
              {{ $t(compactShown.itemLabel) }}
            </span>
          </transition>
        </span>
      </div>

      <div class="con-jrail__view con-jrail__view--terminal"
           :aria-hidden="shown === 'complete' ? undefined : 'true'">
        <span class="con-jrail__terminal-lead" aria-hidden="true"></span>
        <span class="con-jrail__terminal-mark" aria-hidden="true"><i>✓</i></span>
        <span class="con-jrail__terminal-label">{{ $t(terminalLabel) }}</span>
      </div>
    </div>
  </div>
</template>

<script setup vapor lang="ts">
/*
 * ONE LIVE FLOW OBJECT. Expanded, compact and terminal are three
 * superposed presentations inside one fixed-height viewport; changing
 * presentation never replaces the rail root or leaves an empty frame.
 *
 * (This comment opened the template; the template starts with its root now.)
 */
import {computed, nextTick, onBeforeUnmount, onMounted, PropType, ref, useTemplateRef, watch} from 'vue';
import {useResizeObserver} from '@vueuse/core';
import {$t} from '@/client/directives/i18n';
import {useFlowScope} from '@/client/console/session/useFlowScope';
import {glideFromLefts, layoutLefts} from '@/client/console/surfaceMotion/layoutGlide';
import {railCrowded, railNaturalWidth, railOwnContext, railRoomOf} from '@/client/console/fit/journeyRailFit';

export type JourneyItemState = 'completed' | 'current' | 'available' | 'locked';

export type JourneyItem = {
  id: string,
  /** i18n key. */
  label: string,
  state: JourneyItemState,
};

export type JourneyPhaseState = 'completed' | 'current' | 'waiting' | 'locked';

export type JourneyPhase = {
  id: string,
  /** Stable, already formatted phase ordinal (for example `01`). */
  ordinal: string,
  /** i18n key. */
  label: string,
  state: JourneyPhaseState,
  /** Editable navigation and irreversible progress intentionally keep their
   *  different semantics while sharing one visual language. */
  mode: 'tabs' | 'progress',
  items: ReadonlyArray<JourneyItem>,
};

export type JourneyCompactContext = {
  ordinal: string,
  /** i18n keys owned by the host flow. */
  phaseLabel: string,
  itemLabel: string,
};

export type JourneyPresentation = 'expanded' | 'compact' | 'complete';

/**
 * Pure flow presentation. The host owns business state and supplies two or
 * more phases plus the compact parent context; the shared WorkspaceHeader
 * supplies only the stable root-aligned berth. No item is focusable here. A reversible
 * host may expose navigation through its existing controller contract, while
 * a progress phase remains an inert readout by construction.
 */
defineOptions({name: 'ConsoleJourneyRail'});
const props = defineProps({
  phases: {type: Array as PropType<ReadonlyArray<JourneyPhase>>, required: true},
  presentation: {type: String as PropType<JourneyPresentation>, default: 'expanded'},
  compactContext: {
    type: Object as PropType<JourneyCompactContext>,
    default: () => ({ordinal: '', phaseLabel: '', itemLabel: ''}),
  },
  terminalLabel: {type: String, default: 'Ready'},
  /** Final all-phase commit is running (presentation-only accent). */
  committing: {type: Boolean, default: false},
  /** The item the player ASKED for while its physical stage transition is
   *  still running. Its label/state stay unchanged; only a light impulse
   *  acknowledges direction. */
  pendingItemId: {type: String, default: ''},
  pulseKey: {type: Number, default: 0},
  pulseDir: {type: Number, default: 0},
});

const flow = useFlowScope('console-journey-rail');
const root = useTemplateRef<HTMLElement>('root');
/**
 * THE RAIL STANDS IN ITS ROW, OR SPEAKS COMPACT (`fit/journeyRailFit`). The host asks for a presentation; an EXPANDED
 * composition wider than the row the rail is given is shown COMPACT — the chapter and the step the player stands on,
 * by the rail's own map — never an expanded rail whose clip took its last step. Measured: at the mount, when the row's
 * box changes and when the composition does.
 */
const crowded = ref(false);
const shown = computed((): JourneyPresentation => props.presentation === 'expanded' && crowded.value ? 'compact' : props.presentation);
const compactShown = computed((): JourneyCompactContext => {
  return props.presentation === 'expanded' && crowded.value ? (railOwnContext(props.phases) ?? props.compactContext) : props.compactContext;
});
/**
 * WHAT THE COMPOSITION'S WIDTH STANDS ON: which chapter is open and the steps it names. A step that changes its STATE
 * (the ordinary beat of the flow) changes no width — and reads no layout: the rail is measured only when this moves.
 */
const compositionKey = computed((): string => props.phases.map((phase) => {
  const open = phase.state === 'current' || phase.state === 'waiting';
  return `${phase.id}:${phase.label}:${open ? 'open' : 'shut'}:${phase.items.map((item) => `${item.id}=${item.label}`).join(',')}`;
}).join(';'));
function measureRail(): void {
  const el = root.value;
  const view = el?.querySelector<HTMLElement>('.con-jrail__view--expanded') ?? null;
  if (el === null || el === undefined || view === null) {
    return;
  }
  crowded.value = railCrowded(railNaturalWidth(view), railRoomOf(el));
}
let stopRowObs: (() => void) | undefined;
let stopComposition: (() => void) | undefined;
onMounted(() => {
  measureRail();
  // The ROW is what gives the room (the rail's own box follows the presentation it is deciding — never observed).
  stopRowObs = useResizeObserver(root.value?.parentElement ?? undefined, () => measureRail()).stop;
  // (Armed at the mount: after the patch that composed the rail, its blocks are where they will stand.)
  stopComposition = watch(compositionKey, () => measureRail(), {flush: 'post'});
});
onBeforeUnmount(() => {
  stopRowObs?.();
  stopComposition?.();
});
/**
 * THE BLOCKS A CHANGE OF COMPOSITION DISPLACES (`surfaceMotion/layoutGlide`): the chapters and their bridges in the
 * view, a chapter's head and the fold of its body, the body's lead, connectors and items. Each sits in a POSITIONED
 * parent (the view, its chapter, the chapter's body) — the glide's one requirement, and why a block displaced WITH its
 * parent gets no second motion. (The body itself never moves in its fold: the fold is the chapter's block.)
 */
const RAIL_BLOCKS = '.con-jrail__bridge, .con-jrail__phase, .con-jrail__phase-head, .con-jrail__phase-fold, ' +
  '.con-jrail__phase-lead, .con-jrail__connector, .con-jrail__item';
/** The rail's own exchange time (`width`, the chapter's fold): a place opens at the pace a chapter does. */
const RAIL_GLIDE_MS = 280;
/**
 * Items that JOINED the rail after its initial composition (a merger
 * acquiring a corp that owes its first action adds «ПЕРВОЕ ДЕЙСТВИЕ»
 * mid-deployment). Each key gets one entrance beat (`--arrived`), then
 * the marker drops — a later re-render must not replay it. Presentation
 * only: topology stays the host's business.
 */
const arrivedKeys = ref(new Set<string>());
/** This item joined a rail that was already standing (one entrance beat). */
function hasArrived(phase: JourneyPhase, item: JourneyItem): boolean {
  return arrivedKeys.value.has(`${phase.id}:${item.id}`);
}
function anticipated(phase: JourneyPhase, item: JourneyItem): boolean {
  return phase.state === 'current' && item.id === props.pendingItemId;
}
function itemMark(item: JourneyItem, index: number): string {
  if (item.state === 'completed') {
    return '\u2713';
  }
  return String(index + 1);
}
/** The last node of the last chapter is a terminal endpoint, not another
 *  category. This stays generic: the presentation knows only topology,
 *  never Start Game item ids or rules. */
function isEndpoint(phaseIndex: number, phase: JourneyPhase, itemIndex: number): boolean {
  return phaseIndex === props.phases.length - 1 && itemIndex === phase.items.length - 1;
}
function connectorState(phase: JourneyPhase, itemIndex: number): JourneyItemState {
  const previous = phase.items[itemIndex - 1];
  const next = phase.items[itemIndex];
  if (previous?.state === 'completed' && next?.state === 'completed') {
    return 'completed';
  }
  if (next?.state === 'current') {
    return 'current';
  }
  return next?.state ?? 'locked';
}
function phaseMark(phase: JourneyPhase): string {
  switch (phase.state) {
  case 'completed': return '\u2713';
  case 'current': return '';
  case 'waiting': return '\u2026';
  case 'locked': return '';
  }
}

watch(() => props.phases, (now: ReadonlyArray<JourneyPhase>, was: ReadonlyArray<JourneyPhase> | undefined) => {
  if (was === undefined) {
    return; // the initial composition mounts silently
  }
  const keysOf = (phases: ReadonlyArray<JourneyPhase>) => phases.flatMap((p) => p.items.map((i) => `${p.id}:${i.id}`));
  const seen = new Set(keysOf(was));
  const stay = new Set(keysOf(now));
  const fresh = [...stay].filter((key) => !seen.has(key));
  const composed = fresh.length > 0 || [...seen].some((key) => !stay.has(key));
  if (!composed) {
    return;
  }
  // ONE REACTION, ITS ORDER WRITTEN HERE. The row is read where it STANDS (a pre-flush reaction: the DOM is still the
  // old composition); the arrivals are marked for the very patch that mounts them; and once that patch is in — before
  // anything is painted — every block it displaced glides from where it stood. A joining chapter OPENS its place: the
  // ones the player was looking at never stand a chapter further on in one frame.
  const stood = layoutLefts(root.value, RAIL_BLOCKS);
  void nextTick(() => glideFromLefts(stood, RAIL_GLIDE_MS));
  if (fresh.length === 0) {
    return;
  }
  fresh.forEach((key) => arrivedKeys.value.add(key));
  // Cosmetic cleanup only — the keyframe has long finished; dropping the
  // marker just keeps a much later re-render from replaying it. A timer
  // of the component's own scope — taken back on unmount, so a torn-down
  // instance's state is never written to.
  flow.after(900, 'the arrived items\' marker drops', () => {
    fresh.forEach((key) => arrivedKeys.value.delete(key));
  });
});
</script>
