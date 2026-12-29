import {expect} from 'chai';
import {measureStartDeploy, queueRowWidth, standingGroupsWidth, standingQueueGroups} from '@/client/components/console/consoleStartSceneState';

/*
 * THE START'S DEPLOYMENT, MEASURED (`consoleStartSceneState.measureStartDeploy`) — what the one rule of its height is
 * solved from (`startQueueLayout.startShelfLayout`): the deployment's own box, the shelf's chrome, the stack as it
 * stands. jsdom lays nothing out, so the boxes are SAID.
 */
describe('the start\'s deployment, measured', () => {
  const sized = (el: HTMLElement, box: {offset?: number, client?: number, scroll?: number}): HTMLElement => {
    for (const [key, value] of [['offsetHeight', box.offset], ['clientHeight', box.client], ['scrollHeight', box.scroll]] as const) {
      if (value !== undefined) {
        Object.defineProperty(el, key, {configurable: true, value});
      }
    }
    return el;
  };
  /** A deployment of `deployH`: the queue's box, and a shelf of `shelf` holding one stack of `stack`. */
  const deployment = (deployH: number, shelf: {offset: number, client: number, scroll: number}, stack: number) => {
    document.body.innerHTML = '<div class="con-start__deploy" style="row-gap: 12px"><div class="queue"></div><div class="con-splayed"><div class="con-splayed__stack"></div></div></div>';
    const deploy = sized(document.querySelector<HTMLElement>('.con-start__deploy')!, {client: deployH});
    sized(deploy.querySelector<HTMLElement>('.con-splayed')!, shelf);
    sized(deploy.querySelector<HTMLElement>('.con-splayed__stack')!, {offset: stack});
    return deploy.querySelector<HTMLElement>('.queue')!;
  };
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('a shelf that stands whole: the deployment\'s height, its gap, the shelf\'s chrome (its box past the stack) and the stack', () => {
    const measure = measureStartDeploy(deployment(900, {offset: 300, client: 300, scroll: 300}, 240));
    expect(measure).to.include({deployHeight: 900, gap: 12, chrome: 60, shelfHeight: 300});
  });

  it('CONTROL: a TUCKED shelf — capped at a peek, its stack running past its edge — is not measured (its box says nothing of its fit)', () => {
    // While a stage owns the room the shelf's box is capped (9 rem) and the stack is taller than it: «the box minus
    // the stack» would be a NEGATIVE chrome, and the shelf's fit on a low screen would be re-solved from it.
    expect(measureStartDeploy(deployment(900, {offset: 180, client: 180, scroll: 300}, 240))).to.equal(undefined);
  });

  it('no deployment, no shelf, an empty shelf: nothing to measure', () => {
    document.body.innerHTML = '<div class="queue"></div>';
    expect(measureStartDeploy(document.querySelector<HTMLElement>('.queue')!)).to.equal(undefined);
    expect(measureStartDeploy(deployment(900, {offset: 0, client: 0, scroll: 0}, 0))).to.equal(undefined);
  });
});

describe('the groups that stand in the queue\'s row', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('every block beside the cards — and none that is on its way out: its room is the cards\' already', () => {
    document.body.innerHTML = '<div class="con-start__queue"><div class="con-start__queue-row">' +
      '<div class="con-start__qcard"></div>' +
      '<div class="con-start__buy con-start-shift-leave-active" id="paid"></div>' +
      '<div class="con-start__buy con-start__legacy" id="legacy"></div>' +
      '<div class="con-start__bonusplate" id="tenders"><div class="con-start__bonusplate-row"></div></div></div></div>';
    expect(standingQueueGroups(document.querySelector<HTMLElement>('.con-start__queue')!).map((el) => el.id)).to.deep.equal(['legacy', 'tenders']);
  });
});

describe('the width the groups take', () => {
  it('is the layout\'s, whatever the picture is doing', () => {
    const group = (width: number): HTMLElement => {
      const el = document.createElement('div');
      Object.defineProperty(el, 'offsetWidth', {configurable: true, value: width});
      el.getBoundingClientRect = () => ({width: width * 0.97} as DOMRect);
      return el;
    };
    expect(standingGroupsWidth([group(746), group(746)])).to.equal(1492);
    expect(standingGroupsWidth([])).to.equal(0);
  });
});

describe('the width the row has', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('is the queue\'s box less the room kept at its sides', () => {
    document.body.innerHTML = '<div class="con-start__queue" style="padding: 5px 44px 0 40px"></div><div class="bare"></div>';
    const [queue, bare] = ['.con-start__queue', '.bare'].map((sel) => document.querySelector<HTMLElement>(sel)!);
    for (const el of [queue, bare]) {
      Object.defineProperty(el, 'clientWidth', {configurable: true, value: 3240});
    }
    expect(queueRowWidth(queue)).to.equal(3156);
    expect(queueRowWidth(bare)).to.equal(3240);
  });
});
