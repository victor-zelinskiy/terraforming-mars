#!/usr/bin/env node
/**
 * WHAT ONE PASS OF THE AUTOPILOT IS — decided here and nowhere else (`.github/workflows/autopilot.yml`, the job `plan`;
 * FREEZE ZERO, stage M ⑧). A run on a schedule has NO inputs: GitHub gives each of them empty, whatever its default
 * says. A job that read one by itself would play nothing, or be judged by another number of games than it played. So
 * the jobs read this script's outputs: `shards pages from games players name deal worlds parallel life`.
 *
 *   EVENT RUN FROM GAMES SHARDS NAME DEAL WHERE LIFE (env) → $GITHUB_OUTPUT
 *
 * A FRESH RANGE BY CONSTRUCTION (stage M ⑤): the stage's number is «K fresh ranges in a row», and a range picked by
 * hand is fresh only while everybody who dispatches remembers every number ever played (the default used to be game 1,
 * the very games the baselines were written from). `fresh` is this run's own thousand: 100000 + 1000 × the workflow's
 * run number (unique, never reused; a pass is at most 400 games). A NUMBER replays a game, as a finding's repro line
 * names one.
 *
 * THE WORLDS: the BOTTLE (`shards`); the BROWSER and the PLAYER, one job (`pages`, each entry its world and its games).
 * The PLAYER plays the browser's own first games: the same tables and the same stream of presses, but by a GAMEPAD, on
 * the TV profile, at the product's own pace (`tests/testing/padHands.ts`; ⑧'s second half). `where`: `both` is the
 * bottle and the browser, `all` is the three (a night's).
 *
 * AN EVENING BESIDE THE GAME (`life`, the bottle's own: `TM_BOTTLE_AUTOPILOT_LIFE`): `14/2` — every fourteenth press the lid is closed, the server
 * restarted, the page opened anew, the game gone on with from another device or the network lost, in every second game. Every second one, because a
 * page that is opened anew takes with it what it counted, and the ledgers of the coverage read the other half.
 */
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';

/**
 * THE NIGHT's OWN PASS. Measured on 46144276012 (48 games of both worlds, 8 + 8 jobs): 617 job-minutes of the browser,
 * 176 of the bottle, 1 h 51 min from start to end. Half of that, four jobs of the bottle and four of the pages (the
 * browser's and the player's together) at a time: a night takes at most eight runners, as every scheduled run does
 * (`docs/claude/ci-findings.md`). The player's games are few: at the product's own pace each is longer.
 */
export const NIGHT = {games: 24, shards: 8, parallel: 4, players: 6, life: '14/2'};
const WHERE = {both: ['bottle', 'browser'], bottle: ['bottle'], browser: ['browser'], player: ['player'], all: ['bottle', 'browser', 'player']};
const DEALS = ['rotate', 'missing', 'random'];

const count = (what, value, most) => {
  const n = Number(value);
  if (!/^\d+$/.test(String(value)) || n < 1 || n > most) {
    throw new Error(`${what} must be a whole number from 1 to ${most}, got '${value}'`);
  }
  return n;
};
const oneOf = (what, value, all) => {
  if (!all.includes(value)) {
    throw new Error(`${what} is one of ${all.join(' · ')}, got '${value}'`);
  }
  return value;
};

/** Every value the jobs read. Empty or absent = not said. */
export function planOf({event = 'workflow_dispatch', run, from = '', games = '', shards = '', name = '', deal = '', where = '', life = ''}) {
  const night = event === 'schedule';
  const first = from === '' || from === 'fresh' ? 100_000 + 1_000 * count('the run number', run, 1e6) : count('from', from, 1e9);
  const n = count('games', games === '' ? NIGHT.games : games, 400);
  const cut = Math.min(count('shards', shards === '' ? NIGHT.shards : shards, 400), n);
  const worlds = WHERE[oneOf('where', where === '' ? (night ? 'all' : 'both') : where, Object.keys(WHERE))];
  // Game numbers dealt round-robin: shard k plays FROM+k, FROM+k+SHARDS, … — as comma lists the spec takes.
  const lists = Array.from({length: cut}, (_, k) => Array.from({length: n}, (_, i) => first + i).filter((_, i) => i % cut === k).join(','));
  // The player lane alone plays what was asked; beside the others, the first games of the pass. A game is a job.
  const players = !worlds.includes('player') ? 0 : worlds.length === 1 ? n : Math.min(n, NIGHT.players);
  if (name !== '' && !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name)) {
    throw new Error(`the pass's name is letters, digits, dots, dashes and underscores, got '${name}'`);
  }
  if (life !== '' && !/^[1-9][0-9]{0,3}(?:\/[1-9][0-9]?)?$/.test(life)) {
    throw new Error(`life is <presses> or <presses>/<every so many games>, got '${life}'`);
  }
  return {
    shards: worlds.includes('bottle') ? lists : [],
    pages: [
      ...(worlds.includes('browser') ? lists.map((seeds) => ({world: 'browser', seeds})) : []),
      ...Array.from({length: players}, (_, i) => ({world: 'player', seeds: String(first + i)})),
    ],
    from: first, games: n, players, name: name === '' ? 'ap0' : name,
    deal: oneOf('deal', deal === '' ? 'rotate' : deal, DEALS),
    worlds: worlds.join(' '),
    parallel: night ? NIGHT.parallel : cut,
    life: night && life === '' ? NIGHT.life : life,
  };
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const env = process.env;
    const plan = planOf({event: env.EVENT, run: env.RUN, from: env.FROM, games: env.GAMES, shards: env.SHARDS, name: env.NAME, deal: env.DEAL, where: env.WHERE, life: env.LIFE});
    const lines = Object.entries(plan).map(([key, value]) => `${key}=${Array.isArray(value) ? JSON.stringify(value) : value}`);
    console.log(lines.join('\n'));
    if (env.GITHUB_OUTPUT !== undefined && env.GITHUB_OUTPUT !== '') {
      fs.appendFileSync(env.GITHUB_OUTPUT, `${lines.join('\n')}\n`);
    }
  } catch (err) {
    console.error(`[autopilot-plan] ${err.message}`);
    process.exit(1);
  }
}
