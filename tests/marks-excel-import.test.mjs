import test from "node:test";
import assert from "node:assert/strict";
import {
  buildExcelImportPlan,
  applyImportedRowsToMarksData,
} from "../lib/marksExcelImport.js";

test("importing into an already-selected exam merges subjects, skips Total sub-headers, and updates matched marks", () => {
  const existingSubjects = [
    {
      name: "ARABIC",
      maxMark: 100,
      passMark: 40,
      subColumns: [
        { name: "CE", maxMark: 20, passMark: 8 },
        { name: "TE", maxMark: 80, passMark: 32 },
      ],
    },
    { name: "FIQH", maxMark: 100, passMark: 40, subColumns: [] },
  ];

  // Export-style two-row header (including per-subject Total and overall Total/%/Remark)
  const sheet = [
    ["Rank", "Adm. No", "Student", "ARABIC", null, null, "FIQH", "Total", "%", "Remark"],
    [null, null, null, "CE", "TE", "Total", null, null, null, null],
    [1, "ADM001", "Ali", 19, 74, 93, "-", 93, 93, "Passed"],
    [2, "ADM002", "Sara", 15, 0, 15, 88, 103, 51.5, "Passed"],
  ];

  const plan = buildExcelImportPlan(sheet, existingSubjects);
  assert.equal(plan.dataStartIndex, 2);
  assert.deepEqual(plan.newSubjects, existingSubjects);
  assert.deepEqual(plan.subjectHeaders, [
    { index: 3, subjIndex: 0, subColIndex: 0 },
    { index: 4, subjIndex: 0, subColIndex: 1 },
    { index: 6, subjIndex: 1, subColIndex: -1 },
  ]);

  const students = [
    { _id: "ADM001", name: "Ali" },
    { _id: "ADM002", name: "Sara" },
    { _id: "ADM003", name: "Zaid" },
  ];
  const existingMarksData = {
    ADM001: { 0: { 0: 10, 1: 50 }, 1: 70 },
    ADM003: { 0: { 0: 12, 1: 60 }, 1: 80 },
  };

  const { newMarksData, matchedStudentIds } = applyImportedRowsToMarksData(
    sheet.slice(plan.dataStartIndex),
    students,
    existingMarksData,
    plan
  );

  assert.deepEqual(matchedStudentIds, ["ADM001", "ADM002"]);
  assert.deepEqual(newMarksData, {
    ADM001: { 0: { 0: 19, 1: 74 }, 1: 70 },
    ADM002: { 0: { 0: 15, 1: 0 }, 1: 88 },
    ADM003: { 0: { 0: 12, 1: 60 }, 1: 80 },
  });
});

test("returns empty matchedStudentIds without mutating existing marks when no students match", () => {
  const existingSubjects = [{ name: "MATHS", maxMark: 100, passMark: 40, subColumns: [] }];
  const sheet = [
    ["Adm. No", "Name", "MATHS"],
    ["UNKNOWN", "Nobody", 95],
  ];

  const plan = buildExcelImportPlan(sheet, existingSubjects);
  const existingMarks = { STU1: { 0: 66 } };
  const { newMarksData, matchedStudentIds } = applyImportedRowsToMarksData(
    sheet.slice(plan.dataStartIndex),
    [{ _id: "STU1", name: "Fathima" }],
    existingMarks,
    plan
  );

  assert.deepEqual(matchedStudentIds, []);
  assert.deepEqual(newMarksData, { STU1: { 0: 66 } });
});
