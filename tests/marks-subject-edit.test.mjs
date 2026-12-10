import test from "node:test";
import assert from "node:assert/strict";
import {
  prepareSubColumnsForEdit,
  buildSavedSubject,
  remapMarksOnSubjectEdit,
} from "../lib/marksSubjectEdit.js";

test("deleting the first sub-column keeps surviving sub-column marks intact (including 0)", () => {
  const originalSubs = [
    { name: "CE", maxMark: 20, passMark: 8 },
    { name: "TE", maxMark: 80, passMark: 32 },
    { name: "PR", maxMark: 10, passMark: 4 },
  ];
  const editable = prepareSubColumnsForEdit(originalSubs);
  // Delete "CE" at index 0 in the popup
  const afterDelete = editable.filter((_, idx) => idx !== 0);

  const { formSubColumns, finalSubject } = buildSavedSubject({
    name: "MATHS",
    maxMark: 110,
    passMark: 44,
    subColumns: afterDelete,
  });

  assert.deepEqual(finalSubject.subColumns, [
    { name: "TE", maxMark: 80, passMark: 32 },
    { name: "PR", maxMark: 10, passMark: 4 },
  ]);
  assert.equal(finalSubject.maxMark, 90);
  assert.equal(finalSubject.passMark, 36);

  const prevMarks = {
    stu1: { 0: { 0: 18, 1: 0, 2: 9 }, 1: { 0: 15, 1: 60 } },
    stu2: { 0: { 0: 12, 1: 72, 2: 8 }, 1: 85 },
  };

  const nextMarks = remapMarksOnSubjectEdit(prevMarks, 0, formSubColumns, true);

  assert.deepEqual(nextMarks, {
    stu1: { 0: { 0: 0, 1: 9 }, 1: { 0: 15, 1: 60 } },
    stu2: { 0: { 0: 72, 1: 8 }, 1: 85 },
  });
});

test("deleting a middle or multiple sub-columns preserves exact surviving columns", () => {
  const originalSubs = [
    { name: "CE", maxMark: 20, passMark: 8 },
    { name: "TE", maxMark: 50, passMark: 20 },
    { name: "VIVA", maxMark: 30, passMark: 12 },
  ];
  // Simulate deleting "CE" (idx 0) and then "VIVA" (now idx 1), leaving only "TE"
  let editable = prepareSubColumnsForEdit(originalSubs);
  editable = editable.filter((_, idx) => idx !== 0);
  editable = editable.filter((_, idx) => idx !== 1);

  const { formSubColumns, finalSubject } = buildSavedSubject({
    name: "ENGLISH",
    subColumns: editable,
  });

  assert.deepEqual(finalSubject.subColumns, [{ name: "TE", maxMark: 50, passMark: 20 }]);

  const prevMarks = {
    stu1: { 0: 55, 1: { 0: 19, 1: 42, 2: 27 } },
    stu2: { 0: 70, 1: { 0: 14 } }, // stu2 had no mark entered for TE or VIVA
  };

  const nextMarks = remapMarksOnSubjectEdit(prevMarks, 1, formSubColumns, true);

  assert.deepEqual(nextMarks, {
    stu1: { 0: 55, 1: { 0: 42 } },
    stu2: { 0: 70 },
  });
});

test("deleting a sub-column while renaming another and adding a new one", () => {
  const originalSubs = [
    { name: "CE", maxMark: 20, passMark: 8 },
    { name: "TE", maxMark: 80, passMark: 32 },
  ];
  let editable = prepareSubColumnsForEdit(originalSubs);
  // Delete "CE", rename "TE" -> "THEORY", and add new "ORAL"
  editable = editable.filter((_, idx) => idx !== 0);
  editable[0] = { ...editable[0], name: "THEORY" };
  editable.push({ name: "ORAL", maxMark: 25, passMark: 10 });

  const { formSubColumns, finalSubject } = buildSavedSubject({
    name: "ARABIC",
    subColumns: editable,
  });

  assert.deepEqual(finalSubject.subColumns, [
    { name: "THEORY", maxMark: 80, passMark: 32 },
    { name: "ORAL", maxMark: 25, passMark: 10 },
  ]);
  assert.equal("_origIndex" in finalSubject.subColumns[0], false);

  const prevMarks = {
    stu1: { 0: { 0: 17, 1: 68 } },
  };
  const nextMarks = remapMarksOnSubjectEdit(prevMarks, 0, formSubColumns, true);

  assert.deepEqual(nextMarks, {
    stu1: { 0: { 0: 68 } },
  });
});

test("deleting all sub-columns clears stale object marks without affecting other subjects", () => {
  const { formSubColumns, finalSubject } = buildSavedSubject({
    name: "FIQH",
    maxMark: 100,
    passMark: 40,
    subColumns: [],
  });
  assert.deepEqual(finalSubject.subColumns, []);

  const prevMarks = {
    stu1: { 0: { 0: 15, 1: 50 }, 1: { 0: 10, 1: 40 } },
  };
  const nextMarks = remapMarksOnSubjectEdit(prevMarks, 0, formSubColumns, true);

  assert.deepEqual(nextMarks, {
    stu1: { 1: { 0: 10, 1: 40 } },
  });
});

test("converting single-mark subject to sub-columns clears scalar mark, and editing scalar keeps it", () => {
  const withNewSubCols = buildSavedSubject({
    name: "HISTORY",
    subColumns: [{ name: "CE", maxMark: 20, passMark: 8 }],
  });
  const converted = remapMarksOnSubjectEdit(
    { stu1: { 0: 77, 1: 88 } },
    0,
    withNewSubCols.formSubColumns,
    false
  );
  assert.deepEqual(converted, { stu1: { 1: 88 } });

  const scalarEdit = buildSavedSubject({
    name: "HISTORY",
    maxMark: 100,
    passMark: 40,
    subColumns: [],
  });
  const kept = remapMarksOnSubjectEdit(
    { stu1: { 0: 77, 1: 88 } },
    0,
    scalarEdit.formSubColumns,
    false
  );
  assert.deepEqual(kept, { stu1: { 0: 77, 1: 88 } });
});
