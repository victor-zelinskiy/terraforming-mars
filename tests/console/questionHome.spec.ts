import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {ConsoleTask, followUpStepStage, screenAnswersTask} from '../../src/client/console/consoleTaskRouter';
import {sittingAskResolution} from '../../src/client/console/promptSource';
import {PlayerInputModel} from '../../src/common/models/PlayerInputModel';

/*
 * THE HOME OF A QUESTION IS THE SCREEN THAT CAN ANSWER IT (`questionHome.frameAnswering`) — by its kind AND its mode.
 * «Does this screen answer it?» read off the kind alone took the hand for the home of a standard project: no plate, the
 * Standard Projects in place of what the player looked at (the bottle's `replayWrongHomePlate`).
 */
const ROOT = path.join(__dirname, '..', '..');

describe('a screen answers a task by its mode, never by its kind alone', () => {
  const projectCard = (mode: Extract<ConsoleTask, {kind: 'projectCard'}>['mode']): ConsoleTask => ({kind: 'projectCard', mode});

  it('each mode of `projectCard` has its own screen; a generic one is the task host\'s, no workspace\'s', () => {
    expect(screenAnswersTask('standard-projects', projectCard('standardProject'))).to.equal(true);
    expect(screenAnswersTask('hand', projectCard('standardProject')), 'the hand chooses no standard project').to.equal(false);
    expect(screenAnswersTask('hand', projectCard('playFromHand'))).to.equal(true);
    expect(screenAnswersTask('standard-projects', projectCard('playFromHand')), 'no card is played from there').to.equal(false);
    for (const frame of ['hand', 'standard-projects']) {
      expect(screenAnswersTask(frame, projectCard('generic')), frame).to.equal(false);
    }
  });

  it('every other kind has one mode: the screen that serves the kind answers it', () => {
    for (const task of [{kind: 'colony'}, {kind: 'awardFunding'}, {kind: 'handSelect', mode: 'discard'}] as unknown as Array<ConsoleTask>) {
      expect(screenAnswersTask('colonies', task), task.kind).to.equal(true);
    }
  });
});

describe('a follow-up step never has modes', () => {
  // `outcomeController.followUpStepOwed` asks `frameAnswering` only for a step-shaped question. The one kind with modes
  // is `projectCard`, and no step is one: the two reads could not differ there, and the swap changed nothing.
  it('a `projectCard` is nobody\'s step: not by its kind, and not as a resolution\'s ask', () => {
    expect(followUpStepStage('projectCard')).to.equal(undefined);
    const ask = {type: 'projectCard', choiceContext: {source: {kind: 'resolution', resolution: 'RX01'}}} as unknown as PlayerInputModel;
    expect(sittingAskResolution(ask), 'the fixture is asked by a resolution').to.equal('RX01');
    expect(followUpStepStage('cardSelect', ask), 'the control: the same ask of another kind is a step').to.equal('Choice');
    expect(followUpStepStage('projectCard', ask)).to.equal(undefined);
  });

  it('…and the one marker that answers before the tables is never on a `projectCard` (the server\'s inputs)', () => {
    const inputs = path.join(ROOT, 'src', 'server', 'inputs');
    const carriers = fs.readdirSync(inputs)
      .filter((name) => fs.readFileSync(path.join(inputs, name), 'utf8').includes('model.agendaWalkPrompt = '));
    expect(carriers.sort()).to.deep.equal(['AndOptions.ts', 'SelectCard.ts']);
  });
});

describe('the readers of a question\'s home', () => {
  /**
   * `frameServing(task.kind)` — a home found by the KIND alone. NOT REVIEWED YET: some of these ask another question
   * («is it a step of what the player is doing?»), some may hide the class this law closes. A reader moves to
   * `frameAnswering` (or states its own question) and its count falls here; nothing is ever added.
   */
  const BY_KIND_ALONE: Readonly<Record<string, number>> = {
    'src/client/components/console/ConsoleParliamentSection.vue': 1,
    'src/client/console/shell/mandatoryController.ts': 2,
    'src/client/console/shell/outcomeController.ts': 1,
    'src/client/console/shell/routerController.ts': 2,
    'src/client/console/supervisor/supervisorController.ts': 3,
  };

  function sources(dir: string, out: Array<string> = []): Array<string> {
    for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        sources(full, out);
      } else if (/\.(ts|vue)$/.test(entry.name)) {
        out.push(full);
      }
    }
    return out;
  }

  it('no new reader finds a home by the kind alone, and every one that goes is locked in', () => {
    const found: Record<string, number> = {};
    for (const file of sources(path.join(ROOT, 'src', 'client'))) {
      // (The code alone — a comment may name the form it warns of.)
      const code = fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      const count = (code.match(/\bframeServing\(\s*task\??\.kind\s*\)/g) ?? []).length;
      if (count > 0) {
        found[path.relative(ROOT, file).replace(/\\/g, '/')] = count;
      }
    }
    expect(found, 'a home found by the kind alone — ask `questionHome.frameAnswering` whether a screen ANSWERS it').to.deep.equal(BY_KIND_ALONE);
  });
});
