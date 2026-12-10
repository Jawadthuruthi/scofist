export const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
export const TARGET_HOUR_IST = 17; // 5:00 PM IST
export const TARGET_MINUTE_IST = 0;
export const CATCHUP_WINDOW_MS = 60 * 60 * 1000; // 1 hour grace window on restart

/**
 * Returns the UTC epoch timestamp (ms) for 17:00:00.000 IST on the IST calendar day of nowMs.
 */
export function getTodayTargetUtcMs(nowMs = Date.now()) {
  const istNow = new Date(nowMs + IST_OFFSET_MS);
  return (
    Date.UTC(
      istNow.getUTCFullYear(),
      istNow.getUTCMonth(),
      istNow.getUTCDate(),
      TARGET_HOUR_IST,
      TARGET_MINUTE_IST,
      0,
      0
    ) - IST_OFFSET_MS
  );
}

/**
 * Returns the UTC epoch timestamp (ms) for the next 17:00:00.000 IST strictly after nowMs.
 */
export function getNextTargetUtcMs(nowMs = Date.now()) {
  const todayTargetMs = getTodayTargetUtcMs(nowMs);
  if (nowMs < todayTargetMs) {
    return todayTargetMs;
  }
  const istNow = new Date(nowMs + IST_OFFSET_MS);
  return (
    Date.UTC(
      istNow.getUTCFullYear(),
      istNow.getUTCMonth(),
      istNow.getUTCDate() + 1,
      TARGET_HOUR_IST,
      TARGET_MINUTE_IST,
      0,
      0
    ) - IST_OFFSET_MS
  );
}

/**
 * Returns true when nowMs falls within the post-17:00 IST restart catch-up window.
 */
export function isInCatchupWindow(nowMs = Date.now()) {
  const todayTargetMs = getTodayTargetUtcMs(nowMs);
  const elapsed = nowMs - todayTargetMs;
  return elapsed >= 0 && elapsed <= CATCHUP_WINDOW_MS;
}
