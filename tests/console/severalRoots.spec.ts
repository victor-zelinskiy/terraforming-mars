import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {ElementNode, NodeTypes, parse, TemplateChildNode} from '@vue/compiler-dom';

/*
 * A CLASS PUT ON A COMPONENT WITH SEVERAL ROOTS LANDS ON NONE OF THEM — and nothing says so: an attribute falls through to THE root of a child,
 * and a child whose template has two (a chip and its popover), or none (a Teleport), has no such element. The turn review hid the chip of a
 * card's name by `class="mbr__card-chip"` on `JournalCardChip`: the class had never been in the document, the name stood beside the card's own
 * face, and the unit spec was green — its stub has one root (the 4K stand, 2027-01-01).
 *
 * So no template puts a `class`, a `style`, a `data-*` or a `v-show` on such a component: the host gives it a place of its own and styles that.
 */
const CLIENT = path.resolve(__dirname, '..', '..', 'src', 'client');

function templates(dir: string, out: Map<string, ReadonlyArray<TemplateChildNode>> = new Map()): Map<string, ReadonlyArray<TemplateChildNode>> {
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      templates(full, out);
    } else if (entry.name.endsWith('.vue')) {
      const body = /<template[^>]*>([\s\S]*)<\/template>/.exec(fs.readFileSync(full, 'utf8'));
      out.set(full, body === null ? [] : parse(body[1], {comments: false}).children);
    }
  }
  return out;
}

const directives = (el: ElementNode): Array<string> => el.props.flatMap((p) => p.type === NodeTypes.DIRECTIVE ? [p.name] : []);

/** Does an attribute put on this component find an element? One root (a `v-if` chain is one), and not a Teleport. */
export function takesAttributes(nodes: ReadonlyArray<TemplateChildNode>): boolean {
  const roots = nodes.filter((n) => n.type === NodeTypes.TEXT ? n.content.trim() !== '' : n.type !== NodeTypes.COMMENT);
  const chains = roots.filter((n) => n.type !== NodeTypes.ELEMENT || !directives(n).some((d) => d === 'else' || d === 'else-if'));
  return chains.length === 1 && !roots.some((n) => n.type === NodeTypes.ELEMENT && n.tag.toLowerCase() === 'teleport');
}

const LOST = /^(class|style|data-.+)$/;
/** What a template puts on `el` that only an element can wear. */
function worn(el: ElementNode): Array<string> {
  return el.props.flatMap((p) => {
    if (p.type === NodeTypes.ATTRIBUTE) {
      return LOST.test(p.name) ? [p.name] : [];
    }
    const arg = p.arg !== undefined && 'content' in p.arg && typeof p.arg.content === 'string' ? p.arg.content : '';
    return p.name === 'show' ? ['v-show'] : p.name === 'bind' && LOST.test(arg) ? [':' + arg] : [];
  });
}

const pascal = (tag: string): string => tag.includes('-') ? tag.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join('') : tag;

function lostIn(nodes: ReadonlyArray<TemplateChildNode>, rootless: ReadonlySet<string>, out: Array<string> = []): Array<string> {
  for (const n of nodes) {
    if (n.type === NodeTypes.ELEMENT) {
      const wears = rootless.has(pascal(n.tag)) ? worn(n) : [];
      if (wears.length > 0) {
        out.push(`<${n.tag}> ${wears.join(' ')}`);
      }
      lostIn(n.children, rootless, out);
    }
  }
  return out;
}

describe('a class put on a component with several roots lands on none of them', () => {
  const all = templates(CLIENT);
  const rootless = new Set([...all].filter(([, nodes]) => nodes.length > 0 && !takesAttributes(nodes)).map(([file]) => path.basename(file, '.vue')));

  it('the reader knows the two kinds (the chip with its popover, a layer teleported to the body) and the ordinary one', () => {
    expect([...rootless]).to.include.members(['JournalCardChip', 'ConsoleBotTurnReview']);
    expect(rootless.has('ConsoleCommandBar'), 'one root').to.eq(false);
    const of = (html: string) => takesAttributes(parse(html, {comments: false}).children);
    expect(of('<i v-if="a" /><b v-else-if="c" /><u v-else />'), 'a chain is one root').to.eq(true);
    expect(of('<i /><b />')).to.eq(false);
    expect(of('<Teleport to="body"><i /></Teleport>')).to.eq(false);
    expect(lostIn(parse('<p><JournalCardChip class="x" :data-k="1" v-show="y" :name="n" /></p>').children, new Set(['JournalCardChip'])))
      .to.deep.eq(['<JournalCardChip> class :data-k v-show']);
  });

  it('no template of the client styles such a component: the host gives it a place of its own', () => {
    const lost = [...all].flatMap(([file, nodes]) => lostIn(nodes, rootless).map((what) => `${path.relative(CLIENT, file)}: ${what}`));
    expect(lost, 'an attribute nobody wears — wrap the component and style the wrapper').to.deep.eq([]);
  });
});
