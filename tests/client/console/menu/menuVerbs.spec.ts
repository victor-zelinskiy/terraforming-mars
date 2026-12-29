import {expect} from 'chai';
import {effectScope, ref} from 'vue';
import {menuVerbs, speakMenuVerbs} from '@/client/console/menu/menuVerbs';

/** The menu's one bar prints the verbs of the window on top — said by the window, live, for as long as it stands. */
describe('menuVerbs — a menu window says its own verbs to the bar', () => {
  const labels = () => menuVerbs.value?.map((v) => v.label);

  it('nobody speaks → undefined; a window speaks while it stands; the one over it speaks first, and the one under it again after', () => {
    expect(labels(), 'the host prints its own').to.eq(undefined);
    const [seat, friends] = [effectScope(), effectScope()];
    seat.run(() => speakMenuVerbs(() => [{control: 'back', label: 'Done'}]));
    expect(labels()).to.deep.eq(['Done']);
    friends.run(() => speakMenuVerbs(() => [{control: 'back', label: 'Cancel'}]));
    expect(labels()).to.deep.eq(['Cancel']);
    friends.stop();
    expect(labels()).to.deep.eq(['Done']);
    seat.stop();
    expect(labels()).to.eq(undefined);
  });

  it('a window that leaves from UNDER another takes only its own words; the verbs are read live', () => {
    const [under, over] = [effectScope(), effectScope()];
    const label = ref('Select');
    under.run(() => speakMenuVerbs(() => [{control: 'back', label: 'Done'}]));
    over.run(() => speakMenuVerbs(() => [{control: 'confirm', label: label.value}]));
    under.stop();
    expect(labels()).to.deep.eq(['Select']);
    label.value = 'Add';
    expect(labels()).to.deep.eq(['Add']);
    over.stop();
    expect(labels()).to.eq(undefined);
  });
});
