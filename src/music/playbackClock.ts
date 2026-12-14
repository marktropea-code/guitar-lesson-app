/**
 * Smooth song time for animation.
 *
 * alphaTab reports the playing position only every few dozen milliseconds, but the
 * 3D view redraws 60 times a second. Between reports we move the clock forward
 * ourselves from the last report, so the animation doesn't stutter.
 */

export interface ClockAnchor {
  /** Song position at the last report, in ms at normal speed. */
  songMs: number;
  /** When that report arrived (performance.now()). */
  wallMs: number;
  playing: boolean;
  /** Playback speed: 1 = normal, 0.5 = half speed. */
  speed: number;
}

/** Never run further ahead of the last report than this, in case reports stop arriving. */
export const MAX_EXTRAPOLATION_MS = 300;

export function songTimeAt(anchor: ClockAnchor, nowWallMs: number): number {
  if (!anchor.playing) return anchor.songMs;
  const elapsed = Math.min(Math.max(0, nowWallMs - anchor.wallMs), MAX_EXTRAPOLATION_MS);
  return anchor.songMs + elapsed * anchor.speed;
}
