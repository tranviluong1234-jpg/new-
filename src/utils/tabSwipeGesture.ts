export type TabSwipeAxis = 'x' | 'y' | 'none';

export const TAB_SWIPE_AXIS_DEADZONE_PX = 10;
export const TAB_SWIPE_AXIS_SLOPE = 1.25;
export const TAB_SWIPE_DISTANCE_RATIO = 0.22;
export const TAB_SWIPE_VELOCITY_PX_PER_MS = 0.35;

export function classifyTabSwipeAxis(dx: number, dy: number): TabSwipeAxis {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (Math.max(absX, absY) < TAB_SWIPE_AXIS_DEADZONE_PX) return 'none';
  if (absX > absY * TAB_SWIPE_AXIS_SLOPE) return 'x';
  if (absY > absX * TAB_SWIPE_AXIS_SLOPE) return 'y';
  return 'none';
}

export function shouldCommitTabSwipe(dx: number, peakVelocityPxPerMs: number, viewportWidth: number): boolean {
  const distanceThreshold = Math.max(1, viewportWidth * TAB_SWIPE_DISTANCE_RATIO);
  const hasDirection = Math.abs(dx) >= TAB_SWIPE_AXIS_DEADZONE_PX;
  return hasDirection && (
    Math.abs(dx) >= distanceThreshold ||
    Math.abs(peakVelocityPxPerMs) > TAB_SWIPE_VELOCITY_PX_PER_MS
  );
}
