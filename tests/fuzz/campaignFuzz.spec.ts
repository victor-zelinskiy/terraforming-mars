import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {CampaignManager} from '../../src/server/campaign/CampaignManager';
import {SerializedCampaign} from '../../src/server/campaign/Campaign';
import {addCampaign, newReport, silenceEvictionNotes} from './engineFuzz';
import {campaignDraw} from './campaignDraw';
import {CampaignResult, playCampaign} from './campaignFuzz';

/*
 * WHOLE CAMPAIGNS (`campaignFuzz.ts`), from the creator's campaign to its finale: what a player does between missions
 * is chosen at random by the rules, and each judge of the campaign is shown the defect it is for.
 */
describe('campaignFuzz — a campaign is played whole, and what stands between its missions is judged', () => {
  /** (This spec's campaigns build every fifth view: what they are about is not the views.) */
  const play = (seed: number, limits: Parameters<typeof playCampaign>[1]) => playCampaign(seed, {viewEvery: 5, ...limits});

  let unsilence = () => {};
  const log = console.log;
  before(() => {
    unsilence = silenceEvictionNotes();
    // (A mission's end is marked for eviction by its game's own random id.)
    console.log = (...args: Array<unknown>) => {
      if (!String(args[0]).startsWith('Marking g')) {
        log(...args);
      }
    };
  });
  after(async () => {
    await new Promise((resolve) => setImmediate(resolve));
    console.log = log;
    unsilence();
  });

  let played: Array<CampaignResult> = [];

  it('campaigns of both reward modes reach their finale, with every mission judged', async () => {
    // (One campaign of each mode: the first of these seeds with the shortest route, and two people to bid for tenders.)
    const shortest = (rewardMode: 'titles' | 'tenders') => Array.from({length: 60}, (_, i) => campaignDraw(1200000 + i))
      .find(({table, options}) => options.rewardMode === rewardMode && options.missionCount === 3 && table.humans === 2)!.table.seed;
    played = [await play(shortest('titles'), {reload: 2}), await play(shortest('tenders'), {reload: 2})];
    for (const campaign of played) {
      const told = `seed ${campaign.seed}: ${JSON.stringify(campaign.violations)} · ${JSON.stringify(campaign.refusals)}`;
      expect(campaign.violations, told).to.deep.eq([]);
      expect(campaign.missions.flatMap((mission) => mission.violations.map((violation) => violation.key)), told).to.deep.eq([]);
      expect(campaign.finished, told).to.eq(true);
      expect(campaign.missions.length, `${told}: every mission is played`).to.eq(campaign.options.missionCount);
      expect(campaign.missions.every((mission) => mission.end === 'ended'), told).to.eq(true);
      expect(campaign.choices.restarts, 'a server restarted before every mission').to.eq(campaign.missions.length);
    }
    expect(played.map((campaign) => campaign.options.rewardMode).sort(), 'both reward modes').to.deep.eq(['tenders', 'titles']);
    expect(played.some((campaign) => campaign.choices.bids > 0), 'a bid was taken').to.eq(true);
    expect(played.some((campaign) => campaign.choices.cards > 0), 'cards were carried over').to.eq(true);
  }).timeout(120_000);

  /*
   * A CAMPAIGN IS JUDGED AS CLOSELY AS ITS RUN ASKS (the proof of the night on CI, 46527234058 and 46527250486): its
   * missions built one view in five whatever the run asked, and the gate, which asks a night for the view before EVERY
   * answer, would have been red for it every night — while what it was asked to judge there was not judged.
   */
  it('a campaign builds the seat\'s whole view as often as its run asks — before every answer, when nothing is asked', async () => {
    const closely = async (viewEvery?: number) => {
      const campaign = await playCampaign(1200002, viewEvery === undefined ? {} : {viewEvery});
      return campaign.missions.map((mission) => [mission.views, mission.steps] as const);
    };
    for (const missions of [await closely(1), await closely()]) {
      expect(missions).to.have.length(5);
      for (const [views, steps] of missions) {
        expect(views, `${steps} answers`).to.eq(steps);
      }
    }
    for (const [views, steps] of await closely(5)) {
      expect(views).to.be.lessThan(steps / 4);
    }
  }).timeout(120_000);

  it('…and the long run, and the replay of its classes, ask their own of it', () => {
    const longRun = fs.readFileSync(path.join(__dirname, 'engineFuzz.spec.ts'), 'utf8');
    expect(longRun).to.contain('playCampaign(firstSeed + i, {maxSteps, reload: reloadEvery, viewEvery})');
    expect(longRun).to.match(/playCampaign\(Number\(campaignSeed\), \{reload: [^}]*\}\)/);
    expect(longRun.split('playCampaign(').length - 1, 'every call is one of the two').to.eq(2);
  });

  it('a report counts a campaign with its missions — and a class of one says it is a campaign\'s', () => {
    const report = newReport();
    const broken: CampaignResult = {...played[1], violations: [{key: 'K-launch|planted', invariant: 'K-launch', what: 'planted', mission: 1}]};
    addCampaign(report, broken);
    expect(report.games).to.eq(played[1].missions.length);
    expect(report.campaigns).to.deep.include({played: 1, finished: 1, missions: played[1].missions.length, restarts: played[1].choices.restarts, bids: played[1].choices.bids});
    const [found] = report.classes;
    expect([found.key, found.campaign, found.firstSeed]).to.deep.eq(['K-launch|planted', true, played[1].seed]);
  });

  it('a campaign the manager refuses to make is a refusal with nothing played — and the longest route reaches its finale', async () => {
    // (The first of these seeds whose table has too few corporations for its route, and one of six missions.)
    const refused = await play(1300006, {});
    expect([refused.refused, refused.missions.length, refused.violations]).to.deep.eq([true, 0, []]);
    expect(Object.keys(refused.refusals).join(' · ')).to.include('the creation: Not enough unique corporations');

    const longest = Array.from({length: 60}, (_, i) => campaignDraw(1300000 + i))
      .find(({table, options}) => options.missionCount === 6 && table.humans === 2 && table.options.automa === undefined)!.table.seed;
    const six = await play(longest, {});
    expect([six.missions.length, six.finished, six.violations], `seed ${longest}`).to.deep.eq([6, true, []]);
  }).timeout(120_000);

  it('a legacy tender is activated on the step before the finale, and its campaign reaches it', async () => {
    // (Seldom: the seat has to win one, and to come to that step with a card — or a played prelude — its place could
    // take. One campaign in seventy of the tenders mode, 2026-11-30. A draw that changes this one needs another seed.)
    const campaign = await play(1500301, {});
    expect([campaign.choices.tenders, campaign.finished, campaign.violations, campaign.missions.length]).to.deep.eq([1, true, [], 4]);
  }).timeout(60_000);

  // (Until 2026-11-30 the second was refused at its first launch — «This game no longer exists»: the end of a mission
  // purged every game of the in-memory database, whatever its age, and the one loader of all the specs kept their
  // names. A class a campaign named could not be replayed beside another — and a control that played its campaign again
  // judged a refused launch.)
  it('the same campaign played twice in one process is the same campaign — a server of its own each time', async () => {
    const told = (campaign: CampaignResult) => ({
      missions: campaign.missions.map((mission) => [mission.steps, mission.end]), choices: campaign.choices,
      refusals: campaign.refusals, finished: campaign.finished, violations: campaign.violations,
    });
    const first = told(await play(1200002, {}));
    expect(first.finished).to.eq(true);
    expect(told(await play(1200002, {}))).to.deep.eq(first);
  }).timeout(60_000);

  describe('controls — a planted defect of the campaign is named', () => {
    const manager = CampaignManager.prototype as unknown as Record<'launchBlockersOf' | 'commitMissionResult' | 'launchMission' | 'load' | 'submitCarryover', (...args: Array<never>) => unknown>;
    async function planted(name: keyof typeof manager, defect: (real: (...args: Array<never>) => unknown) => (this: unknown, ...args: Array<never>) => unknown, seed = 1200002) {
      const real = manager[name];
      manager[name] = defect(real);
      try {
        return await play(seed, {});
      } finally {
        manager[name] = real;
      }
    }

    it('K-launch — a mission blocked with every choice made', async () => {
      const campaign = await planted('launchBlockersOf', () => () => ['A planted block']);
      expect(campaign.violations.map((violation) => violation.key)).to.deep.eq(['K-launch|A planted block']);
      expect(campaign.missions).to.have.length(0);
    }).timeout(30_000);

    it('K-throw — the manager threw a program\'s error; a refusal in its own words is none', async () => {
      const threw = await planted('launchMission', () => () => Promise.reject(new TypeError('a planted throw')));
      expect(threw.violations.map((violation) => violation.key)).to.deep.eq(['K-throw|the launch|TypeError']);
      const refused = await planted('launchMission', () => () => Promise.reject(new Error('Only the campaign creator can launch the mission')));
      expect(refused.violations.map((violation) => violation.key)).to.deep.eq(['K-launch|refused']);
    }).timeout(30_000);

    it('K-uncommitted — a mission that is over and never reaches the campaign', async () => {
      const campaign = await planted('commitMissionResult', () => () => Promise.resolve());
      expect(campaign.violations.map((violation) => violation.key)).to.deep.eq(['K-uncommitted|missionActive']);
      expect(campaign.missions, 'the first mission was played').to.have.length(1);
    }).timeout(60_000);

    it('K-choice — the cards carried over are refused whatever a seat chooses', async () => {
      const campaign = await planted('submitCarryover', () => () => Promise.reject(new Error('A planted refusal')));
      expect(campaign.violations.map((violation) => violation.key)).to.include('K-choice|carryover');
      expect(campaign.missions, 'the mission before the choice was played').to.have.length(1);
    }).timeout(60_000);

    it('K-choice — the bidding waits for a seat that has nobody to bid', async () => {
      // (The planted defect: while a bidding is open, the mission behind it knows no players.)
      const tenders = played.find((campaign) => campaign.options.rewardMode === 'tenders')!.seed;
      const campaign = await planted('load', (real) => async function(this: unknown, ...args: Array<never>) {
        const document = await real.apply(this, args) as SerializedCampaign | undefined;
        if (document?.bidding === undefined || document.bidding.done) {
          return document;
        }
        return {...document, missions: document.missions.map((mission, i) => i === document.pointer - 1 ? {...mission, playerIds: undefined} : mission)};
      }, tenders);
      expect(campaign.violations.map((violation) => violation.key)).to.include('K-choice|bidding');
    }).timeout(60_000);

    it('K-unfinished — the last mission is committed and the campaign goes on', async () => {
      const campaign = await planted('load', (real) => async function(this: unknown, ...args: Array<never>) {
        const document = await real.apply(this, args) as SerializedCampaign | undefined;
        return document?.phase === 'finished' ? {...document, phase: 'interlude'} : document;
      });
      expect(campaign.violations.map((violation) => violation.key)).to.deep.eq(['K-unfinished|interlude']);
      expect([campaign.missions.length, campaign.finished]).to.deep.eq([campaign.options.missionCount, false]);
    }).timeout(60_000);

    it('K-restart — a fresh server has another campaign', async () => {
      // (The planted defect is of the RESTART alone: the first read after it finds one word more than was kept.)
      const statics = CampaignManager as unknown as {resetForTesting: () => void};
      const reset = statics.resetForTesting;
      let fresh = false;
      statics.resetForTesting = () => {
        reset.call(CampaignManager);
        fresh = true;
      };
      try {
        const campaign = await planted('load', (real) => async function(this: unknown, ...args: Array<never>) {
          const document = await real.apply(this, args) as object | undefined;
          if (!fresh || document === undefined) {
            return document;
          }
          fresh = false;
          return {...document, planted: true};
        });
        expect(campaign.violations.map((violation) => violation.key)).to.include('K-restart|.planted');
      } finally {
        statics.resetForTesting = reset;
      }
    }).timeout(60_000);
  });
});
