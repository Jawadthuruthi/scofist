import webpush from "web-push";
import connectToDB from "@/lib/db";
import TimeTable from "@/models/TimeTable";
import Attendance from "@/models/Attendance";
import User from "@/models/User";
import Subject from "@/models/Subject";
import Settings from "@/models/Settings";
import DailyTimetableSnapshot from "@/models/DailyTimetableSnapshot";
import TeachersLeaveRecord from "@/models/TeachersLeaveRecord";
import CronLock from "@/models/CronLock";
import "@/models/Class";

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const PAGE_LIMIT = 100;
const STALE_LOCK_MS = 5 * 60 * 1000;
const DAILY_WINDOW_START_MINUTES_IST = 16 * 60 + 45; // 16:45 IST

/**
 * Converts a Date or date-like value to a YYYY-MM-DD string in IST.
 */
export const getISTDateKey = (date = new Date()) => {
  if (!date) return "";
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  const istDate = new Date(d.getTime() + IST_OFFSET_MS);
  const year = istDate.getUTCFullYear();
  const month = String(istDate.getUTCMonth() + 1).padStart(2, "0");
  const day = String(istDate.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

/**
 * Returns IST weekday name and minutes since IST midnight for the given timestamp.
 */
function getISTClockInfo(now = new Date()) {
  const istNow = new Date(now.getTime() + IST_OFFSET_MS);
  const todayDS = getISTDateKey(now);
  const todayDay = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    timeZone: "Asia/Kolkata",
  }).format(now);
  const istMinutesOfDay = istNow.getUTCHours() * 60 + istNow.getUTCMinutes();
  const [istYear, istMonth, istDay] = todayDS.split("-").map(Number);

  const startOfDay = new Date(
    Date.UTC(istYear, istMonth - 1, istDay, 0, 0, 0, 0) - IST_OFFSET_MS
  );
  const endOfDay = new Date(
    Date.UTC(istYear, istMonth - 1, istDay + 1, 0, 0, 0, 0) - IST_OFFSET_MS - 1
  );
  const todayUTCMidnight = new Date(Date.UTC(istYear, istMonth - 1, istDay));

  return {
    todayDS,
    todayDay,
    istMinutesOfDay,
    startOfDay,
    endOfDay,
    todayUTCMidnight,
  };
}

/**
 * Fetches all matching lean documents using bounded pages (<= 100 per query).
 */
async function fetchAllPaged(buildQuery) {
  const rows = [];
  for (let page = 0; ; page++) {
    const batch = await buildQuery()
      .skip(page * PAGE_LIMIT)
      .limit(PAGE_LIMIT)
      .lean();
    rows.push(...batch);
    if (batch.length < PAGE_LIMIT) break;
  }
  return rows;
}

/**
 * Deduplicates valid push subscriptions by endpoint, keeping the newest entry.
 */
function getUniqueValidSubscriptions(subs = []) {
  if (!Array.isArray(subs) || subs.length === 0) return [];
  const uniqueSubs = [];
  const endpoints = new Set();
  for (let i = subs.length - 1; i >= 0; i--) {
    const sub = subs[i];
    if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) continue;
    if (!endpoints.has(sub.endpoint)) {
      endpoints.add(sub.endpoint);
      uniqueSubs.push(sub);
    }
  }
  return uniqueSubs;
}

/**
 * Atomically acquires the daily scheduled execution lock when applicable.
 */
async function acquireDailyLock(jobKey, source) {
  try {
    const created = await CronLock.create({
      jobKey,
      status: "running",
      source,
      startedAt: new Date(),
    });
    return { acquired: true, lockId: created._id };
  } catch (err) {
    if (err?.code !== 11000) throw err;
  }

  const existing = await CronLock.findOne({ jobKey }).lean();
  if (!existing) {
    const retried = await CronLock.create({
      jobKey,
      status: "running",
      source,
      startedAt: new Date(),
    });
    return { acquired: true, lockId: retried._id };
  }

  const isFreshRunning =
    existing.status === "running" &&
    existing.startedAt &&
    Date.now() - new Date(existing.startedAt).getTime() < STALE_LOCK_MS;

  if (existing.status === "completed" || isFreshRunning) {
    return { acquired: false, existing };
  }

  const reclaimed = await CronLock.findOneAndUpdate(
    {
      _id: existing._id,
      status: existing.status,
      startedAt: existing.startedAt,
    },
    {
      $set: {
        status: "running",
        source,
        startedAt: new Date(),
        error: null,
      },
    },
    { new: true }
  ).lean();

  if (!reclaimed) {
    return { acquired: false, existing };
  }
  return { acquired: true, lockId: reclaimed._id };
}

async function finalizeLock(lockId, status, extra = {}) {
  if (!lockId) return;
  try {
    await CronLock.findByIdAndUpdate(lockId, {
      $set: {
        status,
        completedAt: new Date(),
        ...extra,
      },
    });
  } catch (err) {
    console.error("Failed to finalize CronLock:", err);
  }
}

/**
 * Records non-working day metadata and snapshot when the college is closed today.
 */
async function handleNonWorkingDay({
  settings,
  todayDS,
  todayUTCMidnight,
  isNonWorkingByToggle,
  isNonWorkingByHistory,
  dryRun,
}) {
  if (!dryRun) {
    const currentOccasion = settings?.general?.occasion || "";
    const hasLogEntry = (settings?.general?.nonWorkingDaysLog || []).some(
      (entry) =>
        entry?.date &&
        getISTDateKey(entry.date) === todayDS &&
        (!currentOccasion || Boolean(entry.occasion))
    );

    if (isNonWorkingByToggle && (!isNonWorkingByHistory || !hasLogEntry)) {
      const updatedLog = (settings?.general?.nonWorkingDaysLog || []).filter(
        (entry) => !entry?.date || getISTDateKey(entry.date) !== todayDS
      );
      updatedLog.push({ date: todayUTCMidnight, occasion: currentOccasion });

      await Settings.updateOne(
        {},
        {
          $addToSet: { "general.nonWorkingDays": todayUTCMidnight },
          $set: { "general.nonWorkingDaysLog": updatedLog },
        }
      );
    }

    await DailyTimetableSnapshot.updateOne(
      { dateString: todayDS },
      {
        $set: {
          date: todayUTCMidnight,
          dateString: todayDS,
          isWorkingDay: false,
          slots: [],
        },
      },
      { upsert: true }
    );
  }

  return {
    success: true,
    dryRun,
    dateString: todayDS,
    message: `College is closed today (${todayDS} is a non-working day). No notifications sent.`,
    missingTeachersCount: 0,
    notificationCount: 0,
  };
}

/**
 * Runs the missing attendance check for today (IST) and dispatches Web Push alerts.
 */
export async function runMissingAttendanceAlert({
  source = "http",
  force = false,
  dryRun = false,
  now = new Date(),
} = {}) {
  const vapidPublicKey = (
    process.env.VAPID_PUBLIC_KEY ||
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ||
    ""
  ).trim();
  const vapidPrivateKey = (process.env.VAPID_PRIVATE_KEY || "").trim();

  if (!vapidPublicKey || !vapidPrivateKey) {
    return {
      status: 500,
      body: { error: "Push notification VAPID keys are not configured" },
    };
  }

  webpush.setVapidDetails(
    "mailto:admin@scofist.com",
    vapidPublicKey,
    vapidPrivateKey
  );

  await connectToDB();

  const {
    todayDS,
    todayDay,
    istMinutesOfDay,
    startOfDay,
    endOfDay,
    todayUTCMidnight,
  } = getISTClockInfo(now);

  const isScheduledSource =
    source === "scheduler" || source === "scheduler-catchup";
  const shouldUseDailyLock =
    !dryRun &&
    !force &&
    (isScheduledSource || istMinutesOfDay >= DAILY_WINDOW_START_MINUTES_IST);

  let lockId = null;
  if (shouldUseDailyLock) {
    const jobKey = `missing-attendance:${todayDS}`;
    const lockResult = await acquireDailyLock(jobKey, source);
    if (!lockResult.acquired) {
      return {
        status: 200,
        body: {
          success: true,
          skipped: true,
          reason: "already-ran-today",
          dateString: todayDS,
          message: `Missing attendance alert already processed for ${todayDS}.`,
        },
      };
    }
    lockId = lockResult.lockId;
  }

  try {
    const settings = await Settings.findOne({}).select("general").lean();

    const isNonWorkingByToggle = settings?.general?.isWorkingDay === false;
    const isNonWorkingByHistory = (settings?.general?.nonWorkingDays || []).some(
      (dt) => getISTDateKey(dt) === todayDS
    );

    if (isNonWorkingByToggle || isNonWorkingByHistory) {
      const body = await handleNonWorkingDay({
        settings,
        todayDS,
        todayUTCMidnight,
        isNonWorkingByToggle,
        isNonWorkingByHistory,
        dryRun,
      });
      await finalizeLock(lockId, "completed", { summary: body });
      return { status: 200, body };
    }

    const isSeniorOn =
      settings?.general?.seniorDaawa?.isWorkingDay !== false &&
      !(settings?.general?.seniorDaawaNonWorkingDays || []).some(
        (dt) => getISTDateKey(dt) === todayDS
      );
    const isJuniorOn =
      settings?.general?.juniorDaawa?.isWorkingDay !== false &&
      !(settings?.general?.juniorDaawaNonWorkingDays || []).some(
        (dt) => getISTDateKey(dt) === todayDS
      );

    const timeTables = await fetchAllPaged(() =>
      TimeTable.find({ "timeSlots.day": todayDay })
        .select("classId timeSlots")
        .populate("classId", "name section status")
    );

    const expectedPeriods = [];
    const seenSlotKeys = new Set();

    for (const tt of timeTables) {
      if (!tt.classId?._id || tt.classId.status === "Closed") continue;

      const classSection = tt.classId.section || "";
      if (classSection === "Senior Da-awa" && !isSeniorOn) continue;
      if (classSection === "Junior Da-awa" && !isJuniorOn) continue;

      for (const slot of tt.timeSlots || []) {
        if (slot.day !== todayDay) continue;
        const validFromDS = slot.validFrom ? getISTDateKey(slot.validFrom) : null;
        const validToDS = slot.validTo ? getISTDateKey(slot.validTo) : null;

        if (
          (!validFromDS || todayDS >= validFromDS) &&
          (!validToDS || todayDS < validToDS)
        ) {
          const cId = tt.classId._id.toString();
          const tId = slot.teacherId?.toString();
          const sId = slot.subjectId?.toString();
          const dedupeKey = `${cId}_${slot.periodNumber}_${tId || ""}_${sId || ""}`;
          if (seenSlotKeys.has(dedupeKey)) continue;
          seenSlotKeys.add(dedupeKey);

          expectedPeriods.push({
            classId: cId,
            className: tt.classId.name,
            subjectId: sId,
            teacherId: tId,
            periodNumber: slot.periodNumber,
          });
        }
      }
    }

    if (expectedPeriods.length === 0) {
      const body = {
        success: true,
        dryRun,
        dateString: todayDS,
        message: "No periods scheduled for today",
        missingTeachersCount: 0,
        notificationCount: 0,
      };
      await finalizeLock(lockId, "completed", { summary: body });
      return { status: 200, body };
    }

    if (!dryRun) {
      await DailyTimetableSnapshot.updateOne(
        { dateString: todayDS },
        {
          $setOnInsert: {
            date: todayUTCMidnight,
            dateString: todayDS,
            isWorkingDay: true,
            slots: expectedPeriods
              .filter((ep) => ep.teacherId || ep.subjectId)
              .map((ep) => ({
                classId: ep.classId,
                teacherId: ep.teacherId,
                subjectId: ep.subjectId,
                periodNumber: ep.periodNumber,
                day: todayDay,
              })),
          },
        },
        { upsert: true }
      );
    }

    const [attendances, leaveRecords] = await Promise.all([
      fetchAllPaged(() =>
        Attendance.find({ date: { $gte: startOfDay, $lte: endOfDay } }).select(
          "classId subjectId periodNumber"
        )
      ),
      fetchAllPaged(() =>
        TeachersLeaveRecord.find({
          date: { $gte: startOfDay, $lte: endOfDay },
        }).select("teacherId classId periodNumber")
      ),
    ]);

    const markedPeriods = new Set();
    const markedClassPeriods = new Set();
    for (const att of attendances) {
      markedPeriods.add(`${att.classId}_${att.subjectId}_${att.periodNumber}`);
      markedClassPeriods.add(`${att.classId}_${att.periodNumber}`);
    }

    const markedLeaves = new Set(
      leaveRecords.map(
        (lr) => `${lr.teacherId}_${lr.classId}_${lr.periodNumber}`
      )
    );

    const missingByTeacher = {};
    for (const expected of expectedPeriods) {
      if (!expected.teacherId || !expected.classId || !expected.subjectId) continue;

      const key = `${expected.classId}_${expected.subjectId}_${expected.periodNumber}`;
      const classPeriodKey = `${expected.classId}_${expected.periodNumber}`;
      const leaveKey = `${expected.teacherId}_${expected.classId}_${expected.periodNumber}`;

      if (
        !markedPeriods.has(key) &&
        !markedClassPeriods.has(classPeriodKey) &&
        !markedLeaves.has(leaveKey)
      ) {
        if (!missingByTeacher[expected.teacherId]) {
          missingByTeacher[expected.teacherId] = [];
        }
        missingByTeacher[expected.teacherId].push(expected);
      }
    }

    const missingTeacherIds = Object.keys(missingByTeacher);
    if (missingTeacherIds.length === 0) {
      const body = {
        success: true,
        dryRun,
        dateString: todayDS,
        message: "All attendances marked for today!",
        missingTeachersCount: 0,
        notificationCount: 0,
      };
      await finalizeLock(lockId, "completed", { summary: body });
      return { status: 200, body };
    }

    const subjectIds = [
      ...new Set(expectedPeriods.map((ep) => ep.subjectId).filter(Boolean)),
    ];

    const [subjects, teachers] = await Promise.all([
      subjectIds.length > 0
        ? fetchAllPaged(() =>
            Subject.find({ _id: { $in: subjectIds } }).select("name")
          )
        : Promise.resolve([]),
      fetchAllPaged(() =>
        User.find({
          _id: { $in: missingTeacherIds },
          "teacherSpecificField.status": { $ne: "Retired" },
        }).select("_id name pushSubscriptions")
      ),
    ]);

    const subjectMap = {};
    for (const sub of subjects) {
      subjectMap[sub._id.toString()] = sub.name;
    }

    let notificationCount = 0;
    let attemptedCount = 0;
    let failedCount = 0;
    let expiredRemovedCount = 0;
    let teachersWithSubscriptions = 0;
    let teachersWithoutSubscriptions = 0;

    const pushPromises = teachers.map(async (teacher) => {
      const uniqueSubs = getUniqueValidSubscriptions(teacher.pushSubscriptions);
      if (uniqueSubs.length === 0) {
        teachersWithoutSubscriptions++;
        return;
      }

      const missing = missingByTeacher[teacher._id.toString()];
      if (!missing || missing.length === 0) return;

      teachersWithSubscriptions++;
      missing.sort((a, b) => a.periodNumber - b.periodNumber);

      const isMultiple = missing.length > 1;
      const title = isMultiple
        ? `Missing Attendance Alert 🚨 (${missing.length} periods)`
        : "Missing Attendance Alert 🚨";

      let bodyText = `You missed marking attendance ${missing.length} period${isMultiple ? "s" : ""}.\n`;
      bodyText += missing
        .map(
          (m, index) =>
            `${index + 1}. Period: ${m.periodNumber} - ${m.className} (${subjectMap[m.subjectId] || "Subject"})`
        )
        .join("\n");

      const payload = JSON.stringify({
        title,
        body: bodyText,
        url: "/dashboard/my-periods",
        tag: `missing-attendance-${todayDS}`,
      });

      if (dryRun) {
        attemptedCount += uniqueSubs.length;
        return;
      }

      const devicePromises = uniqueSubs.map(async (sub) => {
        attemptedCount++;
        try {
          await webpush.sendNotification(sub, payload, {
            timeout: 10000,
            TTL: 86400,
            urgency: "high",
          });
          notificationCount++;
        } catch (error) {
          failedCount++;
          const statusCode = error?.statusCode;
          const errorBody = String(error?.body || error?.message || error || "");
          console.error(
            `Failed to send push to teacher ${teacher.name} (status=${statusCode ?? "unknown"}):`,
            errorBody
          );

          const isDeadSubscription =
            statusCode === 410 ||
            statusCode === 404 ||
            ((statusCode === 401 || statusCode === 403) &&
              /VapidPkHashMismatch/i.test(errorBody));

          if (isDeadSubscription) {
            try {
              await User.findByIdAndUpdate(teacher._id, {
                $pull: { pushSubscriptions: { endpoint: sub.endpoint } },
              });
              expiredRemovedCount++;
              console.log(
                `Removed invalid/expired push subscription for ${teacher.name}`
              );
            } catch (dbError) {
              console.error(
                `Failed to remove expired subscription for ${teacher.name}:`,
                dbError
              );
            }
          }
        }
      });

      await Promise.all(devicePromises);
    });

    await Promise.all(pushPromises);

    const body = {
      success: true,
      dryRun,
      source,
      message: dryRun
        ? `Dry run complete for ${todayDS}: ${missingTeacherIds.length} teacher(s) missing attendance, ${attemptedCount} device subscription(s) would be notified.`
        : `Sent ${notificationCount} push notifications to teachers with missing attendance.`,
      dateString: todayDS,
      missingTeachersCount: missingTeacherIds.length,
      teachersWithSubscriptions,
      teachersWithoutSubscriptions,
      attemptedCount,
      notificationCount,
      failedCount,
      expiredRemovedCount,
    };

    await finalizeLock(lockId, "completed", { summary: body });
    return { status: 200, body };
  } catch (error) {
    await finalizeLock(lockId, "failed", { error: error?.message || String(error) });
    throw error;
  }
}
