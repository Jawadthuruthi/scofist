import test from "node:test";
import assert from "node:assert/strict";
import {
  hasEnteredMark,
  evaluateStudentSubjects,
  resolveExamRemark,
  evaluateSingleSubjectResult,
  filterPopulatedSubjects,
  buildIndividualResultFilename,
} from "../lib/marksResults.js";

test("hasEnteredMark distinguishes blank values from numeric marks including 0", () => {
  assert.equal(hasEnteredMark(undefined), false);
  assert.equal(hasEnteredMark(null), false);
  assert.equal(hasEnteredMark(""), false);
  assert.equal(hasEnteredMark("   "), false);
  assert.equal(hasEnteredMark({}), false);

  assert.equal(hasEnteredMark(0), true);
  assert.equal(hasEnteredMark("0"), true);
  assert.equal(hasEnteredMark(45), true);
  assert.equal(hasEnteredMark("82.5"), true);
});

test("evaluateStudentSubjects does not mark completely blank subject columns as failed", () => {
  const subjects = [
    { name: "MATHS", maxMark: 100, passMark: 40, subColumns: [] },
    { name: "SCIENCE", maxMark: 100, passMark: 40, subColumns: [] },
    {
      name: "ARABIC",
      maxMark: 100,
      passMark: 40,
      subColumns: [
        { name: "CE", maxMark: 20, passMark: 8 },
        { name: "TE", maxMark: 80, passMark: 32 },
      ],
    },
  ];

  // Mark entry style (indexed by subject index and sub-column index)
  // MATHS = 80 (passed), SCIENCE = "" (blank), ARABIC.CE = 15 (passed), ARABIC.TE = "" (blank)
  const marksEntryRow = {
    0: 80,
    1: "",
    2: { 0: 15, 1: "" },
  };
  const entryEval = evaluateStudentSubjects(
    subjects,
    (_, idx) => marksEntryRow[idx],
    { subColByIndex: true, defaultMaxMark: 0 }
  );
  assert.equal(entryEval.total, 95);
  assert.equal(entryEval.maxTotal, 300);
  assert.equal(entryEval.hasAnyMark, true);
  assert.equal(entryEval.hasFailed, false);
  assert.equal(
    resolveExamRemark({
      hasAnyMark: entryEval.hasAnyMark,
      hasFailed: entryEval.hasFailed,
      percentage: "31.7",
    }),
    "Passed"
  );

  // Saved exam result style (keyed by subject name and sub-column name)
  // SCIENCE and ARABIC.TE omitted completely from saved marks
  const savedMarksMap = {
    MATHS: 80,
    ARABIC: { CE: 15 },
  };
  const resultEval = evaluateStudentSubjects(
    subjects,
    (subj) => savedMarksMap[subj.name],
    { subColByIndex: false, defaultMaxMark: 100 }
  );
  assert.equal(resultEval.total, 95);
  assert.equal(resultEval.maxTotal, 300);
  assert.equal(resultEval.hasAnyMark, true);
  assert.equal(resultEval.hasFailed, false);
  assert.equal(
    resolveExamRemark({
      hasAnyMark: resultEval.hasAnyMark,
      hasFailed: resultEval.hasFailed,
      percentage: "31.7",
    }),
    "Passed"
  );
});

test("evaluateStudentSubjects still marks explicitly entered 0 or failing mark as failed", () => {
  const subjects = [
    { name: "MATHS", maxMark: 100, passMark: 40, subColumns: [] },
    { name: "SCIENCE", maxMark: 100, passMark: 40, subColumns: [] },
  ];

  const zeroMarks = { MATHS: 0, SCIENCE: "" };
  const zeroEval = evaluateStudentSubjects(
    subjects,
    (subj) => zeroMarks[subj.name],
    { subColByIndex: false, defaultMaxMark: 100 }
  );
  assert.equal(zeroEval.hasAnyMark, true);
  assert.equal(zeroEval.hasFailed, true);
  assert.equal(
    resolveExamRemark({
      hasAnyMark: zeroEval.hasAnyMark,
      hasFailed: zeroEval.hasFailed,
      percentage: "0.0",
    }),
    "Failed"
  );
});

test("resolveExamRemark returns '-' when student has no entered marks at all", () => {
  const subjects = [
    { name: "MATHS", maxMark: 100, passMark: 40, subColumns: [] },
  ];
  const emptyEval = evaluateStudentSubjects(subjects, () => undefined);
  assert.equal(emptyEval.hasAnyMark, false);
  assert.equal(emptyEval.hasFailed, false);
  assert.equal(
    resolveExamRemark({
      hasAnyMark: emptyEval.hasAnyMark,
      hasFailed: emptyEval.hasFailed,
      percentage: "0.0",
      gradingScale: [{ min: 0, max: 39, remark: "Failed" }],
    }),
    "-"
  );
});

test("evaluateSingleSubjectResult treats blank sub-column as unentered rather than failed", () => {
  const subj = {
    name: "ARABIC",
    maxMark: 100,
    passMark: 40,
    subColumns: [
      { name: "CE", maxMark: 20, passMark: 8 },
      { name: "TE", maxMark: 80, passMark: 32 },
    ],
  };

  const partial = evaluateSingleSubjectResult(subj, { CE: 16 });
  assert.equal(partial.hasMark, true);
  assert.equal(partial.isFailed, false);
  assert.equal(partial.subjTotal, 16);
  assert.equal(partial.maxMarkTotal, 100);
  assert.equal(partial.passMarkTotal, 40);

  const scalarZeroPass = evaluateSingleSubjectResult(
    { name: "GK", maxMark: 50, passMark: 0, subColumns: [] },
    25
  );
  assert.equal(scalarZeroPass.maxMarkTotal, 50);
  assert.equal(scalarZeroPass.passMarkTotal, 0);
  assert.equal(scalarZeroPass.isFailed, false);

  const blank = evaluateSingleSubjectResult(subj, {});
  assert.equal(blank.hasMark, false);
  assert.equal(blank.isFailed, false);
});

test("filterPopulatedSubjects excludes completely blank subject columns and blank sub-columns", () => {
  const subjects = [
    { name: "MATHS", maxMark: 100, passMark: 40, subColumns: [] },
    { name: "SCIENCE", maxMark: 100, passMark: 40, subColumns: [] },
    {
      name: "ARABIC",
      maxMark: 100,
      passMark: 40,
      subColumns: [
        { name: "CE", maxMark: 20, passMark: 8 },
        { name: "TE", maxMark: 80, passMark: 32 },
      ],
    },
    {
      name: "HISTORY",
      maxMark: 100,
      passMark: 40,
      subColumns: [{ name: "LAB", maxMark: 30, passMark: 12 }],
    },
  ];

  // Saved-exam format: SCIENCE and HISTORY are completely blank across all students;
  // ARABIC only has TE entered (CE completely blank).
  const examStudents = [
    { studentId: "S1", marks: { MATHS: 80, ARABIC: { TE: 65 } } },
    { studentId: "S2", marks: { MATHS: "", ARABIC: {} } },
  ];

  const visible = filterPopulatedSubjects(
    subjects,
    examStudents,
    (entry, subj) => entry.marks?.[subj.name],
    { subColByIndex: false }
  );

  assert.deepEqual(
    visible.map((s) => s.name),
    ["MATHS", "ARABIC"]
  );
  assert.deepEqual(
    visible[1].subColumns.map((sc) => sc.name),
    ["TE"]
  );

  // Totals evaluated over visible subjects exclude completely blank columns from maxTotal
  const evalS1 = evaluateStudentSubjects(
    visible,
    (subj) => examStudents[0].marks[subj.name],
    { subColByIndex: false, defaultMaxMark: 100, defaultPassMark: 0 }
  );
  assert.equal(evalS1.total, 145);
  assert.equal(evalS1.maxTotal, 180);
  assert.equal(evalS1.hasFailed, false);

  // Mark-entry indexed format preserves _origIndex and _origSubIndex
  const entryStudents = [{ _id: "S1" }, { _id: "S2" }];
  const marksData = {
    S1: { 0: 80, 1: "", 2: { 0: "", 1: 65 }, 3: { 0: "" } },
    S2: { 0: "", 1: "" },
  };
  const visibleEntry = filterPopulatedSubjects(
    subjects,
    entryStudents,
    (st, _, subjIdx) => marksData[st._id]?.[subjIdx],
    { subColByIndex: true }
  );
  assert.deepEqual(
    visibleEntry.map((s) => s.name),
    ["MATHS", "ARABIC"]
  );
  const evalEntryS1 = evaluateStudentSubjects(
    visibleEntry,
    (subj) => marksData.S1?.[subj._origIndex],
    { subColByIndex: true, defaultMaxMark: 0, defaultPassMark: 0 }
  );
  assert.equal(evalEntryS1.total, 145);
  assert.equal(evalEntryS1.maxTotal, 180);
  assert.equal(evalEntryS1.hasFailed, false);
});

test("per-student filterPopulatedSubjects omits subjects with no mark entered for that student", () => {
  const subjects = [
    { name: "MATHS", maxMark: 100, passMark: 40, subColumns: [] },
    { name: "ENGLISH", maxMark: 100, passMark: 40, subColumns: [] },
    { name: "URDU", maxMark: 100, passMark: 40, subColumns: [] },
  ];

  // URDU has marks for another student in the exam, but NOT for this student
  const studentMarksMap = { MATHS: 80, ENGLISH: 70 };
  const studentSubjects = filterPopulatedSubjects(
    subjects,
    [{ marksMap: studentMarksMap }],
    (item, subj) => item.marksMap[subj.name],
    { subColByIndex: false }
  );

  assert.deepEqual(
    studentSubjects.map((s) => s.name),
    ["MATHS", "ENGLISH"]
  );

  const studentEval = evaluateStudentSubjects(
    studentSubjects,
    (subj) => studentMarksMap[subj.name],
    { subColByIndex: false, defaultMaxMark: 100, defaultPassMark: 0 }
  );
  assert.equal(studentEval.total, 150);
  assert.equal(studentEval.maxTotal, 200);
  assert.equal(studentEval.hasFailed, false);
});

test("buildIndividualResultFilename creates unique sanitized PNG filenames", () => {
  assert.equal(
    buildIndividualResultFilename("Amina P.", "S101", "Mid Term 2026"),
    "Amina_P_S101_Mid_Term_2026_Result.png"
  );
  assert.equal(
    buildIndividualResultFilename("Muhammed", "ADM-02", "Final"),
    "Muhammed_ADM-02_Final_Result.png"
  );
  assert.equal(
    buildIndividualResultFilename("", "", ""),
    "Student_Result_Result.png"
  );
});
