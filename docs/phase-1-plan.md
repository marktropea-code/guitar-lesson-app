# Phase 1 plan: tab in, sound out

Goal: load a Guitar Pro file or pasted text tab, hear it played with a guitar sound, and watch the tab scroll in time.

## Steps (each one is a commit)
1. **Hook up alphaTab.** Install alphaTab 1.9 and its Vite plugin (it handles the sound worker, music font and soundfont automatically). Show a built-in demo riff on the page with Play / Pause / Stop buttons. alphaTab draws the tab, plays it with the Sonivox guitar soundfont, moves a cursor along the notes and scrolls the page to keep the cursor in view.
2. **Open a file.** An "Open file" button (and drag-and-drop) for Guitar Pro (.gp, .gpx, .gp5, .gp4, .gp3) and MusicXML. Show song title, artist, tempo and a track picker for songs with several instruments.
3. **Paste text tab.** A text box where you paste tab from a website. Our own converter in `src/music/asciiTab/` turns it into alphaTex (alphaTab's text format) and loads it. It will handle: six-line blocks, several blocks in a row, bar lines, two-digit frets, chords stacked in a column, and common symbols (h, p, /, \, b, ~, x for muted). Unknown symbols are skipped with a warning listing them, not a crash.
   **Rhythm (Mark's choice, 2026-12-08): guess from spacing.** Text tab has no rhythm, so the converter measures the gaps between notes: the narrowest common gap in a bar becomes the shortest note, and wider gaps become proportionally longer notes (rounded to normal note lengths). The user sets the tempo. Tests will cover evenly spaced tab, uneven spacing and sloppy spacing.
4. **Timing timeline for later phases.** While playing, collect alphaTab's note events into a simple list in `src/music/timeline.ts`: for each note, start time, length, string and fret. Phase 2's fretboard and Phase 3's hand will read from this list. A small on-screen readout ("now playing: string 3, fret 2") lets you check the sync by ear.

## Tests (automated)
- Converter: about 15 test cases, from a single riff to chords, hammer-ons, two-digit frets, several blocks, messy pasted text (extra spaces, lyrics or chord names above the tab).
- Timeline: notes come out in order with the right string and fret.
- Plus a check that a Guitar Pro test file loads, if you can give me one.

## What you'll check on your computer
Run the app, then: play the demo, load a Guitar Pro file, paste a tab from a site you use, and confirm by ear and eye that the cursor and scrolling stay in time with the sound.
