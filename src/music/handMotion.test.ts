import { describe, expect, it } from 'vitest';
import { assignFingering } from './fingering';
import { handStateAt, MAX_LEAD_MS, prepareHandMotion, RELEASE_MS } from './handMotion';
import { midiNoteFor } from './pitch';
import { buildTimeline, TICKS_PER_QUARTER as Q, type RawNote } from './timeline';

// 60 bpm: one quarter note = 1000 ms.
function motionFor(notes: [beat: number, beats: number, string: number, fret: number][]) {
  const raw: RawNote[] = notes.map(([beat, beats, string, fret]) => ({
    startTick: beat * Q,
    durationTicks: beats * Q,
    string,
    fret,
    midi: midiNoteFor(string, fret),
  }));
  const fingering = assignFingering(buildTimeline(raw, [{ tick: 0, bpm: 60 }]));
  return { fingering, motion: prepareHandMotion(fingering.events) };
}

const finger = (state: ReturnType<typeof handStateAt>, f: number) => state!.fingers[f - 1];

describe('handStateAt', () => {
  // Fret 5 on the G string, then fret 7 (same position), then a jump to fret 12.
  const { motion } = motionFor([
    [0, 1, 3, 5],
    [1, 1, 3, 7],
    [2, 1, 1, 12],
  ]);

  it('waits over the first position with fingers up before the song starts', () => {
    const s = handStateAt(motion, -1000)!;
    expect(s.handFret).toBe(5);
    expect(s.fingers.every((f) => f.pressed === 0)).toBe(true);
  });

  it('the finger is fully down when its note sounds', () => {
    const s = handStateAt(motion, 0)!;
    const f1 = finger(s, 1);
    expect(f1.to).toEqual({ string: 3, fret: 5 });
    expect(f1.pressed).toBe(1);
  });

  it('the next finger is already landing just before its note', () => {
    const s = handStateAt(motion, 1000 - 10)!;
    const f3 = finger(s, 3);
    expect(f3.to).toEqual({ string: 3, fret: 7 });
    expect(f3.blend).toBe(1);
    expect(f3.pressed).toBeGreaterThan(0);
    expect(f3.pressed).toBeLessThan(1);
  });

  it('slides the hand along the neck before a position change', () => {
    const mid = handStateAt(motion, 2000 - MAX_LEAD_MS / 2)!;
    expect(mid.handFret).toBeGreaterThan(5);
    expect(mid.handFret).toBeLessThan(12);
    expect(handStateAt(motion, 2000)!.handFret).toBe(motion.events[2].handFret);
    expect(motion.events[2].handFret).toBeGreaterThan(7);
  });

  it('lifts the finger after the last note ends', () => {
    const s = handStateAt(motion, 3000 + RELEASE_MS + 1)!;
    expect(s.fingers.every((f) => f.pressed === 0)).toBe(true);
  });

  it('a finger held on the same spot stays down through the next note', () => {
    // A held bass note (string 5, fret 3) under two melody notes.
    const { motion: m } = motionFor([
      [0, 2, 5, 3],
      [0, 1, 2, 5],
      [1, 1, 2, 6],
    ]);
    const s0 = handStateAt(m, 500)!;
    const bassFinger = s0.fingers.find((f) => f.to.string === 5 && f.pressed === 1)!;
    const s1 = handStateAt(m, 1000 - 20)!;
    expect(s1.fingers[bassFinger.finger - 1].pressed).toBe(1);
    expect(s1.fingers[bassFinger.finger - 1].to).toEqual({ string: 5, fret: 3 });
  });

  it('reports the barre on the index finger', () => {
    const { motion: m } = motionFor([
      [0, 1, 6, 1],
      [0, 1, 5, 3],
      [0, 1, 4, 3],
      [0, 1, 3, 2],
      [0, 1, 2, 1],
      [0, 1, 1, 1],
    ]);
    const s = handStateAt(m, 100)!;
    expect(finger(s, 1).barre).toEqual({ fret: 1, fromString: 1, toString: 6 });
    expect(finger(s, 1).to).toEqual({ string: 6, fret: 1 });
  });

  it('in a slide the finger stays pressed while it moves', () => {
    const raw: RawNote[] = [
      { startTick: 0, durationTicks: Q, string: 4, fret: 2, midi: 52, slideOut: true },
      { startTick: Q, durationTicks: Q, string: 4, fret: 4, midi: 54 },
    ];
    const f = assignFingering(buildTimeline(raw, [{ tick: 0, bpm: 60 }]));
    const m = prepareHandMotion(f.events);
    const s = handStateAt(m, 1000 - MAX_LEAD_MS / 2)!;
    const sliding = s.fingers.find((x) => x.to.string === 4)!;
    expect(sliding.blend).toBeGreaterThan(0);
    expect(sliding.blend).toBeLessThan(1);
    expect(sliding.pressed).toBe(1);
  });

  it('returns null when nothing is fretted', () => {
    const { motion: m } = motionFor([[0, 1, 6, 0]]);
    expect(handStateAt(m, 0)).toBeNull();
  });
});
