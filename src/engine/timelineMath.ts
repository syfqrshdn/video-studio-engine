/**
 * Exact TransitionSeries timeline math for Remotion compositions.
 *
 * Remember:
 *  - <TransitionSeries.Transition> OVERLAPS adjacent scenes, subtracting its
 *    duration from total composition length.
 *  - <TransitionSeries.Overlay> sits on top of the cut point and does NOT
 *    change total composition length.
 */

export type TimelineSegment = {
  readonly id: string;
  /** Duration of this scene sequence in frames (must be > 0). */
  readonly durationInFrames: number;
  /**
   * Optional <TransitionSeries.Transition> overlap duration immediately
   * AFTER this segment. Ignored on the final segment.
   */
  readonly transitionAfterFrames?: number;
  /**
   * Optional <TransitionSeries.Overlay> duration on the cut after this segment.
   * Tracked for clarity; does NOT shorten total duration.
   */
  readonly overlayAfterFrames?: number;
};

/**
 * Converts seconds into integer frames for the target FPS (studio default: 60).
 */
export const secondsToFrames = (seconds: number, fps = 60): number => {
  return Math.round(seconds * fps);
};

/**
 * Calculates the exact total durationInFrames of a <TransitionSeries>.
 * Throws during dev/typecheck-time tests if a transition overlap exceeds either
 * neighboring sequence duration.
 */
export const calculateTimelineDuration = (
  segments: readonly TimelineSegment[],
): number => {
  if (segments.length === 0) {
    return 0;
  }

  let total = 0;
  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    if (seg.durationInFrames <= 0) {
      throw new Error(
        `Timeline segment "${seg.id}" must have durationInFrames > 0.`,
      );
    }
    total += seg.durationInFrames;

    const isLast = i === segments.length - 1;
    const overlap = isLast ? 0 : (seg.transitionAfterFrames ?? 0);
    if (overlap < 0) {
      throw new Error(
        `Timeline segment "${seg.id}" has negative transitionAfterFrames (${overlap}).`,
      );
    }
    if (!isLast && overlap > 0) {
      const next = segments[i + 1];
      if (overlap >= seg.durationInFrames || overlap >= next.durationInFrames) {
        throw new Error(
          `Transition overlap (${overlap}f) after "${seg.id}" must be strictly shorter than both "${seg.id}" (${seg.durationInFrames}f) and "${next.id}" (${next.durationInFrames}f).`,
        );
      }
      total -= overlap;
    }
  }

  return total;
};

/**
 * Computes the exact composition-relative start frame of every segment so
 * AudioRig SFX cues lock accurately onto scene entries and transition cuts.
 */
export const calculateSegmentStartFrames = (
  segments: readonly TimelineSegment[],
): Record<string, number> => {
  const starts: Record<string, number> = {};
  let cursor = 0;

  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    starts[seg.id] = cursor;
    const isLast = i === segments.length - 1;
    const overlap = isLast ? 0 : (seg.transitionAfterFrames ?? 0);
    cursor += seg.durationInFrames - overlap;
  }

  return starts;
};
