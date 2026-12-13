import {expect} from 'chai';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {SIGN_OF, signClass} from '../../src/client/console/textSign';

/*
 * A SIGN, NEVER AN EMOJI (`console/textSign.ts`): the marks the system's emoji font draws — «⚡ ⏳ 🏆 🏅 ⚙» — are drawn by the game's own
 * silhouettes. The letter stays in the template; the element that holds it wears the sign. A new one goes the same road.
 */
const ROOT = path.resolve(__dirname, '..', '..');
/** The families the console draws (the console itself, the bot's screens, the milestones' art). */
const DIRS = ['console', 'marsbot', 'ma'].map((d) => path.join(ROOT, 'src', 'client', 'components', d));

function vueFiles(dir: string): Array<string> {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap((e) => e.isDirectory() ? vueFiles(path.join(dir, e.name)) : e.name.endsWith('.vue') ? [path.join(dir, e.name)] : []);
}

/** The template's lines that print one of the marks with nothing to draw it by. */
export function bareSigns(source: string): Array<string> {
  const end = source.indexOf('<script');
  const template = (end < 0 ? source : source.slice(0, end)).replace(/<!--[\s\S]*?-->/g, '');
  const marks = Object.keys(SIGN_OF);
  return template.split('\n').filter((line) => marks.some((m) => line.includes(m)) && !/con-sign--|signClass\(/.test(line)).map((line) => line.trim());
}

describe('a sign, never an emoji', () => {
  it('no template of the console prints a system emoji bare', () => {
    const bare = DIRS.flatMap(vueFiles).flatMap((file) => bareSigns(fs.readFileSync(file, 'utf8')).map((line) => `${path.basename(file)}: ${line.slice(0, 120)}`));
    expect(bare, `give the element its sign (console/textSign.ts):\n${bare.join('\n')}`).to.deep.equal([]);
  });

  it('CONTROL — a bare mark is named, a signed one and a comment are not', () => {
    expect(bareSigns('<template>\n<span>⚡</span>\n<!-- ⚡ -->\n<span class="con-sign con-sign--bolt">⚡</span>\n</template>\n<script>const a = \'⚡\';</script>')).to.deep.equal(['<span>⚡</span>']);
  });

  it('every mark has its silhouette on disk and its rule in the sheet', () => {
    const sheet = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'console_text_signs.less'), 'utf8');
    for (const sign of Object.values(SIGN_OF)) {
      expect(fs.existsSync(path.join(ROOT, 'assets', 'misc', `sign-${sign}.svg`)), `assets/misc/sign-${sign}.svg`).to.eq(true);
      expect(sheet).to.contain(`&--${sign}::after { mask-image: url(./assets/misc/sign-${sign}.svg); }`);
    }
    expect(signClass('⚡')).to.eq('con-sign con-sign--bolt');
    expect(signClass('✕'), 'a letter of the console\'s own face').to.eq(undefined);
  });
});
