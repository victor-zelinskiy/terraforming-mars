/**
 * @console-shared LIVE — the ONE localisation seam for TOKEN-RENDERED log
 * lines (journal rows, notification headlines / outcome lines, the bot turn
 * review). Everything that renders a `LogMessage` through
 * `JournalTokenRenderer` parses it here, never via a raw `Log.parse`:
 *
 *  1. the template translates as usual (the English string is the key);
 *  2. PLURAL GROUPS resolve ACROSS token boundaries — a translation may write
 *     «${0} поднял ${1} на ${2} {деление|деления|делений}», where the number
 *     the group agrees with arrives as a SEPARATE numeric token (`b.number` →
 *     RAW_STRING), invisible to the in-fragment resolver. This walker carries
 *     the nearest preceding number over the fragment seams, so «1 шаг(ов)» /
 *     «2 ряд(а)» stop being expressible in any tokenised line.
 *
 * The whole-string path (`translateMessage` — prompt titles, flat previews)
 * already resolves groups after substitution; this module is its twin for the
 * interleaved render. A FUTURE journal rework builds on the same seam — the
 * semantics live in the translation values, never in a notification-only
 * formatter.
 */
import {Log} from '@/common/logs/Log';
import {LogMessageData} from '@/common/logs/LogMessageData';
import {LogMessageDataType} from '@/common/logs/LogMessageDataType';
import {resolvePluralGroups, trailingNumberOf} from '@/client/i18n/pluralForms';
import {getPreferences} from '@/client/utils/PreferencesManager';
import {translateText} from '@/client/directives/i18n';

type ParsableLog = {message: string, data: ReadonlyArray<LogMessageData>};

/**
 * Resolve plural groups over an already-parsed entry list, carrying the
 * nearest preceding NUMBER across fragments (numeric tokens included).
 * Entries without a single group pass through untouched (the common case —
 * zero allocations beyond the guard scan).
 */
export function resolveEntriesPluralGroups(
  entries: ReadonlyArray<string | LogMessageData>,
  lang: string,
): ReadonlyArray<string | LogMessageData> {
  const hasGroup = entries.some((e) => typeof e === 'string' && e.includes('{') && e.includes('|'));
  if (!hasGroup) {
    return entries;
  }
  let lastNumber: number | undefined;
  return entries.map((e) => {
    if (typeof e !== 'string') {
      // A numeric token (`b.number` emits RAW_STRING; a line written by hand may carry the figure as a plain STRING) updates
      // the agreement context; every other token (a card chip, a player name) leaves it.
      if (e.type === LogMessageDataType.RAW_STRING || e.type === LogMessageDataType.STRING) {
        const n = Number(String(e.value));
        if (!Number.isNaN(n) && String(e.value).trim() !== '') {
          lastNumber = n;
        }
      }
      return e;
    }
    const resolved = resolvePluralGroups(e, lang, lastNumber);
    // A number INSIDE this fragment (rare — a pre-formatted «+2») becomes the
    // context for the NEXT fragment's groups.
    lastNumber = trailingNumberOf(resolved) ?? lastNumber;
    return resolved;
  });
}

/**
 * Translate + parse ONE log line for token rendering, plural groups resolved.
 * The drop-in replacement for the hand-rolled
 * `Log.parse({message: $t(m.message), data: m.data})` at every render site.
 */
/** The objects a line draws as a CHIP — a plate with a name on it (`JournalTokenRenderer`). */
const CHIPS: ReadonlySet<LogMessageDataType | undefined> = new Set([
  LogMessageDataType.CARD, LogMessageDataType.CARDS, LogMessageDataType.COLONY, LogMessageDataType.AWARD, LogMessageDataType.MILESTONE,
  LogMessageDataType.PARTY, LogMessageDataType.RESOLUTION, LogMessageDataType.GLOBAL_EVENT,
]);
/**
 * A CHIP WEARS NO QUOTATION MARKS. A translation that sets a name in «…» is right wherever the line is plain text; drawn as a
 * chip the plate is the mark, and the pair stood apart from it — «дан « Fixture »», the opening one alone at a line's end.
 */
export function withoutQuotedChips(entries: ReadonlyArray<string | LogMessageData>): ReadonlyArray<string | LogMessageData> {
  const out = [...entries];
  for (let i = 1; i < out.length - 1; i++) {
    const chip = out[i];
    const before = out[i - 1];
    const after = out[i + 1];
    if (typeof chip !== 'string' && CHIPS.has(chip.type) && typeof before === 'string' && typeof after === 'string' &&
        before.endsWith('«') && after.startsWith('»')) {
      out[i - 1] = before.slice(0, -1);
      out[i + 1] = after.slice(1);
    }
  }
  return out.filter((e) => e !== '');
}
/** A token that carries the punctuation standing right behind it (`punctuationRidesItsChip`). */
export type TailedLogToken = LogMessageData & {tail?: string};
/**
 * THE MARK BEHIND A CHIP NEVER LEAVES IT. A chip is a box of its own, and a line may break after any box: «получает эффект
 * партии [Марс вперёд]» ended its line and the next one began with «: 2 делегата». The punctuation that opens the text
 * after a chip rides ON the chip, and the renderer sets the two in one unbreakable piece. (Several cards are drawn as a FAN
 * by the row, not by the renderer: their mark stays in the text — a tail nobody draws would be a mark lost.)
 */
export function punctuationRidesItsChip(entries: ReadonlyArray<string | LogMessageData>): ReadonlyArray<string | TailedLogToken> {
  const out: Array<string | TailedLogToken> = [...entries];
  for (let i = 0; i < out.length - 1; i++) {
    const chip = out[i];
    const after = out[i + 1];
    const carries = typeof chip !== 'string' && chip.type !== LogMessageDataType.CARDS && (CHIPS.has(chip.type) || chip.type === LogMessageDataType.PLAYER);
    if (carries && typeof after === 'string') {
      const tail = /^[:;,.!?…)]+/.exec(after)?.[0];
      if (tail !== undefined) {
        out[i] = {...chip, tail};
        out[i + 1] = after.slice(tail.length);
      }
    }
  }
  return out.filter((e) => e !== '');
}
export function parseLocalizedLog(message: ParsableLog): ReadonlyArray<string | LogMessageData> {
  const entries = Log.parse({
    message: translateText(message.message),
    data: [...message.data],
  });
  return punctuationRidesItsChip(withoutQuotedChips(resolveEntriesPluralGroups(entries, getPreferences().lang)));
}
