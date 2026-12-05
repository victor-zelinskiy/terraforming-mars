/*
 * THE DENOMINATOR OF THE CARDS AXIS — the cards of the premium scope a deck can deal (`common/cards/premiumScope.ts`, the
 * set the coverage specs enumerate), each with its module and family. One function for both readers: the worklist
 * printer (`scripts/autopilot-cards.mts`) and the committed copy the CI ledger reads without the TS manifests
 * (`tests/client/bottle/autopilotCardScope.json` — written by `npx tsx scripts/autopilot-cards.mts --write`, held equal to
 * this function by `tests/scripts/autopilotCardScope.spec.ts`). FREEZE ZERO, stage M ⑥.
 * It lives in `src/`, not in `tests/`: the script reads it, and the release's Docker context has no `tests/`
 * (`tests/dockerBuildableSources.spec.ts`).
 */
import {ALL_MODULE_MANIFESTS} from './AllManifests';
import {PREMIUM_SCOPE_MODULES, inPremiumScope} from '../../common/cards/premiumScope';

export type ScopeRow = {name: string, module: string, family: 'project' | 'prelude' | 'corporation'};

export const CARD_SCOPE_FILE = 'tests/client/bottle/autopilotCardScope.json';

export function premiumCardScope(): Array<ScopeRow> {
  const scope: Array<ScopeRow> = [];
  for (const manifest of ALL_MODULE_MANIFESTS) {
    if (!PREMIUM_SCOPE_MODULES.includes(manifest.module)) {
      continue;
    }
    for (const [family, cards] of [['project', manifest.projectCards], ['prelude', manifest.preludeCards], ['corporation', manifest.corporationCards]] as const) {
      for (const [name, entry] of Object.entries(cards as Record<string, {instantiate?: boolean}>)) {
        // (A card no deck holds is no card to deal — `instantiate: false`: the Delta Project prelude names the Hydronetwork
        // track's own action, offered to every seat of the expansion as a standard action, never dealt nor played.)
        if (inPremiumScope({module: manifest.module, name}) && entry.instantiate !== false) {
          scope.push({name, module: manifest.module, family});
        }
      }
    }
  }
  return scope.sort((a, b) => a.name.localeCompare(b.name));
}
