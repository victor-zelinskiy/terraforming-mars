import {expect} from 'chai';
import {readFileSync} from 'node:fs';

/**
 * THE SCREEN CENSUS WORKFLOW (.github/workflows/screen-census.yml) — a census, never a verdict, and never a pass of the
 * coverage ledger: its games are the Autopilot's pilot on the couch's layout, their screens read by the census, what
 * it saw filed by `findings.mjs from-census` against the baseline. The text is the contract — read here, so an edit
 * that quietly turns it into another Autopilot pass (a ledger, a gate) or a census that reads nothing is red.
 */
describe('the screen census workflow', () => {
  const workflow = readFileSync('.github/workflows/screen-census.yml', 'utf8');

  it('its name is the one the census findings tell a reader to run', () => {
    expect(workflow).to.match(/^name: Screen census$/m);
    expect(readFileSync('scripts/ci/findings.mjs', 'utf8')).to.contain('gh workflow run "Screen census"');
  });

  it('every game and the tour run UNDER the census, on the couch\'s layout, by the keyboard\'s hands', () => {
    expect(workflow.match(/TM_E2E_VISUAL_CENSUS: '1'/g), 'the games and the tour').to.have.length(2);
    expect(workflow).to.contain('TM_E2E_AUTOPILOT_PROFILE: tv');
    expect(workflow, 'a press is what re-reads a screen: the census listens for keys').to.contain('TM_E2E_AUTOPILOT_HANDS: keys');
    expect(workflow).to.contain('TM_E2E_AUTOPILOT_CAMPAIGN: ${{ matrix.campaign }}');
  });

  it('it is no pass of the coverage ledger and no verdict of the games', () => {
    expect(workflow, 'no coverage ledger is written').not.to.contain('TM_E2E_COVERAGE');
    expect(workflow, 'no gate of the Autopilot').not.to.match(/coverage-ledger|monkey-report|--gate/);
    expect(workflow.match(/continue-on-error: true/g), 'a red game or tour is not the census\'s verdict').to.have.length(2);
  });

  it('what it saw is filed by the census reader against the baseline', () => {
    expect(workflow).to.contain('findings.mjs from-census census --baseline tests/e2e/censusScreensBaseline.json --issue-states issue-states.json');
    expect(workflow).to.contain('findings.mjs file ci-findings-census.json');
    expect(workflow, 'the filer may write issues').to.match(/permissions:\s*\n\s*contents: read\s*\n\s*issues: write/);
  });
});
