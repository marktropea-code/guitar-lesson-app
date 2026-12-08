import { noteName } from '../music/pitch';
import { notesAtTick, type NoteEvent, type Timeline } from '../music/timeline';

/** "high E", "B", "low E"… named from the string's open note, so drop D or bass tunings read right. */
function stringName(n: NoteEvent): string {
  const open = noteName(n.midi - n.fret).replace(/-?\d+$/, '');
  if (open === 'E' && n.string === 1) return 'high E';
  if (open === 'E' && n.string >= 6) return 'low E';
  return `${open} string`;
}

/** Shows which string and fret is sounding right now, read from our own note timeline. */
export function NowPlaying({ timeline, tick }: { timeline: Timeline | null; tick: number }) {
  if (!timeline) return <div className="now-playing muted">Now playing: –</div>;
  const notes = notesAtTick(timeline, tick);
  return (
    <div className="now-playing" aria-live="off">
      Now playing:{' '}
      {notes.length === 0
        ? '–'
        : notes
            .map((n) => `${stringName(n)} ${n.dead ? 'muted' : `fret ${n.fret} (${noteName(n.midi)})`}`)
            .join(' · ')}
    </div>
  );
}
