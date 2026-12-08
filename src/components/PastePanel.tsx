import { useState } from 'react';
import { convertAsciiTab } from '../music/asciiTab/convert';
import type { ShortestNote } from '../music/asciiTab/rhythm';
import { DEMO_TAB } from '../music/demoRiff';

interface Props {
  onLoad: (tex: string) => void;
  onClose: () => void;
}

export function PastePanel({ onLoad, onClose }: Props) {
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [tempo, setTempo] = useState(100);
  const [shortestNote, setShortestNote] = useState<ShortestNote>(8);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [tex, setTex] = useState('');

  const convert = () => {
    const result = convertAsciiTab(text, { title: title || 'Pasted tab', tempo, shortestNote });
    setWarnings(result.warnings);
    if (!result.ok) {
      setError(result.error);
      setTex('');
      return;
    }
    setError(null);
    setTex(result.tex);
    onLoad(result.tex);
  };

  return (
    <section className="paste-panel" aria-label="Paste tab">
      <div className="paste-header">
        <h2>Paste text tab</h2>
        <button type="button" onClick={onClose} aria-label="Close">✕</button>
      </div>
      <p className="hint">
        Copy tab from a website and paste it below. Notes that are further apart play longer, so the rhythm is a guess:
        adjust the tempo and the "normal gap" setting until it sounds right.
      </p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={'e|-------0-------0|\nB|-----1---1---1--|\nG|---2-------2----|\nD|----------------|\nA|-0--------------|\nE|----------------|'}
        spellCheck={false}
        rows={12}
      />
      <div className="paste-options">
        <label>
          Title <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Pasted tab" />
        </label>
        <label>
          Tempo (BPM){' '}
          <input type="number" min={20} max={300} value={tempo} onChange={(e) => setTempo(Number(e.target.value) || 100)} />
        </label>
        <label>
          Normal gap between notes is{' '}
          <select value={shortestNote} onChange={(e) => setShortestNote(Number(e.target.value) as ShortestNote)}>
            <option value={8}>an eighth note</option>
            <option value={16}>a sixteenth note</option>
          </select>
        </label>
      </div>
      <div className="paste-actions">
        <button type="button" className="primary" onClick={convert} disabled={!text.trim()}>
          Load this tab
        </button>
        <button type="button" onClick={() => setText(DEMO_TAB)}>Paste example</button>
      </div>
      {error && <p className="error">{error}</p>}
      {warnings.map((w) => (
        <p key={w} className="warning">⚠ {w}</p>
      ))}
      {tex && (
        <details>
          <summary>Show converted alphaTex (for troubleshooting)</summary>
          <pre>{tex}</pre>
        </details>
      )}
    </section>
  );
}
