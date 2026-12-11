import test from "node:test";
import assert from "node:assert/strict";
import {
  getSelectAllState,
  toggleSelectAllValues,
} from "../lib/marksMultiSelect.js";

const STUDENTS = [
  { value: "S001", label: "Amina (S001)" },
  { value: "S002", label: "Bilal (S002)" },
  { value: "S003", label: "Fathima (S003)" },
];

test("getSelectAllState handles empty, partial, and full selections", () => {
  assert.deepEqual(getSelectAllState([], []), {
    allSelected: false,
    someSelected: false,
  });

  assert.deepEqual(getSelectAllState(STUDENTS, []), {
    allSelected: false,
    someSelected: false,
  });

  assert.deepEqual(getSelectAllState(STUDENTS, ["S002"]), {
    allSelected: false,
    someSelected: true,
  });

  assert.deepEqual(getSelectAllState(STUDENTS, ["S001", "S002", "S003"]), {
    allSelected: true,
    someSelected: false,
  });
});

test("toggleSelectAllValues selects all and unselects all when search is empty", () => {
  const fromEmpty = toggleSelectAllValues({
    options: STUDENTS,
    filteredOptions: STUDENTS,
    selected: [],
    hasSearch: false,
  });
  assert.deepEqual(fromEmpty, ["S001", "S002", "S003"]);

  const fromPartial = toggleSelectAllValues({
    options: STUDENTS,
    filteredOptions: STUDENTS,
    selected: ["S002"],
    hasSearch: false,
  });
  assert.deepEqual(fromPartial, ["S001", "S002", "S003"]);

  const fromFull = toggleSelectAllValues({
    options: STUDENTS,
    filteredOptions: STUDENTS,
    selected: ["S001", "S002", "S003"],
    hasSearch: false,
  });
  assert.deepEqual(fromFull, []);
});

test("toggleSelectAllValues toggles only filtered options while preserving outside selections", () => {
  const filtered = [STUDENTS[0], STUDENTS[2]];

  const selectedFiltered = toggleSelectAllValues({
    options: STUDENTS,
    filteredOptions: filtered,
    selected: ["S002"],
    hasSearch: true,
  });
  assert.deepEqual(selectedFiltered, ["S002", "S001", "S003"]);

  const unselectedFiltered = toggleSelectAllValues({
    options: STUDENTS,
    filteredOptions: filtered,
    selected: ["S002", "S001", "S003"],
    hasSearch: true,
  });
  assert.deepEqual(unselectedFiltered, ["S002"]);
});
