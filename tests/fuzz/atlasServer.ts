/*
 * THE ATLAS'S SERVER — the real routes over a table standing on a question (`questionAtlas.ts`; the gallery of the questions opens its pages).
 *
 * `npx tsx tests/fuzz/atlasServer.ts --games 200 --port 8090 --out test-results/atlas.json` plays the games, writes where every kind of
 * question stands, and serves the build: a request enters `processRequest` exactly as the product's does — the page, its previews, its
 * answers. `POST /atlas/stand?page=17` puts the table of page 17 behind it (one table at a time: one page is looked at at a time) and says
 * whose seat is asked. A NOTICE (`noticeAtlas.ts`, `--notices 60` games of them) is what an answer brings: `stand` puts the table one answer
 * before it, and `POST /atlas/next?page=17` lets that answer come — the page hears of it by its own poll. Nothing is persisted, and there is no socket: the page reads by the poll, as it does wherever a socket cannot be had.
 *
 * The build serves the client (`npm run build` first); the engine is this process's own, from the sources.
 */
import '../testing/setup';
import * as fs from 'fs';
import * as http from 'http';
import * as path from 'path';
import {IGameLoader} from '../../src/server/database/IGameLoader';
import {IGame} from '../../src/server/IGame';
import {isGameId} from '../../src/common/Types';
import {processRequest} from '../../src/server/server/requestProcessor';
import {setTestGameLoader} from '../testing/setup';
import {AtlasPage, questionAtlas, standOn, tableAfter} from './questionAtlas';
import {NOTICE, noticeAtlas} from './noticeAtlas';
import {isPress, pressAtlas, sheetMoved} from './pressAtlas';
import {CAMPAIGN, campaignAtlas, standOnCampaign} from './campaignAtlas';

/** The table of a page: on its question, one answer before its notice, or at the menu its sheet is opened from. */
function tableOf(page: AtlasPage, next: boolean): IGame {
  if (page.kind.startsWith(NOTICE)) {
    return tableAfter(page.seed, next ? page.step : page.step - 1);
  }
  if (!isPress(page.kind)) {
    return standOn(page);
  }
  const game = tableAfter(page.seed, page.step);
  const seat = game.players.find((player) => player.id === page.seat);
  const moved = seat === undefined ? 'no such seat' : sheetMoved(page, seat);
  if (moved !== undefined) {
    throw new Error(`the atlas's sheet is not where it was: ${page.card}, seed ${page.seed}, answer ${page.step} — «${page.kind}» became «${moved}»`);
  }
  return game;
}

/** The one table that stands. */
class OneTable implements IGameLoader {
  public table: IGame | undefined;
  private holds(id: string): boolean {
    const table = this.table;
    return table !== undefined && (table.id === id || table.spectatorId === id || table.players.some((player) => player.id === id));
  }
  public add(): Promise<void> {
    return Promise.resolve();
  }
  public getIds(): ReturnType<IGameLoader['getIds']> {
    return Promise.resolve(this.table === undefined ? [] : [{gameId: this.table.id, participantIds: this.table.players.map((player) => player.id)}]);
  }
  public peek(gameId: Parameters<IGameLoader['peek']>[0]): IGame | undefined {
    return isGameId(gameId) && this.holds(gameId) ? this.table : undefined;
  }
  public getGame(id: Parameters<IGameLoader['getGame']>[0]): Promise<IGame | undefined> {
    return Promise.resolve(this.holds(id) ? this.table : undefined);
  }
  public restoreGameAt(): ReturnType<IGameLoader['restoreGameAt']> {
    return Promise.reject(new Error('the atlas keeps no saves'));
  }
  public mark(): void {}
  public completeGame(): Promise<void> {
    return Promise.resolve();
  }
  public deleteGame(): Promise<void> {
    return Promise.resolve();
  }
  public saveGame(): Promise<void> {
    return Promise.resolve();
  }
  public maintenance(): Promise<void> {
    return Promise.resolve();
  }
  public notifyGameStateChanged(): void {}
}

function option(name: string, otherwise: string): string {
  const at = process.argv.indexOf(`--${name}`);
  return at === -1 ? otherwise : process.argv[at + 1] ?? otherwise;
}

export function serveAtlas(pages: ReadonlyArray<AtlasPage>, port: number): http.Server {
  const loader = new OneTable();
  setTestGameLoader(loader);
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://atlas.local');
    if (url.pathname !== '/atlas/stand' && url.pathname !== '/atlas/next') {
      processRequest(req, res);
      return;
    }
    const page = pages[Number(url.searchParams.get('page'))];
    const stand = async (): Promise<void> => {
      if (page === undefined) {
        throw new Error(`the atlas has ${pages.length} pages`);
      }
      // (A campaign brings a world of its own — its database, its games, its manager; every other page is the one table.)
      if (page.kind.startsWith(CAMPAIGN)) {
        await standOnCampaign(page);
        return;
      }
      setTestGameLoader(loader);
      loader.table = tableOf(page, url.pathname === '/atlas/next');
    };
    stand().then(() => {
      res.writeHead(200, {'content-type': 'application/json'});
      res.end(JSON.stringify({seat: page.seat, kind: page.kind}));
    }).catch((error) => {
      res.writeHead(500, {'content-type': 'text/plain'});
      res.end(String(error));
    });
  });
  return server.listen(port);
}

if (require.main === module) {
  const games = Number(option('games', '200'));
  const from = Number(option('from', '5000000'));
  const out = path.resolve(option('out', 'test-results/atlas.json'));
  const seeds = (count: number) => Array.from({length: count}, (_, i) => from + i);
  const port = Number(option('port', '8090'));
  const count = (name: string) => seeds(Number(option(name, '0')));
  void campaignAtlas(count('campaigns')).then((campaigns) => {
    const pages = [...questionAtlas(seeds(games)), ...noticeAtlas(count('notices')), ...pressAtlas(count('presses')), ...campaigns];
    fs.mkdirSync(path.dirname(out), {recursive: true});
    fs.writeFileSync(out, JSON.stringify(pages, undefined, 1));
    serveAtlas(pages, port).once('listening', () => console.log(`the atlas: ${pages.length} kinds over ${process.argv.slice(2).join(' ')}, on port ${port}`));
  });
}
