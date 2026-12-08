import connectToDB from "@/lib/db";
import { resolvePeriodsPayload } from "@/lib/periods";
import { getCachedSettings } from "@/lib/settings";
import { sortClasses, WEEKDAYS } from "@/lib/utils";
import Attendance from "@/models/Attendance";
import Batch from "@/models/Batch";
import Class from "@/models/Class";
import Debtor from "@/models/Debtor";
import LeaveRecord from "@/models/LeaveRecord";
import Period from "@/models/Period";
import Subject from "@/models/Subject";
import TeachersLeaveRecord from "@/models/TeachersLeaveRecord";
import TimeTable from "@/models/TimeTable";
import Update from "@/models/Update";
import User from "@/models/User";

const BATCH_LIMIT = 100;
const MAX_BATCH_PAGES = 50;

/**
 * Fetches all matching records using bounded page slices (limit <= 100, .lean())
 * to satisfy Atlas M0 query constraints without truncating large days.
 */
async function findAllBatched(buildQuery) {
  const results = [];
  for (let page = 0; page < MAX_BATCH_PAGES; page++) {
    const chunk = await buildQuery(page * BATCH_LIMIT, BATCH_LIMIT);
    if (!Array.isArray(chunk) || chunk.length === 0) {
      break;
    }
    results.push(...chunk);
    if (chunk.length < BATCH_LIMIT) {
      break;
    }
  }
  return results;
}

function formatClasses(rawClasses) {
  const formatted = rawClasses.map((cls) => ({
    ...cls,
    shortname: cls.shortname,
    batchName: cls.batchId?.name,
    teacherName: cls.teacherId?.name,
    status: cls.status || "Active",
    coreSubjectsName: (cls.coreSubjects || []).map((s) => s?.name || ""),
    coreSubjectIds: (cls.coreSubjects || []).map((s) => s?._id || s),
    majorSubjectsName: (cls.majorSubjects || []).map((s) => s?.name || ""),
    majorSubjectIds: (cls.majorSubjects || []).map((s) => s?._id || s),
    subjectsName: [
      ...(cls.coreSubjects || []).map((s) => s?.name || ""),
      ...(cls.majorSubjects || []).map((s) => s?.name || ""),
    ],
    subjectIds: [
      ...(cls.coreSubjects || []).map((s) => s?._id || s),
      ...(cls.majorSubjects || []).map((s) => s?._id || s),
    ],
  }));

  formatted.sort((a, b) => {
    const classCompare = sortClasses(a, b, (item) => item?.originalName || item?.name || "");
    if (classCompare !== 0) return classCompare;
    return String(a?.name || "").localeCompare(String(b?.name || ""));
  });

  return formatted;
}

function formatBatches(rawBatches) {
  return rawBatches.map((b) => ({
    ...b,
    academicYear:
      b.startYear && b.endYear
        ? `${b.startYear}-${String(b.endYear % 100).padStart(2, "0")}`
        : "",
  }));
}

function formatAttendances(rawAttendances) {
  return rawAttendances.map((att) => {
    if (!Array.isArray(att.attendanceData)) return att;
    return {
      ...att,
      attendanceData: att.attendanceData.map((student) => ({
        ...student,
        studentId: student.studentId?._id || student.studentId,
        studentName: student.studentId?.name,
      })),
    };
  });
}

function formatLeaveRecords(rawLeaveRecords) {
  return rawLeaveRecords
    .map((rec) => ({
      ...rec,
      arrivedDate: rec.arrivedDate || "",
      studentId: rec.studentId?._id,
      studentName: rec.studentId?.name,
      classId: rec.classId?._id,
      className: rec.classId?.name,
      studentStatus: rec.studentId?.studentSpecificField?.status,
    }))
    .filter((rec) => rec.studentStatus === "Active");
}

function serializePlain(value) {
  return JSON.parse(JSON.stringify(value));
}

export async function loadStudentDashboardData(userId) {
  await connectToDB();

  const [rawClasses, rawBatches, updates, debts, fullStudent] = await Promise.all([
    findAllBatched((skip, limit) =>
      Class.find({ status: { $ne: "Closed" } })
        .select("_id name shortname batchId status")
        .populate("batchId", "name")
        .skip(skip)
        .limit(limit)
        .lean()
    ),
    findAllBatched((skip, limit) =>
      Batch.find({})
        .select("_id name startYear endYear status")
        .sort({ _id: 1 })
        .collation({ locale: "en_US", numericOrdering: true })
        .skip(skip)
        .limit(limit)
        .lean()
    ),
    Update.find({})
      .select("_id heading date news image")
      .sort({ date: -1 })
      .limit(10)
      .lean(),
    userId
      ? Debtor.find({ studentId: userId })
          .select("category year totalAmount payments")
          .sort({ createdAt: -1 })
          .limit(BATCH_LIMIT)
          .lean()
      : Promise.resolve([]),
    userId ? User.findById(userId).lean() : Promise.resolve(null),
  ]);

  const debtBalances = (debts || [])
    .filter((d) => d.totalAmount - (d.payments || []).reduce((s, p) => s + p.amount, 0) > 0)
    .map((d) => ({
      category: d.category,
      year: d.year,
      balance: d.totalAmount - (d.payments || []).reduce((s, p) => s + p.amount, 0),
    }));

  return serializePlain({
    classes: formatClasses(rawClasses),
    batches: formatBatches(rawBatches),
    updates,
    debtBalances,
    fullStudent,
  });
}

export async function loadDashboardData({ dateStr, activeRole }) {
  await connectToDB();

  // Reference Subject so Mongoose always has Subject schema registered in dev mode
  void Subject.modelName;

  const [yNum, mNum, dNum] = dateStr.split("-").map(Number);
  const dayName = WEEKDAYS[new Date(Date.UTC(yNum, mNum - 1, dNum)).getUTCDay()] || "";
  const startOfDay = new Date(`${dateStr}T00:00:00.000Z`);
  const endOfDay = new Date(`${dateStr}T23:59:59.999Z`);
  const nextDay = new Date(startOfDay.getTime() + 24 * 60 * 60 * 1000);

  const shouldPreloadTimeTable = Boolean(
    dayName &&
      dayName !== "Friday" &&
      ["Teacher", "College Admin", "Org Admin"].includes(activeRole)
  );

  const [
    settings,
    rawClasses,
    rawBatches,
    teachers,
    allPeriods,
    rawAttendances,
    rawLeaveRecords,
    teachersLeaveRecord,
    rawTimeTables,
  ] = await Promise.all([
    getCachedSettings(),
    findAllBatched((skip, limit) =>
      Class.find({ status: { $ne: "Closed" } })
        .select("_id name shortname batchId teacherId section status coreSubjects majorSubjects")
        .populate("batchId", "name")
        .populate("teacherId", "name")
        .populate("coreSubjects", "name")
        .populate("majorSubjects", "name")
        .skip(skip)
        .limit(limit)
        .lean()
    ),
    findAllBatched((skip, limit) =>
      Batch.find({})
        .select("_id name startYear endYear status")
        .sort({ _id: 1 })
        .collation({ locale: "en_US", numericOrdering: true })
        .skip(skip)
        .limit(limit)
        .lean()
    ),
    findAllBatched((skip, limit) =>
      User.find({
        roles: { $in: ["Teacher"] },
        "teacherSpecificField.status": { $in: ["Active", "Principal", "Guest"] },
      })
        .select(
          "_id name email profilePic contactNumber dateOfBirth address place district teacherSpecificField.status"
        )
        .sort({ _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean()
    ),
    findAllBatched((skip, limit) =>
      Period.find({})
        .select("_id periodNumber startTime endTime isSpecialDay schedule")
        .sort({ periodNumber: 1 })
        .skip(skip)
        .limit(limit)
        .lean()
    ),
    findAllBatched((skip, limit) =>
      Attendance.find({ date: { $gte: startOfDay, $lte: endOfDay } })
        .select("_id classId batchId subjectId teacherId periodNumber day date attendanceData")
        .populate("classId", "name")
        .populate("subjectId", "name")
        .populate("teacherId", "name")
        .populate({
          path: "attendanceData.studentId",
          select: "name",
        })
        .sort({ date: -1 })
        .skip(skip)
        .limit(limit)
        .lean()
    ),
    findAllBatched((skip, limit) =>
      LeaveRecord.find({
        $or: [
          { arrivedDate: { $exists: false } },
          { arrivedDate: null },
          { arrivedDate: "" },
        ],
      })
        .select("_id classId studentId dateOfLeave leaveReason dateOfArrival arrivedDate lateReason remark")
        .populate("studentId", "_id name studentSpecificField.status")
        .populate("classId", "_id name")
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean()
    ),
    findAllBatched((skip, limit) =>
      TeachersLeaveRecord.find({ date: { $gte: startOfDay, $lt: nextDay } })
        .select("_id teacherId classId periodNumber date leaveReason")
        .populate("teacherId", "name")
        .populate("classId", "name")
        .sort({ date: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean()
    ),
    shouldPreloadTimeTable
      ? findAllBatched((skip, limit) =>
          TimeTable.find({ timeSlots: { $elemMatch: { day: dayName } } })
            .select("_id classId timeSlots updatedAt")
            .populate({
              path: "classId",
              select: "name shortname batchId section",
              populate: { path: "batchId", select: "name" },
            })
            .populate("timeSlots.subjectId", "name")
            .populate("timeSlots.teacherId", "name")
            .sort({ updatedAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean()
        )
      : Promise.resolve([]),
  ]);

  const { periods } = resolvePeriodsPayload({
    settings,
    allPeriods,
    dateParam: dateStr,
    page: 0,
    limit: Infinity,
  });

  const timeTables = (rawTimeTables || []).map((tt) => ({
    ...tt,
    timeSlots: (tt.timeSlots || []).filter((slot) => slot.day === dayName),
  }));

  return serializePlain({
    settings,
    classes: formatClasses(rawClasses),
    batches: formatBatches(rawBatches),
    teachers,
    periods,
    attendances: formatAttendances(rawAttendances),
    leaveRecords: formatLeaveRecords(rawLeaveRecords),
    teachersLeaveRecord,
    timeTables,
    dayName,
  });
}
