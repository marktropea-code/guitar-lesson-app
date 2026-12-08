/** Open-string MIDI note numbers for standard tuning, string 1 (high E) to string 6 (low E). */
export const STANDARD_TUNING = [64, 59, 55, 50, 45, 40] as const;

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const PITCH_CLASS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** MIDI note number for a fret on a string (string 1 = highest string). */
export function midiNoteFor(stringNumber: number, fret: number, tuning: readonly number[] = STANDARD_TUNING): number {
  if (stringNumber < 1 || stringNumber > tuning.length) {
    throw new RangeError(`String ${stringNumber} does not exist on a ${tuning.length}-string guitar`);
  }
  if (!Number.isInteger(fret) || fret < 0) {
    throw new RangeError(`Fret must be a whole number of 0 or more, got ${fret}`);
  }
  return tuning[stringNumber - 1] + fret;
}

/** "A2", "C#4" etc. Middle C (MIDI 60) is C4. */
export function noteName(midi: number): string {
  return `${SHARP_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

/** Pitch class (0 = C … 11 = B) of a note letter such as "E", "Eb", "F#". Returns null if not a note name. */
export function pitchClassOf(label: string): number | null {
  const m = /^([A-Ga-g])([#b]?)$/.exec(label.trim());
  if (!m) return null;
  let pc = PITCH_CLASS[m[1].toUpperCase()];
  if (m[2] === '#') pc += 1;
  if (m[2] === 'b') pc -= 1;
  return (pc + 12) % 12;
}

/**
 * Work out a string's open pitch from its label in a tab ("D" on the bottom line means drop D).
 * Picks the pitch with that letter closest to the string's standard-tuning pitch.
 */
export function openPitchFromLabel(label: string, standardPitch: number): number | null {
  const pc = pitchClassOf(label);
  if (pc === null) return null;
  let best = standardPitch;
  let bestDistance = Infinity;
  for (let candidate = standardPitch - 6; candidate <= standardPitch + 6; candidate++) {
    if (((candidate % 12) + 12) % 12 !== pc) continue;
    const distance = Math.abs(candidate - standardPitch);
    if (distance < bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }
  return best;
}
