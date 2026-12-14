/**
 * Bridge from alphaTab to our own note timeline (src/music/timeline.ts).
 * alphaTab's "tick cache" lists bars in playing order (repeats included), so the
 * timeline matches what you hear.
 */
import type * as alphaTab from '@coderline/alphatab';
import { buildTimeline, type RawNote, type TempoChange, type Timeline } from '../music/timeline';

export function extractTimeline(
  lookup: alphaTab.midi.MidiTickLookup,
  trackIndex: number,
  fallbackBpm: number,
): Timeline {
  const notes: RawNote[] = [];
  const tempos: TempoChange[] = [];
  const seen = new Set<string>();
  let stringCount = 6;

  for (const masterBar of lookup.masterBars) {
    for (const change of masterBar.tempoChanges) tempos.push({ tick: change.tick, bpm: change.tempo });
    for (let slice = masterBar.firstBeat; slice; slice = slice.nextBeat) {
      for (const item of slice.highlightedBeats) {
        const beat = item.beat;
        const staff = beat.voice.bar.staff;
        if (staff.track.index !== trackIndex || staff.isPercussion || staff.tuning.length === 0) continue;
        // A long beat shows up in several slices; count it once.
        const key = `${beat.id}@${item.playbackStart}`;
        if (seen.has(key) || beat.isRest) continue;
        seen.add(key);
        stringCount = staff.tuning.length;
        for (const note of beat.notes) {
          if (note.isTieDestination) continue;
          notes.push({
            // playbackStart counts from the start of the bar.
            startTick: masterBar.start + item.playbackStart,
            durationTicks: beat.playbackDuration,
            // alphaTab counts strings from the lowest; we count from the highest, like tab does.
            string: staff.tuning.length - note.string + 1,
            fret: note.fret,
            midi: note.realValue,
            dead: note.isDead || undefined,
            // Fingering written in the file: alphaTab uses 1–4 for index to pinky, negative for "not given".
            slideOut: note.slideOutType !== 0 || undefined,
            finger: note.leftHandFinger >= 1 && note.leftHandFinger <= 4 ? note.leftHandFinger : undefined,
          });
        }
      }
    }
  }
  return buildTimeline(notes, tempos, fallbackBpm, stringCount);
}
