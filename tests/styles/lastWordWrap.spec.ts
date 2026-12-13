import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * NO WORD STANDS ALONE ON THE LAST LINE — one rule of the page, not a line per sentence. Single words left alone («карту», «ПО.»,
 * «осмотр») were found by an eye on one screen after another and cured each in its place (2026-12-13); the engine keeps the last
 * line company by itself once the page asks for it. Only the wrap's STYLE may be set on the page: the shorthand (`text-wrap: pretty`)
 * also says «wrap», and inherited it would speak over every line that stands unbroken by its own rule.
 */
const styles = (name: string): string => fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'styles', name), 'utf8')
  .replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (text: string, head: string): string => {
  const at = text.indexOf(`\n${head} {`);
  return at < 0 ? '' : text.slice(at, text.indexOf('\n}', at));
};

describe('no word stands alone on the last line', () => {
  it('the page asks for it by the wrap\'s style alone', () => {
    const body = rule(styles('common.less'), 'body');
    expect(body, 'the page\'s rule').to.match(/\n\s*text-wrap-style: pretty;/);
    expect(body, 'never the shorthand: it would say «wrap» too').to.not.match(/\n\s*text-wrap:/);
  });

  it('a card\'s face keeps the wrap its measure was fitted by', () => {
    expect(rule(styles('premium_card.less'), '.pcard')).to.match(/\n\s*text-wrap-style: auto;/);
  });
});
