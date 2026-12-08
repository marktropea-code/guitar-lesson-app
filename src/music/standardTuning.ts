/** Open-string MIDI note numbers for standard tuning, string 1 (high E) to string 6 (low E). */
export const STANDARD_TUNING = [64, 59, 55, 50, 45, 40] as const;

/** MIDI note number for a fret on a string (string 1 = high E). */
export function midiNoteFor(stringNumber: number, fret: number, tuning: readonly number[] = STANDARD_TUNING): number {
  if (stringNumber < 1 || stringNumber > tuning.length) {
    throw new RangeError(`String ${stringNumber} does not exist on a ${tuning.length}-string guitar`);
  }
  if (!Number.isInteger(fret) || fret < 0) {
    throw new RangeError(`Fret must be a whole number of 0 or more, got ${fret}`);
  }
  return tuning[stringNumber - 1] + fret;
}
