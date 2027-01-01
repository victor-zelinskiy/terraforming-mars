import {expect} from 'chai';
import {EXPANSIONS} from '@/common/cards/GameModule';
import {expansionArtUrl} from '@/client/components/expansionArt';
import {expansionIconUrl as menuIcon} from '@/client/components/mainMenu/expansionMeta';
import {expansionIconUrl as stampIcon} from '@/client/components/premiumCard/premiumCardIcons';

/** The expansions the product is made of (CLAUDE.md § Premium-subsystem scope). */
const PRODUCT = ['corpera', 'promo', 'venus', 'colonies', 'prelude', 'prelude2', 'ares', 'deltaProject', 'turmoil', 'turmoilRedux'] as const;

describe('the emblem of an expansion', () => {
  it('every expansion has one', () => {
    for (const expansion of EXPANSIONS) {
      expect(expansionArtUrl(expansion), expansion).to.be.a('string');
    }
    expect(expansionArtUrl('base'), 'the base game has none').to.equal(undefined);
  });

  it('those of the product are drawn — a picture of 80 px is not stood beside them', () => {
    for (const expansion of PRODUCT) {
      expect(expansionArtUrl(expansion), expansion).to.match(/\/premium\/\w+\.svg$/);
    }
  });

  it('the menus and the stamp on a card show the same one', () => {
    for (const expansion of EXPANSIONS) {
      expect(menuIcon(expansion), expansion).to.equal(stampIcon(expansion));
    }
  });
});
