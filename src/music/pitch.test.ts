import { describe, expect, it } from 'vitest';
import { midiNoteFor, noteName, openPitchFromLabel, pitchClassOf } from './pitch';

describe('midiNoteFor', () => {
  it('gives the open strings of standard tuning', () => {
    expect(midiNoteFor(6, 0)).toBe(40);
    expect(midiNoteFor(1, 0)).toBe(64);
  });
  it('5th fret on the low E matches the open A string', () => {
    expect(midiNoteFor(6, 5)).toBe(midiNoteFor(5, 0));
  });
  it('rejects strings and frets that do not exist', () => {
    expect(() => midiNoteFor(7, 0)).toThrow();
    expect(() => midiNoteFor(1, -1)).toThrow();
  });
});

describe('note names', () => {
  it('names notes the way guitarists expect', () => {
    expect(noteName(40)).toBe('E2');
    expect(noteName(60)).toBe('C4');
    expect(noteName(61)).toBe('C#4');
  });
  it('reads tab string labels', () => {
    expect(pitchClassOf('e')).toBe(4);
    expect(pitchClassOf('Eb')).toBe(3);
    expect(pitchClassOf('|')).toBeNull();
  });
  it('detects drop D and E-flat tuning from labels', () => {
    expect(openPitchFromLabel('D', 40)).toBe(38);
    expect(openPitchFromLabel('Eb', 40)).toBe(39);
    expect(openPitchFromLabel('e', 64)).toBe(64);
  });
});
