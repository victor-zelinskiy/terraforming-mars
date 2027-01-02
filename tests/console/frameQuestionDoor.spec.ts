import {expect} from 'chai';
import {computed, ref} from 'vue';
import {frameQuestionDoorReads, openFrameQuestionDoor, registerFrameQuestionDoor, resetFrameQuestionDoors} from '@/client/console/frameQuestionDoor';

/*
 * THE QUESTION DOOR (ledger HC — the chairman quest riding the vote's answer, 2026-11-07): a conclusion HELD for the
 * frame's own question is a hand-over, never a dead end. The frame that owns the question registers ONE door; the
 * shell opens it on the hold; a frame with no door is named, never waited on in silence.
 */
describe('frameQuestionDoor', () => {
  afterEach(resetFrameQuestionDoors);

  it('a frame with no door answers `no-door` — the shell names the hold', () => {
    expect(openFrameQuestionDoor('parliament')).eq('no-door');
  });

  it('the door says whether its surface serves the question now', () => {
    let serves = true;
    let opened = 0;
    registerFrameQuestionDoor('parliament', () => {
      opened++;
      return serves;
    }, () => '');
    expect(openFrameQuestionDoor('parliament')).eq('served');
    serves = false;
    expect(openFrameQuestionDoor('parliament')).eq('refused');
    expect(opened).eq(2);
    expect(openFrameQuestionDoor('hand'), 'a door belongs to ONE kind').eq('no-door');
  });

  it('a retract takes only ITS door — a remount that registered first is never dropped by the old instance leaving', () => {
    const stopOld = registerFrameQuestionDoor('parliament', () => false, () => '');
    const stopNew = registerFrameQuestionDoor('parliament', () => true, () => '');
    stopOld();
    expect(openFrameQuestionDoor('parliament'), 'the new instance keeps its door').eq('served');
    stopNew();
    expect(openFrameQuestionDoor('parliament')).eq('no-door');
  });

  /*
   * A REFUSAL STANDS ON WHAT THE DOOR READS (the gate's dense3, 2027-01-02): the shell asks in the flush a view arrives in, a Vapor child takes its props later
   * in that flush, and the door answers of the view before. What it reads is a fact of the conclusion it refused — so its moving is heard.
   */
  it('what the door reads is heard by whoever owes the ending: the surface\'s own change, a door that comes, a door that goes', () => {
    const begun = ref(false);
    const reads = computed(() => frameQuestionDoorReads('parliament'));
    expect(reads.value, 'no door').eq('');
    const stop = registerFrameQuestionDoor('parliament', () => begun.value, () => `begun:${begun.value}`);
    expect(reads.value).eq('begun:false');
    begun.value = true;
    expect(reads.value).eq('begun:true');
    stop();
    expect(reads.value).eq('');
  });
});
