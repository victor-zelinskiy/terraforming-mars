import {expect} from 'chai';
import type {Page} from '@playwright/test';
import {driverSends, sentByDriver} from '../e2e/censusHand';

describe('censusHand — whose hand presses', () => {
  it('the driver\'s dispatch is told from a spec\'s raw press at the very call, and never after it', async () => {
    const page = {} as Page;
    const heard: Array<boolean> = [];
    const press = async (): Promise<string> => {
      heard.push(sentByDriver(page)); // (what the wrapper of `keyboard.press` asks, before its first await)
      await Promise.resolve();
      heard.push(sentByDriver(page));
      return 'sent';
    };
    expect(await driverSends(page, press)).to.equal('sent');
    await press();
    expect(heard, 'the driver\'s call · its tail · a raw call').to.deep.equal([true, false, false, false]);
  });

  it('a dispatch that throws leaves no driver behind it', () => {
    const page = {} as Page;
    expect(() => driverSends(page, () => {
      throw new Error('closed');
    })).to.throw('closed');
    expect(sentByDriver(page)).to.equal(false);
  });
});
