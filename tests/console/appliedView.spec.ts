import {expect} from 'chai';
import {readFileSync} from 'node:fs';
import {noteAppliedView} from '../../src/client/console/transport/appliedView';
import {armPostCommitWitness, checkPostCommitChoice, resetPostCommitWitness} from '../../src/client/console/preselectWitness';
import {ACTION_MENU_NEXT_TITLE} from '../../src/common/inputs/actionMenuTitles';
import {CardName} from '../../src/common/cards/CardName';
import {PlayerInputModel} from '../../src/common/models/PlayerInputModel';

/*
 * A VIEW IS A VIEW, WHICHEVER ROAD IT CAME BY (#395 — the browser's game 276004). A play's action menu came by a WebSocket
 * frame, the watch over the play heard only of views that came as answers, and the next action's honest question — «pay
 * 2 M€ to draw a card», asked of the city the player had just chosen — was reported as one the play should have asked.
 */
describe('noteAppliedView — both roads of a view tell the same books', () => {
  const CARD = CardName.ST_JOSEPH_OF_CUPERTINO_MISSION;
  const menu = {type: 'or', title: ACTION_MENU_NEXT_TITLE, promptId: 10, options: []} as unknown as PlayerInputModel;
  const offer = {
    type: 'or', title: 'Select one option', promptId: 13, options: [], choiceContext: {source: {kind: 'card', card: CARD}, mode: 'effect-choice'},
  } as unknown as PlayerInputModel;
  let warn: typeof console.warn;
  beforeEach(() => {
    warn = console.warn;
    console.warn = () => {};
  });
  afterEach(() => {
    console.warn = warn;
    resetPostCommitWitness();
  });

  it('the action menu ends the watch over a play, and the next action\'s own question is its own', () => {
    armPostCommitWitness(CARD, [], [], 'play');
    noteAppliedView({waitingFor: menu});
    expect(checkPostCommitChoice(offer)).to.deep.equal([]);
  });

  it('CONTROL — asked with no menu between, the same question is reported', () => {
    armPostCommitWitness(CARD, [], [], 'play');
    expect(checkPostCommitChoice(offer)).to.have.length(1);
  });

  it('the answer\'s road and the polled one both speak through it', () => {
    for (const [file, apply] of [['src/client/console/transport/gameTransport.ts', 'function applyPlayerView('], ['src/client/components/App.vue', 'auditRailTruth(prevView']]) {
      const source = readFileSync(file, 'utf8');
      const at = source.indexOf(apply);
      expect(at, file).to.be.greaterThan(-1);
      expect(source.slice(at, at + 1_200), file).to.contain('noteAppliedView(');
    }
  });
});
