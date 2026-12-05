import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {keptFrames, LumaFrame, paintedFrames, perSecond, readBrightness, swingTable} from '../e2e/lumaSwings';

const red = JSON.parse(fs.readFileSync(path.join(__dirname, 'finaleLumaRedPush9.json'), 'utf8')) as {t: Array<number>, luma: Array<number>};

/*
 * THE READING BEHIND THE FINALE'S K TEST (`tests/e2e/lumaSwings.ts`): what of a screencast's luma series is the scene's
 * light. The pump's empty frames (black, or a degenerate bitmap of a few pixels) are never the scene's; a frame the NEXT
 * painted frame takes back is the renderer's (on the box: the score numbers gone from one painted frame under load,
 * every number standing in the DOM) — read as what the two keep, and NAMED; a change two painted frames keep is light.
 */
describe('the finale\'s brightness reading — a swing is light two painted frames keep; a frame taken back is named', () => {
  const redSeries: Array<LumaFrame> = red.t.map((t, i) => ({t, luma: red.luma[i]}));
  /** A flat series at `luma`, 60 fps, `ms` long, every bitmap whole. */
  const flat = (luma: number, ms: number): Array<LumaFrame> => Array.from({length: Math.round(ms / 16.7)}, (_, i) => ({t: Math.round(i * 16.7), luma, w: 960}));

  it('push 9\'s red: read frame by frame it is densest 7 — read as two frames keep it, the eight one-frame dips are named and calm', () => {
    expect(swingTable(paintedFrames(redSeries).series).T1, 'control — the series IS the red').to.deep.equal({swings: 12, perSec: 7});
    const reading = readBrightness(redSeries);
    expect(reading.spikes.map((s) => s.t), 'the eight frames the next frame took back').to.deep.equal([2450, 2667, 3367, 4750, 6200, 6383, 6733, 6900]);
    for (const spike of reading.spikes) {
      expect(spike.by, `t=${spike.t}: darker than what its neighbours kept`).to.be.within(-3.6, -1.9);
    }
    expect(reading.table.T1.perSec, 'what the scene\'s light did').to.be.at.most(1);
  });

  it('a pulse two painted frames keep is light: four a second of them stay a red, unnamed', () => {
    // 2-frame pulses of +2 luma every 250 ms.
    const series = flat(36, 2000).map((f, i) => (i % 15 === 7 || i % 15 === 8 ? {...f, luma: 38} : f));
    const reading = readBrightness(series);
    expect(reading.spikes, 'nothing taken back').to.deep.equal([]);
    expect(reading.table.T1.perSec, 'counted whole').to.be.greaterThan(3);
  });

  it('a frame off its two neighbours is taken back whatever its sign, and named with how far it stood off', () => {
    const series = flat(36, 600);
    series[10] = {...series[10], luma: 39};
    series[20] = {...series[20], luma: 33};
    const kept = keptFrames(series);
    expect(kept.spikes.map((s) => [s.t, s.by])).to.deep.equal([[series[10].t, 3], [series[20].t, -3]]);
    expect(kept.series.every((f) => f.luma === 36), 'read as what the two keep').to.equal(true);
    expect(kept.series.map((f) => f.t), 'every frame stays, in its place').to.deep.equal(series.map((f) => f.t));
  });

  it('the pump\'s black frames are dropped and counted apart, never named or swung on', () => {
    const series = flat(36, 600).map((f, i) => (i % 9 === 4 ? {...f, luma: 0} : f));
    const reading = readBrightness(series);
    expect(reading.empty).to.equal(4);
    expect(reading.spikes).to.deep.equal([]);
    expect(reading.table['T0.5']).to.deep.equal({swings: 0, perSec: 0});
  });

  it('a DEGENERATE frame (a bitmap of a few pixels) is the pump\'s by its SIZE — even one whose pixels read as bright as the scene', () => {
    // The box's CI-like profile: ≈ 20 % of the frames 8 × 5; most read dark, the odd one read 29.4 on a 34.45 scene.
    const series = flat(34.45, 600).map((f, i) => {
      if (i === 10) {
        return {...f, luma: 29.4, w: 8};
      }
      return i % 6 === 3 ? {...f, luma: 3.1, w: 8} : f;
    });
    const painted = paintedFrames(series);
    expect(painted.series.every((f) => f.w === 960), 'only whole bitmaps are the scene').to.equal(true);
    expect(painted.empty).to.equal(series.filter((f) => f.w === 8).length);
    expect(keptFrames(painted.series).spikes, 'nothing to take back: it was never a frame of the scene').to.deep.equal([]);
    // …while the same frame read by its luma alone (no width known) stands in the series and is taken back.
    const byLuma = paintedFrames(series.map(({t, luma}) => ({t, luma}))).series;
    expect(keptFrames(byLuma).spikes.map((s) => s.t)).to.deep.equal([series[10].t]);
  });

  it('the densest second counts the most times inside any one window', () => {
    expect(perSecond([0, 100, 200, 1150, 1200, 1250, 1300])).to.equal(4);
    expect(perSecond([])).to.equal(0);
  });
});
