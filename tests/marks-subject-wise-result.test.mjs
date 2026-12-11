import test from "node:test";
import assert from "node:assert/strict";
import { computeSubjectWiseResultStats } from "../lib/marksSubjectWiseResult.js";

test("computes rank-ordered Subject Wise results for single-mark subjects", () => {
  const exam = {
    examName: "MID TERM",
    subjects: [
      { name: "MATHS", maxMark: 100, passMark: 40, subColumns: [] },
      { name: "ENGLISH", maxMark: 50, passMark: 20, subColumns: [] },
    ],
    students: [
      {
        studentId: { _id: "S01", name: "Ali" },
        marks: { MATHS: 35, ENGLISH: 45 },
      },
      {
        studentId: { _id: "S02", name: "Sara" },
        marks: { MATHS: 90, ENGLISH: 15 },
      },
      {
        studentId: { _id: "S03", name: "Zaid" },
        marks: { ENGLISH: 30 }, // No mark for MATHS
      },
      {
        studentId: { _id: "S04", name: "Fathima" },
        marks: { MATHS: 90, ENGLISH: 40 },
      },
    ],
  };

  const res = computeSubjectWiseResultStats(exam, "0");
  assert.equal(res.subject.name, "MATHS");
  assert.equal(res.rows.length, 4);

  // S02 and S04 tie at Rank 1 (90), S01 is Rank 3 (35, Failed), S03 is unranked at bottom
  assert.deepEqual(
    res.rows.map((r) => ({
      id: r.studentId,
      rank: r.rank,
      mark: r.displayMark,
      pct: r.percentage,
      remark: r.remark,
    })),
    [
      { id: "S02", rank: 1, mark: 90, pct: "90.0", remark: "Passed" },
      { id: "S04", rank: 1, mark: 90, pct: "90.0", remark: "Passed" },
      { id: "S01", rank: 3, mark: 35, pct: "35.0", remark: "Failed" },
      { id: "S03", rank: null, mark: "-", pct: null, remark: "-" },
    ]
  );
  assert.equal(res.rows[2].isFailed, true);
  assert.equal(res.rows[3].hasMark, false);
});

test("computes Subject Wise results with sub-columns and per-sub-column pass check", () => {
  const exam = {
    examName: "FINAL",
    subjects: [
      {
        name: "ARABIC",
        maxMark: 100,
        passMark: 40,
        subColumns: [
          { name: "CE", maxMark: 20, passMark: 8 },
          { name: "TE", maxMark: 80, passMark: 32 },
        ],
      },
    ],
    students: [
      {
        studentId: { _id: "S01", name: "Noor" },
        marks: { ARABIC: { CE: 5, TE: 70 } }, // total 75, but CE failed (< 8)
      },
      {
        studentId: { _id: "S02", name: "Omar" },
        marks: { ARABIC: { CE: 18, TE: 60 } }, // total 78, Passed
      },
    ],
  };

  const res = computeSubjectWiseResultStats(exam, "0");
  assert.equal(res.rows[0].studentId, "S02");
  assert.equal(res.rows[0].rank, 1);
  assert.equal(res.rows[0].displayMark, 78);
  assert.equal(res.rows[0].remark, "Passed");

  assert.equal(res.rows[1].studentId, "S01");
  assert.equal(res.rows[1].rank, 2);
  assert.equal(res.rows[1].displayMark, 75);
  assert.equal(res.rows[1].isFailed, true);
  assert.equal(res.rows[1].remark, "Failed");
  assert.deepEqual(res.rows[1].subColumnValues, [
    { name: "CE", value: 5, isFailed: true },
    { name: "TE", value: 70, isFailed: false },
  ]);
});

test("returns empty rows when subjectIndex is empty or out of bounds", () => {
  const exam = { subjects: [{ name: "FIQH" }], students: [] };
  assert.deepEqual(computeSubjectWiseResultStats(exam, ""), { subject: null, rows: [] });
  assert.deepEqual(computeSubjectWiseResultStats(exam, "9"), { subject: null, rows: [] });
});

test("does not fail subject when a sub-column is completely blank", () => {
  const exam = {
    examName: "UNIT TEST",
    subjects: [
      {
        name: "ARABIC",
        maxMark: 100,
        passMark: 40,
        subColumns: [
          { name: "CE", maxMark: 20, passMark: 8 },
          { name: "TE", maxMark: 80, passMark: 32 },
        ],
      },
    ],
    students: [
      {
        studentId: { _id: "S01", name: "Noor" },
        marks: { ARABIC: { CE: 16 } }, // TE not entered yet
      },
    ],
  };

  const res = computeSubjectWiseResultStats(exam, "0");
  assert.equal(res.rows[0].isFailed, false);
  assert.equal(res.rows[0].remark, "Passed");
  assert.deepEqual(res.rows[0].subColumnValues, [
    { name: "CE", value: 16, isFailed: false },
    { name: "TE", value: "-", isFailed: false },
  ]);
});
