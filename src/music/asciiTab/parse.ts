/**
 * Reads plain-text ("ASCII") guitar tab, like the tab on most websites:
 *
 *   e|-----0-----|
 *   B|---1---1---|
 *   G|-2-------2-|
 *   ...
 *
 * It finds the six-line blocks, then reads each column left to right, collecting notes,
 * where they sit (their column, used later to guess rhythm) and playing techniques.
 */
import { openPitchFromLabel, STANDARD_TUNING } from '../pitch';

export interface TabNote {
  /** 1 = top line of the block (the highest string). */
  string: number;
  /** Fret number. Muted "x" notes have fret 0 and `dead: true`. */
  fret: number;
  dead?: boolean;
  /** Played in brackets, e.g. (5): a quiet "ghost" note. */
  ghost?: boolean;
  /** This note hammers on or pulls off to the next note on its string (5h7, 7p5). */
  hammerOrigin?: boolean;
  /** This note slides to the next note on its string (5/7, 7\5). */
  slideOrigin?: boolean;
  vibrato?: boolean;
  /** Bend amount in semitones (1 = half step, 2 = whole step). */
  bendSemitones?: number;
  /** Bend then release back down (7b9r7). */
  bendRelease?: boolean;
}

/** Everything played at the same column: one note, or several for a chord. */
export interface TabEvent {
  column: number;
  notes: TabNote[];
}

/** The part of a block between two bar lines. */
export interface TabSegment {
  /** First column after the bar line. */
  start: number;
  /** Column of the closing bar line (or the end of the line). */
  end: number;
  /** True if a real bar line closes this segment. */
  closedByBarLine: boolean;
  events: TabEvent[];
}

export interface TabBlock {
  /** Open-string pitches, highest string first. */
  tuning: number[];
  segments: TabSegment[];
  /** 0-based line number in the pasted text where the block starts. */
  firstLine: number;
}

export interface ParsedTab {
  blocks: TabBlock[];
  warnings: string[];
}

/** Characters we understand but that don't make a note on their own. */
const SILENT_CHARS = new Set(['-', ' ', '|', ':', '*', '.', '<', '>', '=', '\t', '[', ']', '{', '}']);
const TECHNIQUE_CHARS = new Set(['h', 'p', 'b', 'r', '/', '\\', '~', 'x', 'X', '(', ')']);

// A label like "e", "B", "Eb", "D#" in front of the tab line, followed by | : or -.
const LABEL_RE = /^\s*([A-Ga-g][#b]?)\s*(?=[|:-])/;
const TAB_CHAR_RE = /[-0-9|hpbr/\\~xX():*.<>= ]/;

interface TabLine {
  label: string | null;
  body: string;
}

/** Decide whether one line of text is a line of tab, and split off its label. */
export function readTabLine(line: string): TabLine | null {
  const trimmedEnd = line.replace(/\s+$/, '');
  let label: string | null = null;
  let body = trimmedEnd;
  const m = LABEL_RE.exec(trimmedEnd);
  if (m) {
    label = m[1];
    body = trimmedEnd.slice(m[0].length);
  } else {
    body = trimmedEnd.replace(/^\s+/, '');
  }
  if (!/^[|:-]/.test(body)) return null;
  const dashes = (body.match(/-/g) ?? []).length;
  if (dashes < 4) return null;
  let tabChars = 0;
  for (const ch of body) if (TAB_CHAR_RE.test(ch)) tabChars++;
  if (tabChars / body.length < 0.75) return null;
  return { label, body };
}

function isDigit(ch: string | undefined): boolean {
  return ch !== undefined && ch >= '0' && ch <= '9';
}

/** Read a fret number starting at `i`: one digit, or two if they make a real fret (up to 24). */
function readFret(text: string, i: number): { fret: number; length: number } {
  if (isDigit(text[i + 1])) {
    const two = Number(text.slice(i, i + 2));
    if (two <= 24) return { fret: two, length: 2 };
  }
  return { fret: Number(text[i]), length: 1 };
}

interface PlacedNote {
  column: number;
  note: TabNote;
}

/** Read one string's line into notes with their columns. */
function readStringLine(body: string, stringNumber: number, unknown: Set<string>): PlacedNote[] {
  const placed: PlacedNote[] = [];
  let previous: TabNote | null = null;
  let i = 0;
  while (i < body.length) {
    const ch = body[i];
    if (isDigit(ch) || ch === 'x' || ch === 'X' || (ch === '(' && isDigit(body[i + 1]))) {
      const column = i;
      const note: TabNote = { string: stringNumber, fret: 0 };
      if (ch === 'x' || ch === 'X') {
        note.dead = true;
        i += 1;
      } else {
        if (ch === '(') {
          note.ghost = true;
          i += 1;
        }
        const { fret, length } = readFret(body, i);
        note.fret = fret;
        i += length;
        if (note.ghost && body[i] === ')') i += 1;
      }
      // What comes straight before this note links it to the previous note on the string.
      const before = body[column - 1];
      if (previous && (before === 'h' || before === 'p')) previous.hammerOrigin = true;
      if (previous && (before === '/' || before === '\\')) previous.slideOrigin = true;
      // What comes straight after: bends and vibrato belong to this note.
      if (!note.dead && body[i] === 'b') {
        i += 1;
        if (isDigit(body[i])) {
          const target = readFret(body, i);
          note.bendSemitones = Math.max(1, target.fret - note.fret);
          i += target.length;
        } else {
          note.bendSemitones = 2;
        }
        if (body[i] === 'r') {
          note.bendRelease = true;
          i += 1;
          if (isDigit(body[i])) i += readFret(body, i).length;
        }
      }
      if (body[i] === '~') {
        note.vibrato = true;
        while (body[i] === '~') i += 1;
      }
      placed.push({ column, note });
      previous = note;
      continue;
    }
    if (!SILENT_CHARS.has(ch) && !TECHNIQUE_CHARS.has(ch)) unknown.add(ch);
    i += 1;
  }
  return placed;
}

/** Columns where every string has a bar line. Neighbouring bar-line columns (|| or |:) count as one. */
function findBarColumns(bodies: string[], width: number): number[] {
  const columns: number[] = [];
  for (let c = 0; c < width; c++) {
    if (bodies.every((b) => b[c] === '|' || b[c] === ':') && bodies.some((b) => b[c] === '|')) {
      if (columns.length && columns[columns.length - 1] === c - 1) columns[columns.length - 1] = c;
      else columns.push(c);
    }
  }
  return columns;
}

function readBlock(lines: TabLine[], firstLine: number, unknown: Set<string>): TabBlock {
  const width = Math.max(...lines.map((l) => l.body.length));
  const bodies = lines.map((l) => l.body.padEnd(width, '-'));

  const tuning = STANDARD_TUNING.map((standard, i) => {
    const label = lines[i].label;
    return (label ? openPitchFromLabel(label, standard) : null) ?? standard;
  });

  const placed = bodies.flatMap((body, i) => readStringLine(body, i + 1, unknown));
  const byColumn = new Map<number, TabNote[]>();
  for (const p of placed) {
    const list = byColumn.get(p.column) ?? [];
    list.push(p.note);
    byColumn.set(p.column, list);
  }
  const events: TabEvent[] = [...byColumn.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([column, notes]) => ({ column, notes: notes.sort((a, b) => a.string - b.string) }));

  const bars = findBarColumns(bodies, width);
  const segments: TabSegment[] = [];
  let start = 0;
  for (const bar of [...bars, width]) {
    const closedByBarLine = bar < width;
    const segEvents = events.filter((e) => e.column >= start && e.column < bar);
    if (segEvents.length) segments.push({ start, end: bar, closedByBarLine, events: segEvents });
    start = bar + 1;
  }
  return { tuning, segments, firstLine };
}

/** Find and read every block of tab in some pasted text. */
export function parseAsciiTab(text: string): ParsedTab {
  const warnings: string[] = [];
  const unknown = new Set<string>();
  const blocks: TabBlock[] = [];
  const allLines = text.replace(/\r\n?/g, '\n').split('\n');

  let run: TabLine[] = [];
  let runStart = 0;
  const flush = () => {
    if (run.length === 6) {
      blocks.push(readBlock(run, runStart, unknown));
    } else if (run.length >= 3) {
      warnings.push(
        `Skipped a block of ${run.length} tab lines at line ${runStart + 1}: only 6-string guitar tab is supported for now.`,
      );
    }
    run = [];
  };

  allLines.forEach((line, index) => {
    const tabLine = readTabLine(line);
    if (tabLine) {
      if (run.length === 0) runStart = index;
      run.push(tabLine);
    } else {
      flush();
    }
  });
  flush();

  if (unknown.size) {
    warnings.push(`Skipped symbols the converter doesn't understand yet: ${[...unknown].sort().join(' ')}`);
  }
  return { blocks, warnings };
}
