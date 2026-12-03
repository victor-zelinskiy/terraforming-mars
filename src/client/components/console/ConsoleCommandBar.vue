<template>
  <div ref="root" class="con-cmdbar" :class="{'con-cmdbar--bay': bay}" aria-hidden="true">
    <div class="con-cmdbar__zone-left">
      <div class="con-cmdbar__context">{{ $t(context) }}</div>
      <div v-if="bay && slotsLeft.length > 0" class="con-cmdbar__cmds con-cmdbar__cmds--left">
        <ConsoleCommandCell v-for="slot in slotsLeft"
                            :key="slot.key"
                            :cmd="slot.cmd"
                            :label="slot.label"
                            :reserve-px="slot.reservePx"
                            :empty="slot.empty"
                            :hold-progress="holdProgress" />
      </div>
    </div>
    <!-- The reserved centre BAY track — an empty grid spacer the hand dock
         (a footer sibling) sits over. Deliberately NO visuals of its own:
         the dock's plate IS the socket, welded straight into the bar. -->
    <div v-if="bay" class="con-cmdbar__bay"></div>
    <div class="con-cmdbar__cmds" :class="{'con-cmdbar__cmds--right': bay}">
      <ConsoleCommandCell v-for="slot in slotsRight"
                          :key="slot.key"
                          :cmd="slot.cmd"
                          :label="slot.label"
                          :reserve-px="slot.reservePx"
                          :empty="slot.empty"
                          :hold-progress="holdProgress" />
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
import ConsoleCommandCell from '@/client/components/console/ConsoleCommandCell.vue';

import {useConsoleViewport} from '@/client/console/composables/useConsoleViewport';
import {commandWidthRem, contextWidthRem, handDockBayRem} from '@/client/console/consoleHandDock';
import {
  BarMemory, commandKeeps, commandKeys, ConsoleCommand, defaultDropPriority, planCommandRun, rememberBar, spineOrder,
} from '@/client/console/consoleCommandModel';
import {$t, translateText, translateTextWithParams} from '@/client/directives/i18n';
import {holdConfirmState} from '@/client/console/consoleHoldConfirm';
import {LabelFont, labelFontOf, measureTextPx} from '@/client/console/consoleTextMeasure';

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

/**
 * The live progress of the SHARED hold gate (`consoleHoldConfirm`). Read
 * globally on purpose: the bar shows at most one hold command at a time,
 * so it needs no key of its own and cannot fall out of sync with whichever
 * surface armed the hold.
 */
const holdProgress = computed((): number => {
  return holdConfirmState.key === '' ? 0 : holdConfirmState.progress;
});
/**
 * The TV fit plan: which commands RENDER and how they split around the
 * bay. When the run overflows both zone budgets, whole low-priority
 * commands DROP (consoleCommandModel) — a hint label never truncates.
 * Classic (non-bay) bars keep every command (menus are hint-light).
 */
/**
 * THE RUN AS THE BAR DRAWS IT (`spineOrder` — the spine stands): the face buttons at the edge in one order, Y · X · A · B,
 * every other control to their left in the one order of controls. A cell's identity is its control (`commandKeys`).
 */
const run = computed((): ReadonlyArray<{key: string, command: ConsoleCommand}> => {
  const ordered = spineOrder(props.commands);
  const names = commandKeys(ordered);
  return ordered.map((command, i) => ({key: names[i], command}));
});
/** A label's painted width, px — `undefined` before the bar has read its font (and in a DOM that cannot measure). */
function labelPxOf(cmd: ConsoleCommand): number | undefined {
  const font = labelFont.value;
  return font === undefined ? undefined : measureTextPx(cmdLabel(cmd), font);
}
/**
 * EVERY CONTROL KEEPS ITS SLOT WHILE ITS SCREEN LASTS (`rememberBar`): the bar's memory of this `context` — the slots
 * it has shown, in the one order, each with its widest word. Written as the run arrives (a sync reaction: the same
 * patch draws what it learned); given back when the context changes.
 */
const memory = ref<BarMemory<ConsoleCommand> | undefined>(undefined);
watch(() => [props.context, run.value, labelFont.value] as const, ([context, cells]) => {
  memory.value = rememberBar(memory.value, context, cells.map((cell) => ({...cell, labelPx: labelPxOf(cell.command)})));
}, {immediate: true, flush: 'sync'});

/** The drop priority of an empty slot — above every command's (`defaultDropPriority` ends at 3; an explicit one is small). */
const EMPTY_SLOT_DROPS_FIRST = 1000;
/** A slot as the bar draws it: an offered command, or the EMPTY slot of a control this screen does not offer now. */
type DrawnSlot = {key: string, cmd: ConsoleCommand, label: string, reservePx: number | undefined, empty: boolean};
/** Every slot of the screen, in the one order (2 % on a reserve for the renderer's glyph rounding — the plan's margin). */
const slots = computed((): ReadonlyArray<DrawnSlot> => {
  const offered = new Map(run.value.map((cell) => [cell.key, cell.command]));
  const held = memory.value?.context === props.context ? memory.value.slots : [];
  return held.map((slot) => {
    const cmd = offered.get(slot.key);
    return {
      key: slot.key,
      cmd: cmd ?? slot.last,
      label: cmd === undefined ? '' : cmdLabel(cmd),
      reservePx: slot.labelPx > 0 ? Math.ceil(slot.labelPx * 1.02) : undefined,
      empty: cmd === undefined,
    };
  });
});
const runPlan = computed((): {kept: ReadonlyArray<number>, splitIndex: number} => {
  // (The classic bar keeps every OFFERED command and no empty slot: the menus are hint-light, and their layout is the
  // run's own — nothing stands in it for a control that is not there.)
  const all = slots.value.map((_, i) => i);
  if (!props.bay || slots.value.length === 0) {
    return {kept: all.filter((i) => !slots.value[i].empty), splitIndex: 0};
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
  const zoneLeft = halfRem - (contextMeasured === undefined ?
    contextWidthRem(contextText) * wScale :
    contextWidthRem('', 0) * wScale + contextMeasured);
  const entries = slots.value.map((slot) => ({
    // The estimate measures the RENDERED text — params included, or a
    // parameterised label under-counts and truncates on 4K.
    width: ((): number => {
      const c = slot.cmd;
      const opts = {badge: !slot.empty && c.badge !== undefined && c.badge > 0, twoGlyphs: c.control2 !== undefined};
      // (A slot is measured by its RESERVE: the room its cell keeps is the room the plan must count.)
      const own = labelRem(slot.label, labelFont.value);
      const measured = own === undefined || slot.reservePx === undefined ? own : Math.max(own, slot.reservePx / remPx);
      return measured === undefined ?
        commandWidthRem(slot.empty ? cmdLabel(c) : slot.label, opts) * wScale :
        commandWidthRem('', {...opts, labelRem: 0}) * wScale + measured;
    })(),
    // AN EMPTY SLOT IS THE FIRST THING THE FIT DROPS: an absent control never costs an offered one its place.
    keep: !slot.empty && commandKeeps(slot.cmd),
    dropPriority: slot.empty ? EMPTY_SLOT_DROPS_FIRST : (slot.cmd.priority ?? defaultDropPriority(slot.cmd.control)),
  }));
  const plan = planCommandRun(entries, zoneLeft, halfRem);
  return {kept: plan.kept, splitIndex: plan.splitIndex};
});
const slotsLeft = computed((): ReadonlyArray<DrawnSlot> => {
  const {kept, splitIndex} = runPlan.value;
  return kept.slice(0, splitIndex).map((i) => slots.value[i]);
});
const slotsRight = computed((): ReadonlyArray<DrawnSlot> => {
  const {kept, splitIndex} = runPlan.value;
  return kept.slice(splitIndex).map((i) => slots.value[i]);
});

/** The fonts the bar paints its labels and its context with — read off the DOM, re-read per profile. */
function readFonts(): void {
  const rootNow = root.value;
  if (rootNow === null || typeof rootNow.querySelector !== 'function') {
    return;
  }
  labelFont.value = labelFontOf(rootNow.querySelector('.con-cmdbar__label')) ?? labelFont.value;
  contextFont.value = labelFontOf(rootNow.querySelector('.con-cmdbar__context')) ?? contextFont.value;
}
/** A hint's rendered text: the plain key, or the `${0}`-parameterised
 *  key interpolated with its (already translated) params. */
function cmdLabel(cmd: ConsoleCommand): string {
  return cmd.labelParams !== undefined ?
    translateTextWithParams(cmd.label, [...cmd.labelParams]) :
    translateText(cmd.label);
}

watch(() => profile.value, () => {
  void nextTick(() => readFonts());
});
watch(() => props.commands, () => {
  if (labelFont.value === undefined) {
    void nextTick(() => readFonts());
  }
});
onMounted(() => {
  readFonts();
});
</script>
