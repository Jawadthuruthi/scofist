import test from "node:test";
import assert from "node:assert/strict";
import {
  getAdjacentResultStudents,
  resolveSwipeNavigationDirection,
} from "../lib/marksResultNavigation.js";

test("returns rank-ordered prev and next students and handles first/last boundaries", () => {
  const rankedStats = [
    { studentId: "S10", studentName: "Amina", rank: 1 },
    { studentId: "S03", studentName: "Bilal", rank: 2 },
    { studentId: "S07", studentName: "Fathima", rank: 2 },
    { studentId: "S01", studentName: "Zaid", rank: 4 },
  ];

  // Rank 1 (first): no previous, next is Rank 2 (S03)
  const first = getAdjacentResultStudents(rankedStats, "S10");
  assert.equal(first.stat.studentId, "S10");
  assert.equal(first.prevStudent, null);
  assert.equal(first.nextStudent.studentId, "S03");

  // Middle student (tied Rank 2): prev is S10, next is S07
  const middle = getAdjacentResultStudents(rankedStats, "S03");
  assert.equal(middle.prevStudent.studentId, "S10");
  assert.equal(middle.nextStudent.studentId, "S07");

  // Last student: prev is S07, no next
  const last = getAdjacentResultStudents(rankedStats, "S01");
  assert.equal(last.prevStudent.studentId, "S07");
  assert.equal(last.nextStudent, null);
});

test("returns null neighbors when student is missing or list has one entry", () => {
  const single = [{ studentId: "S01", studentName: "Only", rank: 1 }];
  const onlyResult = getAdjacentResultStudents(single, "S01");
  assert.equal(onlyResult.stat.studentId, "S01");
  assert.equal(onlyResult.prevStudent, null);
  assert.equal(onlyResult.nextStudent, null);

  const missing = getAdjacentResultStudents(single, "UNKNOWN");
  assert.equal(missing.stat, null);
  assert.equal(missing.prevStudent, null);
  assert.equal(missing.nextStudent, null);
});

test("resolveSwipeNavigationDirection detects horizontal swipes and ignores vertical or table scrolls", () => {
  assert.equal(
    resolveSwipeNavigationDirection({ x: 240, y: 300 }, { x: 140, y: 310 }, false),
    "next"
  );
  assert.equal(
    resolveSwipeNavigationDirection({ x: 100, y: 300 }, { x: 210, y: 305 }, false),
    "prev"
  );
  // Short tap / tiny movement ignored
  assert.equal(
    resolveSwipeNavigationDirection({ x: 100, y: 300 }, { x: 120, y: 300 }, false),
    null
  );
  // Vertical scroll ignored
  assert.equal(
    resolveSwipeNavigationDirection({ x: 100, y: 200 }, { x: 160, y: 320 }, false),
    null
  );
  // Horizontal scroll inside a wide table ignored
  assert.equal(
    resolveSwipeNavigationDirection({ x: 240, y: 300 }, { x: 120, y: 305 }, true),
    null
  );
});
