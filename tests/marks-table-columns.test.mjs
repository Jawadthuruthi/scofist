import test from "node:test";
import assert from "node:assert/strict";
import {
    MARK_ENTRY_FROZEN_COLUMNS,
    RESULT_FROZEN_COLUMN_SPECS,
    computeFrozenColumnsLayout,
    buildResultColumnDefinitions,
    isResultColumnVisible,
    toggleResultColumnVisibility,
    toggleAllResultColumnsVisibility,
    getResultColumnSelectionSummary,
} from "../lib/marksTableColumns.js";

test("computeFrozenColumnsLayout calculates cumulative left offsets for Mark Entry columns", () => {
    const layout = computeFrozenColumnsLayout(MARK_ENTRY_FROZEN_COLUMNS);

    assert.deepEqual(layout.slNo, {
        visible: true,
        left: 0,
        width: 56,
        isLastFrozen: false,
    });
    assert.deepEqual(layout.admNo, {
        visible: true,
        left: 56,
        width: 84,
        isLastFrozen: false,
    });
    assert.deepEqual(layout.name, {
        visible: true,
        left: 140,
        width: null,
        isLastFrozen: true,
    });
});

test("computeFrozenColumnsLayout shifts sticky left offsets when leading result columns are hidden", () => {
    const allVisible = computeFrozenColumnsLayout(
        RESULT_FROZEN_COLUMN_SPECS.map((col) => ({ ...col, visible: true }))
    );
    assert.equal(allVisible.rank.left, 0);
    assert.equal(allVisible.studentId.left, 56);
    assert.equal(allVisible.studentName.left, 140);
    assert.equal(allVisible.studentName.isLastFrozen, true);

    const withoutRank = computeFrozenColumnsLayout([
        { ...RESULT_FROZEN_COLUMN_SPECS[0], visible: false },
        { ...RESULT_FROZEN_COLUMN_SPECS[1], visible: true },
        { ...RESULT_FROZEN_COLUMN_SPECS[2], visible: true },
    ]);
    assert.equal(withoutRank.rank, undefined);
    assert.equal(withoutRank.studentId.left, 0);
    assert.equal(withoutRank.studentId.isLastFrozen, false);
    assert.equal(withoutRank.studentName.left, 84);
    assert.equal(withoutRank.studentName.isLastFrozen, true);

    const withoutStudent = computeFrozenColumnsLayout([
        { ...RESULT_FROZEN_COLUMN_SPECS[0], visible: true },
        { ...RESULT_FROZEN_COLUMN_SPECS[1], visible: true },
        { ...RESULT_FROZEN_COLUMN_SPECS[2], visible: false },
    ]);
    assert.equal(withoutStudent.rank.isLastFrozen, false);
    assert.equal(withoutStudent.studentId.left, 56);
    assert.equal(withoutStudent.studentId.isLastFrozen, true);
});

test("buildResultColumnDefinitions includes only top-level headings and excludes sub-columns", () => {
    const exam = {
        examName: "Mid Term",
        subjects: [
            { name: "MATHS", maxMark: 100, passMark: 40, subColumns: [] },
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
    };

    const classWiseCols = buildResultColumnDefinitions({
        resultType: "class-wise",
        resultExam: exam,
    });

    assert.deepEqual(
        classWiseCols.map((c) => c.label),
        ["Rank", "Adm. No", "Student", "MATHS", "ARABIC", "Total", "%", "Remark"]
    );
    assert.equal(
        classWiseCols.some((c) => c.label === "CE" || c.label === "TE"),
        false
    );

    const subjectWiseCols = buildResultColumnDefinitions({
        resultType: "subject-wise",
        resultExam: exam,
        selectedSubjectIndex: "1",
        subjectWiseSubject: exam.subjects[1],
    });

    assert.deepEqual(
        subjectWiseCols.map((c) => c.label),
        ["Rank", "Adm. No", "Student", "ARABIC", "%", "Remark"]
    );
    assert.equal(
        subjectWiseCols.some((c) => c.label === "CE" || c.label === "TE"),
        false
    );
});

test("column visibility toggles and select-all behave consistently", () => {
    const columns = [
        { id: "rank", label: "Rank" },
        { id: "studentId", label: "Adm. No" },
        { id: "subject:0", label: "MATHS" },
    ];

    let hidden = {};
    assert.equal(isResultColumnVisible(hidden, "studentId"), true);
    assert.deepEqual(getResultColumnSelectionSummary(columns, hidden), {
        totalCount: 3,
        visibleCount: 3,
        allVisible: true,
        someVisible: false,
    });

    hidden = toggleResultColumnVisibility(hidden, "studentId");
    assert.equal(isResultColumnVisible(hidden, "studentId"), false);
    assert.deepEqual(getResultColumnSelectionSummary(columns, hidden), {
        totalCount: 3,
        visibleCount: 2,
        allVisible: false,
        someVisible: true,
    });

    // When some are hidden, toggleAll selects all columns
    hidden = toggleAllResultColumnsVisibility(columns, hidden);
    assert.deepEqual(hidden, {});
    assert.equal(getResultColumnSelectionSummary(columns, hidden).allVisible, true);

    // When all are visible, toggleAll hides all columns
    hidden = toggleAllResultColumnsVisibility(columns, hidden);
    assert.deepEqual(getResultColumnSelectionSummary(columns, hidden), {
        totalCount: 3,
        visibleCount: 0,
        allVisible: false,
        someVisible: false,
    });
});
