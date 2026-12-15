# Phase 4 plan: the strumming hand

Goal: a 3D right hand that strums chords and picks single notes over the soundhole, in time with the music and with the fretting hand from Phase 3.

**Pick or fingers (Mark's choice, 2026-12-15): choose per song.** The app looks at the song and decides whether the hand holds a pick or plays fingerstyle. A "Right hand: Auto / Pick / Fingers" menu lets you override its guess.

## Steps (each one is a commit)
1. **Reading how each note is struck (`src/music/picking.ts`, tested).** For every moment something sounds, decide whether it is a strum or a picked note, and its direction.
   - **Strum or pick:** notes on 3 or more strings starting together (or within a few milliseconds, like a written rake) are a strum. Everything else is picked one note at a time.
   - **Direction from the file first:** if the Guitar Pro file marks a downstroke or upstroke, or a brush/rake direction, we use it. We'll read these from alphaTab's beat data (`pickStroke`, `brushType`).
   - **Otherwise, the teacher's rule:** the hand keeps a steady down-up motion in time. Notes on the beat are downstrokes and notes between beats are upstrokes (in eighths; sixteenths split the same way). In a strum the hand still swings through on the beats where nothing is played, so it never loses its place.
   - **Picked runs:** alternate picking (down, up, down, up), restarting on a downstroke after a rest. A string change to a lower string after an upstroke is allowed (no "economy picking" yet).
   - **Which strings a strum covers:** from the lowest to the highest string that sounds, with muted strings ("x") included, so a C chord strum starts on the A string, not the low E.
2. **Pick or fingerstyle (`src/music/rightHandStyle.ts`, tested).** Decide per track:
   - **Right-hand fingers in the file win:** if the Guitar Pro file marks p, i, m, a anywhere, it's fingerstyle.
   - **Otherwise, look for fingerstyle patterns:** a bass note held while higher notes are picked over it, notes on non-neighbouring strings struck together (like bass plus a treble pair), and steady arpeggios with few full strums. Mostly strums and single-string runs mean a pick.
   - **Fingerstyle fingering:** the thumb (p) plays the bass strings (6, 5, 4), and index, middle and ring (i, m, a) take the G, B and high E strings, with the thumb free to move between bass strings, like Travis picking. Pinches (thumb and finger together) and fingerstyle strums (index brushing down) are included.
3. **Right-hand motion over time (`src/music/strumMotion.ts`, tested).** Turn those decisions into hand positions over time: the pick starts a moment before the note, sweeps across exactly the strings in the strum so it crosses each one as it sounds, then follows through and swings back. For picked notes the pick moves to the string, makes a small stroke and stays close. Held rests keep the hand gently moving in time for strums and still for picking.
4. **The hand.** Built from the same rounded shapes and skin colour as the left hand. It holds a pick between the thumb and the side of the index finger, the forearm rests on the edge of the body like a real player, and the motion comes mostly from the wrist and forearm. The pick is a bright colour so it's easy to follow; downstrokes and upstrokes can briefly show a small arrow over the strings (you can turn this off). For fingerstyle the pick disappears and the hand hovers over the strings with the thumb forward, and each finger plucks its own string. The right-hand fingers use the same colours idea, with labels p, i, m, a.
5. **Fitting it into the scene.** A "Strumming hand" on/off switch next to "Hand". Both views (POV and Facing a player) will frame the soundhole and the fretboard together, which means zooming out a little, so I'll check both still look good on your screen.

## Tests
- A C chord strum crosses strings 5 to 1 (not the low E), and an E chord crosses all six.
- Straight eighth strums go down-up-down-up; a missed upstroke keeps the next downstroke on the beat.
- Directions written in the Guitar Pro file win over the automatic rule.
- Picked runs alternate, and restart on a downstroke after a rest.
- A Travis-style pattern (alternating bass with melody on top) is detected as fingerstyle, with the thumb on the bass strings; a strummed chord song is detected as pick.
- p, i, m, a written in the file are respected.
- The pick passes each string at the moment that string's note starts (within a few milliseconds).

## What Mark will check
The app picks the right style (pick or fingers) for his songs, the hand looks like a right-handed player's strumming hand in both views, strums and picks in time, the down and up strokes match what he'd play, and it runs smoothly. He'll tell us any passage he'd strum or pick differently.

## Known limits (for later)
- No palm muting shape, no hybrid picking, and no tapping.
- Strum patterns are worked out from the tab, not "felt". If the tab's rhythm guess is off (pasted text tab), the strum pattern will be off too.
