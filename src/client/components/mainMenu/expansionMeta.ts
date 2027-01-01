import {Expansion, MODULE_NAMES} from '@/common/cards/GameModule';
import {expansionArtUrl} from '@/client/components/expansionArt';

/** The expansion's emblem (`expansionArt.ts` — the one source; every expansion has one). */
export function expansionIconUrl(e: Expansion): string {
  return expansionArtUrl(e) ?? '';
}

// Premium display-name overrides: Delta Project is surfaced under its in-game
// name everywhere in the fork's UI («Гидросети»), never "Delta Project".
const LABEL_OVERRIDE: Partial<Record<Expansion, string>> = {
  deltaProject: 'Hydronetworks',
};

/** English display name (an i18n source key — translate with $t at the call site). */
export function expansionLabel(e: Expansion): string {
  return LABEL_OVERRIDE[e] ?? MODULE_NAMES[e];
}
