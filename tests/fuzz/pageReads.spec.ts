import {expect} from 'chai';
import {paths} from '../../src/common/app/paths';
import {SeededRandom} from '../../src/common/utils/Random';
import {reportServerError} from '../../src/server/diagnostics/serverDiagnostics';
import {IGame} from '../../src/server/IGame';
import {ApiGameLogs} from '../../src/server/routes/ApiGameLogs';
import {Handler} from '../../src/server/routes/Handler';
import * as responses from '../../src/server/server/responses';
import {fuzzConfig, FuzzResult, judgeReads, questionLine, runFuzzGame, silenceEvictionNotes, stateLine} from './engineFuzz';
import {READ_ROUTES, readTable} from './pageReads';

/*
 * THE READS OF A PAGE (`pageReads.ts`): every read the console sends, against copies of real games — and each judge of
 * them shown the defect it is for, planted into one route.
 */
describe('pageReads — what a page reads of a table changes nothing and breaks nowhere', () => {
  let unsilence = () => {};
  let games: Array<FuzzResult>;
  before(function() {
    // eslint-disable-next-line no-invalid-this
    this.timeout(90_000); // (It plays whole games.)
    unsilence = silenceEvictionNotes();
    // (Whole games of the product's tables with a Parliament, the Hydronetwork and MarsBot: what a page reads most of.)
    games = Array.from({length: 60}, (_, i) => fuzzConfig(981000 + i, {space: 2, viewEvery: 50}))
      .filter((table) => table.options.turmoilReduxExpansion === true && table.options.deltaProjectExpansion === true && table.options.automa !== undefined)
      .slice(0, 4)
      .map((config) => runFuzzGame(config, {reload: {every: 1}, snapshots: 3}));
  });
  after(async () => {
    await new Promise((resolve) => setImmediate(resolve));
    unsilence();
  });

  it('copies of each game are kept, drawn over it — and, where a corporation owes its first action, one of the opening', () => {
    expect(games).to.have.length(4);
    for (const {config, snapshots, end} of games) {
      expect(end, `seed ${config.seed}`).to.eq('ended');
      const opening = (snapshots ?? []).filter(({copy}) => copy.players.some((player) => player.pendingInitialActions.length > 0));
      expect(snapshots?.length, `seed ${config.seed}: three, and the opening`).to.eq(opening.length > 0 ? 4 : 3);
      expect(new Set(snapshots?.map(({step}) => step)).size, `seed ${config.seed}: of different answers`).to.eq(snapshots?.length);
    }
    expect(games.some(({snapshots}) => snapshots?.length === 4), 'a game whose opening was kept').to.eq(true);
  });

  it('every read of the console is answered by every copy — with a body somewhere — and nothing is wrong', async () => {
    const read: Record<string, number> = {};
    for (const game of games) {
      await judgeReads(game);
      expect(game.violations.map((violation) => `${violation.key} — ${violation.what}`), `seed ${game.config.seed}`).to.deep.eq([]);
      for (const [route, count] of Object.entries(game.reads)) {
        read[route] = (read[route] ?? 0) + count;
      }
    }
    for (const route of Object.keys(READ_ROUTES)) {
      expect(read[route], `${route} answered with a body`).to.be.greaterThan(0);
    }
  }).timeout(30_000);

  describe('controls — a planted defect of one route is named', () => {
    const route = paths.API_GAME_LOGS;
    const handler = ApiGameLogs.INSTANCE as unknown as {get: Handler['get']};
    async function withPlanted(get: Handler['get']) {
      const real = handler.get;
      handler.get = get;
      try {
        const copy = games[0].snapshots![0].copy;
        const {findings} = await readTable(copy, copy.players.find((player) => !player.isMarsBot)!, new SeededRandom(0.25),
          (table) => stateLine(table.serialize()), (table) => table.players.map(questionLine).join('\n'));
        return findings;
      } finally {
        handler.get = real;
      }
    }

    it('P-status — a builder that threw, caught by its route: the 404, and what was said', async () => {
      const findings = await withPlanted((_req, res) => {
        console.warn('unable to build the logs', new TypeError('a planted builder'));
        responses.notFound({} as Parameters<typeof responses.notFound>[0], res, 'player not found');
        return Promise.resolve();
      });
      const [finding] = findings.filter((one) => one.route === route);
      expect(finding?.invariant).to.eq('P-status');
      expect(finding?.what).to.include('404 — ').and.to.include('TypeError: a planted builder');
      expect(finding?.detail).to.include('a planted builder');
    });

    it('P-throw — the handler itself threw', async () => {
      const findings = await withPlanted(() => Promise.reject(new RangeError('a planted handler')));
      expect(findings.filter((one) => one.route === route).map(({invariant, what}) => ({invariant, what})))
        .to.deep.eq([{invariant: 'P-throw', what: 'RangeError: a planted handler'}]);
    });

    it('P-said — an answer the server reported an error beside', async () => {
      const findings = await withPlanted((_req, res) => {
        reportServerError('reading the logs', new Error('a planted report'));
        res.writeHead(200);
        res.end('[]');
        return Promise.resolve();
      });
      const [finding] = findings.filter((one) => one.route === route);
      expect(finding?.invariant).to.eq('P-said');
      expect(finding?.what).to.include('planted report');
    });

    it('P-write — a read that moved the table, and the reads after it are judged no more', async () => {
      const copy = games[0].snapshots![0].copy as IGame;
      const seat = copy.players.find((player) => !player.isMarsBot)!;
      const money = seat.megaCredits;
      const findings = await withPlanted((_req, res) => {
        seat.megaCredits += 1;
        res.writeHead(200);
        res.end('[]');
        return Promise.resolve();
      });
      seat.megaCredits = money;
      expect(findings.map(({invariant, route: where}) => ({invariant, where}))).to.deep.eq([{invariant: 'P-write', where: route}]);
    });
  });
});
