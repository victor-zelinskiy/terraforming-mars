import {LogMessageDataType} from '@/common/logs/LogMessageDataType';
import {Message} from '@/common/logs/Message';
import {getPreferences} from '@/client/utils/PreferencesManager';
import {countedSlots, resourceWordKey} from '@/client/i18n/countedResources';
import {resolvePluralGroups} from '@/client/i18n/pluralForms';
import {LogMessageData} from '@/common/logs/LogMessageData';
import {Log} from '@/common/logs/Log';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {tileTypeToString} from '@/common/TileType';
import {Color} from '@/common/Color';
import {resolutionName} from '@/client/parliament/ClientParliamentManifest';
import {partyNameKey} from '@/client/console/parliament/partyNames';
import {cardTextFor, setCardTextExpansions} from '@/client/cards/cardTextVariants';

type Context = {
  playerView: PlayerViewModel | undefined;
  players: Map<Color, string>;
  // The set of player NAMES in the current game. A player name is user-supplied
  // free text, NOT a translation key — but it routinely flows through
  // `translateText` (e.g. a name rendered as a text node under a `v-i18n`
  // ancestor, or a `messageArgs`/param that carries a funder/actor name, like the
  // award/milestone scoring rows). Without this, every such render spams
  // `please translate: "<name>"` to the console. We keep the names here so
  // `translateText` can recognise a name and return it VERBATIM without warning —
  // never translating a person's name.
  playerNames: Set<string>;
  // Colours of Automa (MarsBot) seats. The bot stays canonical `MarsBot`
  // server-side (name/ids/events/saves), but EVERY user-facing label localizes
  // through the 'MarsBot' key («Бот» in ru). A PLAYER data token renders a
  // seat's name — so without this the bot's raw «MarsBot» leaked into every
  // rendered prompt / log / notification (the localized display helpers only
  // covered the direct-name render paths). We localize the bot here, at THE one
  // place a PLAYER token becomes text.
  marsBotColors: Set<Color>;
}

const context: Context = {
  playerView: undefined,
  players: new Map(),
  playerNames: new Set(),
  marsBotColors: new Set(),
};

export function setTranslationContext(playerView: PlayerViewModel) {
  context.playerView = playerView;
  // A card's printed text names only what this game can play (`metadata.textVariants` — TR84's «…or Moon»).
  setCardTextExpansions(playerView.game?.gameOptions?.expansions);
  context.players.clear();
  context.playerNames.clear();
  context.marsBotColors.clear();
  for (const player of playerView.players) {
    context.players.set(player.color, player.name);
    context.playerNames.add(player.name);
    if (player.isMarsBot === true) {
      context.marsBotColors.add(player.color);
    }
  }
}

// Translate a card NAME, tolerating a `Name:variant` enum id. Variant cards
// (`:promo` / `:venus` / `:ares` / …) key ONLY their BASE name in the
// dictionary, so when the full id isn't translated we fall back to the part
// before the colon — yielding the localized name of the card it stands in for,
// WITHOUT the expansion suffix. Use this anywhere a card name is rendered as
// plain text (modal titles, notification headers, …), not just CARD log tokens.
export function translateCardName(cardValue: string): string {
  const translatedCard = translateText(cardValue);
  if (translatedCard === cardValue && cardValue.includes(':')) {
    return translateText(cardValue.substring(0, cardValue.indexOf(':')));
  }
  return translatedCard;
}

export function translateMessage(message: Message): string {
  message.message = translateText(message.message);
  const counted = countedSlots(message);
  const rendered = Log.applyData(message, (datum, idx) => {
    if (datum === undefined) {
      return '';
    }
    switch (datum.type) {
    case LogMessageDataType.PLAYER:
      // The Automa seat localizes through the 'MarsBot' key («Бот»); humans
      // keep their real name. `datum.value` is the seat COLOUR (see the
      // `players` Map: colour → name).
      if (context.marsBotColors.has(datum.value as Color)) {
        return translateText('MarsBot');
      }
      return context.players.get(datum.value) ?? datum.value;
    case LogMessageDataType.TILE_TYPE:
      return tileTypeToString[datum.value];
    case LogMessageDataType.CARD: {
      // Variant cards (`:promo` / `:venus` / …) carry a `Name:variant` enum id;
      // the dictionary only keys the BASE name, so fall back to the base name.
      // Fixes prompts like "Select space for Deimos Down:promo tile".
      return translateCardName(String(datum.value));
    }
    case LogMessageDataType.RESOLUTION:
      // A Turmoil Redux resolution travels as its catalog ID; the reader gets
      // its localized NAME (a prompt title «Add 3 animals from Aquifer
      // Contest» must never print `RDX_GREENS_AQUIFER_CONTEST`).
      return translateText(resolutionName(String(datum.value)));
    case LogMessageDataType.PARTY: {
      // A PARTY token speaks the parliament's ONE glossary (`party name: X` —
      // «Марс вперёд», «Учёные»; docs/claude/parliament-glossary.md), never the
      // upstream Turmoil dictionary's «Марс вперед» / «Ученые» the bare name
      // falls to (PL-109): the journal's chip already does, so a text render of
      // the same token («Trade for free (Unity action)», TR36's composer note)
      // must not name the party differently. Where the glossary key has no
      // translation (English, a non-Redux party) the bare name stands.
      const key = partyNameKey(String(datum.value));
      const named = translateText(key);
      return named === key ? translateText(String(datum.value)) : named;
    }
    case LogMessageDataType.RAW_STRING:
      // RAW means RAW (LogMessageDataType: "Raw strings are untranslated") —
      // it is the type for a value that is already final: a glyph label, a
      // player-typed string, a formatted number. Running it through the
      // dictionary lets any short value COLLIDE with an unrelated key: the
      // «Раскладка кнопок» value read «Обмен Н / B» in Russian, because
      // game_end.json keys 'A' (an endgame column head) — i.e. the one setting
      // that names the face buttons was lying about their names.
      return String(datum.value);
    default: {
      const value = String(datum.value);
      // («удалить 2 {животное|животных|животных}» — a resource right after its number takes its counted form, `countedResources.ts`.)
      const kind = counted.get(Number(idx));
      const key = `${kind}: ${value}`;
      const forms = kind === undefined ? key : translateText(key);
      return forms === key ? translateResource(value) : forms;
    }
    }
  });
  // NUMBER-DEPENDENT WORD FORMS. A translation may inline its plural variants
  // as `{карту|карты|карт}`; after substitution each group resolves against
  // the nearest number to its LEFT under the active language's own rules —
  // so «Оставьте себе 2 карт(ы)» stops being expressible: the translator
  // states real forms and no caller concatenates a suffix. Strings without
  // groups pass through untouched (the whole corpus has none by default).
  return resolvePluralGroups(rendered, getPreferences().lang);
}

export type TranslateTextOptions = {
  /**
   * Look the string up even when the generic guard classifies it as
   * "non-word" (pure digits / punctuation, or a card-render multiplier glyph
   * like `x` / `3x`). That guard exists for RENDER fragments; a PROSE corpus
   * can legitimately contain such a sentence — the card's archive entry «42.»
   * is a complete lore text — and must still be localized. Opt in only where
   * the source is known to be prose.
   */
  translateNonWordText?: boolean,
};

let translated: Set<string> | undefined;
export function translateText(englishText: string, options?: TranslateTextOptions): string {
  // A printed card text with an EXPANSION VARIANT is swapped for the current game's FIRST — in every language,
  // English included (`cardTextVariants.ts`; a key no card varies returns unchanged).
  englishText = cardTextFor(englishText);
  const lang = getPreferences().lang;
  // A pure view-model translated under the SERVER runner (no DOM — `politicalEffects.captionsFor`, tests/console/**)
  // has no translation table: the English key is the honest answer there, exactly as for `lang === 'en'`.
  const translations: {[key: string]: string} | undefined = typeof window === 'undefined' ? undefined : (window as any)._translations;
  if (lang === 'en' || translations === undefined) {
    return englishText;
  }

  englishText = normalizeText(englishText);

  // Don't translate non-word strings or card-render multiplier glyphs.
  if (options?.translateNonWordText !== true && isNonTranslatableText(englishText)) {
    return englishText;
  }

  let translatedText = translations[englishText];

  // Check if translated word is in brackets
  if (translatedText === undefined) {
    const isTextInBrackets = englishText.startsWith('(') && englishText.endsWith(')');

    if (isTextInBrackets) {
      const translationAttempt = translations[englishText.slice(1, -1)];
      if (translationAttempt) {
        translatedText = `(${translationAttempt})`;
      }
    }
  }

  // Variant card ids (`Name:promo` / `Name:venus` / `Name:ares` / …) are keyed
  // in the dictionary ONLY by their BASE name. Any render path that passes the
  // raw enum id here (board tiles, popovers, notifications — not just CARD log
  // tokens routed through translateCardName) would otherwise leak the untranslated
  // `Name:ares` AND spam `please translate`. A variant suffix is a single
  // no-space lowercase/digit token at the very end after a colon — this never
  // matches the sentence keys ("Action: …") which have a space after the colon.
  if (translatedText === undefined) {
    const variantMatch = /^(.+):[a-z0-9]+$/.exec(englishText);
    if (variantMatch !== null) {
      translatedText = translations[variantMatch[1]];
    }
  }

  if (translatedText === undefined) {
  // The `v-i18n` directive sends translated strings back here. That means that sometimes this tries to
  // Since the phrase it sends is not English, it can't be found, and this reports an error to the
  // browser.
  //
  // This Set reduces that by seeing if the string is of the new language, and ignores reporting the error.
    if (translated === undefined) {
      translated = new Set();
      for (const k in translations) {
        if (translations.hasOwnProperty(k)) {
          translated.add(translations[k]);
        }
      }
    }
    // DEV-only translator hint. In production this fired once per untranslated
    // fragment — and corporation LOGOS render their name syllable-by-syllable
    // ("SATURN"/"SYSTEMS"/…), so a corporation deal spammed dozens of console.log
    // in a single frame. With DevTools open each console.log is a costly sync
    // write → it inflated the deal's long task. The user never needs this hint, so
    // gate it out of the packaged build.
    if (process.env.NODE_ENV !== 'production' &&
        !translated.has(englishText) && !context.playerNames.has(englishText)) {
      console.log(`${lang} - please translate: "${englishText}"`);
    }
  }

  return translatedText || englishText;
}

/** A word of the engine that may be a card resource's name (`CardResource`), said as the RESOURCE — never as the tag that shares it. */
export function translateResource(name: string): string {
  const key = resourceWordKey(name);
  const word = translateText(key);
  return key !== name && word === key ? translateText(name) : word;
}

export function translateTextWithParams(englishText: string, params: Array<string>): string {
  const data = params.map((p) => {
    return {
      type: LogMessageDataType.RAW_STRING,
      value: p,
    } as LogMessageData;
  });

  const message: Message = {
    message: englishText,
    data: data,
  };

  return translateMessage(message);
}

function normalizeText(text: string): string {
  return text.replace(/[\n\r]/g, '').replace(/[ ]+/g, ' ').trim();
}

function isNonTranslatableText(text: string): boolean {
  return /^(\W|\d)*$/.test(text) || /^(?:[-+]?x\d*|\d+x)$/i.test(text);
}

/**
 * The English SOURCE of every text node this directive has rewritten, plus the
 * output it wrote there.
 *
 * `v-i18n` translates a text node DESTRUCTIVELY (`text.data = translated`), and
 * Vue only re-writes a text node when its interpolated STRING changes. So when a
 * re-render keeps the template but changes the PARAMS — a board fact whose
 * «Снизить производство на ${0}» goes 1 → 2 as the cursor moves to a cell with a
 * second adjacent hazard — the node still holds the previous substitution, the
 * `${0}` slot is gone, and the FIRST number freezes on screen forever. (Same
 * class of trap as `translateMessage` mutating `Message.message` in place.)
 *
 * Remembering the source lets a re-run substitute from the English template
 * again. When the node holds something else, Vue wrote a NEW string into it and
 * that becomes the source. A `WeakMap` keyed on the node keeps this GC-safe.
 */
const translatedTextNodes = new WeakMap<Text, {source: string, output: string}>();

function translateChildren(node: Node, params: string[] | undefined) {
  for (let i = 0, length = node.childNodes.length; i < length; i++) {
    const child = node.childNodes[i];
    if (child.nodeType === Node.TEXT_NODE) {
      const text = child as Text;
      const remembered = translatedTextNodes.get(text);
      const source = remembered !== undefined && remembered.output === text.data ? remembered.source : text.data;
      const translatedText = params ? translateTextWithParams(source, params) : translateText(source);
      if (translatedText !== text.data) {
        text.data = translatedText;
      }
      translatedTextNodes.set(text, {source, output: translatedText});
    } else {
      if (child.nodeType === Node.ELEMENT_NODE && (child as HTMLElement).getAttribute('tm-has-i18n') === 'true') {
        continue;
      }
      translateChildren(child, params);
    }
  }
}

export function translateTextNode(el: HTMLElement, binding: any) {
  let params: string[] | undefined = undefined;
  if (binding?.value) {
    params = binding.value instanceof Array ? binding.value : [binding.value];
  }
  translateChildren(el, params);
}

export const $t = function(msg: string | Message | number | undefined) {
  if (!msg) {
    return '';
  }
  if (typeof msg === 'number') {
    return msg.toString();
  }
  if (typeof msg === 'string') {
    return translateText(msg);
  }
  return translateMessage(msg);
};
