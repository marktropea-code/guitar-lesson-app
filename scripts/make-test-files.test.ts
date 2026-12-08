/**
 * Writes test-files/demo-riff.gp from the demo riff. Run with: npm run make-test-files
 * (It's written as a Vitest file only so it can use the same TypeScript setup.)
 */
import * as alphaTab from '@coderline/alphatab';
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { convertAsciiTab } from '../src/music/asciiTab/convert';
import { DEMO_TAB } from '../src/music/demoRiff';

it('writes test-files/demo-riff.gp', () => {
  const result = convertAsciiTab(DEMO_TAB, { title: 'Demo riff', tempo: 90 });
  if (!result.ok) throw new Error(result.error);
  const importer = new alphaTab.importer.AlphaTexImporter();
  importer.initFromString(result.tex, new alphaTab.Settings());
  const score = importer.readScore();
  score.artist = 'Guitar Lesson App';
  const bytes = new alphaTab.exporter.Gp7Exporter().export(score, new alphaTab.Settings());
  writeFileSync(new URL('../test-files/demo-riff.gp', import.meta.url), bytes);
});

it('writes test-files/two-tracks-long.gp (for testing the track picker and scrolling)', () => {
  const result = convertAsciiTab(DEMO_TAB);
  if (!result.ok) throw new Error(result.error);
  const demoBars = result.tex.split('\n').slice(3).join('\n').replace(/\\ts \(4 4\) /g, '');
  const guitar = Array.from({ length: 10 }, () => demoBars).join(' |\n');
  const bass = Array.from({ length: 10 }, () => '5.3.1 | 0.4.1 | 3.3.1').join(' |\n');
  const tex = String.raw`\title "Two tracks, long" \tempo 110
\track "Lead guitar"
\ts (4 4) ${guitar}
\track "Bass"
\tuning (G2 D2 A1 E1)
\instrument 33
\ts (4 4) ${bass}`;
  const importer = new alphaTab.importer.AlphaTexImporter();
  importer.initFromString(tex, new alphaTab.Settings());
  const score = importer.readScore();
  if (score.tracks.length !== 2 || score.masterBars.length !== 30) throw new Error(`unexpected score: ${score.tracks.length} tracks, ${score.masterBars.length} bars`);
  const bytes = new alphaTab.exporter.Gp7Exporter().export(score, new alphaTab.Settings());
  writeFileSync(new URL('../test-files/two-tracks-long.gp', import.meta.url), bytes);
});
