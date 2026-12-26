import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A DECISION SET ASIDE KEEPS WHAT THE PLAYER LAID OUT (`src/client/console/promptDraft.ts`).
 *
 * Every surface the shell can set aside (`ConsoleShell.vue`: a component with a `@defer` binding) either keeps the
 * player's layout across the round trip in the ONE store, or says, with evidence this file can read, why it needs
 * none. The bottle's `replayDraftSurvivesSetAside` walked the hole by the player's keys: a loss's marks and the
 * thresholds' steps were gone when the player came back, because those surfaces stand under a `v-if`.
 *
 * Read off the sources:
 *  ① every deferrable surface of the shell is a KEEPER or an EXEMPTION, and its source file is found by its import;
 *  ② a keeper both RECALLS (`recallPromptDraft<…>('<id>'` / `recallPromptDraft('<id>'`) and REMEMBERS
 *    (`rememberPromptDraft('<id>'`), under ONE id of its own: two surfaces on one id would overwrite each other;
 *  ③ an exemption's evidence holds: the mechanism it names is in its source (`uses`), or its only state is the refs it
 *    lists (`onlyRefs` — a surface one press answers, with nothing laid out);
 *  ④ no exemption names a surface the shell no longer sets aside (a stale row hides the next one);
 *  ⑤ A DRAFT NEVER UNDOES A SAFE FLOOR: the task host's stepper re-opens a conversion and the Hydronetwork move at their
 *    safe floor after a set-aside too (a dialed spend is never carried into a resume — `console-energy-conversion-prompt`,
 *    which the first union of this store turned red); only a bare amount gets its dial back.
 */
const SHELL = 'src/client/components/console/ConsoleShell.vue';

type Exemption = {why: string, uses?: string, onlyRefs?: ReadonlyArray<string>};
/** The surfaces that need no draft here — each with what this file checks. */
export const EXEMPT: Readonly<Record<string, Exemption>> = {
  ConsoleDeckPick: {why: 'a parked batch keeps its picks and cursor in its own store (`deckPick/consoleDeckPick.ts` · `takeDeckPickDraft`)', uses: 'takeDeckPickDraft('},
  ConsoleDraftWorkspace: {why: 'the draft keeps its picks in its own store (`draft/consoleDraftFlow.ts` · `recallDraftPicks`)', uses: 'recallDraftPicks('},
  ConsoleStartScene: {why: 'a set-aside never unmounts it: it stays mounted and YIELDS (`yielded`)', uses: ':style="yielded ? YIELDED_STYLE : undefined"'},
  ConsoleEffectDecision: {why: 'one press answers it; the focus it would lose has its own store (`effectDecisionState`)', uses: 'rememberDecisionFocus('},
  ConsoleGovernmentSupport: {why: 'one press answers it: nothing is laid out, only a cursor', onlyRefs: ['focusIdx', 'submitting']},
};

/** The deferrable surfaces of the shell: every `<ConsoleX …>` tag that carries a `@defer` binding, with its import. */
export function deferrableSurfaces(shell: string): Array<{name: string, file: string | undefined}> {
  const names = new Set<string>();
  for (const tag of shell.matchAll(/<(Console[A-Za-z]+)\b([^>]*)>/g)) {
    if (/\s@defer=/.test(tag[2])) {
      names.add(tag[1]);
    }
  }
  return [...names].sort().map((name) => {
    const imported = new RegExp(`^import ${name} from '@/(client/[^']+\\.vue)';$`, 'm').exec(shell);
    return {name, file: imported === null ? undefined : `src/${imported[1]}`};
  });
}

/** THE VERDICT (pure): every rule broken, named. `read` returns a source by its repo path (undefined: no such file). */
export function promptDraftVerdict(shell: string, read: (file: string) => string | undefined, exempt: Readonly<Record<string, Exemption>> = EXEMPT): Array<string> {
  const out: Array<string> = [];
  const surfaces = deferrableSurfaces(shell);
  const ids = new Map<string, string>();
  for (const {name, file} of surfaces) {
    const src = file === undefined ? undefined : read(file);
    if (src === undefined) {
      out.push(`① ${name}: its source is not found by its import (${file ?? 'no import'})`);
      continue;
    }
    const row = exempt[name];
    if (row !== undefined) {
      if (row.uses !== undefined && !src.includes(row.uses)) {
        out.push(`③ ${name}: exempt because ${row.why} — but \`${row.uses}\` is not in its source`);
      }
      if (row.onlyRefs !== undefined) {
        const refs = [...src.matchAll(/^const ([A-Za-z]+) = (?:ref|shallowRef|pressState)\b/gm)].map((m) => m[1]).sort();
        if (refs.join(',') !== [...row.onlyRefs].sort().join(',')) {
          out.push(`③ ${name}: exempt because ${row.why} — but its state is now ${refs.join(', ')}: lay its draft out here or name it`);
        }
      }
      continue;
    }
    const recalled = /recallPromptDraft(?:<[^(]*>)?\('([A-Za-z]+)'/.exec(src)?.[1];
    const remembered = /rememberPromptDraft\('([A-Za-z]+)'/.exec(src)?.[1];
    if (recalled === undefined || remembered === undefined) {
      out.push(`② ${name}: a set-aside unmounts it and it ${recalled === undefined ? 'recalls' : 'remembers'} no draft — the player comes back to an empty layout (\`promptDraft.ts\`)`);
      continue;
    }
    if (recalled !== remembered) {
      out.push(`② ${name}: recalls '${recalled}' but remembers '${remembered}' — one id per surface`);
      continue;
    }
    const other = ids.get(recalled);
    if (other !== undefined) {
      out.push(`② ${name} and ${other} keep their drafts under one id '${recalled}' — they would overwrite each other`);
    }
    ids.set(recalled, name);
  }
  const live = new Set(surfaces.map((s) => s.name));
  for (const name of Object.keys(exempt)) {
    if (!live.has(name)) {
      out.push(`④ the exemption ${name} names a surface the shell no longer sets aside — retire the row`);
    }
  }
  return out;
}

/** ⑤ (pure): the task host restores its stepper's value only off a safe floor, and the floor names both spends. */
export function safeFloorVerdict(taskHost: string): Array<string> {
  const out: Array<string> = [];
  const floor = /const safeFloor = ([^;]+);/.exec(taskHost)?.[1] ?? '';
  if (!/conversion !== undefined/.test(floor) || !/'deltaProject'/.test(floor)) {
    out.push('⑤ the task host\'s `safeFloor` no longer names both safe floors (a conversion, the Hydronetwork move)');
  }
  if (!/value\.value = \(safeFloor \? undefined : kept\?\.value\) \?\? init;/.test(taskHost)) {
    out.push('⑤ the task host restores its stepper\'s value from a draft without the safe floor — a dialed spend carried into a resume');
  }
  return out;
}

const readRepo = (file: string): string | undefined => {
  const full = path.resolve(file);
  return fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : undefined;
};

describe('a decision set aside keeps what the player laid out (promptDraft)', () => {
  it('every surface the shell can set aside keeps its draft in the one store, or says why it needs none', () => {
    const shell = readRepo(SHELL) ?? '';
    const surfaces = deferrableSurfaces(shell);
    expect(surfaces.length, 'the shell\'s deferrable surfaces are found (the reader still reads the shell)').to.be.at.least(10);
    expect(promptDraftVerdict(shell, readRepo)).deep.eq([]);
  });

  it('a draft never undoes a safe floor — the task host\'s conversion and Hydronetwork move re-open at it (⑤, with its controls)', () => {
    expect(safeFloorVerdict(readRepo('src/client/components/console/ConsoleTaskHost.vue') ?? '')).deep.eq([]);
    const good = 'const safeFloor = amountModel?.conversion !== undefined || wf.value?.type === \'deltaProject\';\n  value.value = (safeFloor ? undefined : kept?.value) ?? init;';
    expect(safeFloorVerdict(good), 'the control\'s own good source').deep.eq([]);
    expect(safeFloorVerdict(good.replace(' || wf.value?.type === \'deltaProject\'', '')), 'a floor that forgot the Hydronetwork move').has.length(1);
    expect(safeFloorVerdict(good.replace('(safeFloor ? undefined : kept?.value) ?? init', 'kept?.value ?? init')), 'a value restored with no floor').has.length(1);
  });

  it('CONTROLS — a new surface with no draft, a keeper that only recalls, two keepers on one id, a broken exemption, a stale row: each is red', () => {
    const keeper = (id: string) => `recallPromptDraft<X>('${id}', q); rememberPromptDraft('${id}', q, v);`;
    const files: Record<string, string> = {
      'src/client/A.vue': keeper('a'),
      'src/client/B.vue': `recallPromptDraft<X>('b', q);`,
      'src/client/C.vue': keeper('a'),
      'src/client/D.vue': 'nothing kept',
      'src/client/E.vue': 'const focusIdx = ref(0);\nconst submitting = ref(false);\nconst picks = ref([]);\n',
    };
    const shellOf = (names: ReadonlyArray<string>) => names.map((n) => `<Console${n} v-if="x" @defer="onTaskDefer" />\nimport Console${n} from '@/client/${n}.vue';`).join('\n');
    const read = (file: string) => files[file];
    const rule = (out: ReadonlyArray<string>, n: string) => out.filter((line) => line.startsWith(n)).length;
    expect(promptDraftVerdict(shellOf(['A']), read, {}), 'a keeper alone is green').deep.eq([]);
    expect(rule(promptDraftVerdict(shellOf(['A', 'D']), read, {}), '②'), 'a new surface with no draft').eq(1);
    expect(rule(promptDraftVerdict(shellOf(['B']), read, {}), '②'), 'a keeper that only recalls').eq(1);
    expect(rule(promptDraftVerdict(shellOf(['A', 'C']), read, {}), '②'), 'two keepers on one id').eq(1);
    expect(rule(promptDraftVerdict(shellOf(['D']), read, {ConsoleD: {why: 'w', uses: 'takeDraft('}}), '③'), 'an exemption whose mechanism is gone').eq(1);
    expect(rule(promptDraftVerdict(shellOf(['E']), read, {ConsoleE: {why: 'w', onlyRefs: ['focusIdx', 'submitting']}}), '③'), 'a one-press surface that grew a layout').eq(1);
    expect(rule(promptDraftVerdict(shellOf(['A']), read, {ConsoleGone: {why: 'w'}}), '④'), 'a stale exemption').eq(1);
    expect(rule(promptDraftVerdict(`<ConsoleZ @defer="d" />`, read, {}), '①'), 'a surface whose source is not found').eq(1);
  });
});
