/*
 * THE CENSUS OF THE FAULTS — EVERY KIND OF QUESTION × EVERY WAY THE WIRE BREAKS (FREEZE ZERO, stages 4 and 9).
 *
 * A lost answer had been tried on the scenes somebody thought of, and the first hand that tried it on the draft's pick found five defects.
 * Here nobody thinks of the scene: the atlas of the questions (`tests/fuzz/questionAtlas.ts` — random legal games of the engine, one table
 * standing on every KIND of question it asks) gives the tables, and the pilot's own hands (`autopilot.ts`) answer each in the bottle. The
 * answer's request breaks on the wire, once.
 *
 * THE PROPERTY, for every pair:
 *   · the move was NOT made (`network` · `refused` · `stale` · `error500` · `silent`): the question comes back WHOLE and is answered on the
 *     screen by the same hands;
 *   · the move WAS made and the page never heard (`lost` · `malformed`): the page catches up with the server by itself;
 *   · nothing broke and the server is SLOW (`late`, twenty seconds — by name): the page waits, says so, and goes on where it stood;
 *   · nothing broke and the PLAYER went aside (`ASIDES`: folded it and came back, looked at the object, its source, the journal; pressed the answer
 *     twice; answered it on another device): the question stands as it stood, and is answered on the screen;
 *   · on the way no judge of the page speaks: no defect in its journal, no figure that lies, no card left hidden, no crumb gone.
 *
 * OPT-IN: `TM_BOTTLE_FAULTS=1 node scripts/client-tests.mts tests/client/bottle/faultCensus.bottle.ts`
 *   TM_BOTTLE_FAULTS_RUN (the range of the atlas: seeds 5 000 000 + 1000 × RUN …, default 0) · TM_BOTTLE_FAULTS_GAMES (how many games of it,
 *   default 6) · TM_BOTTLE_FAULTS_SHARD (`<i>/<n>`, i from 1) · TM_BOTTLE_FAULTS_KINDS (ways by name, comma-separated; default: four a question, one of
 *   each half in turn, a slow server and one way aside) · TM_BOTTLE_FAULTS_ONLY (question numbers) · TM_BOTTLE_FAULTS_LINES=1 (print the page's lines of each walk) · TM_BOTTLE_FAULTS_OUT (default `.e2e-remote/bottle-faults`).
 */
import {bottleServer, nodeProcess, nodeRequire} from './bottleNode';
import {WireFault, WIRE_FAULTS} from './bottleNet';
import {ASIDES, FaultWalk, faultWalk, Way} from './faultWalk';

const env = nodeProcess().env;
const RUN = Number(env.TM_BOTTLE_FAULTS_RUN ?? 0);
const GAMES = Number(env.TM_BOTTLE_FAULTS_GAMES ?? 6);
const OUT = env.TM_BOTTLE_FAULTS_OUT ?? '.e2e-remote/bottle-faults';
const [SHARD, SHARDS] = (env.TM_BOTTLE_FAULTS_SHARD ?? '1/1').split('/').map(Number);
if (!(SHARD >= 1 && SHARD <= SHARDS)) {
  // (Counted from one: `0/5` walked nothing, and its empty file read as a clean part.)
  throw new Error(`TM_BOTTLE_FAULTS_SHARD is <i>/<n> with i from 1 to n, not ${env.TM_BOTTLE_FAULTS_SHARD}`);
}
const ONLY = (env.TM_BOTTLE_FAULTS_ONLY ?? '') === '' ? undefined : env.TM_BOTTLE_FAULTS_ONLY?.split(',').map(Number);
const KINDS = (env.TM_BOTTLE_FAULTS_KINDS ?? '') === '' ? undefined : env.TM_BOTTLE_FAULTS_KINDS?.split(',').filter((name): name is Way => ([...WIRE_FAULTS, 'late', ...ASIDES] as ReadonlyArray<string>).includes(name));
const MADE: ReadonlyArray<WireFault> = ['lost', 'malformed'];
const UNMADE = WIRE_FAULTS.filter((fault) => !MADE.includes(fault));

describe('THE CENSUS OF THE FAULTS — every kind of question, every way the wire breaks', function() {
  // A question boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(14_400_000);
  if (env.TM_BOTTLE_FAULTS !== '1') {
    it.skip('opt-in: TM_BOTTLE_FAULTS=1');
    return;
  }

  const fs = nodeRequire()('fs') as typeof import('fs');
  const path = nodeRequire()('path') as typeof import('path');
  const outDir = path.resolve(nodeProcess().cwd(), OUT);

  it(`run ${RUN}, ${GAMES} games, shard ${SHARD}/${SHARDS}`, async () => {
    const pages = bottleServer().questionPages(Array.from({length: GAMES}, (_, i) => 5_000_000 + 1_000 * RUN + i));
    const pairs = pages.flatMap((page, n) => (KINDS ?? [UNMADE[(n + RUN) % UNMADE.length], MADE[(n + RUN) % MADE.length], 'late' as const, ASIDES[(n + RUN) % ASIDES.length]]).map((fault) => ({n, page, fault})))
      .filter(({n}, at) => ONLY === undefined ? n % SHARDS === SHARD - 1 : ONLY.includes(n) && at % SHARDS === SHARD - 1);
    console.log(`      ${pages.length} kinds of question · ${pairs.length} walks`);
    fs.mkdirSync(outDir, {recursive: true});
    const rows: Array<FaultWalk> = [];
    // (A part with no question to walk says so too: a missing file is a part that died — and so is one that walked fewer than it set out to:
    // six processes ran out of memory at their hundred and sixty-fifth walk, and their files read as a whole pass.)
    fs.writeFileSync(path.join(outDir, `plan-${RUN}-${SHARD}.json`), JSON.stringify({walks: pairs.length}));
    fs.writeFileSync(path.join(outDir, `faults-${RUN}-${SHARD}.json`), '[]');
    for (const {n, page, fault} of pairs) {
      const row = await faultWalk(n, page, fault);
      rows.push(row);
      fs.writeFileSync(path.join(outDir, `faults-${RUN}-${SHARD}.json`), JSON.stringify(rows, null, 1));
      console.log(`      #${n} ${fault} · ${row.taken ? row.end : 'NOT REACHED'}${row.hands === true ? ' (the door, with no fault too)' : ''} · ${row.presses} presses · ${page.kind.slice(0, 70)}${row.findings.map((f) => `\n          ✘ ${f.slice(0, 230)}`).join('')}`);
    }
    console.log(`      walked ${rows.length} · the fault taken in ${rows.filter((r) => r.taken).length} · clean ${rows.filter((r) => r.taken && r.findings.length === 0).length}`);
  });
});
