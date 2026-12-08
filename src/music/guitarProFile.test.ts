import * as alphaTab from '@coderline/alphatab';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { convertAsciiTab } from './asciiTab/convert';
import { DEMO_TAB } from './demoRiff';

/**
 * test-files/demo-riff.gp is our own demo riff saved as a Guitar Pro 7 file (made with
 * `npm run make-test-files`). This checks alphaTab reads it back with the same notes, so the
 * "Open file" path is exercised too.
 */
describe('Guitar Pro test file', () => {
  it('opens and has the same notes as the demo riff', () => {
    const bytes = new Uint8Array(readFileSync(new URL('../../test-files/demo-riff.gp', import.meta.url)));
    const score = alphaTab.importer.ScoreLoader.loadScoreFromBytes(bytes, new alphaTab.Settings());
    const result = convertAsciiTab(DEMO_TAB);
    if (!result.ok) throw new Error(result.error);
    const importer = new alphaTab.importer.AlphaTexImporter();
    importer.initFromString(result.tex, new alphaTab.Settings());
    const fromTab = importer.readScore();

    const describe = (s: alphaTab.model.Score) =>
      s.tracks[0].staves[0].bars.flatMap((b) => b.voices[0].beats.map((beat) => beat.notes.map((n) => `${n.fret}.${n.string}`).join('+')));
    expect(describe(score)).toEqual(describe(fromTab));
    expect(score.title).toBe('Demo riff');
  });
});
