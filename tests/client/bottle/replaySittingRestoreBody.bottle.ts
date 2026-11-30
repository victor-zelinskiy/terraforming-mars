/*
 * THE SITTING's WAY BACK, READ BY STATE — what `console-parliament-colonial` ⑦′ observes (issue #186, reopened by the
 * one-owner branch's own CI: «the body zone never stood empty — Expected 0, Received 1», RED 3 of 3, both the burn-in and
 * shard 2; green on main, which has no ⑦′).
 *
 * THE ROAD (⑦′, the box's game 3011): Colonial Affairs, Pluto's SECOND pair — A takes its card, the hand stands as the
 * sitting's step, B «Свернуть» parks the sitting WITH its step, the board's plate «Вернуться к заседанию», A brings the
 * sitting back, A discards on the restored step.
 *
 * TWO QUESTIONS, each answered by the state the page writes:
 *   ① WHICH frame did the e2e probe count as «the body stood empty»? The probe reads every child of the sitting's body
 *     (`.con-parl__bodyzone`) through `getComputedStyle(child).visibility` — an INHERITED property. The way back is a
 *     fresh section (the park took the frame off the stack, the section left and unmounted), and every workspace enters
 *     with the family's materialize (`surfaceMotionDirector.surfaceEnterHook` — `fromTo(panel, {autoAlpha: 0, …})`):
 *     its first pose is the SECTION's own `visibility: hidden`, written inline on `.con-parl` before the first tick, and
 *     every child of the body inherits it. Main never recorded an entrance: its probe is armed with the sitting already
 *     standing, and nothing in ⑦ takes the section down.
 *   ② Does the way back keep the step past its question (L2's limit — a step is its host's WHILE its host's flow owes
 *     it)? The hand must leave with the discard's answer — the page's own A, or an answer that lands by another door
 *     (the API, as the e2e answers the rest) while the step stands, or while it stands PARKED with its host — and
 *     nothing of it may stand when the sitting reaches its results.
 *
 * THE PROBE HERE is the e2e's predicate on the bottle's page: «displayed» is what the bottle's own box stand-in answers
 * (no inline `display: none` / `hidden` up the chain — `bottleDom.ts` § «has a box»), and visibility is resolved the
 * browser's way, child to root, inline first (what `v-show` and GSAP's `autoAlpha` write). The bottle loads no CSS, so
 * the two stylesheet rules that hide a member of the body or the section are applied by their class names:
 * `.con-parl__table-tier--parked` (the table yields to the stage — `console_parliament_chamber.less`) and
 * `.con-parl--warm` (a warm mount — `console_parliament.less`).
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, loanReturnsFiled} from './consoleBottle';
import {bottleServer} from './bottleNode';
import type {CardName} from '@/common/cards/CardName';

type PageDocument = {querySelector(q: string): Element | null, body: Element, createElement(tag: string): HTMLElement};
type PageWindow = {document: PageDocument, MutationObserver: typeof MutationObserver};
const pageWindow = (): PageWindow => (globalThis as unknown as {window: PageWindow}).window;
const sees = (selector: string): boolean => pageWindow().document.querySelector(selector) !== null;

const STAGE = '.con-parl [data-embed-slot="parliament-stage"]';
type Wire = {waitingFor?: {type?: string, discardPrompt?: unknown, parliamentPhasePrompt?: unknown, cards?: Array<{name: string}>}};

/** The stylesheet rules (by class) that hide an element and everything under it — the bottle loads no CSS. */
const SHEET_HIDDEN = ['con-parl__table-tier--parked', 'con-parl--warm'];

function displayed(el: Element): boolean {
  if (!el.isConnected) {
    return false;
  }
  for (let at: Element | null = el; at !== null; at = at.parentElement) {
    if ((at as HTMLElement).style?.display === 'none' || at.hasAttribute('hidden')) {
      return false;
    }
  }
  return true;
}

/** `getComputedStyle(el).visibility` — inherited: the nearest element up the chain that SAYS it (inline first, then the sheet). */
function visibilityOf(el: Element): 'visible' | 'hidden' {
  for (let at: Element | null = el; at !== null; at = at.parentElement) {
    const inline = (at as HTMLElement).style?.visibility ?? '';
    if (inline === 'hidden' || inline === 'collapse') {
      return 'hidden';
    }
    if (inline === 'visible') {
      return 'visible';
    }
    const classes = at.classList;
    if (SHEET_HIDDEN.some((name) => classes.contains(name))) {
      return 'hidden';
    }
  }
  return 'visible';
}

const painted = (el: Element): boolean => displayed(el) && visibilityOf(el) === 'visible';

type BodyRead = {
  /** The e2e probe AS IT STOOD: a body whose every child reads hidden — the section's own pose included. */
  emptyAsItStood: boolean,
  /** The e2e probe as it now reads: the body is judged only inside a section that is itself painted. */
  empty: boolean,
  sectionShown: boolean,
  /** The section's own inline pose (what the entrance / the leave wrote on it). */
  sectionPose: string,
  frames: string,
  stage: string,
  step: string,
  members: string,
};

function readBody(frames: string): BodyRead {
  const doc = pageWindow().document;
  const section = doc.querySelector('.con-parl');
  const body = doc.querySelector('.con-parl__bodyzone');
  const members = body === null ? [] : Array.from(body.children);
  const emptyAsItStood = body !== null && !members.some(painted);
  const sectionShown = section !== null && painted(section);
  const style = (section as HTMLElement | null)?.style;
  return {
    emptyAsItStood,
    empty: sectionShown && emptyAsItStood,
    sectionShown,
    sectionPose: section === null || style === undefined ? '-' :
      `visibility:${style.visibility || '·'} opacity:${style.opacity || '·'}${section.hasAttribute('data-motion-leaving') ? ' leaving' : ''}`,
    frames,
    stage: section?.getAttribute('data-sitting-stage') ?? '',
    step: doc.querySelector('.con-sit')?.getAttribute('data-sit-step') ?? '',
    members: members.map((m) => `${m.className.toString().split(' ').slice(-1)[0]}${displayed(m) ? '' : '(none)'}:${visibilityOf(m)}`).join(' '),
  };
}

type BodySample = BodyRead & {at: number, mark: string};

/**
 * A RECORDING in the e2e witness's form (`armWitness(…, {settled: true})`): every change the page makes is read once the
 * task's microtasks are done (a MutationObserver's callback), and only a DISTINCT value is kept — with its place.
 */
function recordBody(live: ConsoleBottle): {samples: Array<BodySample>, mark(label: string): void, stop(): void} {
  const samples: Array<BodySample> = [];
  let mark = 'armed';
  let last = '';
  const take = (): void => {
    const read = readBody(live.frames().join(';'));
    const key = JSON.stringify(read);
    if (key !== last) {
      last = key;
      samples.push({...read, at: live.clock.now(), mark});
    }
  };
  const observer = new (pageWindow().MutationObserver)(take);
  observer.observe(pageWindow().document.body, {subtree: true, childList: true, attributes: true, characterData: true});
  take();
  return {
    samples,
    mark: (label) => {
      mark = label;
      take();
    },
    stop: () => observer.disconnect(),
  };
}

describe('THE SITTING\'s WAY BACK, read by state — `console-parliament-colonial` ⑦′ (issue #186), replayed in the bottle', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let bottle: ConsoleBottle | undefined;
  /** Every loan a road's page returned (#200) — read before the page goes; the last test of the file judges. */
  const loansReturned: Array<string> = [];

  afterEach(async function() {
    // eslint-disable-next-line no-invalid-this
    const title = this.currentTest?.title ?? '';
    loansReturned.push(...(bottle === undefined ? [] : loanReturnsFiled(bottle)).map((filed) => `${title} — ${filed}`));
    await bottle?.dispose();
    bottle = undefined;
  });

  const server = bottleServer();
  const wireOf = async (seat: string): Promise<Wire> => JSON.parse((await server.request('GET', `/api/player?id=${seat}`)).body) as Wire;
  const parked = (live: ConsoleBottle): string => live.pageModules.consoleWorkspaceStack.workspaceStackState.parked.map((frame) => `${frame.kind}:${frame.phase}`).join(';');
  const kinds = (live: ConsoleBottle): string => live.frames().map((frame) => frame.split(':')[0]).join(';');
  const handStands = (live: ConsoleBottle): boolean => live.frames().some((frame) => frame.startsWith('hand:')) || sees(`${STAGE} .con-hand`);

  /** The rest of a seat's asks over the API — the e2e's `answerAsksAs` (a take or a discard: the first card offered). */
  async function answerAsksAs(seat: string, rounds: number): Promise<void> {
    for (let i = 0; i < rounds; i++) {
      const wf = (await wireOf(seat)).waitingFor;
      if (wf === undefined || wf.parliamentPhasePrompt !== undefined || wf.type !== 'card') {
        return;
      }
      const answer = await server.answerAs(seat, {type: 'card', cards: (wf.cards ?? []).map((card) => card.name as CardName).slice(0, 1)});
      expect(answer.status, `the server took ${seat}'s answer: ${answer.body.slice(0, 160)}`).to.equal(200);
    }
  }

  type Table = {live: ConsoleBottle, viewer: string, red: string, press(key: BottleKey, ms: number): Promise<void>, aUntilDiscard(what: string): Promise<void>, aUntilAnswered(what: string): Promise<void>};

  /** The table (`parliament-colonial-assembly`) up to the FIRST discard standing as the sitting's step — the e2e's ④ – ⑥. */
  async function standOnTheFirstDiscard(): Promise<Table> {
    const table = await server.bootFixture('parliament-colonial-assembly');
    const viewer = table.seats[0].id;
    const live = await bootBottle(table);
    bottle = live;
    const press = async (key: BottleKey, ms: number): Promise<void> => {
      await live.press(key);
      await live.advance(ms);
    };
    await live.advance(4_000);
    for (let i = 0; i < 4 && sees('.con-parl'); i++) {
      await press('Escape', 900);
    }
    expect(await live.until(() => live.view()?.waitingFor?.type === 'or', 15_000, 250), 'the viewer holds its action menu').to.equal(true);
    await press('Comma', 600);
    expect(await live.until(() => sees('.con-quick [data-quick-id="pass"]'), 3_000, 100), 'the basic wheel offers the pass').to.equal(true);
    await press('ArrowDown', 600);
    expect(await live.until(() => sees('.con-confirm'), 3_000, 100), 'the pass confirms').to.equal(true);
    await press('Enter', 900);
    expect(await live.until(() => sees('.con-parl') || sees('.con-mandatory'), 60_000, 250), 'the sitting comes up after the pass').to.equal(true);
    for (let i = 0; i < 6 && !sees('.con-parl'); i++) {
      await press('Enter', 900);
    }
    expect(await live.until(() => sees(`${STAGE} .con-task`), 60_000, 250), `the layout stands inside the sitting — bar «${live.bar()}»`).to.equal(true);
    expect(await live.until(() => sees(`${STAGE} [data-spread-blocked]`), 20_000, 250), 'the layout opens with everything to place').to.equal(true);
    await press('KeyE', 500);
    await press('KeyE', 500);
    await press('ArrowRight', 500);
    await press('Period', 700);
    expect(await live.until(() => sees(`${STAGE} [data-spread-ready]`), 5_000, 100), 'the layout is ready').to.equal(true);
    await press('Enter', 1_200);
    /** A until the server asks the next discard (a pair's take), and the hand stands as the sitting's step. */
    const aUntilDiscard = async (what: string): Promise<void> => {
      let asks = false;
      for (let i = 0; i < 40 && !asks; i++) {
        asks = (await wireOf(viewer)).waitingFor?.discardPrompt !== undefined;
        if (!asks) {
          if (live.offered().some((o) => o.key === 'Enter')) {
            await press('Enter', 600);
          }
          await live.advance(1_200);
        }
      }
      expect(asks, `${what} — the server asks the discard · bar «${live.bar()}»`).to.equal(true);
      expect(await live.until(() => sees(`${STAGE} .con-hand`) && /Discard/.test(live.bar()), 60_000, 250),
        `${what} — the hand stands as the sitting's step · frames ${live.frames().join(';')} · bar «${live.bar()}»`).to.equal(true);
      expect(live.frames().join(';'), `${what} — the pair's hand is the sitting's step`).to.equal('parliament:committed;hand:browse');
    };
    /** A on the standing discard until the server moves on. */
    const aUntilAnswered = async (what: string): Promise<void> => {
      const asked = server.seatTruth(viewer).promptId;
      for (let i = 0; i < 12 && server.seatTruth(viewer).promptId === asked; i++) {
        if (live.offered().some((o) => o.key === 'Enter')) {
          await live.press('Enter');
        }
        await live.advance(1_000);
      }
      expect(server.seatTruth(viewer).promptId, `${what} — A discarded`).to.not.equal(asked);
    };
    await aUntilDiscard('⑤ ⑥ the takes');
    return {live, viewer, red: table.seats[1].id, press, aUntilDiscard, aUntilAnswered};
  }

  /** B «Свернуть» on the hosted discard: the sitting folds away WITH its step, the board's plate is the restore card. */
  async function foldTheSitting(live: ConsoleBottle): Promise<void> {
    await live.press('Escape');
    expect(await live.until(() => sees('.con-mandatory') && !sees('.con-parl'), 15_000, 100),
      `B folds the sitting away — the plate stands, the section has left · parked ${parked(live)} · bar «${live.bar()}»`).to.equal(true);
    expect(live.bar(), 'the plate of the sitting set aside is its restore card').to.match(/Return to the sitting/);
  }

  /** The rest of blue's asks over the API (as the e2e), red's too — and the sitting walks to its results. */
  async function theRestToResults(t: Table): Promise<void> {
    await answerAsksAs(t.viewer, 12);
    await answerAsksAs(t.red, 6);
    expect(await t.live.until(() => sees('.con-parl[data-sitting-stage="results"]'), 120_000, 250),
      `the sitting reaches its results · frames ${t.live.frames().join(';')} · parked ${parked(t.live)} · bar «${t.live.bar()}» · the server ${JSON.stringify(server.seatTruth(t.viewer))}`).to.equal(true);
    await t.live.advance(2_000);
    expect({kinds: kinds(t.live), parked: parked(t.live)},
      `nothing of the step stands past the sitting's steps — live or parked (frames ${t.live.frames().join(';')})`).to.deep.equal({kinds: 'parliament', parked: ''});
  }

  it('⑦′ — B on the second pair\'s discard, the plate\'s way back, A discards: the only body-less frame is the restored SECTION\'s own entrance pose, and the step leaves with its answer', async () => {
    // ── THE PREDICATE, pinned on a page of its own before the road (anti-vacuous): a body whose members are all hidden
    // inside a PAINTED section is empty; the same body inside a section in its entrance pose is no body on screen at all.
    {
      const doc = pageWindow().document;
      const host = doc.createElement('div');
      host.innerHTML = '<section class="con-parl con-ws"><div class="con-parl__bodyzone">' +
        '<div class="con-parl__table-tier con-parl__table-tier--parked"></div><div class="con-parl__stage" style="display: none"></div></div></section>';
      doc.body.appendChild(host);
      const shown = readBody('');
      (host.firstElementChild as HTMLElement).style.visibility = 'hidden';
      const posed = readBody('');
      ((host.querySelector('.con-parl__stage')) as HTMLElement).style.display = '';
      (host.firstElementChild as HTMLElement).style.visibility = 'inherit';
      const standing = readBody('');
      host.remove();
      expect({shown: shown.empty, posedAsItStood: posed.emptyAsItStood, posed: posed.empty, standing: standing.empty},
        'the predicate: an empty body in a painted section is empty; the section\'s own hidden pose is not the body\'s').to.deep.equal(
        {shown: true, posedAsItStood: true, posed: false, standing: false});
    }

    const t = await standOnTheFirstDiscard();
    const live = t.live;
    // ── THE RECORDING starts here — at the first discard, as the e2e's probe has long been armed by now.
    const rec = recordBody(live);
    // ⑦ A discards on the hand as it first stood; ⑦′ the second pair: A takes its card, the hand stands again.
    await t.aUntilAnswered('⑦ the first discard');
    await t.aUntilDiscard('⑦′ the second pair\'s take');
    await live.advance(1_500);
    const beforeTheWayBack = rec.samples.length;
    rec.mark('B');
    await foldTheSitting(live);
    // A on the plate brings the sitting back — a FRESH section, entering.
    rec.mark('restore');
    await live.press('Enter');
    expect(await live.until(() => live.frames().join(';') === 'parliament:committed;hand:browse' && sees(`${STAGE} .con-hand`), 15_000, 100),
      `the way back leads to the answer · frames ${live.frames().join(';')} · bar «${live.bar()}»`).to.equal(true);
    await live.advance(1_500);
    // A discards on the restored step — and the step goes WITH its answer (L2's limit).
    rec.mark('answer');
    await t.aUntilAnswered('⑦′ the restored step');
    expect(await live.until(() => !handStands(live), 15_000, 100),
      `the step leaves with its answer · frames ${live.frames().join(';')} · parked ${parked(live)}`).to.equal(true);
    rec.mark('rest');
    await theRestToResults(t);
    rec.stop();

    // ── ① WHAT THE PROBE COUNTED. The record as the e2e probe stood: body-less samples exist on this road — and every
    // one of them is the RESTORED SECTION's entrance pose (its own inline `visibility: hidden`), never a body emptied
    // inside a section on screen; before the way back (⑦, the second take — main's whole road) there is none at all.
    const t0 = rec.samples[0].at;
    const told = (s: BodySample): string => `${s.mark} +${s.at - t0}ms ${s.stage}/${s.step} [${s.sectionPose}] {${s.members}} ${s.frames}`;
    const asItStood = rec.samples.filter((s) => s.emptyAsItStood);
    expect(rec.samples.slice(0, beforeTheWayBack).filter((s) => s.emptyAsItStood).map(told), 'before the way back the body never read empty').to.deep.equal([]);
    expect(asItStood.length, `the e2e probe as it stood counts the way back (CI: «Expected 0, Received 1») — ${asItStood.map(told).join(' · ')}`).to.be.greaterThan(0);
    expect(asItStood.filter((s) => !(s.mark === 'restore' && !s.sectionShown && /visibility:hidden/.test(s.sectionPose))).map(told),
      'every body-less sample is the restored section\'s own entrance pose').to.deep.equal([]);
    expect(rec.samples.filter((s) => s.empty).map(told), 'inside a painted section the body never stood empty').to.deep.equal([]);
    // …and the section did stand painted with its body after the entrance (the probe judged the way back, it did not skip it).
    expect(rec.samples.some((s) => s.mark === 'restore' && s.sectionShown && !s.emptyAsItStood && s.stage === 'reward'),
      'the restored section stood painted with its body').to.equal(true);
    // …and on the LIVE page the judgement still sees a body emptied inside a painted section: the results' stage taken
    // out of the flow (what a `v-show` writes) with the table yielded under it reads empty — the claim is not vacuous.
    const stage = pageWindow().document.querySelector('.con-parl__stage') as HTMLElement | null;
    expect(stage, 'the results stand on the section\'s stage').to.not.equal(null);
    const display = stage!.style.display;
    stage!.style.display = 'none';
    const emptied = readBody(live.frames().join(';'));
    stage!.style.display = display;
    expect({sectionShown: emptied.sectionShown, empty: emptied.empty}, `the live control — ${emptied.members}`).to.deep.equal({sectionShown: true, empty: true});
  });

  /*
   * L2's LIMIT, BY ANOTHER DOOR — issue #186 as CI first saw it (run 46024305542, on main): the hand stands as the
   * sitting's step on a pair's discard and the answer lands over the API (as the e2e answers the rest of the pairs). The
   * step stayed — «a question that stands as a step keeps it» read the sitting's NEXT take as the hand's own — through
   * the take, the last discard and the sitting's own gate: `[sitting stall] blue: wf=option phase=done … data-sit-stage=
   * reward data-sit-step=received … stage>con-hand … wsFrames ["parliament:committed@…", "hand:browse"]` for 90 s. The
   * step goes with its question; the host's next step is the host's.
   */
  it('the discard answered by ANOTHER door while its step stands: the step leaves with its question, the sitting reaches its results', async () => {
    const t = await standOnTheFirstDiscard();
    await t.aUntilAnswered('⑦ the first discard');
    await t.aUntilDiscard('the second pair\'s take');
    await t.live.advance(1_500);
    const asked = server.seatTruth(t.viewer).promptId;
    await answerAsksAs(t.viewer, 1);
    expect(server.seatTruth(t.viewer).promptId, 'the API answered the discard').to.not.equal(asked);
    const left = await t.live.until(() => !handStands(t.live), 15_000, 100);
    const after = `frames ${t.live.frames().join(';')} · parked ${parked(t.live)} · bar «${t.live.bar()}» · the server asks ${server.seatTruth(t.viewer).waitingFor}`;
    // (The e2e's own road on, whatever stood — its stall is the field's symptom; the law is asserted after it.)
    await theRestToResults(t);
    expect(left, `the step leaves with its question · after the answer: ${after}`).to.equal(true);
  });

  /*
   * …AND WHILE THE STEP STANDS PARKED WITH ITS HOST: B folds the sitting with its hosted discard, the discard is answered
   * over the API meanwhile — the way back brings the SITTING back, never a step whose question is gone.
   */
  it('the discard answered by ANOTHER door while its step stands PARKED with the sitting: the way back brings the sitting without it', async () => {
    const t = await standOnTheFirstDiscard();
    await t.aUntilAnswered('⑦ the first discard');
    await t.aUntilDiscard('the second pair\'s take');
    await t.live.advance(1_500);
    await foldTheSitting(t.live);
    const asked = server.seatTruth(t.viewer).promptId;
    await answerAsksAs(t.viewer, 1);
    expect(server.seatTruth(t.viewer).promptId, 'the API answered the discard').to.not.equal(asked);
    await t.live.advance(3_000);
    const atTheDoor = `frames ${t.live.frames().join(';')} · parked ${parked(t.live)} · plate ${sees('.con-mandatory')} · bar «${t.live.bar()}»`;
    if (sees('.con-mandatory') && /Return to the sitting/.test(t.live.bar())) {
      await t.live.press('Enter');
    }
    expect(await t.live.until(() => sees('.con-parl') && kinds(t.live) === 'parliament', 15_000, 100),
      `the way back brings the sitting, never the answered step · at the door: ${atTheDoor} · now frames ${t.live.frames().join(';')} · parked ${parked(t.live)} · bar «${t.live.bar()}»`).to.equal(true);
    await theRestToResults(t);
  });

  // NO ROAD HERE RETURNS A FLOW BEAT's LOAN (#200 — `consoleMandatoryGate` § THE LOAN): judged on the pages' own journals.
  it('no road of the sitting\'s way back returned a flow beat\'s loan — the pages\' own journals, by cause class', () => {
    expect(loansReturned, 'a road the product serves files no `mandatory-gate/loan-returned`').to.deep.equal([]);
  });
});
