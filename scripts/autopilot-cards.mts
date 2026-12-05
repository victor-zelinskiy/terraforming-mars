/*
 * THE CARDS AXIS OF THE AUTOPILOT's COVERAGE (FREEZE ZERO, stage 6 — the owner, 2026-11-26: «покрывал АБСОЛЮТНО все
 * игровые ситуации»). The denominator is the cards in the premium scope (`common/cards/premiumScope.ts` — the same set
 * the coverage specs enumerate); the numerator, the cards the pilot's own hands played through the console in the games
 * of a report (`monkey-report.json` → `autopilot.cards`, the viewer's tableau at each game's end, each with who played
 * it — `tests/testing/cardProvenance.ts`; the door's and the fixture's are printed apart). What it prints is the worklist:
 * the cards no game has played yet, by module and type — what a seeded deal must bring to the pilot's hand.
 *
 *   npx tsx scripts/autopilot-cards.mts <monkey-report.json …> [--never <out.json>]
 *   npx tsx scripts/autopilot-cards.mts --write     — the committed scope the CI ledger reads (`autopilotCardScope.json`)
 */
import * as fs from 'fs';
import {CARD_SCOPE_FILE, premiumCardScope, ScopeRow} from '../src/server/cards/premiumCardScope';

const argv = process.argv.slice(2);
if (argv.includes('--write')) {
  // THE DENOMINATOR, COMMITTED: the CI ledger's step runs with no `npm ci` and cannot read the TS manifests.
  const scope = premiumCardScope();
  const note = 'THE CARDS OF THE PREMIUM SCOPE A DECK CAN DEAL — the denominator of the cards axis of the Autopilot (FREEZE ZERO, stage M ⑥). ' +
    'Written by «npx tsx scripts/autopilot-cards.mts --write»; tests/scripts/autopilotCardScope.spec.ts holds it equal to the manifests.';
  fs.writeFileSync(CARD_SCOPE_FILE, `${JSON.stringify({note, cards: scope}, null, 1)}\n`);
  console.log(`${scope.length} cards → ${CARD_SCOPE_FILE}`);
  process.exit(0);
}
const neverAt = argv.indexOf('--never');
const neverOut = neverAt >= 0 ? argv[neverAt + 1] : undefined;
const reports = argv.filter((a, i) => !a.startsWith('--') && (neverAt < 0 || i !== neverAt + 1));
if (reports.length === 0) {
  console.error('usage: npx tsx scripts/autopilot-cards.mts <monkey-report.json …> [--never <out.json>] | --write');
  process.exit(2);
}

// THE NUMERATOR IS WHAT THE PILOT's HANDS PLAYED (stage M ⑥ — `tests/testing/cardProvenance.ts`): a card only the door
// or the fixture brought into play, or an unknown hand (a read the pilot needed failed, its game threw), is not walked; it
// is counted in a column of its own, beside the worklist.
// (A report from before the provenance has no `walked`: every play was counted as the hands' then.)
const played = new Map<string, number>();
const notByHands = new Map<string, {door: number, fixture: number, unknown: number}>();
for (const file of reports) {
  const report = JSON.parse(fs.readFileSync(file, 'utf8')) as {autopilot?: {cards?: Array<{name: string, games: number, walked?: number, door?: number, fixture?: number, unknown?: number}>}};
  for (const row of report.autopilot?.cards ?? []) {
    const walked = row.walked ?? row.games;
    if (walked > 0) {
      played.set(row.name, (played.get(row.name) ?? 0) + walked);
    }
    const other = notByHands.get(row.name) ?? {door: 0, fixture: 0, unknown: 0};
    other.door += row.door ?? 0;
    other.fixture += row.fixture ?? 0;
    other.unknown += row.unknown ?? 0;
    notByHands.set(row.name, other);
  }
}

const scope: Array<ScopeRow> = premiumCardScope();

const never = scope.filter((row) => !played.has(row.name));
const seen = scope.length - never.length;
// THE LEDGER's REASONS (stage 6 — «walked or declared», the kernel ledger's rule for the cards axis): a card no whole game
// plays keeps the `why` the ledger already gave it (a requirement no game of the pilot reaches, a card the console plays
// through another road …); '' is the debt. Read from the file `--never` writes.
const reasons = new Map<string, string>();
if (neverOut !== undefined && fs.existsSync(neverOut)) {
  for (const row of JSON.parse(fs.readFileSync(neverOut, 'utf8')) as Array<{name: string, why?: string}>) {
    if (row.why !== undefined && row.why !== '') {
      reasons.set(row.name, row.why);
    }
  }
}
const declared = never.filter((row) => reasons.has(row.name)).length;
const otherHands = never.filter((row) => Object.values(notByHands.get(row.name) ?? {}).some((n) => n > 0));
console.log(`cards in scope ${scope.length} · played by the pilot's hands ${seen} (${(100 * seen / Math.max(1, scope.length)).toFixed(1)} %) · never ${never.length}` +
  ` — declared with a reason ${declared} · THE DEBT ${never.length - declared} · walked or declared ${(100 * (seen + declared) / Math.max(1, scope.length)).toFixed(1)} %`);
const by = new Map<string, Array<string>>();
for (const row of never) {
  const key = `${row.module} · ${row.family}`;
  by.set(key, [...(by.get(key) ?? []), row.name]);
}
for (const [key, names] of [...by.entries()].sort((a, b) => b[1].length - a[1].length)) {
  console.log(`  ${String(names.length).padStart(4)}  ${key}: ${names.slice(0, 12).join(', ')}${names.length > 12 ? ', …' : ''}`);
}
if (otherHands.length > 0) {
  // (Not walked, but in play: the door answered the question that played it, the fixture laid it, or the pilot could not see.)
  const tally = (name: string): string => Object.entries(notByHands.get(name) ?? {}).filter(([, n]) => n > 0).map(([hand, n]) => `${hand} ${n}`).join(' · ');
  console.log(`  of the never walked, in play only by the door, the fixture or an unknown hand: ${otherHands.length} — ` +
    otherHands.slice(0, 16).map((row) => `${row.name} (${tally(row.name)})`).join(', ') +
    `${otherHands.length > 16 ? ', …' : ''}`);
}
if (neverOut !== undefined) {
  fs.writeFileSync(neverOut, JSON.stringify(never.map((row) => ({...row, why: reasons.get(row.name) ?? ''})), null, 1));
  console.log(`→ ${neverOut}`);
}
