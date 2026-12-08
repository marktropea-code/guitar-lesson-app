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
- `src/` (other files) — the React app that ties it together.

## Commands
Run these in a terminal inside the project folder.
- `npm install` — download the libraries (first time, and whenever `package.json` changes).
- `npm run dev` — start the app; open the URL it prints (usually http://localhost:5173).
- `npm test` — run the automated tests.
- `npm run build` — check that everything compiles for release.
- `npm run lint` — check code style.

## Licensing notes
- alphaTab is MPL-2.0: fine to use as-is in a public or commercial app. Only changes to alphaTab's own files would have to be shared. We will not modify it.
- Soundfont: alphaTab ships the Sonivox General MIDI soundfont, Apache-2.0 (fine for public release; keep its license notice).
- Music font: alphaTab uses Bravura, SIL Open Font License (fine for public release).
- Three.js and react-three-fiber are MIT (no concerns).
- Test songs: Guitar Pro files downloaded from tab sites are usually copyrighted songs. Fine for private testing, but don't commit them to the repo or ship them with a public release. Committed test files must be ones we write ourselves or public-domain tunes.

## Progress log
- 2026-12-08 — Session 1 (cloud): Created the Vite + React + TypeScript project, added Vitest with a first test (`src/music/standardTuning.test.ts`, 3 passing), saved this brief, set up git and the private GitHub repository. Nothing to check visually yet beyond the placeholder page. Next: Mark approves the Phase 1 plan, then Phase 1 coding starts.
