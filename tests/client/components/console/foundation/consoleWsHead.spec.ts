import {expect} from 'chai';
import {mount} from '@vue/test-utils';
import {globalConfig} from '../../getLocalVue';
import ConsoleWsHead from '@/client/components/console/foundation/ConsoleWsHead.vue';

/**
 * THE CRUMB'S TAIL NEVER REPEATS THE WORD BEFORE IT. «СТАРТ ПАРТИИ › ГОЛОСОВАНИЕ › ГОЛОСОВАНИЕ · 3 / 3»: where the opening hosts the Parliament
 * the subject is the vote itself, and the stage — which names itself for the hosts that have another subject — said it a second time (the
 * gallery of the questions, 2026-12-25). The stage keeps its whole name where the subject is a card.
 */
describe('ConsoleWsHead — the crumb of a workspace', () => {
  const crumb = (subject: string, stage: string): Array<string> => {
    const head = mount(ConsoleWsHead, {global: globalConfig.global, props: {root: 'Game start', phase: 'configure', subject, stage, stageRaw: true}});
    return ['.con-wshead__root', '.con-wshead__subject', '.con-wshead__step'].map((part) => head.find(part).text());
  };

  it('a stage that begins with the subject says its own part alone', () => {
    expect(crumb('Voting', 'Voting · 3 / 3')).to.deep.eq(['Game start', 'Voting', '3 / 3']);
  });

  it('…and its whole name beside a card, or a word that only begins alike', () => {
    expect(crumb('Lobbying Campaign', 'Voting · 3 / 3')).to.deep.eq(['Game start', 'Lobbying Campaign', 'Voting · 3 / 3']);
    expect(crumb('Vote', 'Voting')).to.deep.eq(['Game start', 'Vote', 'Voting']);
  });
});
