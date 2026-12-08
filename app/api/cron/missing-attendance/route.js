import { NextResponse } from "next/server";
import webpush from "web-push";
import connectToDB from "@/lib/db";
import TimeTable from "@/models/TimeTable";
import Attendance from "@/models/Attendance";
import User from "@/models/User";
import Class from "@/models/Class";
import Subject from "@/models/Subject";
import Settings from "@/models/Settings";
import DailyTimetableSnapshot from "@/models/DailyTimetableSnapshot";
import TeachersLeaveRecord from "@/models/TeachersLeaveRecord";


// Helper to get consistent YYYY-MM-DD from any Date source using IST Time
const getDS = (date) => {
  if (!date) return "";
  const d = new Date(date);
  if (isNaN(d.getTime())) return "";
  const istDate = new Date(d.getTime() + 5.5 * 60 * 60 * 1000);
  const year = istDate.getUTCFullYear();
  const month = String(istDate.getUTCMonth() + 1).padStart(2, "0");
  const day = String(istDate.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const dynamic = "force-dynamic";

export async function GET(req) {
  try {
    // 1. Verify cron secret from Authorization header or query param (matches middleware.js)
    const authHeader = req.headers.get("authorization");
    const { searchParams } = new URL(req.url);
    const cronSecretParam = searchParams.get("cronSecret");
    const expectedCronSecret = process.env.CRON_SECRET?.trim();

    if (
      !expectedCronSecret ||
      (authHeader !== `Bearer ${expectedCronSecret}` &&
        cronSecretParam !== expectedCronSecret)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const vapidPublicKey = (
      process.env.VAPID_PUBLIC_KEY ||
      process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ||
      ""
    ).trim();
    const vapidPrivateKey = (process.env.VAPID_PRIVATE_KEY || "").trim();

    if (!vapidPublicKey || !vapidPrivateKey) {
      return NextResponse.json(
        { error: "Push notification VAPID keys are not configured" },
        { status: 500 }
      );
    }

    webpush.setVapidDetails(
      "mailto:admin@scofist.com",
      vapidPublicKey,
      vapidPrivateKey
    );

    await connectToDB();

    // 1b. Check if today is a non-working day via Settings — skip entirely if so
    const settings = await Settings.findOne({}).select("general").lean();

    // Get today's IST date string for comparison with nonWorkingDays
    const nowForCheck = new Date();
    const todayISTDateStr = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
    }).format(nowForCheck); // returns YYYY-MM-DD

    const isNonWorkingByToggle = settings?.general?.isWorkingDay === false;
    const isNonWorkingByHistory = (settings?.general?.nonWorkingDays || []).some(
      (dt) => getDS(dt) === todayISTDateStr
    );
    const currentOccasion = settings?.general?.occasion || "";
    const hasLogEntry = (settings?.general?.nonWorkingDaysLog || []).some(
      (entry) =>
        entry?.date &&
        getDS(entry.date) === todayISTDateStr &&
        (!currentOccasion || Boolean(entry.occasion))
    );

    if (isNonWorkingByToggle || isNonWorkingByHistory) {
      // If the college is closed by toggle, ensure today is logged in both nonWorkingDays and nonWorkingDaysLog
      if (isNonWorkingByToggle && (!isNonWorkingByHistory || !hasLogEntry)) {
        const todayIST = new Date(nowForCheck.getTime() + 5.5 * 60 * 60 * 1000);
        const y = todayIST.getUTCFullYear();
        const m = String(todayIST.getUTCMonth() + 1).padStart(2, "0");
        const d = String(todayIST.getUTCDate()).padStart(2, "0");
        const todayMidnight = new Date(`${y}-${m}-${d}T00:00:00.000Z`);

        const updatedLog = (settings?.general?.nonWorkingDaysLog || []).filter(
          (entry) =>
            !entry?.date || getDS(entry.date) !== todayISTDateStr
        );
        updatedLog.push({ date: todayMidnight, occasion: currentOccasion });

        await Settings.updateOne(
          {},
          {
            $addToSet: { "general.nonWorkingDays": todayMidnight },
            $set: { "general.nonWorkingDaysLog": updatedLog },
          }
        );
      }

      // Save an empty snapshot so this date is permanently marked as a non-working day.
      // Future timetable changes won't make this date appear as a school day in history.
      const [istY, istM, istD] = todayISTDateStr.split("-").map(Number);
      const todayUTCMidnight = new Date(Date.UTC(istY, istM - 1, istD));
      await DailyTimetableSnapshot.updateOne(
        { dateString: todayISTDateStr },
        { $set: { date: todayUTCMidnight, dateString: todayISTDateStr, isWorkingDay: false, slots: [] } },
        { upsert: true }
      );

      return NextResponse.json(
        { message: `College is closed today (${todayISTDateStr} is a non-working day). No notifications sent.` },
        { status: 200 }
      );
    }

    // 2. Get today's day of week and date boundaries (all in IST)
    const today = new Date();

    // Use IST timezone for day-of-week checking since the school operates in IST
    const formatter = new Intl.DateTimeFormat("en-US", {
      weekday: "long",
      timeZone: "Asia/Kolkata",
    });
    const todayDay = formatter.format(today); // e.g., "Monday"
    const todayDS = getDS(today); // YYYY-MM-DD in IST

    // Compute IST midnight for today to build correct UTC date boundaries for DB queries.
    // IST is UTC+5:30, so IST midnight = UTC 18:30 of the previous day.
    // e.g. 2024-07-04 00:00 IST = 2024-07-03 18:30:00 UTC
    const [istYear, istMonth, istDay] = todayDS.split("-").map(Number);
    // IST midnight expressed in UTC
    const startOfDayIST = new Date(Date.UTC(istYear, istMonth - 1, istDay, 0, 0, 0, 0) - (5.5 * 60 * 60 * 1000));
    // IST end of day = IST midnight next day - 1ms
    const endOfDayIST = new Date(Date.UTC(istYear, istMonth - 1, istDay + 1, 0, 0, 0, 0) - (5.5 * 60 * 60 * 1000) - 1);

    const startOfDay = startOfDayIST;
    const endOfDay = endOfDayIST;

    const isSeniorOn = settings?.general?.seniorDaawa?.isWorkingDay !== false;
    const isJuniorOn = settings?.general?.juniorDaawa?.isWorkingDay !== false;

    // 3. Fetch timetables that have slots for today
    const timeTables = await TimeTable.find({
      "timeSlots.day": todayDay,
    })
      .populate("classId", "name section status")
      .lean();

    const expectedPeriods = [];
    const seenSlotKeys = new Set();

    timeTables.forEach((tt) => {
      if (!tt.classId?._id || tt.classId.status === "Closed") return;

      const classSection = tt.classId.section || "";
      if (classSection === "Senior Da-awa" && !isSeniorOn) return;
      if (classSection === "Junior Da-awa" && !isJuniorOn) return;

      (tt.timeSlots || []).forEach((slot) => {
        if (slot.day === todayDay) {
          const validFromDS = slot.validFrom ? getDS(slot.validFrom) : null;
          const validToDS = slot.validTo ? getDS(slot.validTo) : null;

          if ((!validFromDS || todayDS >= validFromDS) && (!validToDS || todayDS < validToDS)) {
            const cId = tt.classId._id.toString();
            const tId = slot.teacherId?.toString();
            const sId = slot.subjectId?.toString();
            const dedupeKey = `${cId}_${slot.periodNumber}_${tId || ""}_${sId || ""}`;
            if (seenSlotKeys.has(dedupeKey)) return;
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
      });
    });

    if (expectedPeriods.length === 0) {
      return NextResponse.json({ message: "No periods scheduled for today" });
    }

    // ── SNAPSHOT ──────────────────────────────────────────────────────────────
    // Permanently record today's active timetable so that future timetable
    // changes never alter how this date appears in "timetable view by date".
    // Uses upsert so re-running the cron is idempotent.
    const [istY, istM, istD] = todayDS.split("-").map(Number);
    const todayUTCMidnight = new Date(Date.UTC(istY, istM - 1, istD));
    await DailyTimetableSnapshot.updateOne(
      { dateString: todayDS },
      {
        // $setOnInsert: only writes if this is a new document (upsert creating one).
        // If a snapshot already exists for today (e.g., saved by the PUT handler when
        // the timetable was edited), this call is a no-op — the original state is preserved.
        $setOnInsert: {
          date: todayUTCMidnight,
          dateString: todayDS,
          isWorkingDay: true,
          // Only store slots that have at least a teacher or subject assigned.
          // Slots cleared/reset to null are omitted so the date-view shows them as empty.
          slots: expectedPeriods
            .filter(ep => ep.teacherId || ep.subjectId)
            .map(ep => ({
              classId:      ep.classId,
              teacherId:    ep.teacherId,
              subjectId:    ep.subjectId,
              periodNumber: ep.periodNumber,
              day:          todayDay,
            })),
        },
      },
      { upsert: true }
    );
    // ──────────────────────────────────────────────────────────────────────────

    // 4. Fetch today's attendance and leave records (projected + lean for Atlas M0)
    const [attendances, leaveRecords] = await Promise.all([
      Attendance.find({
        date: { $gte: startOfDay, $lte: endOfDay },
      })
        .select("classId subjectId periodNumber")
        .lean(),
      TeachersLeaveRecord.find({
        date: { $gte: startOfDay, $lte: endOfDay },
      })
        .select("teacherId classId periodNumber")
        .lean(),
    ]);

    // Create sets of marked periods for quick lookup (exact subject match or class+period substitution match)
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

    // 5. Find missing attendances
    const missingByTeacher = {};

    for (const expected of expectedPeriods) {
      // If any crucial ID is missing, skip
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
      return NextResponse.json({
        success: true,
        message: "All attendances marked for today!",
        missingTeachersCount: 0,
        notificationCount: 0,
      });
    }

    // 6. Fetch subjects and active teachers (projected + lean)
    const subjectIds = [...new Set(expectedPeriods.map((ep) => ep.subjectId).filter(Boolean))];
    const [subjects, teachers] = await Promise.all([
      Subject.find({ _id: { $in: subjectIds } }).select("name").lean(),
      User.find({
        _id: { $in: missingTeacherIds },
        "teacherSpecificField.status": { $ne: "Retired" },
      })
        .select("_id name pushSubscriptions")
        .lean(),
    ]);

    const subjectMap = {};
    subjects.forEach((sub) => {
      subjectMap[sub._id.toString()] = sub.name;
    });

    // 7. Send Push Notifications
    let notificationCount = 0;
    let attemptedCount = 0;
    let failedCount = 0;
    let expiredRemovedCount = 0;
    let teachersWithSubscriptions = 0;
    let teachersWithoutSubscriptions = 0;

    const pushPromises = teachers.map(async (teacher) => {
      const subs = Array.isArray(teacher.pushSubscriptions) ? teacher.pushSubscriptions : [];
      if (subs.length === 0) {
        teachersWithoutSubscriptions++;
        return; // Skip if teacher hasn't subscribed
      }

      const missing = missingByTeacher[teacher._id.toString()];
      if (!missing || missing.length === 0) return;

      // Sort missing periods to keep them in order
      missing.sort((a, b) => a.periodNumber - b.periodNumber);

      const isMultiple = missing.length > 1;
      const title = isMultiple
        ? `Missing Attendance Alert 🚨 (${missing.length} periods)`
        : "Missing Attendance Alert 🚨";

      let bodyText = `You missed marking attendance ${missing.length} period${missing.length > 1 ? "s" : ""}.\n`;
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
      });

      // Deduplicate valid subscriptions by endpoint, keeping the newest one (last in the array)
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

      if (uniqueSubs.length === 0) {
        teachersWithoutSubscriptions++;
        return;
      }

      teachersWithSubscriptions++;

      // Send to all registered devices of the teacher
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
          console.error(
            `Failed to send push to teacher ${teacher.name} (status=${error?.statusCode ?? "unknown"}):`,
            error?.body || error?.message || error
          );
          // If status code is 410 or 404, the subscription has expired or is no longer valid.
          if (error?.statusCode === 410 || error?.statusCode === 404) {
            try {
              await User.findByIdAndUpdate(teacher._id, {
                $pull: { pushSubscriptions: { endpoint: sub.endpoint } },
              });
              expiredRemovedCount++;
              console.log(`Removed expired push subscription for ${teacher.name}`);
            } catch (dbError) {
              console.error(`Failed to remove expired subscription for ${teacher.name}:`, dbError);
            }
          }
        }
      });

      await Promise.all(devicePromises);
    });

    await Promise.all(pushPromises);

    return NextResponse.json({
      success: true,
      message: `Sent ${notificationCount} push notifications to teachers with missing attendance.`,
      dateString: todayDS,
      missingTeachersCount: missingTeacherIds.length,
      teachersWithSubscriptions,
      teachersWithoutSubscriptions,
      attemptedCount,
      notificationCount,
      failedCount,
      expiredRemovedCount,
    });

  } catch (error) {
    console.error("Error in missing-attendance cron:", error);
    return NextResponse.json({ 
      error: "Internal server error", 
      details: error.message,
      stack: error.stack
    }, { status: 500 });
  }
}
