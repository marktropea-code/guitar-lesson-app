import { describe, expect, it } from 'vitest';
import { midiNoteFor } from './standardTuning';

describe('midiNoteFor', () => {
  it('gives the open strings of standard tuning', () => {
    expect(midiNoteFor(6, 0)).toBe(40); // low E
    expect(midiNoteFor(1, 0)).toBe(64); // high E
  });

  it('5th fret on the low E matches the open A string', () => {
    expect(midiNoteFor(6, 5)).toBe(midiNoteFor(5, 0));
  });

  it('rejects strings and frets that do not exist', () => {
    expect(() => midiNoteFor(7, 0)).toThrow();
    expect(() => midiNoteFor(1, -1)).toThrow();
  });
});
