import {expect} from 'chai';
import {causeOf} from '@/common/diagnostics/cause';
import {CRUMB_LOOKS, CrumbLook, initialCrumbSpell, observeCrumb, readCrumb} from '@/client/console/supervisor/crumbWitness';

/*
 * ONE FLOW HAS ONE LINE, AND IT ONLY GAINS A TAIL (FREEZE ZERO, stage 9). Judged against the flow's own past, at rest, for looks in a row,
 * once per flow and kind.
 */
describe('the crumb of a standing flow', () => {
  const LOOK: CrumbLook = {flow: 'card-actions#1', cls: 'card-actions>card-actions:committed', committed: true, rest: true,
    lines: 1, root: 'ДЕЙСТВИЯ КАРТ', subject: 'ЦЕНТР ИИ', stage: 'ДОБОР КАРТ'};
  const said = (looks: ReadonlyArray<Partial<CrumbLook>>): Array<string> => {
    let spell = initialCrumbSpell();
    const out: Array<string> = [];
    for (const look of looks) {
      const next = observeCrumb(spell, {...LOOK, ...look});
      spell = next.state;
      if (next.say !== undefined) {
        out.push(`${next.say.kind} · ${next.say.what}`);
      }
    }
    return out;
  };
  const times = (n: number, look: Partial<CrumbLook>): Array<Partial<CrumbLook>> => Array.from({length: n}, () => look);
  const NOTHING = {lines: 0, root: '', subject: '', stage: ''};

  it('a line that only gains and changes its tail is silent: browse → setup → commit → the next stage', () => {
    expect(said([
      ...times(5, {committed: false, subject: '', stage: ''}),
      ...times(5, {committed: false, stage: 'НАСТРОЙКА'}),
      ...times(5, {}),
      ...times(5, {stage: 'ПОКУПКА'}),
    ])).to.deep.equal([]);
  });

  it('GONE — the flow had a line and none is painted: said once, after its looks in a row', () => {
    expect(said([{}, ...times(CRUMB_LOOKS - 1, NOTHING)])).to.deep.equal([]);
    expect(said([{}, ...times(20, NOTHING)])).to.deep.equal(['gone · it read «ДЕЙСТВИЯ КАРТ › ЦЕНТР ИИ», and reads nothing']);
    expect(said(times(20, NOTHING)), 'a flow that never had one owes none').to.deep.equal([]);
  });

  it('SUBJECT — past the commit the object leaves the line; before it, letting it go is the way back', () => {
    expect(said([{}, ...times(5, {subject: ''})])).to.deep.equal(['subject · it read «ДЕЙСТВИЯ КАРТ › ЦЕНТР ИИ», and reads «ДЕЙСТВИЯ КАРТ › ДОБОР КАРТ»']);
    expect(said([{}, ...times(5, {subject: '', stage: '', committed: false})])).to.deep.equal([]);
  });

  it('ROOT and DOUBLE — the workspace renamed under its flow; a surface inside it that titles itself', () => {
    expect(said([{}, ...times(5, {root: 'КОЛОНИИ'})])).to.have.length(1);
    expect(said([{}, ...times(5, {lines: 2})])[0]).to.match(/^double · .* in 2 lines$/);
  });

  it('a screen that moves is not judged, a line back in time starts the count again, another flow is another book', () => {
    expect(said([{}, ...times(20, {...NOTHING, rest: false})])).to.deep.equal([]);
    expect(said([{}, ...times(2, NOTHING), {}, ...times(2, NOTHING)])).to.deep.equal([]);
    expect(said([{}, ...times(5, {flow: 'hand#1', root: 'КАРТЫ В РУКЕ', subject: ''})])).to.deep.equal([]);
  });

  it('the page is read as it is painted: a head under a hidden parent is no line, and a crossfade reads the entering word', () => {
    const root = document.createElement('div');
    root.innerHTML = '<div><header class="con-wshead"><span class="con-wshead__root"> КОЛОНИИ </span><span class="con-wshead__subject">ЦЕРЕРА</span>' +
      '<span class="con-wshead__step">ВЫБОР</span><span class="con-wshead__step">ПОСТРОЙКА</span></header></div>' +
      '<div style="display: none"><header class="con-wshead"><span class="con-wshead__root">ПАРЛАМЕНТ</span></header></div>';
    document.body.appendChild(root);
    try {
      expect(readCrumb()).to.deep.equal({lines: 1, root: 'КОЛОНИИ', subject: 'ЦЕРЕРА', stage: 'ПОСТРОЙКА'});
      (root.lastElementChild as HTMLElement).style.display = '';
      expect(readCrumb().lines).to.equal(2);
    } finally {
      root.remove();
    }
  });

  it('the line has a class of its own, and it is a shadow', () => {
    expect(causeOf('[crumb] broken (gone) — hand>colonies:committed · it read «КАРТЫ В РУКЕ», and reads nothing; asked: card', 'warn'))
      .to.deep.include({cls: 'crumb/broken/gone/hand>colonies:committed', tier: 'info'});
  });
});
