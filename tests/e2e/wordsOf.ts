import {Locator} from '@playwright/test';

/**
 * THE WORDS OF A PLACE AS THE PLAYER READS THEM. A long Russian word of a rule carries SOFT HYPHENS (`console/softHyphen.ts`): a character that prints
 * nothing until the word breaks — and «озеленения» is then no run of «озеленени» for `toContainText`. The rules of a card, of an action and of an effect
 * are asked through this: `await expect.poll(() => wordsOf(rules), {message: '…'}).toContain('…')`.
 */
export async function wordsOf(place: Locator): Promise<string> {
  return await place.evaluate((el) => (el.textContent ?? '').replace(/\u00ad/g, '').replace(/\s+/g, ' ').trim());
}
