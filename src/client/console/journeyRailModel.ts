/*
 * THE JOURNEY RAIL'S MAP — the types a host composes its flow in and the rail presents (`ConsoleJourneyRail.vue`).
 *
 * They stand in a module of their own so that code OUTSIDE a component — the rail's fit (`fit/journeyRailFit`), a
 * spec — reads them by plain TypeScript: a type exported from a `.vue` is a type only for the tool that understands
 * the component, and the test tree's compiler does not (`npm run build:test` — a `.vue` is an opaque module there).
 * The component re-exports them, so a host that composes a flow imports from the rail as before.
 */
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
