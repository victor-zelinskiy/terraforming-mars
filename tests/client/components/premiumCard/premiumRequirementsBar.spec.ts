/*
 * PremiumRequirementsBar — the copper banner of a card's printed requirements. Here: what a PRODUCTION requirement stands on.
 * (The formula's other parts are held by `premiumCardViewModel.spec.ts` and the marks' own specs.)
 */
import {expect} from 'chai';
import {mount} from '@vue/test-utils';
import {globalConfig} from '../getLocalVue';
import {Resource} from '@/common/Resource';
import PremiumRequirementsBar from '@/client/components/premiumCard/PremiumRequirementsBar.vue';
import {normalizeRequirement} from '@/client/components/premiumCard/premiumCardViewModel';

describe('PremiumRequirementsBar — a production is drawn as a production', () => {
  const bar = (descriptor: Parameters<typeof normalizeRequirement>[0]) =>
    mount(PremiumRequirementsBar, {...globalConfig, props: {requirements: [normalizeRequirement(descriptor)]}});

  it('«steel production ≥ 1» wears the riveted plate — the bare icon said the STOCK; a tag and a scale do not', () => {
    expect(bar({production: Resource.STEEL, count: 1}).find('.pcard-req__socket').classes()).to.include('pcard-req__socket--prod');
    expect(bar({oxygen: 4}).find('.pcard-req__socket').classes()).to.not.include('pcard-req__socket--prod');
  });
});
