import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {classifyLine, DIAG_FAMILIES} from '../../src/common/diagnostics/classify';

/*
 * THE START SEAT HAS ONE MOVER PER CARD — the SHAPE that keeps the cure of box game 3021 one rule (FREEZE ZERO
 * stage 8: a campaign merge of Pharmacy Union, its draw undeclared at the press; the answer's reveal asked the seat to
 * emerge the card from a shelf face the shelf does not paint before the hero's reveal — «[start-emerge] degraded to
 * teleport», a NOTE nobody counted; CI game 594 the same road with Point Luna). The behaviour is the client spec's
 * (`tests/client/components/console/consoleStartScene.spec.ts` § a campaign MERGE that draws); this pins what keeps it
 * from being re-split into copies:
 *  ① every FLIGHT of the seat goes through the FUNNEL (`startSeat.ts`) — the scene hands `emergeFlight` and
 *    `settleFlight` to it and calls neither, and in the funnel a `take` alone asks for a rise — so the effect's take,
 *    the first action's and the bonus stage's share one rule, never a copy at a call site (a restore of a seat that
 *    already stood — the heal, a step restored — writes a state; it moves no card);
 *  ② ONE RULE, THREE READERS: the emerge waits for the card's played-hero TRANSACTION to end (`playedHeroOwns` — a
 *    level of the kernel, `until`) before any face, and the stage entries read the same predicate; the face is then
 *    read by ONE bounded wait that asks nothing of the hero, and no bare shelf query is left in the emerge;
 *  ③ the press decides ONCE where the hero lands (`pressLanding`, handed to the aim and to the seat's mount) — and the
 *    ANSWER has the last word before the card lifts (`landingByAnswer` → `seatFromAnswer`), asked by the hero module
 *    before its flight;
 *  ④ the press's knowledge is DERIVED from the pressable set — the prefetch and its key read `playPreviewNames`, which
 *    reads `focusables` through `pressPlaysCard` (the merge was pressable and named by no hand-kept list), and a press
 *    whose card already stands on the tableau plays nothing (the campaign's recovery merge);
 *  ⑤ an emerge that cannot fly is a COUNTED defect — no `[start-emerge]` note is printed anywhere, the family is no NOTE
 *    of the journal, and a reseat that flew nothing is said through the invariant door;
 *  ⑥ the seat HANDS OVER IN ONE PICTURE: its hold snaps (no opacity transition on the seat card — every way a card
 *    enters or leaves it is a hand-over under an opaque proxy), and the hero reveals the card in it only once the place
 *    STANDS — its zone's entry ended (`heroPlaceStill`, before the control measure and the reveal). The behaviour is
 *    `consolePlayedHero.spec.ts` «THE HAND-OVER PLACE STANDS»; the paint is the box's (`console-campaign-merge-seat`,
 *    `start-effect-flow-probe` ⑧b — no browser lays CSS out here);
 *  ⑦ a stage's HAND-OVERS are written in one turn (`startSeat.spec.ts` has their behaviour, `replayFirstActionEntry`
 *    the whole entry): the first action STANDS by its landing on every road into its seat, and the reaction that
 *    enters a stage is the one that mirrors what the scene serves, the mirror last.
 */
const ROOT = path.resolve(__dirname, '../..');
const SCENE = fs.readFileSync(path.join(ROOT, 'src/client/components/console/ConsoleStartScene.vue'), 'utf8');
const FUNNEL = fs.readFileSync(path.join(ROOT, 'src/client/console/startSeat.ts'), 'utf8');
const HERO = fs.readFileSync(path.join(ROOT, 'src/client/console/played/consolePlayedHero.ts'), 'utf8');
const STYLES = fs.readFileSync(path.join(ROOT, 'src/styles/console.less'), 'utf8');

/** The body of the function declared by `signature` (balanced braces from its first `{`). */
function bodyOf(text: string, signature: string): string {
  const at = text.indexOf(signature);
  expect(at, `${signature} is declared`).to.be.greaterThan(-1);
  const open = text.indexOf('{', at + signature.length);
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === '{') {
      depth++;
    } else if (text[i] === '}') {
      depth--;
      if (depth === 0) {
        return text.slice(open + 1, i);
      }
    }
  }
  throw new Error(`${signature}: unbalanced body`);
}

/** The text of every function of the scene that CALLS `fn(`, by the name of the function that encloses the call. */
function callersOf(text: string, fn: string): Array<string> {
  const callers: Array<string> = [];
  const decl = /(?:^|\n)(?:async\s+)?function\s+(\w+)\s*\(/g;
  const starts: Array<{name: string, at: number}> = [];
  for (let m = decl.exec(text); m !== null; m = decl.exec(text)) {
    starts.push({name: m[1], at: m.index});
  }
  const call = new RegExp(`\\b${fn}\\(`, 'g');
  for (let m = call.exec(text); m !== null; m = call.exec(text)) {
    const at = m.index;
    if (text.slice(Math.max(0, at - 'function '.length), at) === 'function ') {
      continue; // the declaration itself
    }
    const owner = [...starts].reverse().find((s) => s.at < at);
    callers.push(owner?.name ?? '<module>');
  }
  return callers;
}

/** The function that encloses each place `needle` stands at in `text` (`<module>` — none). */
function writersOf(text: string, needle: string): Array<string> {
  const starts = [...text.matchAll(/(?:^|\n)(?:async\s+)?function\s+(\w+)\s*\(/g)].map((m) => ({name: m[1], at: m.index}));
  const tops = [...text.matchAll(/\n\}/g)].map((m) => m.index);
  const out: Array<string> = [];
  for (let at = text.indexOf(needle); at >= 0; at = text.indexOf(needle, at + 1)) {
    const owner = starts.filter((s) => s.at < at).at(-1);
    const closed = owner !== undefined && tops.some((end) => end > owner.at && end < at);
    out.push(owner === undefined || closed ? '<module>' : owner.name);
  }
  return out;
}

/** The text of the computed declared as `const <name> = computed(`, up to the next top-level declaration. */
function computedOf(text: string, name: string): string {
  const at = text.indexOf(`const ${name} = computed(`);
  expect(at, `${name} is declared`).to.be.greaterThan(-1);
  const next = text.slice(at + 1).search(/\n(?:const|function|async function|watch)\b/);
  return text.slice(at, next < 0 ? undefined : at + 1 + next);
}

/** Every LESS rule whose selector names `needle`, with its balanced body. */
function ruleBodiesOf(text: string, needle: string): Array<{selector: string, body: string}> {
  const out: Array<{selector: string, body: string}> = [];
  const head = new RegExp(`[^{};/]*${needle}[^{};/]*\\{`, 'g');
  for (let m = head.exec(text); m !== null; m = head.exec(text)) {
    const open = m.index + m[0].length - 1;
    let depth = 0;
    for (let i = open; i < text.length; i++) {
      if (text[i] === '{') {
        depth++;
      } else if (text[i] === '}') {
        depth--;
        if (depth === 0) {
          out.push({selector: m[0].slice(0, -1), body: text.slice(open + 1, i)});
          break;
        }
      }
    }
  }
  return out;
}

/** A rule body's OWN declarations — its comments and its nested blocks taken out. */
function ownDeclarations(body: string): string {
  let text = body.replace(/\/\*[\s\S]*?\*\//g, '');
  for (let nested = /[^{};]*\{[^{}]*\}/; nested.test(text);) {
    text = text.replace(nested, '');
  }
  return text;
}

/** Every source file of the client and the common layer. */
function sources(dir: string, out: Array<string> = []): Array<string> {
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      sources(p, out);
    } else if (/\.(ts|vue)$/.test(entry.name)) {
      out.push(p);
    }
  }
  return out;
}

describe('the start seat has ONE MOVER PER CARD (FREEZE ZERO stage 8 — box game 3021)', () => {
  it('① every flight of the seat goes through the funnel: the scene hands it its two flights and calls neither; a `take` alone asks for a rise', () => {
    for (const [flight, handed] of [['emergeFlight', 'emerge: emergeFlight,'], ['settleFlight', 'settle: settleFlight,']]) {
      expect(callersOf(SCENE, flight), `the scene's own calls of ${flight}`).to.deep.eq([]);
      expect(SCENE.split(handed).length - 1, `${flight} is handed to the funnel, once`).to.eq(1);
      // (Its declaration and its hand-over: no other mention in the code — no second funnel, no call by another name.)
      const code = SCENE.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      expect(code.match(new RegExp(`\\b${flight}\\b`, 'g')) ?? [], `the mentions of ${flight}`).to.have.length(2);
    }
    expect(SCENE.split('createStartSeat(').length - 1, 'one funnel').to.eq(1);
    expect(FUNNEL.split('flights.emerge(').length - 1, 'one place asks for a rise').to.eq(1);
    const take = FUNNEL.slice(FUNNEL.indexOf('    take: (by, card'), FUNNEL.indexOf('    release: (by)'));
    expect(take, 'and it is the take').to.contain('flights.emerge(');
    // …and the three owners reach it through the funnel, never around it.
    const takes = SCENE.match(/seat\.take\('(\w+)'/g) ?? [];
    expect([...new Set(takes.map((t) => t.replace(/seat\.take\('|'/g, '')))].sort(), 'the owners that take the seat').to.deep.eq(['bonus', 'effect', 'firstAction']);
  });

  it('② one rule, three readers: the emerge waits on the kernel for the card\'s transaction to END, the stage entries read the same predicate', () => {
    expect(HERO, 'the rule is the hero module\'s').to.match(/export function playedHeroOwns\(card\?: string\): boolean \{\s*return playedHeroState\.active && \(card === undefined \|\| playedHeroState\.card === card\);/);
    const emerge = bodyOf(SCENE, 'async function emergeFlight(');
    const rule = emerge.indexOf('playedHeroOwns(source)');
    const face = emerge.indexOf('startShelfFaceOf(');
    expect(rule, 'the emerge reads the rule').to.be.greaterThan(-1);
    expect(face, 'the emerge reads its face through the bounded wait').to.be.greaterThan(-1);
    expect(rule, 'the rule is asked BEFORE the first face').to.be.lessThan(face);
    expect(emerge, 'the take waits for the END — a level of the kernel').to.match(/flow\.wait\(until\(`[^`]*`,\s*\(\) => !playedHeroOwns\(source\) \|\| superseded\(\)\)/);
    expect(emerge.match(/startShelfFaceOf\(/g) ?? [], 'ONE face wait — one story, one account').to.have.length(1);
    expect(emerge, 'never a bare face query in the emerge (the two-tick retry is gone)').to.not.match(/querySelector<HTMLElement>\(`\.con-start__played/);
    const shelfFace = bodyOf(SCENE, 'async function startShelfFaceOf(');
    expect(shelfFace, 'the face wait is the house primitive').to.match(/awaitArrivingFace\(/);
    expect(shelfFace, 'the face wait asks nothing of the hero — the take has waited for it').to.not.match(/playedHero/);
    // The stage entries rise only over a quiet deployment — the same predicate, no transaction at all.
    for (const gate of ['firstActionEntryDue', 'bonusActionEntryDue']) {
      const body = computedOf(SCENE, gate);
      expect(body, `${gate} reads the rule`).to.match(/!playedHeroOwns\(\)/);
      expect(body, `${gate} keeps no copy of it`).to.not.match(/heroState\.active/);
    }
  });

  it('③ the press decides ONCE where the hero lands — and the answer has the last word before the card lifts', () => {
    expect(callersOf(SCENE, 'armStartHero').length, 'every arm of the press').to.be.greaterThan(0);
    expect((SCENE.match(/const landing = pressLanding\(item, [^)]*\);\s*armStartHero\(name, landing\);\s*claimStartFollowUp\(name, landing\);/g) ?? []).length,
      'every arm is handed the press\'s one decision').to.eq(callersOf(SCENE, 'armStartHero').length);
    const arm = bodyOf(SCENE, 'function armStartHero(');
    expect(arm, 'the hero\'s aim').to.match(/targetSelector: landing\.seat \? EMBED_SOURCE_SEAT : undefined/);
    expect(arm, 'no second reading of the hint').to.not.match(/drawExpected\.get|pressLanding\(/);
    expect(arm, 'the answer\'s seat').to.match(/landingByAnswer: \(answer, before\) => \(seatFromAnswer\(name, answer, before\) \? EMBED_SOURCE_SEAT : undefined\)/);
    expect(bodyOf(SCENE, 'function claimStartFollowUp('), 'the seat\'s mount').to.match(/if \(!landing\.seat\) \{\s*return;\s*\}\s*mountHeroSeat\(name\);/);
    // The hero module asks the answer BEFORE its flight starts.
    const run = bodyOf(HERO, 'export function runPlayedHero(');
    expect(run.indexOf('answerLanding?.(view, before)'), 'asked with the answer').to.be.greaterThan(-1);
    expect(run.indexOf('answerLanding?.(view, before)'), '…before the flight').to.be.lessThan(run.indexOf('executeFlight()'));
  });

  it('④ the press\'s knowledge is derived from the pressable set: the prefetch and its key read one list, the list reads `focusables`', () => {
    expect(bodyOf(SCENE, 'function prefetchPlayRewards('), 'the prefetch').to.match(/for \(const name of playPreviewNames\.value\)/);
    expect(SCENE, 'the key').to.match(/const playRewardKey = computed\(\(\): string => \{\s*return \[startPreviewVersion\.value, \.\.\.playPreviewNames\.value\]/);
    const names = SCENE.slice(SCENE.indexOf('const playPreviewNames = computed('), SCENE.indexOf('const playRewardKey = computed('));
    expect(names, 'the list is derived from the pressable set').to.match(/focusables\.value\.filter\(\(f\) => pressPlaysCard\(f, copyPick\)\)/);
    // The press's own arm reads the same rule — and a card that already stands is played by no press.
    expect(bodyOf(SCENE, 'function actByName('), 'the arm of a pick / a prelude').to.match(/if \(pressPlaysCard\(item, copyPick\)\)/);
    expect(bodyOf(SCENE, 'function pressPlaysCard('), 'the recovery merge plays nothing').to.match(/!props\.playerView\.thisPlayer\.tableau\.some\(\(c\) => c\.name === item\.name\)/);
    expect(bodyOf(SCENE, 'function pressLanding('), 'a press that plays nothing declares nothing').to.match(/pressPlaysCard\(item, copyPick\) \?/);
  });

  it('⑤ an emerge that cannot fly is a counted defect: no `[start-emerge]` note anywhere, and the family is no NOTE', () => {
    // (A line PRINTED — the tag opening a string; the comments that remember it name it in «…».)
    const printing = sources(path.join(ROOT, 'src')).filter((file) => /['"`]\[start-emerge\]/.test(fs.readFileSync(file, 'utf8')));
    expect(printing.map((f) => path.relative(ROOT, f)), 'files printing the old note').to.deep.eq([]);
    expect(DIAG_FAMILIES.get('start-emerge'), 'no family row for a line nobody prints').to.eq(undefined);
    const line = classifyLine('[invariant] start-emerge:no-geometry — «Pharmacy Union» was seated with no flight', 'warn');
    expect(line.family).to.eq('invariant');
    expect(line.kind, 'counted').to.not.eq('note');
    const emerge = bodyOf(SCENE, 'async function emergeFlight(');
    expect(emerge, 'the degraded roads name themselves through the door').to.match(/invariantBroken\(`start-emerge:\$\{/);
    expect(emerge, 'a reseat that flew nothing is said').to.match(/if \(flew === 0\) \{[\s\S]*?invariantBroken\('start-emerge:no-geometry'/);
  });

  it('⑦ a stage hands over in one turn: it stands by its landing on every road, its sub-stage is gone with the free seat, and one reaction enters it and then mirrors the scene', () => {
    // The stage stands by the seat's word (`seatFirstAction`), or where nothing has to rise: the seat holds the card
    // already (a re-stand, a swap onto it), or the watchdog's heal has put it there.
    expect([...new Set(writersOf(SCENE, 'state.firstAct.stage = \'standing\';'))].sort(), 'who makes the first action stand')
      .to.deep.eq(['healStrand', 'restandFirstAction', 'seatFirstAction', 'swapFirstActionSeat']);
    expect(bodyOf(SCENE, 'async function seatFirstAction('), 'by the landing').to.match(/seat\.take\('firstAction', corp, \{prepare, seated: stands\}\);/);
    expect(bodyOf(SCENE, 'async function enterBonusActionStage('), 'the bonus stage too').to.match(/seat\.take\('bonus', source, \{seated: stands\}\);/);
    expect(bodyOf(SCENE, 'async function exitBonusSubStage('), 'the way back').to.match(/seat\.release\('firstAction', \{home\}\);/);
    expect(bodyOf(SCENE, 'async function settleFlight('), 'a settle says it has set off with the motion itself').to.match(/embedSourceDeparting\.value = true;\s*say\.flying\(\);/);
    // One reaction, its order written: the entries, then the mirror. The mount writes the mirror with its first render.
    expect(SCENE.split('watch([firstActionEntryDue, bonusActionEntryDue, servesNow]').length - 1, 'the one reaction').to.eq(1);
    const at = SCENE.indexOf('watch([firstActionEntryDue, bonusActionEntryDue, servesNow]');
    const reaction = SCENE.slice(at, SCENE.indexOf('{immediate: true});', at));
    const order = ['void enterFirstActionStage();', 'void enterBonusActionStage();', 'consoleStartState.serves = servesNow.value;'].map((line) => reaction.indexOf(line));
    expect(Math.min(...order), 'it does all three').to.be.greaterThan(-1);
    expect([...order].sort((a, b) => a - b), 'the mirror is its last word').to.deep.eq(order);
    expect(SCENE.split('consoleStartState.serves = servesNow.value;').length - 1, 'nobody else publishes it but the mount').to.eq(2);
    for (const own of ['firstActionEntryDue', 'bonusActionEntryDue', 'servesNow']) {
      expect(SCENE, `no reaction of its own for ${own}`).to.not.match(new RegExp(`watch\\(\\(\\) => ${own}\\.value,|watch\\(${own},`));
    }
  });

  it('⑥ the seat hands over in ONE picture: its hold snaps, and the hero reveals the card only in a place that stands', () => {
    // EVERY rule of a source seat's card (the start's, its first-action pose, the hydro workspace's): its OWN
    // declarations — comments and nested blocks aside — carry no transition: the hold SNAPS under the proxy.
    const rules = ruleBodiesOf(STYLES, 'embedsource-card');
    expect(rules.length, 'the seat card\'s rules are found').to.be.greaterThan(1);
    for (const {selector, body} of rules) {
      expect(ownDeclarations(body), `${selector.trim()} — the seat card's hold SNAPS under its proxy, no fade of its own`).to.not.match(/transition\s*:/);
    }
    // The hero waits for its place to stand BEFORE the control measure and the reveal.
    const end = bodyOf(HERO, 'export async function endPlayedHero(');
    const still = end.indexOf('await heroPlaceStill()');
    expect(still, 'the hand-over waits for its place').to.be.greaterThan(-1);
    expect(still, '…before the control measure').to.be.lessThan(end.indexOf('peekTargetRect()'));
    expect(still, '…and before the reveal').to.be.lessThan(end.indexOf('playedHeroState.revealed = true'));
    const wait = bodyOf(HERO, 'async function heroPlaceStill(');
    expect(wait, 'the motions the place is still in').to.match(/liveMotionsOf\(place\)/);
    expect(wait, 'bound to their own ends').to.match(/motion\.finished/);
    expect(wait, 'and bounded by a ceiling that names itself').to.match(/raceCeiling\(\{\s*id: 'played-hero:place-still'/);
  });
});
