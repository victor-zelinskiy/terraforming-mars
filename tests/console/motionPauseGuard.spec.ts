import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A PAUSE ON THE MOTION CLOCK SAYS WHAT IT IS (FREEZE ZERO · #166 — `console/session/sessionWaits.ts`).
 *
 * The ledger's one read (1.4 s) was a `motionAfter`: a `timer` row, so the beat law read «Действия карт · Выполняется…»
 * as QUIET over a pause somebody wrote on purpose, and every door that asks «is anything in flight?» answered no. Twelve
 * more such pauses stood as `motionGuarantee` rows. Now a pause is ONE of two things, and the name at the call says
 * which:
 *   · a BEAT — `motionBeat` / `motionBeatGuarantee` / `motionSpan`: a `motion` row with its pause, in flight while it
 *     stands (a read, the gap before the next row, a dissolve before a swap, a flare, a phase that lands);
 *   · a NET — `motionNet` / `motionNetGuarantee`: a `timer` row, never in flight — it lets go of something that should
 *     have come (a stall net, a landing's safety, a wait's ceiling, a poll's next look).
 *
 * Read off the client's source: ① the motion clock exports exactly these (and `flightGuarantee`, a flight's release —
 * a `motion` row already); ② no `motionAfter(` / `motionGuarantee(` call is left; ③ EVERY net stands in `NETS` with the
 * reason it is a net and not a beat, and a row whose call is gone fails too; ④ `NETS` is a ratchet: it only shrinks
 * (`NET_CEILING`); ⑤ the primitives declare what they say: a beat waits on a `motion` signal with `beat: true`, the
 * other beats stand on `motionBeat`, a net is a `note` (a timer row). Their behaviour: `motionBeat.spec.ts`.
 */
const ROOT = path.resolve('src/client');
const WAITS = path.resolve('src/client/console/session/sessionWaits.ts');

/** The motion clock's exports — the two kinds and their releases, the span, and the flight's release. */
const EXPORTS = ['flightGuarantee', 'motionBeat', 'motionBeatGuarantee', 'motionNet', 'motionNetGuarantee', 'motionSpan'];

/** `file::what` → why it is a NET (it lets go of something that should have come), not a beat somebody wrote. */
const NETS: Readonly<Record<string, string>> = {
  'src/client/components/console/ConsoleActionComposer.vue::the ledger walk\'s stall net':
    'runs only when the next row never came — the walk\'s pace is its `motionBeat` (the next row), this ends a stalled walk',
  'src/client/console/colonyRoster/consoleColonyRoster.ts::the ceremony\'s safety':
    'the ceremony ends by its last beat (each a wait of the run, caught up at its own ceiling); this aborts one that never ' +
    'did — on the motion clock its beats ride, so a starved frame never fires it early (it was a wall-clock `run.after`)',
  'src/client/console/colonyTrade/consoleColonyTrade.ts::the advance leg\'s landing':
    'the glide\'s own completion lands the leg (`finishColonyTrackAdvance`); this lands it only when the tween never completed',
  'src/client/console/colonyTrade/consoleColonyTrade.ts::the wave\'s net':
    'the wave\'s landing ends it (the layer\'s read, then `finishColonyTrackWave(\'landed\')`); this is its ceiling — it names the ' +
    'wave that never landed (`wait.ceiling()`)',
  'src/client/console/scaleSwing/scaleSwingDirector.ts::scaleSwingDirector: ${node.what}':
    'the swing\'s own predicate ends the wait; this is its ceiling — it names the wait that never came (`wait.ceiling()`)',
  'src/client/console/parliament/sittingDirector.ts::the sitting\'s wait — ${node.what} (its ceiling)':
    'the sitting\'s wait is met by what it waits for (the cards in the hand, the pane\'s entrance); this is its ceiling',
  'src/client/console/played/consolePlayedHero.ts::the rewards\' source card is painted (the next look)':
    'a poll\'s next look inside a wait that already stands as a node of the graph (`node.ceiling()` at its deadline)',
  'src/client/console/played/consolePlayOutcomeClaim.ts::the landing scene\'s dissolve reports':
    'the dissolve reports its own end (`markPlayLandingReleased`); this backstop lowers the flag when it never did',
  'src/client/console/statusIntake.ts::a seat intake whose tokens never came':
    'the intake folds when its tokens land (the read that follows is a beat); this folds one whose tokens never came',
};
/** THE RATCHET: the number of nets may only fall. A new net raises this in the same diff, and says why it is no beat. */
const NET_CEILING = 9;

function files(dir: string): Array<string> {
  const out: Array<string> = [];
  for (const e of fs.readdirSync(dir, {withFileTypes: true})) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      out.push(...files(p));
    } else if (/\.(ts|vue)$/.test(e.name)) {
      out.push(p);
    }
  }
  return out;
}

/** The first string literal after `at` (a quote or a backtick), its escaped quotes read as quotes. */
function firstLiteral(src: string, at: number): string | undefined {
  const open = src.slice(at).search(/['`]/);
  if (open < 0) {
    return undefined;
  }
  const start = at + open;
  const quote = src[start];
  for (let i = start + 1; i < src.length; i++) {
    if (src[i] === '\\') {
      i++;
    } else if (src[i] === quote) {
      return src.slice(start + 1, i).replace(/\\(['`])/g, '$1');
    }
  }
  return undefined;
}

/** The body of the function declared at `at` (brace matching from its first `{`). */
function bodyAt(src: string, at: number): string {
  const open = src.indexOf('{', src.indexOf(')', at));
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') {
      depth++;
    } else if (src[i] === '}') {
      depth--;
      if (depth === 0) {
        return src.slice(open, i + 1);
      }
    }
  }
  return src.slice(open);
}

/** THE VERDICT (pure): every broken rule, named. `sources` — repo-relative path → text, the primitives' file among them. */
export function pauseVerdict(sources: ReadonlyMap<string, string>, nets: Readonly<Record<string, string>> = NETS,
  ceiling = NET_CEILING): Array<string> {
  const out: Array<string> = [];
  const waitsRel = path.relative(process.cwd(), WAITS).split(path.sep).join('/');
  const waits = sources.get(waitsRel) ?? '';
  // ① the motion clock's exports
  const exported = [...waits.matchAll(/^export function ((?:motion|flight)\w*)\(/gm)].map((m) => m[1]).sort();
  if (JSON.stringify(exported) !== JSON.stringify(EXPORTS)) {
    out.push(`① the motion clock exports [${exported.join(', ')}], never a third kind: [${EXPORTS.join(', ')}]`);
  }
  // ⑤ the primitives say what they are
  const body = (name: string): string => {
    const at = waits.search(new RegExp(`^export function ${name}\\(`, 'm'));
    return at < 0 ? '' : bodyAt(waits, at);
  };
  if (!/signalled\(what, over, 'motion'\)/.test(body('motionBeat')) || !/pause: \{ms, beat: true\}/.test(body('motionBeat'))) {
    out.push('⑤ `motionBeat` waits on a `motion` signal with its pause (`beat: true`) — a declared beat');
  }
  for (const name of ['motionBeatGuarantee', 'motionSpan']) {
    if (!/\bmotion(Beat|BeatGuarantee)\(/.test(body(name))) {
      out.push(`⑤ \`${name}\` stands on \`motionBeat\` — a beat of one kind`);
    }
  }
  for (const name of ['motionNet', 'motionNetGuarantee']) {
    if (!/\.note\(/.test(body(name)) || /'motion'/.test(body(name))) {
      out.push(`⑤ \`${name}\` is a \`note\` — a timer row, never in flight`);
    }
  }
  // ② ③ the calls
  const seen = new Set<string>();
  for (const [rel, src] of sources) {
    if (rel === waitsRel) {
      continue;
    }
    for (const m of src.matchAll(/(?<!function )\b(motionAfter|motionGuarantee)\(/g)) {
      out.push(`② ${rel}: \`${m[1]}(\` — say what the pause is: a beat (\`motionBeat…\`) or a net (\`motionNet…\`)`);
    }
    for (const m of src.matchAll(/(?<!function )\b(motionNet|motionNetGuarantee)\(/g)) {
      const what = firstLiteral(src, (m.index ?? 0) + m[0].length);
      const key = `${rel}::${what ?? '?'}`;
      seen.add(key);
      if (nets[key] === undefined) {
        out.push(`③ ${key}: a net with no reason — list it in NETS (why it lets go of something that should have come), or it is a beat`);
      }
    }
  }
  for (const key of Object.keys(nets)) {
    if (!seen.has(key)) {
      out.push(`③ ${key}: listed, and its call is gone — take the row out (the ratchet falls)`);
    }
  }
  // ④ the ratchet
  if (Object.keys(nets).length > ceiling) {
    out.push(`④ ${Object.keys(nets).length} nets over the ceiling ${ceiling}: the nets only fall`);
  }
  return out;
}

function realSources(): Map<string, string> {
  const out = new Map<string, string>();
  for (const file of files(ROOT)) {
    out.set(path.relative(process.cwd(), file).split(path.sep).join('/'), fs.readFileSync(file, 'utf8'));
  }
  return out;
}

describe('a pause on the motion clock says what it is (#166)', () => {
  it('the client: two kinds, no undeclared pause, every net listed with its reason, the nets at their ceiling', () => {
    const sources = realSources();
    expect(pauseVerdict(sources)).to.deep.equal([]);
    expect(Object.keys(NETS).length, `the ratchet stands where the nets are (${NET_CEILING}) — lower it when one goes`).to.equal(NET_CEILING);
    // (The roots are real: the primitives' file and a beat's caller are both read.)
    expect([...sources.keys()].filter((rel) => /sessionWaits\.ts$|ConsoleActionComposer\.vue$/.test(rel)).length).to.equal(2);
  });

  it('CONTROLS — each rule turns red on a planted source', () => {
    const real = realSources();
    const planted = (rel: string, edit: (src: string) => string): Map<string, string> => {
      const copy = new Map(real);
      copy.set(rel, edit(copy.get(rel) ?? ''));
      return copy;
    };
    const composer = 'src/client/components/console/ConsoleActionComposer.vue';
    const waits = 'src/client/console/session/sessionWaits.ts';
    // a net nobody listed
    expect(pauseVerdict(planted(composer, (s) => `${s}\nmotionNet(100, 'a planted net', () => {});\n`)).join('\n')).to.contain('③ ' + composer + '::a planted net');
    // the old undeclared pause, and the old release
    expect(pauseVerdict(planted(composer, (s) => `${s}\nmotionAfter(100, 'x', () => {});\nmotionGuarantee(100, 'y', () => {});\n`)).filter((v) => v.startsWith('②')).length).to.equal(2);
    // a listed net whose call is gone
    expect(pauseVerdict(planted(composer, (s) => s.replace('motionNet(LEDGER_STALL_MS', 'motionBeat(LEDGER_STALL_MS'))).join('\n'))
      .to.contain('listed, and its call is gone');
    // a third kind
    expect(pauseVerdict(planted(waits, (s) => `${s}\nexport function motionPause(ms: number): void {}\n`)).join('\n')).to.contain('① the motion clock exports');
    // a beat that stopped declaring itself
    expect(pauseVerdict(planted(waits, (s) => s.replace('signalled(what, over, \'motion\')', 'signalled(what, over)'))).join('\n')).to.contain('⑤ `motionBeat`');
    // a net that became a motion row
    expect(pauseVerdict(planted(waits, (s) => s.replace(/(export function motionNet\([^]*?)owner\.note\(/, '$1owner.wait(\'motion\', '))).join('\n'))
      .to.contain('⑤ `motionNet`');
    // the ratchet: one row more than the ceiling
    expect(pauseVerdict(real, {...NETS, 'x::y': 'z'}).join('\n')).to.contain('④');
  });
});
