/*
 * The milestone / award ART identity — ONE formula for every console surface that draws an MA emblem (the MA
 * workspace, the score explorer, the dossier's medallions, the finale's overview — TR69). Pure.
 */

/** The MA art slug — `assets/ma/<slug>.png` (transparent 512 × 512). */
export function maArtSlug(name: string): string {
  return name.toLowerCase().replaceAll(' ', '-').replaceAll('.', '');
}

/**
 * An emblem that carries WORDS has one file per language that spells them differently: the default
 * `<slug>.png` is the ENGLISH one (every language without its own file reads it), and `<slug>-<lang>.png`
 * stands beside it. Urbanist's VP token reads «ПО» in Russian. Guard: `tests/console/maArtLocale.spec.ts`
 * (every listed variant exists on disk).
 */
export const LOCALIZED_MA_ART: Readonly<Record<string, ReadonlyArray<string>>> = {
  'urbanist': ['ru'],
};

/**
 * An emblem prints its THRESHOLD, and one milestone's is the table's: the Terraformer asks 35 TR, 26 where Turmoil is
 * in play. The default file prints the plain table's number; `<slug>-<threshold>.png` stands beside it for the other.
 * Guard: `tests/console/maArtThreshold.spec.ts` (every emblem's printed number against the server's threshold).
 */
export const THRESHOLD_MA_ART: Readonly<Record<string, ReadonlyArray<number>>> = {
  'terraformer': [26],
};

export type MaArtTable = ReadonlyArray<{name: string, threshold?: number}> | undefined;
let tableMilestones: () => MaArtTable = () => undefined;

/** The app names its source of THIS table's milestones once; every emblem reads through it (reactively). */
export function provideMaArtTable(source: () => MaArtTable): void {
  tableMilestones = source;
}

function thresholdVariant(slug: string): number | undefined {
  if (!Object.hasOwn(THRESHOLD_MA_ART, slug)) {
    return undefined;
  }
  const t = tableMilestones()?.find((m) => maArtSlug(m.name) === slug)?.threshold;
  return t !== undefined && THRESHOLD_MA_ART[slug].includes(t) ? t : undefined;
}

/** The art FILE's slug — the table's threshold first, then `<slug>-<lang>` where that variant exists, else the slug. */
export function maArtFileSlug(slug: string, lang: string): string {
  const threshold = thresholdVariant(slug);
  if (threshold !== undefined) {
    return `${slug}-${threshold}`;
  }
  // An OWN key only: the slug `constructor` (the Constructor award — Amazonis Planitia's printed set) read
  // `Object.prototype.constructor` off the plain table and threw, taking the whole awards rail down with it.
  return Object.hasOwn(LOCALIZED_MA_ART, slug) && LOCALIZED_MA_ART[slug].includes(lang) ? `${slug}-${lang}` : slug;
}

/** The art's path — `assets/ma/<file>.png` for the language. Every surface draws an MA emblem from here. */
export function maArtPath(slug: string, lang: string): string {
  return `assets/ma/${maArtFileSlug(slug, lang)}.png`;
}

/** Strip the numeric variant suffix (Terraformer26 → Terraformer). */
export function maShortName(name: string): string {
  return name.replace(/[0-9]+$/, '');
}
