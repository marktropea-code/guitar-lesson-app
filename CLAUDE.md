# Guitar Lesson App — project brief

I want to build a web app that turns guitar tab into an animated 3D video lesson. I'm a guitar player, not a programmer, so explain decisions in plain language, keep me involved in testing, and tell me exactly how to run and check each step.

## The goal
A user uploads a guitar tab (a Guitar Pro file or plain-text tab pasted from a website). The app plays the song's audio and shows a 3D guitar with a realistic 3D left hand fretting the notes and a right hand strumming or picking, all in sync with the audio, the way a YouTube guitar teacher demonstrates a song. The tab scrolls along underneath. The user can slow it down, loop sections, change camera angles and export the result as a video.

## Who it's for
Guitar players who learn by watching someone play and struggle to follow tab on its own. Mark is the first user. If it works well, it may be released publicly later.

## Tech choices (challenge these if you see a better option, but explain why)
- Web app: Vite + React + TypeScript.
- alphaTab (open source) to read Guitar Pro / MusicXML files, render the tab, play audio with a guitar soundfont, and supply note-by-note timing events.
- A converter that turns plain-text ASCII tab into alphaTab's alphaTex format.
- Three.js via react-three-fiber for the 3D scene.
- A stylized 3D hand built in code from simple rounded shapes (no downloaded hand model), with each finger a different color matching its finger number, and inverse kinematics to place fingertips on frets. A glTF model for the guitar.
- MediaRecorder to export the canvas plus audio as a video.

## Build phases (one at a time; don't start the next until Mark confirms the current one works)
1. Tab in, sound out: load a file or pasted tab, play audio, tab scrolls in sync.
2. 3D guitar: notes light up on a 3D fretboard in sync with the audio.
3. Fretting hand: a 3D left hand forms chord shapes and fingers single notes.
4. Strumming hand: a 3D right hand strums and picks in time.
5. Learning tools: speed control, looping, camera angles, video export.

## Working rules
- Keep this file as the brief, with a short progress log at the bottom, updated at the end of each session.
- Use git. Commit after each working step with a clear message. Push to the private GitHub repository after each session so cloud sessions can work on it while Mark's computer is off.
- Before starting work, always pull the latest changes from GitHub (`git pull`), since some work may have happened in a cloud session.
- Keep the musical logic (parsing, timing, fingering) separate from the 3D drawing code so each can be tested on its own.
- Write automated tests for the parsing and fingering logic.
- After any change Mark needs to look at, start the dev server and give him the URL plus a short checklist of what to look for.
- When something is needed from Mark (a 3D model purchase, a test file, a judgment call about how a guitarist would play a passage), ask clearly and explain the options.
- Prefer free, permissively licensed libraries and assets. Flag anything with licensing questions.

## How the code is organised
- `src/music/` — musical logic only (parsing, timing, fingering). Plain TypeScript, no React or 3D. Every file here gets tests (`*.test.ts` next to it).
- `src/scene/` — 3D drawing code (Phase 2 onward). Reads data from `src/music`, never parses tab itself.
- `src/player/` — the bridge to alphaTab (the `useAlphaTab` hook, and `extractTimeline` which turns alphaTab's playback into our note timeline).
- `src/components/` — React UI pieces (paste panel, now-playing readout).
- `src/` (other files) — the React app that ties it together.
- `test-files/` — Guitar Pro files we made ourselves from the demo riff (safe to commit). Rebuild with `npm run make-test-files`. Never commit copyrighted songs here.

## Key facts for later sessions
- alphaTab counts strings from the LOWEST (string 1 = low E); our code and alphaTex count from the HIGHEST, like tab. Convert at the alphaTab boundary only (see `extractTimeline.ts`).
- alphaTab ticks: 960 per quarter note. `BeatTickLookupItem.playbackStart` is relative to its bar; add `MasterBarTickLookup.start`.
- The note timeline (`src/music/timeline.ts`) is what Phases 2–4 should read. In the dev build it's in the browser console as `window.__timeline`.
- Text tab rhythm is guessed from spacing (Mark's choice). Rules are in `src/music/asciiTab/rhythm.ts`.
- The 3D guitar is built in code (Mark's choice, 2026-12-14), not a glTF model, so frets line up exactly. A nicer model can replace it later.
- `src/music/fretboard.ts` is the single source of fret/string positions in metres ("neck frame": x from nut to bridge, y across with high E POSITIVE and low E negative, z up out of the top, fingerboard top at z = 0). This makes a right-handed guitar; the opposite y sign is a mirror image (left-handed), which Mark spotted in the first Phase 2 build. Phase 3's hand must aim with `fretPressPoint` from here.
- `src/music/stringActivity.ts` says which note each string sounds at a moment; `src/music/playbackClock.ts` smooths alphaTab's position reports for 60 fps animation (song time = ms at normal speed, from ticks).
- Fingering: `src/music/fingering.ts` picks fingers (1 index … 4 pinky) for every note: file fingering first, then the chord library, then a cost-based search with barres, solved for the whole song with dynamic programming. Slides keep one finger. Tune the `COST` table there when Mark disagrees with a fingering, and add his example as a test.
- Hand motion: `src/music/handMotion.ts` turns fingering into finger states over time (land just before the note, slide hand between positions, held notes stay down, slides stay pressed). `src/scene/handIK.ts` turns states into joint positions (two-bone IK, fingertips nearly upright, index-finger barre lies flat); `src/scene/FrettingHand.tsx` draws it. Finger colours are in `src/scene/sceneGeometry.ts`.
- In the dev build, `window.__fingering` shows the chosen fingering and `window.__alphaTab` is the player (e.g. `__alphaTab.tickPosition = 7680` to jump). Headless Chrome plays audio slowly, so check the hand by seeking while paused rather than by timing.
- Right hand (Phase 4): `src/music/rightHandStyle.ts` guesses pick or fingerstyle per song (Mark's choice: per song, with an Auto / Pick / Fingers menu) and gives fingerstyle notes p/i/m/a; `src/music/picking.ts` decides strum or pick and down or up (file marks first, then down on the beat / up between, alternate picking for single notes, silent swings between strums); `src/music/strumMotion.ts` turns strokes into keyframed motion across the strings ("string units", 1 = high E). `src/scene/rightHandIK.ts` places the hand (pick over the sound hole, fingers nearer the bridge); `src/scene/RightHand.tsx` draws it. Right-hand colours: p red, i blue, m green, a orange; pick yellow. `window.__strokes` shows the strokes in the dev build. `test-files/*.txt` are self-made text tabs (a strummed C, a Travis pattern) to paste.
- Views live in `src/scene/views.ts`. Each view turns the guitar and keeps the camera in front (up = +y), so drag-to-turn works the same everywhere. "Player's eyes (POV)" is the default (Mark, 2026-12-14): headstock left, low E nearest at the bottom. "Facing a player": headstock on the right, low E at the top, like a video lesson. Phase 5 can add more angles here.

## Commands
Run these in a terminal inside the project folder.
- `npm install` — download the libraries (first time, and whenever `package.json` changes).
- `npm run dev` — start the app; open the URL it prints (usually http://localhost:5173).
- `npm test` — run the automated tests.
- `npm run make-test-files` — rebuild the Guitar Pro files in `test-files/`.
- `npm run build` — check that everything compiles for release.
- `npm run lint` — check code style.

## Licensing notes
- alphaTab is MPL-2.0: fine to use as-is in a public or commercial app. Only changes to alphaTab's own files would have to be shared. We will not modify it.
- Soundfont: alphaTab ships the Sonivox General MIDI soundfont, Apache-2.0 (fine for public release; keep its license notice).
- Music font: alphaTab uses Bravura, SIL Open Font License (fine for public release).
- Three.js and react-three-fiber are MIT (no concerns).
- Test songs: Guitar Pro files downloaded from tab sites are usually copyrighted songs. Fine for private testing, but don't commit them to the repo or ship them with a public release. Committed test files must be ones we write ourselves or public-domain tunes.

## Progress log
- 2026-12-15 — Session 4 (cloud): Built Phase 4. A right hand that strums and picks: strum vs single pick, down/up from the file or the beat, silent swings to keep time between strums, alternate picking; fingerstyle (thumb on the bass, i/m/a on G/B/high E) guessed per song, with an Auto / Pick / Fingers menu. Toolbar: "Fretting hand", "Strumming hand" and "Right hand". 203 tests pass. Checked a strummed C chord and a Travis pattern in both views. **Mark to check:** the strumming hand looks right in both views; strums and picks land with the sound; down/up strokes match what he'd play; the Auto guess (pick or fingers) is right for his songs; it runs smoothly. Known limits: no palm muting, hybrid picking or tapping; fingerstyle strums are a simple index brush.
- 2026-12-15 — Mark confirmed Phase 3 works (after the ring-finger and open-string fixes). Phase 4 plan written in `docs/phase-4-plan.md`; Mark chose "choose per song" (pick or fingerstyle detected per song, with a manual override); plan updated, waiting for his go.
- 2026-12-14 — Session 3, Mark's feedback: fingers that reach further across the neck now straighten (lower arch), and fingers sharing a fret sit side by side, so the ring finger no longer hides the pinky in the F barre. Open-string dots now sit just past the nut, on the headstock side. 167 tests pass. **Mark to check:** F barre and C chord look right; then confirm Phase 3 so Phase 4 (strumming hand) can start.
- 2026-12-14 — Session 3 (cloud): Built Phase 3. Fingering logic (chord library, barres, one finger per fret, slides keep one finger, pinky never on frets 1–2), hand motion over time, and a 3D left hand from rounded shapes with coloured fingers (index blue, middle green, ring orange, pinky purple). Fretboard dots now take the colour of the finger playing them; open strings glow white. New "Hand" on/off. 164 tests pass, including fingertip reach for every finger/string at frets 1, 5 and 12. Checked C chord, F and Bm barres, a slide and a run in both views (by seeking). **Mark to check:** the hand looks like a right-handed fretting hand in both views; the fingerings look like what he'd play (tell us passages he'd finger differently); it keeps time; it runs smoothly. Known limits: arpeggios are fingered note by note rather than holding the chord shape; the thumb is hidden behind the neck in most views.
- 2026-12-14 — Mark confirmed Phase 2 works (after the right-handed fix). Phase 3 plan written in `docs/phase-3-plan.md`; waiting for his go.
- 2026-12-14 — Session 2, fix: Mark found the guitar was a mirror image (looked like a left-handed player). Fixed the string side in `fretboard.ts` (with a handedness test) and added a View menu: "Player's eyes (POV)" (default) and "Facing a player". 61 tests pass. **Mark to check:** both views look like a right-handed guitar, and the notes still land on the right strings.
- 2026-12-14 — Session 2 (cloud): Built Phase 2. A 3D acoustic guitar (built in code) sits above the tab; notes light up in sync: amber dot behind the fret for fretted notes, green for open strings, grey X for muted; the vibrating part of the string glows and shimmers. Drag to turn, scroll to zoom, "Reset view" button, "3D guitar" on/off. 60 automated tests pass (fret maths, string activity, clock); checked in a headless browser. **Mark to check on his computer:** notes light on the right string and fret, in time with the sound; pause, stop and clicking in the tab keep it in sync; the guitar looks right from the default view and when turned; it runs smoothly on his Mac; whether he prefers this player's-eye view or the audience view.
- 2026-12-14 — Mark confirmed Phase 1 works on his Mac. Next: Phase 2 plan, waiting for his go.
- 2026-12-08 — Session 1, part 2 (cloud): Built Phase 1. alphaTab plays the tab with a scrolling cursor; Open file / drag-and-drop for Guitar Pro and MusicXML; track picker, "this track only" and "tab only" options; Paste tab panel using our own converter (rhythm guessed from spacing, tempo and normal-gap settings, warnings for unknown symbols); "Now playing" readout driven by our note timeline. 36 automated tests pass; also checked in a headless browser (cursor moves, page scrolls, readout matches, bad files show an error). **Mark to check on his computer:** the guitar sound plays and stays in time with the cursor; scrolling on a long song (`test-files/two-tracks-long.gp`); a real Guitar Pro file of his; pasting a tab from a site he uses and whether the guessed rhythm sounds right. Phase 1 is not confirmed until he says so.
- 2026-12-08 — Session 1 (cloud): Created the Vite + React + TypeScript project, added Vitest with a first test (`src/music/standardTuning.test.ts`, 3 passing), saved this brief, set up git and the private GitHub repository. Nothing to check visually yet beyond the placeholder page. Next: Mark approves the Phase 1 plan, then Phase 1 coding starts.
