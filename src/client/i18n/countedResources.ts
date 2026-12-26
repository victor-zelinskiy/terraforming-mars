import {LogMessageDataType} from '@/common/logs/LogMessageDataType';
import {Message} from '@/common/logs/Message';
import {CardResource} from '@/common/CardResource';

/**
 * A RESOURCE NAMED RIGHT AFTER A NUMBER IS COUNTED. The engine's prompts name it by its own word — «Select card to remove ${0} ${1}» with `2`
 * and `Animal` — and the dictionary holds that word as a CAPTION: «Животное». Put into the sentence it read «удалить 2 Животное»
 * (the gallery of the questions, 2026-12-25). The counted word has its own key, `counted: Animal`, whose value carries the forms the
 * plural groups resolve («{животное|животных|животных}», the accusative every such sentence asks for: remove, add, steal, spend).
 *
 * Read off the TRANSLATED template: a translation may stand its slots in another order, and a slot that does not follow a number there is
 * not counted. A value with no counted key keeps its plain word.
 */
export function countedSlots(message: Message): ReadonlyMap<number, string> {
  const slots = new Map<number, string>();
  for (const pair of message.message.matchAll(/(до )?\$\{(\d{1,2})\} (?=\$\{(\d{1,2})\})/gi)) {
    const number = message.data[Number(pair[2])];
    if (number?.type === LogMessageDataType.RAW_STRING && /^\d+$/.test(String(number.value))) {
      // («до 4 растений»: the limit asks for another case than the count itself.)
      slots.set(Number(pair[3]), pair[1] === undefined ? 'counted' : 'counted up to');
    }
  }
  return slots;
}

/**
 * A RESOURCE WHOSE NAME IS A TAG'S NAME TOO. One English word is the key of both, and the dictionary holds the tag's: «Microbe» is «Бактерия»
 * there, while the cube on a card is «микроб» (`ru-translation-standard.md` § 3) — Ecotec asked «Выберите карту: +1 · Бактерия». The resource
 * has a key of its own; a language without it keeps the shared word (`translateResource`).
 */
export function resourceWordKey(resource: string): string {
  return resource === CardResource.MICROBE ? 'resource: Microbe' : resource;
}
