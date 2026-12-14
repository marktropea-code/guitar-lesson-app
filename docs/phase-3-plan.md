# Phase 3 plan: the fretting hand

Goal: a 3D left hand that forms chord shapes and fingers single notes, in time with the music, on the right-handed guitar from Phase 2.

## Steps (each one is a commit)
1. **Choosing fingers (`src/music/fingering.ts`, tested).** For every note, decide which finger plays it: 1 index, 2 middle, 3 ring, 4 pinky.
   - If the Guitar Pro file already says which finger to use, we use that.
   - Common chord shapes (open C, G, D, A, E, Am, Em, Dm, and E- and A-shape barre chords) come from a small built-in library, so they look the way a teacher plays them.
   - Everything else uses "one finger per fret" around a hand position. The program tries the possible fingerings and picks the one with the fewest position jumps and stretches, looking a few notes ahead so the hand doesn't move needlessly.
   - When several strings share the lowest fret of a chord, it uses a barre with the index finger.
2. **The hand.** Made from rounded shapes: a palm, a thumb behind the neck, and four fingers with three joints each. Each finger has its own colour (index blue, middle green, ring orange, pinky purple), and the glowing dots on the fretboard take the colour of the finger playing that note.
3. **Placing fingertips (inverse kinematics).** Each fingertip is aimed at the exact spot from `fretboard.ts`, and the joints bend to reach it the way real fingers curl. Fingers that aren't playing hover just above the strings, ready to play.
4. **Motion.** Fingers land a moment before each note and lift after it. The whole hand slides along the neck when the position changes, and chord changes blend smoothly.

## Tests
- Known chords get the standard fingering (C, G, D, Am, F barre).
- Single-note runs stay in one position when they can and shift when they must.
- No finger is used twice in a chord except a barre, and stretches stay playable (about 4 to 5 frets).
- Fingers given in the Guitar Pro file are respected.
- Fingertip positions reach the press points within a millimetre.

## What Mark will check
The hand looks like a right-handed player's fretting hand in both views, the shapes look like what he'd play, and it keeps time. He'll tell us any passage where he'd finger it differently.
