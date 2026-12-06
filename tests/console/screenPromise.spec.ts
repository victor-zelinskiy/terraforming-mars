import {expect} from 'chai';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {PlayerInputModel} from '@/common/models/PlayerInputModel';
import {ConsoleTask, taskFor} from '@/client/console/consoleTaskRouter';
import {consoleTaskSummary} from '@/client/console/consoleTaskSummary';
import {initialPromiseSpell, observeScreenPromise, PaintedPromise, PROMISE_STANDING_MS, promiseOf, PromiseSpell, questionShape, screenPromiseBroken,
  screenPromiseClass, TaskPromise, verbKey} from '@/client/console/supervisor/screenPromise';
import {placementCommands} from '@/client/console/tilePlacement/placementCommands';
import {finalGreeneryFinishCommand} from '@/client/console/finalGreenery/finalGreeneryModel';
import {causeOf} from '@/common/diagnostics/cause';

/**
 * A SCREEN'S PROMISE IS THE SERVER'S QUESTION (`supervisor/screenPromise.ts` — the owner, 2026-12-06; #279).
 *
 * THE FIELD: the final greenery's plate promised «Ⓐ Разместить озеленение» while a law (RX35 Diverted Research) had
 * replaced the greenery by data — the server's question held a plain OPTION and no cell. The board took no focus, the
 * player skipped, and the game's own diagnostics said nothing: every judge read the flow, none read what the verb said.
 *
 * The verb's producer states its promise structurally (`ConsoleTaskSummary.promise`, `ConsoleCommand.promise`); the
 * supervisor holds every enabled promise the bar paints to the applied view's question and says a broken one once.
 */

/* A synthetic player view — only what the router and the summary read (as `consoleTaskSummary.spec`). */
function view(wf: unknown): PlayerViewModel {
  return {waitingFor: wf, cardsInHand: [], thisPlayer: {selfReplicatingRobotsCards: []}} as unknown as PlayerViewModel;
}

/** The plate's promise exactly as the shell makes it: the summary of the live task (`mandatoryAnnounceView.openPromise`). */
function platePromise(wf: unknown): TaskPromise | undefined {
  const v = view(wf);
  return consoleTaskSummary(taskFor(v) as ConsoleTask, v).promise;
}

/** The finale's question as `Player.takeFinalGreeneryAction` serializes it. */
function finale(placing: unknown, meta: Record<string, unknown>): PlayerInputModel {
  return {
    type: 'or', title: 'Place any final greenery from plants', buttonLabel: 'Confirm',
    options: [placing, {type: 'option', title: 'Don\'t place a greenery', buttonLabel: 'Confirm'}],
    finalGreeneryPrompt: meta,
  } as unknown as PlayerInputModel;
}

/** TONIGHT'S QUESTION: RX35 stands through the final placement — the placing branch is the law's OPTION, no cell. The
 *  board itself still had free cells (`spaces: 12`): nothing on it said why no cell could be taken. */
const TONIGHT = finale(
  {type: 'option', title: {message: 'Convert ${0} plants into greenery', data: [{type: 0, value: '8'}]}, buttonLabel: 'Convert plants'},
  {spaces: 12, diverted: {resolution: 'RX35', data: 1}});

/** The classic finale: the placing branch is a cell pick. */
const CLASSIC = finale({type: 'space', title: 'Select space for greenery tile', spaces: ['20', '21', '33']}, {spaces: 3});

/** The plate as tonight's build painted it: «Place a greenery», promising a cell. */
const OLD_PLATE = promiseOf('Place a greenery', 'space');

/** The supervisor's looks, one a second: the bar paints the plate's A with its promise. */
function looks(promise: TaskPromise | undefined, wf: PlayerInputModel | undefined, count: number, from = 0, spell: PromiseSpell = initialPromiseSpell()):
  {spell: PromiseSpell, said: Array<{at: number, cls: string, what: string}>} {
  const painted: Array<PaintedPromise> = promise === undefined ? [] : [{control: 'confirm', promise}];
  const said: Array<{at: number, cls: string, what: string}> = [];
  for (let i = 0; i < count; i++) {
    const now = from + i * 1_000;
    const look = observeScreenPromise(spell, now, painted, wf, 'or#41');
    spell = look.state;
    if (look.say !== undefined) {
      said.push({at: now, ...look.say});
    }
  }
  return {spell, said};
}

describe('a screen\'s promise is the server\'s question · tonight (#279)', () => {
  it('THE OLD PLATE over tonight\'s question: «Place a greenery» promises a cell, the question holds two options — broken', () => {
    const broken = screenPromiseBroken(OLD_PLATE, TONIGHT);
    expect(broken, 'the judge names the verb and what the question holds').to.equal(
      '«Place a greenery» promises a cell of the board (space) — the server\'s question offers none: or[option · option]');
  });

  it('…and through the supervisor: said ONCE, one look after it was first seen, under its class — never again while it stands', () => {
    const {said} = looks(OLD_PLATE, TONIGHT, 30);
    expect(said.map((s) => s.at), 'once, at the second look').to.deep.equal([PROMISE_STANDING_MS]);
    expect(said[0].cls).to.equal('place-a-greenery:or');
    expect(said[0].what).to.match(/^the confirm verb «Place a greenery» promises a cell of the board \(space\) — .* or\[option · option\] \(asked or#41\)$/);
    // The line the supervisor prints, read as the collector reads it: one class per verb and question type, a defect.
    const cause = causeOf(`[invariant] screen-promise:${said[0].cls} — ${said[0].what} — top: board`, 'warn');
    expect(cause?.cls).to.equal('invariant/broken/screen-promise:place-a-greenery:or');
    expect(cause?.tier).to.equal('defect');
  });

  // RED on the plate of tonight's build (revert the #279 hunk of `consoleTaskSummary.ts`: the finale's branch then
  // promises a cell over the law's option); GREEN on the cure.
  it('THE CURE: the plate the summary makes for tonight\'s question promises the exchange — an OPTION, which the question holds', () => {
    const promise = platePromise(TONIGHT);
    expect(screenPromiseBroken(promise, TONIGHT), 'the plate keeps its promise').to.equal(undefined);
    expect(looks(promise, TONIGHT, 30).said, 'the supervisor says nothing').to.deep.equal([]);
    expect(promise, 'the exchange').to.deep.equal({verb: 'Exchange plants for data', needs: 'option'});
  });
});

describe('a screen\'s promise is the server\'s question · the controls', () => {
  it('the CLASSIC finale: «Place a greenery» promises a cell, and the question holds one — silent', () => {
    const promise = platePromise(CLASSIC);
    expect(promise).to.deep.equal({verb: 'Place a greenery', needs: 'space'});
    expect(screenPromiseBroken(promise, CLASSIC)).to.equal(undefined);
    expect(looks(promise, CLASSIC, 10).said).to.deep.equal([]);
  });

  it('a NEUTRAL verb promises nothing: «Открыть» over any question, «Открыть Парламент», the action menu', () => {
    expect(platePromise({type: 'or', title: 'Choose an option', options: [{type: 'option', title: 'A'}]}), 'a generic choice').to.equal(undefined);
    expect(platePromise({type: 'party', title: 'Select a party', parties: ['greens'], votePrompt: {source: 'grant'}}), '«Open the vote»').to.equal(undefined);
    expect(platePromise({type: 'or', title: 'Take your first action', options: []}), 'the action menu').to.equal(undefined);
    expect(screenPromiseBroken(undefined, TONIGHT), 'no promise, nothing to break').to.equal(undefined);
  });

  it('every verb the summary names an act with is kept by the question its branch reads', () => {
    const rows: ReadonlyArray<[string, unknown, TaskPromise]> = [
      ['a colony bonus delivery — the press answers its option', {type: 'option', title: 'Collect 1 card(s) from Miranda', colonyBonusPrompt: {colonyName: 'Miranda', cards: 1, index: 1, total: 1}},
        {verb: 'Collect the card', needs: 'option'}],
      ['an external draw — the take is a card pick', {type: 'card', title: 'Take', cards: [{name: 'Birds'}], min: 1, max: 1, externalDrawPrompt: {intakeId: 1, count: 1, remaining: 1, cause: {kind: 'card', effectCard: 'Solar Logistics', effectCardOwner: 'you'}}},
        {verb: 'Collect the card', needs: 'card'}],
      ['a MarsBot attack — the loss is chosen among the cards', {type: 'card', title: 'Select card', cards: [{name: 'Birds'}], min: 1, max: 1, botAttackPrompt: {attacker: 'red'}},
        {verb: 'Choose what to lose', needs: 'card'}],
      ['a law\'s cell', {type: 'space', title: 'Select space for ocean tile', spaces: ['20'], placementContext: {cancellable: false, source: {kind: 'resolution', resolution: 'RX01'}}},
        {verb: 'Place a tile', needs: 'space'}],
      ['a law\'s recipient card', {type: 'card', title: 'Add', cards: [{name: 'Fish'}], min: 1, max: 1, choiceContext: {source: {kind: 'resolution', resolution: 'RX01'}, mode: 'reward'}},
        {verb: 'Choose the recipient card', needs: 'card'}],
      // RX06 Cloud Development: a DISTRIBUTION of floaters over several cards — its amounts ARE cards (the server's marker).
      ['a law\'s distribution over the cards', {type: 'and', title: 'Distribute 3 floaters', options: [{type: 'amount', min: 0, max: 3}, {type: 'amount', min: 0, max: 3}],
        cardResourceDistributionPrompt: {amount: 3, cardResource: 'floater', cards: [{name: 'Dirigibles'}, {name: 'Floating Habs'}], vpByAmount: []},
        choiceContext: {source: {kind: 'resolution', resolution: 'RX06'}, mode: 'reward'}},
      {verb: 'Choose the recipient card', needs: 'card'}],
    ];
    for (const [row, wf, expected] of rows) {
      const promise = platePromise(wf);
      expect(promise, row).to.deep.equal(expected);
      expect(screenPromiseBroken(promise, wf as PlayerInputModel), row).to.equal(undefined);
    }
  });

  it('the shapes, each by its own input: a cell pick lists a cell, a card pick a card — an empty list offers nothing', () => {
    const space = promiseOf('Place a tile', 'space');
    expect(screenPromiseBroken(space, {type: 'space', title: 'x', spaces: []} as unknown as PlayerInputModel)).to.match(/offers none: space\(0\)$/);
    expect(screenPromiseBroken(space, finale({type: 'space', title: 'x', spaces: []}, {spaces: 0})), 'a cell branch with no cell, beside a live option')
      .to.match(/offers none: or\[space\(0\) · option\]$/);
    const card = promiseOf('Choose the recipient card', 'card');
    expect(screenPromiseBroken(card, {type: 'card', title: 'x', cards: [], min: 0, max: 0} as unknown as PlayerInputModel)).to.match(/offers none: card\(0\)$/);
    expect(screenPromiseBroken(card, TONIGHT)).to.match(/a card pick \(card\) — the server's question offers none: or\[option · option\]$/);
    expect(screenPromiseBroken(promiseOf('Exchange plants for data', 'option'), CLASSIC), 'the decline is an option too').to.equal(undefined);
    expect(screenPromiseBroken(space, undefined), 'a promise over no question at all').to.equal('«Place a tile» promises a cell of the board (space) — the server asks nothing');
    expect(questionShape({type: 'and', options: [finale({type: 'option'}, {})]} as unknown as PlayerInputModel), 'two levels, then a count').to.equal('and[or[option · option]]');
  });
});

describe('a screen\'s promise is the server\'s question · the spell', () => {
  it('a new spell once the promise is kept again — the next broken question is said again; a moved question is a new spell', () => {
    const first = looks(OLD_PLATE, TONIGHT, 3);
    expect(first.said.length).to.equal(1);
    const kept = looks(OLD_PLATE, CLASSIC, 1, 3_000, first.spell);
    expect(kept.said, 'kept: the spell ends').to.deep.equal([]);
    const again = looks(OLD_PLATE, TONIGHT, 3, 4_000, kept.spell);
    expect(again.said.map((s) => s.at), 'the next spell, one look after it began').to.deep.equal([5_000]);
  });

  it('a first look is never judged — the bar and the view the tick read must be one picture for one look more', () => {
    expect(looks(OLD_PLATE, TONIGHT, 1).said).to.deep.equal([]);
  });

  it('a question DEAD AS A WHOLE is the `[question] unanswerable` line\'s incident — the promise over it is not a second record', () => {
    const dead = {type: 'space', title: 'Select space', spaces: []} as unknown as PlayerInputModel;
    expect(screenPromiseBroken(promiseOf('Place a tile', 'space'), dead), 'the judge still sees it').to.not.equal(undefined);
    expect(looks(promiseOf('Place a tile', 'space'), dead, 5).said, 'the supervisor leaves it to the question\'s own line').to.deep.equal([]);
  });

  it('the class is the verb\'s words and the question\'s type — fixed words, never prose', () => {
    expect(verbKey('Place a greenery')).to.equal('place-a-greenery');
    expect(verbKey('Exchange plants for data')).to.equal('exchange-plants-for-data');
    expect(screenPromiseClass(OLD_PLATE, TONIGHT)).to.equal('place-a-greenery:or');
    expect(screenPromiseClass(OLD_PLATE, undefined)).to.equal('place-a-greenery:none');
  });
});

describe('a screen\'s promise is the server\'s question · the bar\'s own A (step 5)', () => {
  const base = {twoStep: true, legal: true, cancellable: true, freeRoam: false, sourceInspectable: false};

  it('THE FINALE\'s board pick promises the cell it answers — at the cell level and on the locked cell', () => {
    const finaleBar = {finish: finalGreeneryFinishCommand()};
    const nav = placementCommands({...base, phase: 'navigate', finale: finaleBar}).find((c) => c.control === 'confirm');
    expect(nav?.promise).to.deep.equal({verb: 'Select cell', needs: 'space'});
    const single = placementCommands({...base, twoStep: false, phase: 'navigate', finale: finaleBar}).find((c) => c.control === 'confirm');
    expect(single?.promise).to.deep.equal({verb: 'Place here', needs: 'space'});
    const locked = placementCommands({...base, phase: 'locked', finale: finaleBar}).find((c) => c.control === 'confirm');
    expect(locked?.promise).to.deep.equal({verb: 'Confirm placement', needs: 'space'});
    expect(screenPromiseBroken(nav?.promise, CLASSIC), 'the classic finale holds it').to.equal(undefined);
  });

  it('any OTHER placement promises nothing yet: its A may answer a client batch the server has not been asked (a staged play, a composer\'s cell)', () => {
    expect(placementCommands({...base, phase: 'navigate'}).some((c) => c.promise !== undefined)).to.equal(false);
    expect(placementCommands({...base, phase: 'navigate', staged: {flow: 'play', price: '15 M€'}}).some((c) => c.promise !== undefined)).to.equal(false);
    expect(placementCommands({...base, phase: 'navigate', moveLevel: 'cell', finale: {finish: finalGreeneryFinishCommand()}}).some((c) => c.promise !== undefined),
      'a move is never the finale\'s').to.equal(false);
  });
});
