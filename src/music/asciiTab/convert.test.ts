import * as alphaTab from '@coderline/alphatab';
import { describe, expect, it } from 'vitest';
import { DEMO_TAB } from '../demoRiff';
import { convertAsciiTab, type ConvertOptions } from './convert';
import { parseAsciiTab, readTabLine } from './parse';
import { estimateUnitGap, forgiveSloppySpacing, snapLength, timeSignatureFor } from './rhythm';

/**
 * Convert some tab, then load the result with the real alphaTab, so every test also
 * proves alphaTab accepts what we produce. Returns the beats in a compact form:
 * "fret.string/length" (length in quarter notes), chords joined by "+", rests as "r".
 */
function load(text: string, options?: ConvertOptions) {
  const result = convertAsciiTab(text, options);
  if (!result.ok) throw new Error(result.error);
  const importer = new alphaTab.importer.AlphaTexImporter();
  importer.initFromString(result.tex, new alphaTab.Settings());
  const score = importer.readScore();
  const staff = score.tracks[0].staves[0];
  const stringCount = staff.tuning.length;
  const bars = staff.bars.map((bar) =>
    bar.voices[0].beats.map((beat) => {
      // alphaTab's beat length in quarter notes, including dots.
      const length = (4 / beat.duration) * (beat.dots ? 1.5 : 1);
      if (beat.isRest) return `r/${length}`;
      const notes = beat.notes
        .map((n) => `${n.isDead ? 'x' : n.fret}.${stringCount - n.string + 1}`)
        .sort((a, b) => Number(a.split('.')[1]) - Number(b.split('.')[1]));
      return `${notes.join('+')}/${length}`;
    }),
  );
  const notes = staff.bars.flatMap((b) => b.voices[0].beats.flatMap((beat) => beat.notes));
  const timeSignatures = score.masterBars.map((mb) => `${mb.timeSignatureNumerator}/${mb.timeSignatureDenominator}`);
  return { result, score, staff, bars, notes, timeSignatures };
}

describe('finding tab in pasted text', () => {
  it('recognises tab lines with and without string names', () => {
    expect(readTabLine('e|-----0-----|')?.label).toBe('e');
    expect(readTabLine('Eb|----3------')?.label).toBe('Eb');
    expect(readTabLine('|-----0-----|')?.label).toBeNull();
    expect(readTabLine('E-----0--3--')?.label).toBe('E');
  });

  it('ignores chord names, lyrics and titles', () => {
    expect(readTabLine('Am        G         F')).toBeNull();
    expect(readTabLine('Hello darkness my old friend')).toBeNull();
    expect(readTabLine('Intro')).toBeNull();
    expect(readTabLine('')).toBeNull();
  });

  it('reports a helpful error when there is no tab', () => {
    const result = convertAsciiTab('Just some words\nand chords: Am G C');
    expect(result.ok).toBe(false);
  });

  it('skips blocks that are not six strings, with a warning', () => {
    const bass = `G|-----|-----|\nD|--2--|-----|\nA|-----|--3--|\nE|-0---|-----|`;
    const { warnings } = parseAsciiTab(bass);
    expect(warnings[0]).toMatch(/only 6-string/);
  });
});

describe('notes, chords and techniques', () => {
  it('reads a single-note riff with strings counted from the top', () => {
    const { bars } = load(`
e|-------0-|
B|-----1---|
G|---2-----|
D|-3-------|
A|---------|
E|---------|`);
    expect(bars[0]).toEqual(['3.4/0.5', '2.3/0.5', '1.2/0.5', '0.1/0.5']);
  });

  it('reads stacked numbers as one chord', () => {
    const { bars } = load(`
e|-0-------|
B|-1-------|
G|-0-------|
D|-2-------|
A|-3-------|
E|---------|`);
    expect(bars[0][0].split('/')[0]).toBe('0.1+1.2+0.3+2.4+3.5');
  });

  it('reads two-digit frets', () => {
    const { bars } = load(`
e|-12--15--17--|
B|-------------|
G|-------------|
D|-------------|
A|-------------|
E|-------------|`);
    expect(bars[0].map((b) => b.split('/')[0])).toEqual(['12.1', '15.1', '17.1']);
  });

  it('marks hammer-ons, pull-offs and slides on the first note', () => {
    const { notes } = load(`
e|-------------|
B|-------------|
G|-5h7--7p5----|
D|---------5/7-|
A|-------------|
E|-------------|`);
    expect(notes.map((n) => n.isHammerPullOrigin)).toEqual([true, false, true, false, false, false]);
    expect(notes[4].slideOutType).not.toBe(0);
  });

  it('reads bends, bend-and-release and vibrato', () => {
    const { notes } = load(`
e|-------------------|
B|-7b9---8b9r8---5~~-|
G|-------------------|
D|-------------------|
A|-------------------|
E|-------------------|`);
    expect(notes[0].hasBend).toBe(true);
    expect(notes[0].bendPoints?.map((p) => p.value)).toEqual([0, 4]);
    const release = notes[1].bendPoints?.map((p) => p.value) ?? [];
    expect([release[0], Math.max(...release), release[release.length - 1]]).toEqual([0, 2, 0]);
    expect(notes[2].vibrato).not.toBe(0);
  });

  it('reads muted notes and ghost notes', () => {
    const { notes } = load(`
e|-------------|
B|-------------|
G|-------------|
D|-x---x--(5)--|
A|-x---x-------|
E|-------------|`);
    expect(notes.filter((n) => n.isDead)).toHaveLength(4);
    expect(notes[notes.length - 1].isGhost).toBe(true);
  });

  it('lists symbols it could not understand', () => {
    const result = convertAsciiTab(`
e|-------------|
B|---5t7-------|
G|-------------|
D|-------------|
A|-------------|
E|-------------|`);
    expect(result.warnings.join()).toMatch(/symbols.*t/);
  });
});

describe('real-world messy tab', () => {
  it('handles titles, chord names, lyrics, blank lines and Windows line endings', () => {
    const messy = [
      'Song Title - Some Band',
      'Tuning: standard',
      '',
      '   Am                 G',
      'e|--0-----0--|--3-----3--|   ',
      'B|--1-----1--|--0-----0--|',
      'G|--2-----2--|--0-----0--|',
      'D|--2-----2--|--0-----0--|',
      'A|--0-----0--|--2-----2--|',
      'E|-----------|--3-----3--|',
      'la la la, lyrics here',
      '',
      'e|--0--------|',
      'B|--1--------|',
      'G|--0--------|',
      'D|--2--------|',
      'A|--3--------|',
      'E|-----------|',
    ].join('\r\n');
    const { bars, result } = load(messy);
    expect(bars).toHaveLength(3);
    expect(result.ok && result.noteCount).toBe(5 + 5 + 6 + 6 + 5);
  });

  it('reads string names without bar lines (E-----)', () => {
    const { bars } = load(`
E-------0---
B-----1-----
G---2-------
D-----------
A-----------
E-----------`);
    expect(bars[0].map((b) => b.split('/')[0])).toEqual(['2.3', '1.2', '0.1']);
  });

  it('treats || and |: as a single bar line', () => {
    const { bars } = load(`
e||:-0---0-:||-3---3-|
B||:-------:||-------|
G||:-------:||-------|
D||:-------:||-------|
A||:-------:||-------|
E||:-------:||-------|`);
    expect(bars).toHaveLength(2);
  });

  it('detects drop D tuning from the string names', () => {
    const { staff } = load(`
e|---------|
B|---------|
G|---------|
D|---------|
A|---------|
D|-0---0---|`);
    expect(staff.tuning).toEqual([64, 59, 55, 50, 45, 38]);
  });

  it('puts the title and tempo in the song', () => {
    const { score } = load(DEMO_TAB, { title: 'My Riff', tempo: 72 });
    expect(score.title).toBe('My Riff');
    expect(score.tempo).toBe(72);
  });
});

describe('rhythm from spacing', () => {
  it('evenly spaced notes are all eighth notes, in 4/4', () => {
    const { bars, timeSignatures } = load(`
e|-0-0-0-0-0-0-0-0|
B|----------------|
G|----------------|
D|----------------|
A|----------------|
E|----------------|`);
    expect(bars[0].every((b) => b.endsWith('/0.5'))).toBe(true);
    expect(timeSignatures[0]).toBe('4/4');
  });

  it('wider gaps become longer notes', () => {
    const { bars } = load(`
e|-0-0---0-------|
B|---------------|
G|---------------|
D|---------------|
A|---------------|
E|---------------|`);
    expect(bars[0]).toEqual(['0.1/0.5', '0.1/1', '0.1/2']);
  });

  it('can treat the normal gap as a sixteenth note', () => {
    const { bars } = load(
      `
e|-0-0-0-0|
B|--------|
G|--------|
D|--------|
A|--------|
E|--------|`,
      { shortestNote: 16 },
    );
    expect(bars[0].every((b) => b.endsWith('/0.25'))).toBe(true);
  });

  it('forgives spacing that is off by one character', () => {
    const { bars } = load(`
e|--0---0----0--0---0---0---0---0--|
B|---------------------------------|
G|---------------------------------|
D|---------------------------------|
A|---------------------------------|
E|---------------------------------|`);
    expect(bars[0].every((b) => b.endsWith('/0.5'))).toBe(true);
  });

  it('a wide gap at the start of a bar becomes a rest', () => {
    const { bars } = load(`
e|---------0-0-0-0|
B|----------------|
G|----------------|
D|----------------|
A|----------------|
E|----------------|`);
    expect(bars[0][0]).toMatch(/^r\//);
  });

  it('splits long tab without bar lines into bars', () => {
    const { bars } = load(`
e--0-0-0-0-0-0-0-0-0-0-0-0-0-0-0-0-0-0-0-0-
B------------------------------------------
G------------------------------------------
D------------------------------------------
A------------------------------------------
E------------------------------------------`);
    expect(bars.length).toBeGreaterThanOrEqual(2);
    expect(bars[0]).toHaveLength(8);
  });

  it('the demo riff comes out as three bars of 4/4', () => {
    const { bars, timeSignatures } = load(DEMO_TAB);
    expect(timeSignatures).toEqual(['4/4', '4/4', '4/4']);
    expect(bars[1]).toEqual(['0.6/1', '2.4/0.5', '4.4/0.5', '2.3/0.5', '4.3/0.5', '1.2/1']);
    expect(bars[2]).toEqual(['0.1+1.2+0.3+2.4+3.5/4']);
  });

  it('helper maths', () => {
    expect(estimateUnitGap([2, 2, 2, 4, 2])).toBe(2);
    expect(estimateUnitGap([3, 4, 3, 2, 3])).toBe(3);
    expect(forgiveSloppySpacing(4, 3)).toBe(3);
    expect(forgiveSloppySpacing(5, 3)).toBe(6);
    expect(snapLength(0.9)).toBe(1);
    expect(snapLength(1.4)).toBe(1.5);
    expect(timeSignatureFor(4)).toEqual([4, 4]);
    expect(timeSignatureFor(3.5)).toEqual([7, 8]);
    expect(timeSignatureFor(1.25)).toEqual([5, 16]);
  });
});
