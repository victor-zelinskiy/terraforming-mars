import {expect} from 'chai';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

/**
 * THE COVERAGE MAP OF THE SCREEN CENSUS (scripts/ci/censusCoverage.mjs) — which component of the console a screen at
 * rest ever drew, on which frame. Every look of the census names the BEM blocks it saw drawn (`ScreenSeen.blocks`); a
 * component is known by the block of its template's root. Played here on a census written by hand.
 */
describe('the census\'s coverage map', () => {
  type Row = {file: string, block?: string, rest: Array<string>, moving: Array<string>, specs: number};
  type Map = {files: number, screens: number, blind: number, frames: Array<string>, components: Array<Row>};
  const run = (screens: Array<Record<string, unknown>>, only: string, extra: Array<string> = []): {map: Map, out: string} => {
    const dir = mkdtempSync(join(tmpdir(), 'census-coverage-'));
    writeFileSync(join(dir, 'a-census.json'), JSON.stringify({file: 'console-info-dossier.spec.ts', screens}));
    writeFileSync(join(dir, 'not-a-census.json'), '{ broken');
    const json = join(dir, 'map.json');
    const out = execFileSync(process.execPath, ['scripts/ci/censusCoverage.mjs', dir, '--only', only, '--unseen', '--json', json, ...extra], {encoding: 'utf8'});
    return {map: JSON.parse(readFileSync(json, 'utf8')) as Map, out};
  };
  const row = (map: Map, file: string): Row => {
    const r = map.components.find((c) => c.file === file);
    expect(r, file).not.to.equal(undefined);
    return r!;
  };

  it('a component is known by its template\'s root block, and seen on the frames a screen AT REST drew it', () => {
    const {map} = run([
      {key: '1280×800 | ws |  | ИНФОРМАЦИЯ', moving: false, blocks: ['con-dacts', 'con-root']},
      {key: '3840×2160 | ws |  | ИНФОРМАЦИЯ', moving: true, blocks: ['con-dacts']},
      {key: '1920×1080 | ws |  | ИНФОРМАЦИЯ', moving: false},
    ], 'console/info/');
    expect(map.frames, 'the 4K mode first').to.deep.equal(['tv', 'deck', '720', '1080']);
    expect([map.files, map.screens, map.blind], 'a broken file is no census; a screen with no blocks is said').to.deep.equal([1, 3, 1]);
    const actions = row(map, 'console/info/ConsoleDossierActions.vue');
    expect(actions.block).to.equal('con-dacts');
    expect(actions.rest, 'at rest on the Deck').to.deep.equal(['deck']);
    expect(actions.moving, 'only moving on the couch: never counted as reached').to.deep.equal(['tv']);
    expect(actions.specs).to.equal(1);
    expect(map.components.every((c) => c.file.startsWith('console/info/')), 'the inventory under the prefix only').to.equal(true);
  });

  it('a DECLARED motion layer is reached where a screen drew it moving; a declared veil is exempt — and a surface is not', () => {
    type Exempt = Row & {reached: Array<string>, exempt?: string};
    const {map} = run([
      {key: '3840×2160 | ws |  | ', moving: true, blocks: ['con-transfer', 'con-dacts']},
    ], 'console/');
    const rowOf = (file: string): Exempt => row(map, file) as Exempt;
    const transfer = rowOf('console/resourceTransfer/ConsoleResourceTransferLayer.vue');
    expect([transfer.exempt, transfer.reached], 'the transfer\'s tokens: a flight layer, drawn moving on the couch').to.deep.equal(['motion', ['tv']]);
    const veil = rowOf('console/ConsoleLoadingScreen.vue');
    expect([veil.exempt, veil.reached.length], 'the boot veil: the census sleeps under it').to.deep.equal(['veil', 4]);
    const binder = rowOf('console/ConsoleBoardInput.vue');
    expect([binder.exempt, binder.reached.length], 'the board\'s cell binder: its root draws nothing of its own').to.deep.equal(['headless', 4]);
    const plate = rowOf('console/info/ConsoleDossierActions.vue');
    expect([plate.exempt, plate.reached], 'a plate drawn only moving is NOT reached — it should rest').to.deep.equal([undefined, []]);
  });

  it('a component no screen drew stands in the list of the unseen, by its directory', () => {
    const {map, out} = run([{key: '1280×800 | ws |  | ИНФОРМАЦИЯ', moving: false, blocks: ['con-dacts']}], 'console/info/');
    const unseen = map.components.filter((c) => c.block !== undefined && c.rest.length === 0);
    expect(unseen.length, 'the info directory holds more than the actions plate').to.be.greaterThan(0);
    expect(out).to.contain('console/info/');
    expect(out).to.contain('NEVER reached');
    expect(out, 'the plate drawn on the Deck is not on the other three').to.match(/ConsoleDossierActions\.vue\s+\.con-dacts\s+not on tv · 720 · 1080/);
  });

  it('THE 4K MODE is the tv PROFILE on any viewport — the field\'s 1920×1080 page too; `--frame tv` judges on it alone', () => {
    const {map, out} = run([
      {key: '1920×1080 | ws |  | ИНФОРМАЦИЯ', moving: false, profile: 'tv', blocks: ['con-dacts']},
      {key: '1920×1080 | ws |  | ИНФОРМАЦИЯ', moving: false, profile: 'standard', blocks: ['con-deffs']},
    ], 'console/info/', ['--frame', 'tv']);
    expect(row(map, 'console/info/ConsoleDossierActions.vue').rest, 'the field\'s page under the tv profile').to.deep.equal(['tv']);
    expect(row(map, 'console/info/ConsoleDossierEffects.vue').rest, 'a desktop 1080p is not the 4K mode').to.deep.equal(['1080']);
    expect(out).to.match(/THE FRAME tv: \d+ of \d+ reached/);
    expect(out, 'the unseen list judged on the tv frame: the plate it drew is not in it').not.to.match(/ConsoleDossierActions\.vue/);
    expect(out).to.match(/ConsoleDossierEffects\.vue\s+\.con-deffs\s/);
  });

  it('THE STATES: what a component\'s own file can draw, against what a 4K screen AT REST drew — a family is stood on by any of its values', () => {
    const dir = mkdtempSync(join(tmpdir(), 'census-states-'));
    writeFileSync(join(dir, 'a-census.json'), JSON.stringify({file: 'console-info-dossier.spec.ts', screens: [
      {key: '1920×1080 | ws |  | ИНФОРМАЦИЯ', moving: false, profile: 'tv', blocks: ['con-dacts', 'con-dact'], states: ['con-dacts__grid', 'con-dact__name', 'con-dact--blocked']},
      {key: '1280×800 | ws |  | ИНФОРМАЦИЯ', moving: false, profile: 'handheld', blocks: ['con-dacts'], states: ['con-dacts__void']},
      {key: '3840×2160 | ws |  | ИНФОРМАЦИЯ', moving: true, profile: 'tv', blocks: ['con-dact'], states: ['con-dact--ghost']},
    ]}));
    const json = join(dir, 'states.json');
    const out = execFileSync(process.execPath, ['scripts/ci/censusCoverage.mjs', dir, '--states', '--unseen', '--only', 'console/info/', '--json', json], {encoding: 'utf8'});
    type States = {file: string, states: number, rest: number, moving: Array<string>, never: Array<string>};
    const plate = (JSON.parse(readFileSync(json, 'utf8')) as {components: Array<States>}).components.find((c) => c.file === 'console/info/ConsoleDossierActions.vue')!;
    expect(plate.never, 'the Deck\'s empty list is no 4K screen').to.include.members(['con-dacts__void', 'con-dacts__voidline']);
    expect(plate.never, 'the family its script completes, stood on by «--blocked»').to.not.include('con-dact--');
    expect(plate.moving, 'drawn only while it moved: no screen at rest').to.deep.equal(['con-dact--ghost']);
    expect(plate.states, 'stood on + only moving + never').to.equal(plate.rest + plate.moving.length + plate.never.length);
    expect(out).to.match(/THE STATES on tv: \d+ of \d+ stood on at rest/);
    expect(out).to.contain('.con-dacts__void');
  });

  it('A STATE NO SCREEN SHOWED is told apart by the bottle\'s games: one of them draws it, or no road leads there', () => {
    const played = mkdtempSync(join(tmpdir(), 'bottle-states-'));
    writeFileSync(join(played, 'states-1.json'), JSON.stringify({states: {'con-dacts__row': 'g-of-the-road'}}));
    const {out} = run([{key: '1920×1080 | ws |  | ИНФОРМАЦИЯ', profile: 'tv', moving: false, blocks: ['con-dacts'], states: ['con-dacts__head']}],
      'console/info/ConsoleDossierActions', ['--states', '--played', played]);
    const never = out.split('\n').filter((line) => line.startsWith('  .'));
    expect(never.length, out).to.be.greaterThan(1);
    expect(never.every((line) => / ← \S+$/.test(line)), 'each says its road').to.equal(true);
    expect(out).to.match(/THE GAMES OF THE BOTTLE drew \d+ of the \d+ never seen; \d+ nowhere/);
  });

  it('WHAT NO STILL PICTURE CAN HOLD is declared by its ending, never by its component — and an ending some screen rests on stays on the worklist', async () => {
    const {declaredState} = await import('../../scripts/ci/censusCoverage.mjs' as string) as {declaredState(state: string): string | undefined};
    expect(['con-stdp__card--pressing', 'con-hydro__landflash', 'con-parl--warm', 'con-status__pstatus-sizer-text'].map((state) => declaredState(state)))
      .to.deep.equal(['beat', 'beat', 'aside', 'mirror']);
    expect(['con-x--landed', 'con-x__place--void', 'con-task__buysum-detail', 'con-hydro__landing', 'con-x--pressing-hint'].map((state) => declaredState(state)))
      .to.deep.equal([undefined, undefined, undefined, undefined, undefined]);
  });

  it('…AND WHAT NO TABLE CAN SHOW is declared with its reason — the initial draft, for as long as the creator offers none', async () => {
    const {declaredState} = await import('../../scripts/ci/censusCoverage.mjs' as string) as {declaredState(state: string): string | undefined};
    expect(['con-task__drafted', 'con-task__drafted-hint'].map((state) => declaredState(state))).to.deep.equal(['unreachable', 'unreachable']);
    expect(['con-rxpg__slot-face', 'con-tdpg--embedded'].map((state) => declaredState(state)), 'the administrator\'s stands').to.deep.equal(['bench', 'bench']);
    expect(readFileSync('src/client/components/console/menu/ConsoleMainMenu.vue', 'utf8')).to.match(/if \(isAdmin\.value\) \{\s*items\.push\(\{id: 'playground'/);
    const {planPlayedTargetLayout} = await import('../../src/client/console/played/consolePlayedTargetModel');
    const crowd = [1, 2].map((id) => ({id: `seat${id}`, candidates: Array.from({length: 9}, () => ({}))})) as unknown as Parameters<typeof planPlayedTargetLayout>[0]['owners'];
    expect(declaredState('con-ptsel__tab--active')).to.equal('deck');
    expect([false, true].map((handheld) => planPlayedTargetLayout({owners: crowd, availW: 1500, ui: 1, handheld}).mode), 'the couch · the Deck').to.deep.equal(['board', 'tabs']);
    // A lone received card as the fullscreen viewer: declared for as long as its switch is off.
    // (Its two bridges too — the L3 swap with the source and the verb over a card already received: `singleSwapBridge` · `singleReceiveBridge`.)
    expect(['con-reveal--headless', 'con-zoom__count', 'con-zoom__count-num', 'con-zoom__swap--static', 'con-zoom__swap', 'con-zoom__swap-name', 'con-zoom__status--received']
      .map((state) => declaredState(state))).to.deep.equal(Array(7).fill('unreachable'));
    expect(['con-zoom__status', 'con-zoom__status--source', 'con-zoom__prov'].map((state) => declaredState(state)), 'the viewer\'s own states stay a worklist').to.deep.equal([undefined, undefined, undefined]);
    expect(readFileSync('src/client/console/consoleRevealPresentation.ts', 'utf8')).to.match(/^export const LONE_REWARD_CARD_FULLSCREEN = false;$/m);
    // A net for a card the game does not have yet — never the box around it.
    expect(['con-composer__graphic-text', 'con-task__warning', 'con-tender__emblem'].map((state) => declaredState(state))).to.deep.equal(['net', 'net', 'net']);
    expect(['con-composer__graphic', 'con-task__stepper', 'con-tender__name'].map((state) => declaredState(state))).to.deep.equal([undefined, undefined, undefined]);
    // THE REASON ITSELF: a rule of the creator that turns the initial draft on makes these screens a worklist, not an exception.
    expect(readFileSync('src/client/components/create/defaultCreateGameModel.ts', 'utf8')).to.match(/\binitialDraft: false\b/);
    const RULES = 'src/client/components/create/premium/';
    for (const file of ['createGameMeta.ts', 'createGameState.ts']) {
      expect(readFileSync(RULES + file, 'utf8'), `${file} offers the initial draft: its screens want a table of their own`).to.not.match(/\binitialDraft\b/);
    }
  });

  it('A NAME THE SCRIPT COMPLETES is a family known by its beginning — never a class nobody can wear', async () => {
    const {statesOf} = await import('../../scripts/ci/censusCoverage.mjs' as string) as {statesOf(source: string): Array<string>};
    expect(statesOf('<div class="con-eg" :class="\'con-eg--n\' + densityN"><i class="con-eg__cell con-eg__cell--mine"></i></div>'))
      .to.deep.equal(['con-eg--n*', 'con-eg__cell', 'con-eg__cell--mine']);
    expect(statesOf('return n > 6 ? \'con-reveal__strip--many\' : `con-reveal__strip--n${Math.max(n, 1)}`;')).to.deep.equal(['con-reveal__strip--many', 'con-reveal__strip--n*']);
    const {out} = run([{key: '1920×1080 | endgame |  | ', profile: 'tv', moving: false, blocks: ['con-eg'], states: ['con-eg--n3']}], 'console/ConsoleEndgameWorkspace', ['--states']);
    expect(out, 'any member of it stands for it').to.not.contain('.con-eg--n');
  });

  it('a census taken before the states were said is no map of them', () => {
    const dir = mkdtempSync(join(tmpdir(), 'census-states-'));
    writeFileSync(join(dir, 'a-census.json'), JSON.stringify({file: 'x.spec.ts', screens: [{key: '3840×2160 | ws |  | ', moving: false, blocks: ['con-dacts']}]}));
    expect(execFileSync(process.execPath, ['scripts/ci/censusCoverage.mjs', dir, '--states', '--only', 'console/info/'], {encoding: 'utf8'})).to.contain('says nothing here');
  });
});
