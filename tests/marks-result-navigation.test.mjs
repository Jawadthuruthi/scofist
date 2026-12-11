import test from "node:test";
import assert from "node:assert/strict";
import {
  getAdjacentResultStudents,
  resolveSwipeNavigationDirection,
  isEditableEventTarget,
  resolveArrowKeyDirection,
  getKeyboardNavigatedStudentId,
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

test("isEditableEventTarget identifies inputs, textareas, selects, and contenteditable nodes", () => {
  assert.equal(isEditableEventTarget(null), false);
  assert.equal(isEditableEventTarget({ tagName: "BUTTON" }), false);
  assert.equal(isEditableEventTarget({ tagName: "DIV" }), false);
  assert.equal(isEditableEventTarget({ tagName: "INPUT" }), true);
  assert.equal(isEditableEventTarget({ tagName: "textarea" }), true);
  assert.equal(isEditableEventTarget({ tagName: "SELECT" }), true);
  assert.equal(isEditableEventTarget({ tagName: "DIV", isContentEditable: true }), true);
});

test("resolveArrowKeyDirection handles ArrowLeft/ArrowRight and blocks modifiers, editable targets, and overlays", () => {
  assert.equal(resolveArrowKeyDirection({ key: "ArrowLeft" }), "prev");
  assert.equal(resolveArrowKeyDirection({ key: "ArrowRight" }), "next");
  assert.equal(resolveArrowKeyDirection({ key: "ArrowUp" }), null);
  assert.equal(resolveArrowKeyDirection({ key: "Enter" }), null);

  assert.equal(resolveArrowKeyDirection({ key: "ArrowLeft", altKey: true }), null);
  assert.equal(resolveArrowKeyDirection({ key: "ArrowRight", ctrlKey: true }), null);
  assert.equal(resolveArrowKeyDirection({ key: "ArrowRight", metaKey: true }), null);
  assert.equal(resolveArrowKeyDirection({ key: "ArrowLeft", shiftKey: true }), null);
  assert.equal(resolveArrowKeyDirection({ key: "ArrowLeft", isEditable: true }), null);
  assert.equal(resolveArrowKeyDirection({ key: "ArrowRight", hasOpenOverlay: true }), null);
  assert.equal(resolveArrowKeyDirection({ key: "ArrowRight", isDisabled: true }), null);
});

test("getKeyboardNavigatedStudentId resolves rank-ordered neighbor IDs and respects boundaries", () => {
  const rankedStats = [
    { studentId: "S10", studentName: "Amina", rank: 1 },
    { studentId: "S03", studentName: "Bilal", rank: 2 },
    { studentId: "S01", studentName: "Zaid", rank: 3 },
  ];

  // Moving right/left from middle student
  assert.equal(
    getKeyboardNavigatedStudentId({
      eventOptions: { key: "ArrowRight" },
      resultViewStats: rankedStats,
      selectedStudentId: "S03",
    }),
    "S01"
  );
  assert.equal(
    getKeyboardNavigatedStudentId({
      eventOptions: { key: "ArrowLeft" },
      resultViewStats: rankedStats,
      selectedStudentId: "S03",
    }),
    "S10"
  );

  // Boundaries stay put (return null)
  assert.equal(
    getKeyboardNavigatedStudentId({
      eventOptions: { key: "ArrowLeft" },
      resultViewStats: rankedStats,
      selectedStudentId: "S10",
    }),
    null
  );
  assert.equal(
    getKeyboardNavigatedStudentId({
      eventOptions: { key: "ArrowRight" },
      resultViewStats: rankedStats,
      selectedStudentId: "S01",
    }),
    null
  );

  // Disabled / input target returns null even inside valid range
  assert.equal(
    getKeyboardNavigatedStudentId({
      eventOptions: { key: "ArrowRight", isEditable: true },
      resultViewStats: rankedStats,
      selectedStudentId: "S03",
    }),
    null
  );
});
