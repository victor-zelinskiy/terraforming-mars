/*
 * WHOLE CAMPAIGNS THROUGH THE REAL CONSOLE (FREEZE ZERO, stage 6 — 2026-12-28). The engine's fuzz plays campaigns every night, and no pad ever had: a pilot's
 * game was one table and ended at its finale. What stands between two missions — the bidding over the tenders, the cards carried on, the tenders executed, the
 * map, the launch — and every mission after the first, founded on a lineage of merged corporations, was walked by specs one place at a time.
 *
 * One seed is one campaign (`tests/fuzz/campaignDraw.ts` — the table and the options the engine's fuzz draws for it), created and served by the server's own
 * doors. Every mission is played by the pilot (`autopilotGame`), and then the same page goes on through the interlude by its command bar: the verb that carries
 * the campaign on more often than not, any other it offers the rest of the time. The other seats answer through the server, as they do in a game. Each mission is
 * filed with the interlude that follows it, as the pilot files a game: `node scripts/monkey-report.mjs <out dir>` sums it.
 *
 * OPT-IN: `TM_BOTTLE_CAMPAIGN=1 npm run test:client:one -- tests/client/bottle/campaignPilot.bottle.ts`
 *   TM_BOTTLE_CAMPAIGN_SEEDS (`<from>-<to>` or a list; default `1`) · TM_BOTTLE_CAMPAIGN_OUT (default `.e2e-remote/bottle-campaign`) ·
 *   TM_BOTTLE_CAMPAIGN_DEBUG (every press between two missions, with the bar it was pressed under) ·
 *   TM_BOTTLE_CAMPAIGN_DOORS=1 (the missions are answered by the server's own draw, every seat of them, and the pad walks only what stands between two:
 *   an interlude in minutes instead of an hour) · TM_BOTTLE_CAMPAIGN_FAULT=<n> (between two missions, once in n presses, the campaign's next request breaks)
 */
import type {CampaignModel} from '@/common/campaign/CampaignModel';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer, nodeProcess, nodeRequire} from './bottleNode';
import {WIRE_FAULTS} from './bottleNet';
import {monkeyRng, waitOutSilence} from './monkeyWalk';
import {autopilotGame, AutopilotResult, gameLastWord} from './autopilot';

const env = nodeProcess().env;
const ENABLED = env.TM_BOTTLE_CAMPAIGN === '1';
const OUT = env.TM_BOTTLE_CAMPAIGN_OUT ?? '.e2e-remote/bottle-campaign';
const DEBUG = env.TM_BOTTLE_CAMPAIGN_DEBUG === '1';
const DOORS = env.TM_BOTTLE_CAMPAIGN_DOORS === '1';
const FAULT = Number(env.TM_BOTTLE_CAMPAIGN_FAULT ?? 0);
/** Whatever the page asks of the campaign: its model, and every answer of the seat's. */
const ofTheCampaign = (_method: string, url: string): boolean => url.startsWith('/api/campaign');
/** A mission nobody pressed: what the pilot's report holds of one. */
const byTheDoors = (seatMoves: number): AutopilotResult => ({
  end: 'finished', presses: 0, generation: 0, phase: 'end', byUi: {}, byApi: {}, shapes: {}, sent: {}, passes: {ui: 0, api: 0}, seatMoves, tookMs: 0, soak: [], doors: [], findings: [],
  log: ['[ANSWERED BY THE SERVER]'],
} as unknown as AutopilotResult);
const range = /^(\d+)-(\d+)$/.exec(env.TM_BOTTLE_CAMPAIGN_SEEDS ?? '1');
const SEEDS = range === null ? (env.TM_BOTTLE_CAMPAIGN_SEEDS ?? '1').split(',').map(Number) :
  Array.from({length: Number(range[2]) - Number(range[1]) + 1}, (_, i) => Number(range[1]) + i);
/** The viewer: the creator of the campaign, its first seat (`campaignDraw.campaignGameConfig`). */
const VIEWER = 'Seat 1';
/** The verbs that carry a campaign on, by the words of the bar. */
const ONWARD = /^(Take the tender|Next mission|Open the bidding|Launch the mission|Enter the mission|Confirm|Continue|Carry|Choose projects|Keep|Execute|Done|Skip|Yes|Game results)/;
/** …and of them the one that ENDS a choice, wherever it is offered: the cards to carry on are picked by A and settled by RT. */
const SETTLES = /^(Keep the selection|Continue without|Yes\b)/;
/** The presses one interlude may take before its page is said to stand… */
const INTERLUDE_PRESSES = 320;
/** …and of every forty, the last fifteen of a player who has looked around enough: only what carries on, and out of everything else. */
const wantsOn = (press: number): boolean => press % 40 >= 25;
const IDLE_MS = 25_000;

type Filed = {cls: string, shape: string, tier: string, family: string, page: number, count: number, lines: number, atMs: number, title: string, dims: Record<string, string>};
const filed = (cls: string, tier: string, count: number, text: string, dims: Record<string, string> = {}): Filed => ({
  cls, shape: cls.split('/').slice(0, 2).join('/'), tier, family: cls.split('/')[0], page: 0, count, lines: count, atMs: 0,
  title: text.split('\n')[0].slice(0, 300), dims: {...dims},
});

describe('WHOLE CAMPAIGNS IN THE BOTTLE — every mission and what stands between them, by the pad', function() {
  // A campaign is a chain of whole games; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(6 * 3_600_000);
  if (!ENABLED) {
    it.skip('opt-in: TM_BOTTLE_CAMPAIGN=1 (a campaign is an hour of the laptop)', () => undefined);
    return;
  }
  const fs = nodeRequire()('fs') as typeof import('fs');
  const path = nodeRequire()('path') as typeof import('path');
  const outDir = path.resolve(nodeProcess().cwd(), OUT, 'cause-classes');
  fs.mkdirSync(outDir, {recursive: true});
  const server = bottleServer();
  let restoreRandom: (() => void) | undefined;
  afterEach(async () => {
    await disposeLiveBottle();
    restoreRandom?.();
    restoreRandom = undefined;
    server.reset();
  });

  const post = async (url: string, body?: object): Promise<{status: number, body: string}> => server.request('POST', url, body === undefined ? undefined : JSON.stringify(body));
  const campaignOf = async (id: string, name: string): Promise<CampaignModel> => {
    const read = await server.request('GET', `/api/campaign?id=${id}&name=${encodeURIComponent(name)}`);
    if (read.status !== 200) {
      throw new Error(`the campaign cannot be read: ${read.status} ${read.body.slice(0, 200)}`);
    }
    return JSON.parse(read.body) as CampaignModel;
  };

  for (const n of SEEDS) {
    it(`campaign ${n}`, async () => {
      restoreRandom = server.seedProcessRandom(monkeyRng(`campaign:${n}:world`)());
      const created = await post('/api/campaign/create', {key: `pilot-campaign-${n}`, name: VIEWER, ...server.campaignBody(n)});
      if (created.status !== 200) {
        // (A long route asks for more corporations than a table of few expansions has: the creator is told so, and there is nothing to play.)
        console.log(`      · campaign ${n}: refused — ${created.body.slice(0, 200)}`);
        return;
      }
      const id = (JSON.parse(created.body) as CampaignModel).id;
      const rng = monkeyRng(`campaign:${n}:between`);
      const wire = monkeyRng(`campaign:${n}:wire`);
      const missions = (await campaignOf(id, VIEWER)).missionCount;
      let bottle: ConsoleBottle | undefined;

      /** Every human seat but the viewer's decides what is its to decide, through the server: a bid on its turn, the cards it carries on. */
      const othersDecide = async (slot: number): Promise<void> => {
        const model = await campaignOf(id, VIEWER);
        const humans = model.seats.map((seat) => seat.name).filter((name) => /^Seat \d+$/.test(name) && name !== VIEWER);
        for (const name of humans) {
          const theirs = await campaignOf(id, name);
          const playerId = theirs.missions[slot].yourPlayerId;
          if (theirs.bidding !== undefined && !theirs.bidding.done && theirs.bidding.yourTurn) {
            const open = theirs.bidding.offer.filter((lot) => lot.takenBy === undefined && lot.withdrawn !== true);
            await post(`/api/campaign/bid?id=${id}`, {playerId, instance: open[Math.floor(rng() * open.length)]?.instance});
          }
          if (theirs.carryover?.bySeat.find((seat) => seat.seat === theirs.you?.seat)?.status !== 'confirmed') {
            const cards = (theirs.carryover?.yourEligible ?? []).slice(0, Math.floor(rng() * ((theirs.carryover?.yourLimit ?? 0) + 1)));
            await post(`/api/campaign/carryover?id=${id}`, {playerId, cards});
          }
        }
      };

      for (let slot = 0; slot < missions; slot++) {
        const seed = `campaign:${n}:${slot}`;
        const records: Array<Filed> = [];
        const walk: Array<string> = [];
        let played: AutopilotResult | undefined;
        let status = 'passed';
        let between = '';
        let tableWord = '';
        try {
          let model = await campaignOf(id, VIEWER);
          if (model.missions[slot].gameId === undefined) {
            const launched = await post(`/api/campaign/launch?id=${id}&name=${encodeURIComponent(VIEWER)}`);
            if (launched.status !== 200) {
              throw new Error(`mission ${slot + 1} is not launched: ${launched.body.slice(0, 300)} · ${model.launchBlockers.join(' · ')}`);
            }
            walk.push('[LAUNCHED BY THE DOOR]');
            model = await campaignOf(id, VIEWER);
          }
          const {gameId, yourPlayerId, board, final} = model.missions[slot];
          const table = server.tableOfGame(String(gameId));
          if (gameId === undefined || yourPlayerId === undefined || table === undefined) {
            throw new Error(`mission ${slot + 1} has no table`);
          }
          tableWord = `mission ${slot + 1} of ${missions} · ${model.rewardMode ?? 'titles'} · ${table.seats.length}h${model.progression.botCorporation === undefined ? '' : '+bot'} ${board}`;
          await disposeLiveBottle();
          let answers = 0;
          if (DOORS) {
            const draw = monkeyRng(`${seed}:doors`);
            for (let asked = table.seats.find((one) => server.seatTruth(one.id).waitingFor !== undefined); asked !== undefined && answers < 8_000;
              asked = table.seats.find((one) => server.seatTruth(one.id).waitingFor !== undefined)) {
              // (Half of the menus terraform when they can: answered at random alone, a mission of two seats may never fill its scales.)
              if (draw() >= 0.5 || await server.seatTerraforms(asked.id, draw()) === undefined) {
                await server.seatAnswersRandomly(asked.id, draw(), 0.35);
              }
              answers++;
            }
            if (server.seatTruth(yourPlayerId).phase !== 'end') {
              throw new Error(`mission ${slot + 1} did not end by the server's draw: ${answers} answers, phase ${server.seatTruth(yourPlayerId).phase}`);
            }
          }
          bottle = await bootBottle(table, {seat: table.seats.findIndex((seat) => seat.id === yourPlayerId), query: 'coverage=1'});
          await bottle.advance(3_000);
          const named = new Set<string>();
          /** THE READING AID, as it happens: what the page has named since the last press, and what stood — a finding of the fourth mission is an hour away from its replay. */
          const sayWhatIsNew = (page: ConsoleBottle, press: string): void => {
            const words = [...page.liveness().defects.map((row) => `${row.cls} — ${row.text}`), ...page.lines().filter((line) => /\[invariant\]/.test(line)),
              ...page.truth().lies.map((lie) => `truth/${lie.instrument} — ${lie.shown} / ${lie.applied} — ${lie.where}${lie.pressed === undefined ? '' : ` · pressed ${lie.pressed}`}${lie.by === undefined ? '' : ` · by ${lie.by}`}`)];
            for (const word of words.filter((one) => !named.has(one))) {
              named.add(word);
              const asked = server.seatStory(yourPlayerId);
              const view = page.view();
              console.log([`      ── NAMED in campaign ${n}.${slot + 1} at ${press} — ${word.replace(/\s+/g, ' ').slice(0, 1_200)}`,
                `         stands ${page.frames().join('>') || 'the board'} · «${page.bar().replace(/\s+/g, ' ').slice(0, 140)}» · holds ${page.ready().holds.join(' ') || 'none'} · g${view?.game.generation} · ` +
                `${view?.thisPlayer.megacredits} M€ · tableau ${view?.thisPlayer.tableau.map((card) => card.name).join(', ').slice(0, 500)}`,
                `         the question «${asked.title}» · the log: ${asked.log.join(' ¦ ').slice(0, 900)}`,
                ...page.lines().slice(-6).map((line) => `         ${line.replace(/\s+/g, ' ').slice(0, 400)}`)].join('\n'));
            }
          };
          const mission = bottle;
          played = DOORS ? byTheDoors(answers) : await autopilotGame(mission, table.seats, seed, {rivalThinks: true, finalePresses: final ? 60 : 8, afterPress: () => {
            sayWhatIsNew(mission, 'the mission');
            return Promise.resolve();
          }});
          if (played.end === 'stuck') {
            records.push(filed(`autopilot/stuck/${played.phase}`, 'defect', 1, `${played.stuckWhy ?? 'nobody was asked and nothing moved for minutes'} — ${tableWord}, generation ${played.generation}, phase ${played.phase}`));
          }

          /** What the page that goes has named stays with the mission. */
          const take = (page: ConsoleBottle): void => {
            const live = page.liveness();
            records.push(...live.defects.map((row) => filed(row.cls, 'defect', row.count, row.text, row.dims)),
              ...live.blind.map((row) => filed(row.cls, 'info', row.count, `(the bottle is blind here) ${row.text}`, row.dims)),
              ...page.truth().lies.map((lie) => filed(`truth/${lie.instrument}`, 'defect', 1, `${lie.shown} / ${lie.applied} — ${lie.where}`)));
          };

          // ── THE INTERLUDE ──────────────────────────────────────────────────────────────────────────
          let last: BottleKey | undefined;
          if (played.phase === 'end' && !final) {
            const mine = (): Promise<CampaignModel> => campaignOf(id, VIEWER);
            for (let i = 0; i < INTERLUDE_PRESSES; i++) {
              await othersDecide(slot);
              model = await mine();
              if (model.missions[slot + 1].gameId !== undefined) {
                between = `launched by the pad after ${i} press(es)`;
                break;
              }
              if (bottle.navigationsAsked() > 0) {
                // (Out by the player's own hand — the main menu, another page: they come back to the table they left.)
                take(bottle);
                walk.push('[OPENED ANEW]');
                named.clear();
                bottle = await bottle.reload();
                await bottle.advance(3_000);
              }
              const offered = bottle.offered();
              const onward = offered.filter((one) => ONWARD.test(one.label));
              const steps: ReadonlyArray<BottleKey> = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'];
              // (The endgame's actions are a row: the campaign's own one is looked for in it, never confirmed blind.)
              const action = (globalThis as unknown as {window: {document: Document}}).window.document.querySelector('.con-eg__action--focused')?.textContent ?? '';
              const key: BottleKey = wantsOn(i) ?
                action !== '' && !/Next mission|Campaign/.test(action) ? (['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'] as const)[Math.floor(rng() * 4)] :
                  (onward.find((one) => SETTLES.test(one.label)) ?? onward.find((one) => one.key !== 'Escape'))?.key ?? onward[0]?.key ?? 'Escape' :
                onward.length > 0 && rng() < 0.55 ? onward[Math.floor(rng() * onward.length)].key :
                  offered.length > 0 && rng() < 0.55 ? offered[Math.floor(rng() * offered.length)].key : steps[Math.floor(rng() * steps.length)];
              const said = bottle.bar().replace(/\s+/g, ' ').slice(0, 160);
              if (FAULT > 0 && wire() < 1 / FAULT) {
                const fault = WIRE_FAULTS[Math.floor(wire() * WIRE_FAULTS.length)];
                bottle.wire.faultNext(ofTheCampaign, fault);
                walk.push(`[FAULT ${fault}]`);
              }
              const broken = bottle.wire.faulted.length;
              const echo = await bottle.press(key);
              await bottle.advance(rng() < 0.7 ? 250 + rng() * 600 : 1_500 + rng() * 2_500);
              await waitOutSilence(bottle, broken);
              walk.push(`${key}:${echo}`);
              sayWhatIsNew(bottle, `press ${i} of the interlude (${key} under «${said}»)`);
              if (DEBUG) {
                console.log(`      ~ ${i} ${key}:${echo} under «${said}»`);
              }
              last = key;
            }
            if (between === '') {
              const seat = model.carryover?.bySeat.find((one) => one.seat === model.you?.seat);
              between = `not launched by the pad: my turn to bid ${model.bidding?.yourTurn === true}, my cards ${seat?.status ?? '-'}, launch ${model.canLaunch ? 'open' : model.launchBlockers.join(' · ')}`;
              if (!model.canLaunch) {
                // (A launch that is open and was not pressed is the pilot's own luck; a choice of the viewer's that three hundred presses never made is the screen's.)
                // …and the campaign goes on all the same, by the door: what the missions after it would have shown is not lost to it.
                const seated = model.missions[slot].yourPlayerId;
                await post(`/api/campaign/carryover?id=${id}`, {playerId: seated, cards: []});
                records.push(filed('campaign/interlude-stands', 'defect', 1, `${between} — last ${last} under «${bottle.bar().replace(/\s+/g, ' ').slice(0, 160)}» · ${bottle.frames().join(' > ') || 'no frame'} · ${tableWord}`));
              }
            }
          }
          await gameLastWord(bottle, played, IDLE_MS);
          if (bottle.rebuildsAsked() > 0) {
            records.push(filed('autopilot/rebuilt', 'defect', bottle.rebuildsAsked(), `the page was rebuilt — ${tableWord}`));
          }
          take(bottle);
          records.push(...played.findings.map((finding) => filed(finding.cls, 'defect', 1, finding.text)));
        } catch (error) {
          status = 'harness';
          records.push(filed('bottle/harness-error', 'info', 1, error instanceof Error ? `${error.message}\n${error.stack ?? ''}` : String(error)));
        }
        const coverage = bottle?.coverage();
        const stories = bottle?.stories();
        const owner = bottle?.servingOwner();
        fs.writeFileSync(path.join(outDir, `bottle-campaign--campaign-${n}-mission-${slot + 1}-r0.json`), JSON.stringify({
          file: 'campaignPilot.bottle.ts', title: `campaign ${n} · mission ${slot + 1}`, retry: 0, status, records,
          ...(coverage !== undefined ? {coverage} : {}), ...(owner !== undefined ? {owner} : {}), ...(stories !== undefined ? {stories} : {}),
          monkey: {
            seed, fixture: `campaign-${n}-${slot + 1}`, mode: 'campaign', layout: 'none', landing: 'boot', duo: false, reload: false, hidden: false, faults: bottle?.wire.faulted.map((one) => one.fault) ?? [],
            presses: (played?.presses ?? 0) + walk.length, perturb: {netMs: 0, cpu: 0, motion: ''}, bottle: true, why: records.filter((row) => row.tier === 'defect').map((row) => row.cls),
          },
          between, walk: `${played?.log.join(' ') ?? ''} ‖ ${walk.join(' ')}`,
        }, null, 1));
        const defects = records.filter((record) => record.tier === 'defect');
        const sum = (row: Record<string, number>): string => Object.entries(row).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · ') || '—';
        console.log(status !== 'passed' ? `      · campaign ${n}.${slot + 1}: HARNESS — ${records[records.length - 1].title}` :
          `      · campaign ${n}.${slot + 1} [${tableWord}]: ${played?.end} in generation ${played?.generation} (${played?.phase}) · ${played?.presses} presses · by the screen: ${sum(played?.byUi ?? {})} · ` +
          `by the door: ${sum(played?.byApi ?? {})} · between: ${between || '—'}${defects.length > 0 ? ` · DEFECTS: ${defects.map((d) => `${d.cls} — ${d.title.slice(0, 220)}`).join(' | ')}` : ''}`);
        if (status !== 'passed' || played?.phase !== 'end') {
          break;
        }
      }
    });
  }
});
