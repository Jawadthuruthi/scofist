import { runMissingAttendanceAlert } from "@/lib/missingAttendanceService";
import {
  getNextTargetUtcMs,
  isInCatchupWindow,
} from "@/lib/missingAttendanceScheduleTime";

const CATCHUP_DELAY_MS = 5000;
const EARLY_WAKE_TOLERANCE_MS = 250;

const SCHEDULER_KEY = Symbol.for("scofist.missingAttendanceScheduler");

async function executeScheduledRun(source) {
  try {
    const result = await runMissingAttendanceAlert({ source });
    console.log(
      `[missing-attendance-scheduler] (${source}) completed:`,
      result?.body?.message || JSON.stringify(result?.body)
    );
  } catch (error) {
    console.error(
      `[missing-attendance-scheduler] (${source}) failed:`,
      error?.message || error
    );
  }
}

/**
 * Starts the daily 5:00 PM IST missing-attendance scheduler once per Node.js process.
 * Uses single-shot setTimeout to the next 17:00 IST rather than polling intervals.
 */
export function startMissingAttendanceScheduler() {
  if (globalThis[SCHEDULER_KEY]?.started) {
    return globalThis[SCHEDULER_KEY];
  }

  const state = {
    started: true,
    timer: null,
    catchupTimer: null,
  };
  globalThis[SCHEDULER_KEY] = state;

  const scheduleNext = (fromMs = Date.now(), explicitTargetMs = null) => {
    const targetMs = explicitTargetMs ?? getNextTargetUtcMs(fromMs);
    const delayMs = Math.max(50, targetMs - Date.now());

    state.timer = setTimeout(async () => {
      const currentMs = Date.now();
      if (currentMs + EARLY_WAKE_TOLERANCE_MS < targetMs) {
        scheduleNext(currentMs, targetMs);
        return;
      }

      try {
        await executeScheduledRun("scheduler");
      } finally {
        scheduleNext(Math.max(Date.now(), targetMs + 1000));
      }
    }, delayMs);

    state.timer.unref?.();
  };

  const nowMs = Date.now();
  if (isInCatchupWindow(nowMs)) {
    state.catchupTimer = setTimeout(() => {
      executeScheduledRun("scheduler-catchup");
    }, CATCHUP_DELAY_MS);
    state.catchupTimer.unref?.();
  }

  scheduleNext(nowMs);

  const nextRunIso = new Date(getNextTargetUtcMs(nowMs)).toISOString();
  console.log(
    `[missing-attendance-scheduler] Armed daily 17:00 IST alert. Next run at ${nextRunIso}`
  );

  return state;
}
