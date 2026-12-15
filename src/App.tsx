import { useEffect, useMemo, useRef, useState } from 'react';
import './App.css';
import { NowPlaying } from './components/NowPlaying';
import { PastePanel } from './components/PastePanel';
import { convertAsciiTab } from './music/asciiTab/convert';
import { DEMO_TAB } from './music/demoRiff';
import { detectRightHandStyle, type RightHandStyle } from './music/rightHandStyle';
import { useAlphaTab } from './player/useAlphaTab';
import { GuitarScene } from './scene/GuitarScene';
import { VIEWS, type ViewName } from './scene/views';

function formatTime(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

const FILE_TYPES = '.gp,.gpx,.gp3,.gp4,.gp5,.gp7,.musicxml,.mxl,.xml';

function App() {
  const player = useAlphaTab();
  const { status, song, timeline } = player;
  const fileInput = useRef<HTMLInputElement>(null);
  const [showPaste, setShowPaste] = useState(false);
  const [solo, setSolo] = useState(false);
  const [tabOnly, setTabOnly] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [show3d, setShow3d] = useState(true);
  const [viewResets, setViewResets] = useState(0);
  const [view, setView] = useState<ViewName>('pov');
  const [showHand, setShowHand] = useState(true);
  const [showRightHand, setShowRightHand] = useState(true);
  const [rightHandChoice, setRightHandChoice] = useState<'auto' | RightHandStyle>('auto');
  // Pick or fingerstyle: guessed per song (Mark's choice), unless chosen in the menu.
  const detectedStyle = useMemo<RightHandStyle>(() => (timeline ? detectRightHandStyle(timeline) : 'pick'), [timeline]);
  const rightHandStyle = rightHandChoice === 'auto' ? detectedStyle : rightHandChoice;

  const { loadTex } = player;
  useEffect(() => {
    const demo = convertAsciiTab(DEMO_TAB, { title: 'Demo riff', tempo: 90 });
    if (demo.ok) loadTex(demo.tex);
  }, [loadTex]);

  const openFiles = (files: FileList | null) => {
    const file = files?.[0];
    if (file) {
      setSolo(false);
      void player.loadFile(file);
    }
  };

  return (
    <div
      className={`app${dragging ? ' dragging' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        openFiles(e.dataTransfer.files);
      }}
    >
      <header className="toolbar">
        <div className="song">
          <strong>{song?.title || 'Untitled'}</strong>
          {song?.artist && <span> – {song.artist}</span>}
          {song && <span className="muted"> · {song.tempo} BPM</span>}
        </div>

        <div className="controls">
          <button type="button" className="primary" onClick={player.playPause} disabled={!status.ready}>
            {status.playing ? '❚❚ Pause' : '▶ Play'}
          </button>
          <button type="button" onClick={player.stop} disabled={!status.ready}>■ Stop</button>
          <span className="time">
            {formatTime(status.currentMs)} / {formatTime(status.endMs)}
          </span>
          {!status.ready && <span className="muted">Loading guitar sound… {status.soundLoadedPercent}%</span>}
        </div>

        <div className="controls">
          <button type="button" onClick={() => fileInput.current?.click()}>Open file…</button>
          <input
            ref={fileInput}
            type="file"
            accept={FILE_TYPES}
            hidden
            onChange={(e) => {
              openFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <button type="button" onClick={() => setShowPaste((v) => !v)}>Paste tab…</button>
          {song && song.tracks.length > 1 && (
            <label>
              Track{' '}
              <select value={player.trackIndex} onChange={(e) => player.chooseTrack(Number(e.target.value))}>
                {song.tracks.map((t) => (
                  <option key={t.index} value={t.index}>
                    {t.name}
                    {t.isGuitar ? '' : ' (not guitar)'}
                  </option>
                ))}
              </select>
            </label>
          )}
          {song && song.tracks.length > 1 && (
            <label>
              <input
                type="checkbox"
                checked={solo}
                onChange={(e) => {
                  setSolo(e.target.checked);
                  player.setSolo(e.target.checked);
                }}
              />{' '}
              This track only
            </label>
          )}
          <label>
            <input
              type="checkbox"
              checked={tabOnly}
              onChange={(e) => {
                setTabOnly(e.target.checked);
                player.setStaveProfile(e.target.checked);
              }}
            />{' '}
            Tab only
          </label>
          <label>
            <input type="checkbox" checked={show3d} onChange={(e) => setShow3d(e.target.checked)} /> 3D guitar
          </label>
          {show3d && (
            <label>
              <input type="checkbox" checked={showHand} onChange={(e) => setShowHand(e.target.checked)} /> Fretting hand
            </label>
          )}
          {show3d && (
            <label>
              <input type="checkbox" checked={showRightHand} onChange={(e) => setShowRightHand(e.target.checked)} /> Strumming hand
            </label>
          )}
          {show3d && showRightHand && (
            <label>
              Right hand{' '}
              <select value={rightHandChoice} onChange={(e) => setRightHandChoice(e.target.value as 'auto' | RightHandStyle)}>
                <option value="auto">Auto ({detectedStyle === 'pick' ? 'pick' : 'fingers'})</option>
                <option value="pick">Pick</option>
                <option value="fingers">Fingers</option>
              </select>
            </label>
          )}
          {show3d && (
            <label>
              View{' '}
              <select value={view} onChange={(e) => setView(e.target.value as ViewName)}>
                {(Object.keys(VIEWS) as ViewName[]).map((name) => (
                  <option key={name} value={name}>
                    {VIEWS[name].label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {show3d && (
            <button type="button" onClick={() => setViewResets((n) => n + 1)}>
              Reset view
            </button>
          )}
        </div>
        <NowPlaying timeline={timeline} tick={status.currentTick} />
        {status.error && <p className="error">{status.error}</p>}
      </header>

      {showPaste && (
        <PastePanel
          onLoad={(tex) => {
            setSolo(false);
            player.loadTex(tex);
          }}
          onClose={() => setShowPaste(false)}
        />
      )}

      {show3d && <GuitarScene timeline={timeline} clockRef={player.clockRef} resetCount={viewResets} view={view} showHand={showHand} rightHandStyle={showRightHand ? rightHandStyle : null} />}

      <div className="score-scroll" ref={player.scrollRef}>
        <div ref={player.renderRef} />
      </div>
      {dragging && <div className="drop-hint">Drop a Guitar Pro or MusicXML file to open it</div>}
    </div>
  );
}

export default App;
