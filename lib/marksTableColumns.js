export const MARK_ENTRY_FROZEN_COLUMNS = [
    { key: "slNo", width: 56 },
    { key: "admNo", width: 84 },
    { key: "name", width: null },
];

export const RESULT_FROZEN_COLUMN_SPECS = [
    { key: "rank", width: 56 },
    { key: "studentId", width: 84 },
    { key: "studentName", width: null },
];

/**
 * Computes sticky `left` offsets and right-edge divider flags for leading frozen
 * table columns, skipping any columns currently hidden by column visibility.
 */
export function computeFrozenColumnsLayout(columns = []) {
    const visibleColumns = columns.filter((col) => col && col.visible !== false);
    const layout = {};
    let leftOffset = 0;

    visibleColumns.forEach((col, idx) => {
        layout[col.key] = {
            visible: true,
            left: leftOffset,
            width: col.width ?? null,
            isLastFrozen: idx === visibleColumns.length - 1,
        };
        if (typeof col.width === "number" && Number.isFinite(col.width)) {
            leftOffset += col.width;
        }
    });

    return layout;
}

/**
 * Builds top-level Results View column definitions for Column Management.
 * Sub-columns under subjects are intentionally omitted so users only toggle
 * top-level column headings.
 */
export function buildResultColumnDefinitions({
    resultType,
    resultExam,
    selectedSubjectIndex,
    subjectWiseSubject,
}) {
    if (!resultExam) return [];

    const baseLeading = [
        { id: "rank", label: "Rank" },
        { id: "studentId", label: "Adm. No" },
        { id: "studentName", label: "Student" },
    ];

    if (resultType === "class-wise") {
        const subjectColumns = (resultExam.subjects || []).map((subj, index) => ({
            id: `subject:${index}`,
            label:
                typeof subj === "string"
                    ? subj || `Col ${index + 1}`
                    : subj?.name || `Col ${index + 1}`,
            subjectIndex: index,
        }));

        return [
            ...baseLeading,
            ...subjectColumns,
            { id: "total", label: "Total" },
            { id: "percentage", label: "%" },
            { id: "remark", label: "Remark" },
        ];
    }

    if (resultType === "subject-wise" && subjectWiseSubject) {
        const subjectLabel =
            typeof subjectWiseSubject === "string"
                ? subjectWiseSubject
                : subjectWiseSubject.name ||
                  `Subject ${Number(selectedSubjectIndex) + 1}`;

        return [
            ...baseLeading,
            {
                id: `subject:${selectedSubjectIndex}`,
                label: subjectLabel,
                subjectIndex: Number(selectedSubjectIndex),
            },
            { id: "percentage", label: "%" },
            { id: "remark", label: "Remark" },
        ];
    }

    return [];
}

/**
 * Returns true when a column heading is visible (default visible when absent from map).
 */
export function isResultColumnVisible(hiddenColumns = {}, columnId) {
    return !hiddenColumns?.[columnId];
}

/**
 * Toggles visibility for a single Results View column heading.
 */
export function toggleResultColumnVisibility(hiddenColumns = {}, columnId) {
    const next = { ...hiddenColumns };
    if (next[columnId]) {
        delete next[columnId];
    } else {
        next[columnId] = true;
    }
    return next;
}

/**
 * Toggles all Results View column headings on or off based on current selection state.
 */
export function toggleAllResultColumnsVisibility(columns = [], hiddenColumns = {}) {
    const { allVisible } = getResultColumnSelectionSummary(columns, hiddenColumns);
    if (!allVisible) {
        return {};
    }
    return columns.reduce((acc, col) => {
        acc[col.id] = true;
        return acc;
    }, {});
}

/**
 * Summarizes total and visible column counts for Results View Column Management.
 */
export function getResultColumnSelectionSummary(columns = [], hiddenColumns = {}) {
    const totalCount = columns.length;
    const visibleCount = columns.filter((col) =>
        isResultColumnVisible(hiddenColumns, col.id)
    ).length;

    return {
        totalCount,
        visibleCount,
        allVisible: totalCount > 0 && visibleCount === totalCount,
        someVisible: visibleCount > 0 && visibleCount < totalCount,
    };
}
