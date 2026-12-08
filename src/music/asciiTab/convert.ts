/**
 * Turns pasted text tab into alphaTex, the text format alphaTab reads.
 * See parse.ts for reading the tab and rhythm.ts for how note lengths are guessed.
 */
import { noteName, STANDARD_TUNING } from '../pitch';
import { parseAsciiTab, type TabEvent, type TabNote } from './parse';
import { collectGaps, estimateUnitGap, splitIntoBars, timeSegment, timeSignatureFor, type ShortestNote } from './rhythm';

export interface ConvertOptions {
  title?: string;
  /** Beats per minute. */
  tempo?: number;
  /** Whether the normal gap between notes is an eighth (8) or sixteenth (16) note. */
  shortestNote?: ShortestNote;
}

export type ConvertResult =
  | { ok: true; tex: string; warnings: string[]; noteCount: number; barCount: number }
  | { ok: false; error: string; warnings: string[] };

/** alphaTex duration for a length in quarter notes: [duration number, dotted]. */
const DURATIONS: Record<string, [number, boolean]> = {
  '0.25': [16, false],
  '0.375': [16, true],
  '0.5': [8, false],
  '0.75': [8, true],
  '1': [4, false],
  '1.5': [4, true],
  '2': [2, false],
  '3': [2, true],
  '4': [1, false],
};

function durationTex(length: number): string {
  const [value, dotted] = DURATIONS[String(length)] ?? [4, false];
  return dotted ? `.${value}{d}` : `.${value}`;
}

function noteTex(note: TabNote): string {
  if (note.dead) return `x.${note.string}`;
  const effects: string[] = [];
  if (note.hammerOrigin) effects.push('h');
  if (note.slideOrigin) effects.push('sl');
  if (note.vibrato) effects.push('v');
  if (note.ghost) effects.push('g');
  if (note.bendSemitones) {
    const q = note.bendSemitones * 2; // alphaTex bends are measured in quarter tones
    effects.push(note.bendRelease ? `b (0 ${q} 0)` : `b (0 ${q})`);
  }
  return `${note.fret}.${note.string}${effects.length ? `{${effects.join(' ')}}` : ''}`;
}

function beatTex(event: TabEvent | null, length: number): string {
  if (!event) return `r${durationTex(length)}`;
  const notes = event.notes.map(noteTex);
  return `${notes.length === 1 ? notes[0] : `(${notes.join(' ')})`}${durationTex(length)}`;
}

function escapeTexString(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function convertAsciiTab(text: string, options: ConvertOptions = {}): ConvertResult {
  const { blocks, warnings } = parseAsciiTab(text);
  if (blocks.length === 0) {
    return {
      ok: false,
      error:
        "Couldn't find any guitar tab in that text. Tab needs six lines in a row, each starting with a string name or a dash, like  e|---0---|",
      warnings,
    };
  }

  const tuning = blocks[0].tuning;
  if (blocks.some((b) => b.tuning.join() !== tuning.join())) {
    warnings.push('The string names change between blocks; using the tuning from the first block for the whole song.');
  }

  const shortestNote = options.shortestNote ?? 8;
  const unitGap = estimateUnitGap(collectGaps(blocks));

  const bars: string[] = [];
  let lastTs = '';
  let noteCount = 0;
  for (const block of blocks) {
    for (const seg of block.segments) {
      const items = timeSegment(
        seg.events.map((e) => e.column),
        seg.start,
        seg.end,
        unitGap,
        shortestNote,
      );
      const lengths = items.map((it) => it.length);
      const total = lengths.reduce((a, b) => a + b, 0);
      const starts = total > 8 ? splitIntoBars(lengths) : [0];
      starts.forEach((start, k) => {
        const barItems = items.slice(start, starts[k + 1] ?? items.length);
        const barTotal = barItems.reduce((a, it) => a + it.length, 0);
        const [num, den] = timeSignatureFor(barTotal);
        const ts = `\\ts (${num} ${den})`;
        const beats = barItems.map((it) => {
          const event = it.eventIndex >= 0 ? seg.events[it.eventIndex] : null;
          if (event) noteCount += event.notes.length;
          return beatTex(event, it.length);
        });
        bars.push(`${ts !== lastTs ? `${ts} ` : ''}${beats.join(' ')}`);
        lastTs = ts;
      });
    }
  }

  const header: string[] = [
    `\\title "${escapeTexString(options.title ?? 'Pasted tab')}"`,
    `\\tempo ${Math.round(options.tempo ?? 100)}`,
    `\\track "Guitar"`,
  ];
  if (tuning.join() !== STANDARD_TUNING.join()) {
    header.push(`\\tuning (${tuning.map(noteName).join(' ')})`);
  }
  const tex = `${header.join('\n')}\n${bars.join(' |\n')}`;
  return { ok: true, tex, warnings, noteCount, barCount: bars.length };
}
