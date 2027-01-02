<template>
  <div ref="root" class="con-cmdbar" :class="{'con-cmdbar--bay': bay}" aria-hidden="true"
       :data-reserve-yielded="runPlan.reserve ? undefined : ''">
    <div class="con-cmdbar__zone-left">
      <div class="con-cmdbar__context">{{ $t(context) }}</div>
      <div v-if="bay && cmdsLeft.length > 0" class="con-cmdbar__cmds con-cmdbar__cmds--left">
        <span v-for="cmd in cmdsLeft"
              :key="keyOf(cmd)"
              class="con-cmdbar__cmd"
              :data-cmd="cmd.control"
            :data-cmd-label="cmd.label"
              :data-promise="cmd.promise?.needs"
              :data-promise-verb="cmd.promise?.verb"
              :class="{'con-cmdbar__cmd--disabled': cmd.enabled === false, 'con-cmdbar__cmd--hot': cmd.highlight === true, 'con-cmdbar__cmd--danger': cmd.tone === 'danger', 'con-cmdbar__cmd--held': reserveOf(cmd) !== undefined}">
          <template v-if="cmd.spread === true && cmd.control2 !== undefined">
            <GamepadGlyph :control="cmd.control" />
            <span class="con-cmdbar__spread-arrow" aria-hidden="true">◀</span>
            <span class="con-cmdbar__label">{{ cmdLabel(cmd) }}</span>
            <span class="con-cmdbar__spread-arrow" aria-hidden="true">▶</span>
            <GamepadGlyph :control="cmd.control2" />
          </template>
          <template v-else>
          <!-- A HOLD press wears the shared progress ring around its glyph, so
               «удерживать» is something the player watches happen instead of a
               word they have to take on trust. One ring for the whole console
               (consoleHoldConfirm) — never a per-surface affordance. -->
          <span v-if="cmd.hold === true" class="con-cmdbar__hold"
                :style="{'--con-hold-progress': holdProgress}"
                :class="{'con-cmdbar__hold--live': holdProgress > 0}" :data-hold-tap="holdTap">
            <GamepadGlyph :control="cmd.control" />
            <span v-if="holdTap > 0" :key="holdTap" class="con-cmdbar__hold-tap" aria-hidden="true"></span>
          </span>
          <GamepadGlyph v-else :control="cmd.control" />
            <GamepadGlyph v-if="cmd.control2 !== undefined" :control="cmd.control2" />
            <span class="con-cmdbar__label" :style="reserveOf(cmd)">{{ cmdLabel(cmd) }}</span>
            <span v-if="cmd.badge !== undefined && cmd.badge > 0" class="con-cmdbar__badge" :class="{'con-cmdbar__badge--neutral': cmd.badgeTone === 'neutral'}" :data-badge-tone="cmd.badgeTone ?? 'go'">{{ cmd.badge }}</span>
          </template>
        </span>
      </div>
    </div>
    <!-- The reserved centre BAY track — an empty grid spacer the hand dock
         (a footer sibling) sits over. Deliberately NO visuals of its own:
         the dock's plate IS the socket, welded straight into the bar. -->
    <div v-if="bay" class="con-cmdbar__bay"></div>
    <div class="con-cmdbar__cmds" :class="{'con-cmdbar__cmds--right': bay}">
      <span v-for="cmd in cmdsRight"
            :key="keyOf(cmd)"
            class="con-cmdbar__cmd"
            :data-cmd="cmd.control"
            :data-cmd-label="cmd.label"
            :data-promise="cmd.promise?.needs"
            :data-promise-verb="cmd.promise?.verb"
            :class="{'con-cmdbar__cmd--disabled': cmd.enabled === false, 'con-cmdbar__cmd--hot': cmd.highlight === true, 'con-cmdbar__cmd--danger': cmd.tone === 'danger', 'con-cmdbar__cmd--held': reserveOf(cmd) !== undefined}">
        <template v-if="cmd.spread === true && cmd.control2 !== undefined">
          <GamepadGlyph :control="cmd.control" />
          <span class="con-cmdbar__spread-arrow" aria-hidden="true">◀</span>
          <span class="con-cmdbar__label">{{ cmdLabel(cmd) }}</span>
          <span class="con-cmdbar__spread-arrow" aria-hidden="true">▶</span>
          <GamepadGlyph :control="cmd.control2" />
        </template>
        <template v-else>
          <!-- A HOLD press wears the shared progress ring around its glyph, so
               «удерживать» is something the player watches happen instead of a
               word they have to take on trust. One ring for the whole console
               (consoleHoldConfirm) — never a per-surface affordance. -->
          <span v-if="cmd.hold === true" class="con-cmdbar__hold"
                :style="{'--con-hold-progress': holdProgress}"
                :class="{'con-cmdbar__hold--live': holdProgress > 0}" :data-hold-tap="holdTap">
            <GamepadGlyph :control="cmd.control" />
            <span v-if="holdTap > 0" :key="holdTap" class="con-cmdbar__hold-tap" aria-hidden="true"></span>
          </span>
          <GamepadGlyph v-else :control="cmd.control" />
          <GamepadGlyph v-if="cmd.control2 !== undefined" :control="cmd.control2" />
          <span class="con-cmdbar__label" :style="reserveOf(cmd)">{{ cmdLabel(cmd) }}</span>
          <span v-if="cmd.badge !== undefined && cmd.badge > 0" class="con-cmdbar__badge" :class="{'con-cmdbar__badge--neutral': cmd.badgeTone === 'neutral'}" :data-badge-tone="cmd.badgeTone ?? 'go'">{{ cmd.badge }}</span>
        </template>
      </span>
    </div>
  </div>
</template>

<script setup vapor lang="ts">
/**
 * THE console command bar (docs/CONSOLE_MODE_CONCEPT.md §6) — the single most
 * important shell element: the CURRENT meaning of every face button, always
 * visible at the bottom. Commands come from the shell's context computed —
 * the same state the router executes by, so the bar can't lie. This is the
 * user-facing answer to "which button does what": no on-screen button
 * exists without its glyph here (and the key objects carry their own
 * inline Ⓐ chips on top).
 *
 * BAY mode (`bay` — the in-game shell only): the bar reserves a centre
 * track (`--con-hd-bay`, mathematically centred on the viewport — the grid
 * splits the remaining width symmetrically) as the socket of the permanent
 * hand dock (ConsoleHandDock). The hint run keeps its right-anchored
 * convention: commands pack from the RIGHT while they fit the right zone
 * (a pure width estimate — consoleHandDock.bayCommandSplit), the remainder
 * flows to the left zone beside the context label. The menus / bot-review
 * embed the bar WITHOUT the bay — their layout is byte-identical to before.
 */
import {computed, nextTick, onMounted, PropType, ref, useTemplateRef, watch} from 'vue';
import {useResizeObserver} from '@vueuse/core';
import GamepadGlyph from '@/client/components/gamepad/GamepadGlyph.vue';

import {useConsoleViewport} from '@/client/console/composables/useConsoleViewport';
import {commandWidthRem, contextWidthRem, handDockBayRem} from '@/client/console/consoleHandDock';
import {
  COMMAND_SPINE, commandKeeps, commandKeys, ConsoleCommand, defaultDropPriority, labelReserve, LabelReserve, planCommandRunWithReserve, spineOrder,
} from '@/client/console/consoleCommandModel';
import {$t, translateText, translateTextWithParams} from '@/client/directives/i18n';
import {holdConfirmState} from '@/client/console/consoleHoldConfirm';
import {keepSameFont, LabelFont, labelFontOf, measureTextPx} from '@/client/console/consoleTextMeasure';

/* The type lives in consoleCommandModel.ts (pure TS — importable by plain
 * .ts modules); re-exported here so the existing .vue importers keep their
 * `from 'ConsoleCommandBar.vue'` path. */
export type {ConsoleCommand};

defineOptions({name: 'ConsoleCommandBar'});
const props = defineProps({
  context: {type: String, required: true},
  commands: {type: Array as PropType<ReadonlyArray<ConsoleCommand>>, required: true},
  /** Reserve the centre hand-dock bay (the in-game shell footer). */
  bay: {type: Boolean, default: false},
});

const {width: vpWidth, profile, uiScale} = useConsoleViewport();
const root = useTemplateRef<HTMLElement>('root');
/** The bar's own label font (read off a rendered label; the fit plan measures with it — P-15). */
const labelFont = ref<LabelFont | undefined>(undefined);
const contextFont = ref<LabelFont | undefined>(undefined);
/** The bar's own content width, px (0 — not measured yet): what a classic bar's one zone is cut from. */
const barInnerPx = ref(0);
/**
 * THE BAY'S ZONES, MEASURED (4K, 2026-12-10): the bay bar is a grid whose tracks do not depend on what stands in them —
 * the first `calc(50% - bay / 2)`, the last the rest — so their widths are a FIXED POINT the plan may read. The plan
 * used to estimate them (the bay's width, the root's and the bar's paddings per profile), and on the couch the
 * estimate promised each zone a few pixels it did not have: every hint of the left zone shrank under its label and
 * read «НАВИГАЦ… · ИСТОЧН… · СБРОШЕННЫЕ КАРТ…» over a half-empty bar (the 4K census). Zero until the bar stands.
 */
const bayZonesPx = ref<{left: number, right: number, gap: number}>({left: 0, right: 0, gap: 0});
function readBarWidth(): void {
  const rootNow = root.value;
  if (rootNow === null || typeof getComputedStyle !== 'function') {
    return;
  }
  const cs = getComputedStyle(rootNow);
  const inner = rootNow.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
  barInnerPx.value = inner > 0 ? inner : 0;
  const left = rootNow.querySelector?.<HTMLElement>(':scope > .con-cmdbar__zone-left') ?? null;
  const bayTrack = rootNow.querySelector?.<HTMLElement>(':scope > .con-cmdbar__bay') ?? null;
  const right = rootNow.querySelector?.<HTMLElement>(':scope > .con-cmdbar__cmds--right') ?? null;
  // (THE TRACKS ARE TRUSTED ONLY WHERE THE PAGE HAS A LAYOUT: the three of them fill the bar's content box exactly — the
  // bay grid has no gap. A page that answers every box alike (the bottle's synthetic layout: 120 px for each element)
  // measured two zones of 120 px, the plan dropped the surface's own verbs — X «Confirm trade», the payment's LB / RB —
  // and the bottle's pilots, reading the bar, met none. There the estimate stands, as it always did.)
  const tracks = left === null || right === null ? NaN : left.clientWidth + (bayTrack?.clientWidth ?? 0) + right.clientWidth;
  bayZonesPx.value = props.bay && left !== null && right !== null && left.clientWidth > 0 && right.clientWidth > 0 && Math.abs(tracks - inner) <= 2 ?
    {left: left.clientWidth, right: right.clientWidth, gap: parseFloat(getComputedStyle(left).columnGap) || 0} :
    {left: 0, right: 0, gap: 0};
}
useResizeObserver(root, () => {
  // (The letters grow with the page: a window that became the whole 4K screen after the bar stood kept the plan of the small letters —
  // five hints where three stand, every one of them cut.)
  readFonts();
  readBarWidth();
});

/**
 * The live progress of the SHARED hold gate (`consoleHoldConfirm`). Read
 * globally on purpose: the bar shows at most one hold command at a time,
 * so it needs no key of its own and cannot fall out of sync with whichever
 * surface armed the hold.
 */
const holdProgress = computed((): number => {
  return holdConfirmState.key === '' ? 0 : holdConfirmState.progress;
});
/** The taps on a hold verb so far — each re-mounts the ring's one-shot pulse («hold, do not tap»). */
const holdTap = computed((): number => holdConfirmState.tapped);
/**
 * The TV fit plan: which commands RENDER and how they split around the
 * bay. When the run overflows both zone budgets, whole low-priority
 * commands DROP (consoleCommandModel) — a hint label never truncates.
 *
 * THE CLASSIC BAR PLANS ITS RUN TOO — ONE ZONE, the bar's own width but its context. (It kept every command — «menus
 * are hint-light» — until a screen gave it a sentence for a word: the campaign's waiting room at 4K ran its run off
 * the bar's edge, and «Навигация» stood cut in half under the context; the final scoring at 720p cut a glyph the same
 * way.) The same law as the bay's: whole low-priority hints drop, A / B and a commit never do, a label is never cut.
 */
/**
 * THE RUN AS THE BAR DRAWS IT (`spineOrder` — the spine stands): the face buttons at the edge in one order, Y · X · B · A
 * (A the last cell — at the very edge), every other hint to their left in the order the surface gave it. The fit plan and both zones read THIS run, so what
 * overflows to the left zone is its head — hints, never a verb.
 */
const run = computed((): ReadonlyArray<ConsoleCommand> => spineOrder(props.commands));
/** A cell's identity is its control (`commandKeys`): a control that stays is the same element wherever the run puts it. */
const keys = computed((): Map<ConsoleCommand, string> => {
  const names = commandKeys(run.value);
  return new Map(run.value.map((cmd, i) => [cmd, names[i]]));
});
function keyOf(cmd: ConsoleCommand): string {
  return keys.value.get(cmd) ?? cmd.control;
}
/**
 * A's CELL KEEPS ITS WIDEST WORD WHILE THE SCREEN LASTS (`labelReserve`): the label reserves the widest A label this
 * `context` has shown so far, so A's glyph — the cell's left edge, in a run packed from the right — does not move by
 * its own words. The reserve is written as the label arrives (a sync reaction: the same patch draws it).
 */
const aReserve = ref<LabelReserve | undefined>(undefined);
/** The longest A label worth a reserve, rem («Подтвердить выполнение» is fourteen): a longer one is a sentence of one page. */
const RESERVED_WORD_REM = 15;
const aLabelPx = computed((): number | undefined => {
  const a = run.value.find((cmd) => cmd.control === 'confirm');
  const font = labelFont.value;
  return a === undefined || font === undefined ? undefined : measureTextPx(cmdLabel(a), font);
});
watch(() => [props.context, aLabelPx.value] as const, ([context, px]) => {
  aReserve.value = labelReserve(aReserve.value, context, px, RESERVED_WORD_REM * 20 * (uiScale.value || 1));
}, {immediate: true, flush: 'sync'});
/** The second half of a gesture in two keys — the pair never stands on both sides of the dock. */
const PAIRED_WITH: Partial<Record<ConsoleCommand['control'], ConsoleCommand['control']>> = {bumperL: 'bumperR', triggerL: 'triggerR'};
/** The reserved width of A's label, px (2 % for the renderer's glyph rounding — the fit plan's own margin). */
function aReservePx(): number | undefined {
  const held = aReserve.value;
  return held === undefined || held.px <= 0 ? undefined : Math.ceil(held.px * 1.02);
}
function reserveOf(cmd: ConsoleCommand): {minWidth: string} | undefined {
  // (A reserve that would cost an offered command its place is GIVEN UP for this composition — `runPlan`.)
  const px = cmd.control === 'confirm' && runPlan.value.reserve ? aReservePx() : undefined;
  return px === undefined ? undefined : {minWidth: `${px}px`};
}
const runPlan = computed((): {kept: ReadonlyArray<number>, splitIndex: number, reserve: boolean} => {
  const all = run.value.map((_, i) => i);
  if (run.value.length === 0) {
    return {kept: all, splitIndex: 0, reserve: true};
  }
  const remPx = 20 * (uiScale.value || 1);
  const wRem = vpWidth.value / remPx;
  // The rail's content inset (--con-hud-pad-x = --con-pad-x + breathing):
  // the bar is FULL-BLEED now, so the whole horizontal inset lives on the
  // bar itself (console.less / console_tv.less). rootPad mirrors the
  // EDGE token --con-edge-x per profile (constants since the mirrored
  // edge system replaced the vw-sized gutter), barPad the extra
  // breathing.
  const rootPad = profile.value === 'tv' ? 0.7 :
    (profile.value === 'handheld' ? 0.45 : 0.6);
  // Mirrors the alignment-grammar breathing of --con-hud-pad-x (the
  // shared first-content anchor: safe area + ~the rail's interior).
  const barPad = profile.value === 'handheld' ? 0.85 : 1.05;
  const halfRem = wRem / 2 - handDockBayRem(profile.value) / 2 - rootPad - barPad - 1;
  // The width estimate (`commandWidthRem`) is calibrated for the COMPACT
  // bay typography (label .95rem / glyph 1.3rem). The TV profile renders
  // the labels + glyphs LARGER (console_tv.less: label 1.05rem, glyph
  // floor 1.55rem), so the raw estimate UNDER-counts — the fit model then
  // keeps more commands than fit and the CSS truncates their labels (the
  // exact broken bar on 4K). Scaling the estimate up at TV restores the
  // model's contract: whole low-priority hints DROP (A/B always kept),
  // labels never truncate. Conservative on purpose — a dropped step hint
  // (the logic still works; the step chips show the structure) beats a
  // clipped one.
  const wScale = profile.value === 'tv' ? 1.15 : 1;
  // MEASURED labels (consoleTextMeasure) once the bar has painted a label: the chrome (glyphs,
  // gaps, badge) keeps the estimate scaled for the TV, the words are their painted width — a
  // 2 % margin for the runner's glyph rounding. Before the first paint: the coarse estimate.
  const labelRem = (text: string, font: LabelFont | undefined): number | undefined => {
    const px = font === undefined ? undefined : measureTextPx(text, font);
    return px === undefined ? undefined : (px * 1.02) / remPx;
  };
  const contextText = translateText(props.context);
  const contextMeasured = labelRem(contextText, contextFont.value);
  const contextRem = contextMeasured === undefined ?
    contextWidthRem(contextText) * wScale :
    contextWidthRem('', 0) * wScale + contextMeasured;
  // The bay's zones as they STAND (`bayZonesPx`, the grid's own tracks) once the bar has painted; the estimate before.
  // (Half a rem of each kept back — the chrome beside the words is still an estimate: a hint too many leaves whole.)
  const ZONE_MARGIN_REM = 0.5;
  const zones = bayZonesPx.value;
  const measuredZones = props.bay && zones.left > 0 && zones.right > 0;
  const zoneLeft = measuredZones ? (zones.left - zones.gap) / remPx - ZONE_MARGIN_REM - contextRem : halfRem - contextRem;
  const zoneRight = measuredZones ? zones.right / remPx - ZONE_MARGIN_REM : halfRem;
  const entries = (withReserve: boolean) => run.value.map((c, i) => ({
    // (LB then RB, LT then RT: one gesture in two keys — `wholePairSplit` keeps them on one side of the dock.)
    pairedWithNext: PAIRED_WITH[c.control] !== undefined && c.control2 === undefined && run.value[i + 1]?.control === PAIRED_WITH[c.control],
    // The estimate measures the RENDERED text — params included, or a
    // parameterised label under-counts and truncates on 4K.
    width: ((): number => {
      const text = cmdLabel(c);
      const opts = {badge: c.badge !== undefined && c.badge > 0, twoGlyphs: c.control2 !== undefined};
      // (A is measured by its RESERVE: the room its cell keeps is the room the plan must count.)
      const reserved = withReserve && c.control === 'confirm' ? aReservePx() : undefined;
      const own = labelRem(text, labelFont.value);
      const measured = own === undefined || reserved === undefined ? own : Math.max(own, reserved / remPx);
      return measured === undefined ?
        commandWidthRem(text, opts) * wScale :
        commandWidthRem('', {...opts, labelRem: 0}) * wScale + measured;
    })(),
    keep: commandKeeps(c),
    spine: COMMAND_SPINE.includes(c.control),
    dropPriority: c.priority ?? defaultDropPriority(c.control),
  }));
  if (!props.bay) {
    // ONE ZONE: the bar's own box (measured once it stands — a classic bar may sit in a sheet narrower than the
    // screen; before that, the screen's width as the bay reads it) but its paddings, its context and the gap between
    // the two (1.2rem on the couch, a breath over it).
    const innerRem = barInnerPx.value > 0 ? barInnerPx.value / remPx : wRem - 2 * (rootPad + barPad);
    const one = planCommandRunWithReserve(entries(true), entries(false), 0, innerRem - contextRem - 1.5);
    return {kept: one.kept, splitIndex: 0, reserve: one.reserve};
  }
  // A RESERVE IS ROOM THE BAR HAS, NEVER ROOM A COMMAND PAYS FOR (`planCommandRunWithReserve`).
  const plan = planCommandRunWithReserve(entries(true), entries(false), zoneLeft, zoneRight);
  return {kept: plan.kept, splitIndex: plan.splitIndex, reserve: plan.reserve};
});
const cmdsLeft = computed((): ReadonlyArray<ConsoleCommand> => {
  const {kept, splitIndex} = runPlan.value;
  return kept.slice(0, splitIndex).map((i) => run.value[i]);
});
const cmdsRight = computed((): ReadonlyArray<ConsoleCommand> => {
  const {kept, splitIndex} = runPlan.value;
  return kept.slice(splitIndex).map((i) => run.value[i]);
});

/** The fonts the bar paints its labels and its context with — read off the DOM, re-read per profile and whenever the bar changes its size. */
function readFonts(): void {
  const rootNow = root.value;
  if (rootNow === null || typeof rootNow.querySelector !== 'function') {
    return;
  }
  labelFont.value = keepSameFont(labelFont.value, labelFontOf(rootNow.querySelector('.con-cmdbar__label')));
  contextFont.value = keepSameFont(contextFont.value, labelFontOf(rootNow.querySelector('.con-cmdbar__context')));
}
/** A hint's rendered text: the plain key, or the `${0}`-parameterised
 *  key interpolated with its (already translated) params. */
function cmdLabel(cmd: ConsoleCommand): string {
  return cmd.labelParams !== undefined ?
    translateTextWithParams(cmd.label, [...cmd.labelParams]) :
    translateText(cmd.label);
}

watch(() => [profile.value, uiScale.value], () => {
  void nextTick(() => readFonts());
});
// (The zones exist as tracks only in the bay: a bar that becomes a bay — or stops being one — re-reads them once drawn.)
watch(() => props.bay, () => {
  void nextTick(() => readBarWidth());
});
watch(() => props.commands, () => {
  if (labelFont.value === undefined) {
    void nextTick(() => readFonts());
  }
});
onMounted(() => {
  readFonts();
  readBarWidth();
});
</script>
