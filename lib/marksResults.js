/**
 * Returns true when a mark cell holds a valid entered number (including 0)
 * rather than being blank/unentered.
 */
export function hasEnteredMark(value) {
    if (value === undefined || value === null || typeof value === "object") {
        return false;
    }
    const trimmed = String(value).trim();
    return trimmed !== "" && Number.isFinite(Number(trimmed));
}

function resolvePassMark(item, fallback = 0) {
    return hasEnteredMark(item?.passMark) ? Number(item.passMark) : fallback;
}

/**
 * Evaluates a single subject (and any sub-columns) for one student.
 * Blank cells are never counted as failed; only explicitly entered marks are checked.
 */
export function evaluateSingleSubjectResult(
    subj,
    markVal,
    { subColByIndex = false, defaultMaxMark = 100, defaultPassMark = 40 } = {}
) {
    const scs = subj?.subColumns || [];

    if (scs.length > 0) {
        let subjTotal = 0;
        let maxMarkTotal = 0;
        let passMarkTotal = 0;
        let hasMark = false;
        let isFailed = false;

        const subColumnValues = scs.map((sc, j) => {
            const subKey = subColByIndex ? (sc._origSubIndex ?? j) : sc.name;
            const rawVal =
                markVal && typeof markVal === "object"
                    ? markVal[subKey]
                    : undefined;
            const hasValue = hasEnteredMark(rawVal);
            const numVal = hasValue ? Number(rawVal) : 0;
            const scPassMark = resolvePassMark(sc, 0);
            const scFailed = hasValue && numVal < scPassMark;

            if (hasValue) hasMark = true;
            subjTotal += numVal;
            maxMarkTotal += Number(sc.maxMark) || 0;
            passMarkTotal += scPassMark;
            if (scFailed) isFailed = true;

            return {
                name: sc.name,
                value: hasValue ? rawVal : "-",
                isFailed: scFailed,
            };
        });

        return { subjTotal, maxMarkTotal, passMarkTotal, hasMark, isFailed, subColumnValues };
    }

    const hasMark = hasEnteredMark(markVal);
    const subjTotal = hasMark ? Number(markVal) : 0;
    const maxMarkTotal = hasEnteredMark(subj?.maxMark) ? Number(subj.maxMark) : defaultMaxMark;
    const passMarkTotal = resolvePassMark(subj, defaultPassMark);
    const isFailed = hasMark && subjTotal < passMarkTotal;

    return {
        subjTotal,
        maxMarkTotal,
        passMarkTotal,
        hasMark,
        isFailed,
        subColumnValues: [],
    };
}

/**
 * Aggregates totals, max marks, entry presence, and overall pass/fail across
 * all subjects for a single student.
 */
export function evaluateStudentSubjects(
    subjects = [],
    getSubjectMark,
    { subColByIndex = false, defaultMaxMark = 100, defaultPassMark = 0 } = {}
) {
    let total = 0;
    let maxTotal = 0;
    let hasFailed = false;
    let hasAnyMark = false;

    subjects.forEach((subj, i) => {
        const res = evaluateSingleSubjectResult(subj, getSubjectMark(subj, i), {
            subColByIndex,
            defaultMaxMark,
            defaultPassMark,
        });
        total += res.subjTotal;
        maxTotal += res.maxMarkTotal;
        if (res.hasMark) hasAnyMark = true;
        if (res.isFailed) hasFailed = true;
    });

    return { total, maxTotal, hasFailed, hasAnyMark };
}

/**
 * Resolves the overall student remark, returning "-" if no marks have been entered yet.
 */
export function resolveExamRemark({
    hasAnyMark,
    hasFailed,
    percentage,
    gradingScale = [],
}) {
    if (!hasAnyMark) return "-";

    let remark = hasFailed ? "Failed" : "Passed";
    if (Array.isArray(gradingScale) && gradingScale.length > 0) {
        const pct = Number(percentage);
        const matched = gradingScale.find(
            (g) =>
                g &&
                hasEnteredMark(g.min) &&
                hasEnteredMark(g.max) &&
                pct >= Number(g.min) &&
                pct <= Number(g.max)
        );
        if (matched) remark = matched.remark;
    }

    return remark;
}

/**
 * Filters out subject columns (and sub-columns) that have zero entered marks
 * across all student records while preserving original subject/sub-column indices.
 */
export function filterPopulatedSubjects(
    subjects = [],
    studentRecords = [],
    getSubjectMark,
    { subColByIndex = false } = {}
) {
    if (!Array.isArray(subjects) || subjects.length === 0) return [];
    if (!Array.isArray(studentRecords) || studentRecords.length === 0) return [];

    return subjects.reduce((acc, subj, subjIdx) => {
        const scs = subj?.subColumns || [];

        if (scs.length > 0) {
            const populatedSubCols = scs.reduce((subAcc, sc, scIdx) => {
                const subKey = subColByIndex ? scIdx : sc.name;
                const hasAnySub = studentRecords.some((record, recIdx) => {
                    const markVal = getSubjectMark(record, subj, subjIdx, recIdx);
                    const rawVal =
                        markVal && typeof markVal === "object"
                            ? markVal[subKey]
                            : undefined;
                    return hasEnteredMark(rawVal);
                });
                if (hasAnySub) {
                    subAcc.push({ ...sc, _origSubIndex: scIdx });
                }
                return subAcc;
            }, []);

            if (populatedSubCols.length > 0) {
                acc.push({
                    ...subj,
                    _origIndex: subjIdx,
                    subColumns: populatedSubCols,
                });
            }
            return acc;
        }

        const hasAny = studentRecords.some((record, recIdx) => {
            const markVal = getSubjectMark(record, subj, subjIdx, recIdx);
            return hasEnteredMark(markVal);
        });

        if (hasAny) {
            acc.push({
                ...subj,
                _origIndex: subjIdx,
            });
        }
        return acc;
    }, []);
}

/**
 * Builds a filesystem-safe, unique PNG download filename for a student's
 * individual result card.
 */
export function buildIndividualResultFilename(studentName, studentId, examName) {
    const sanitize = (value, fallback) => {
        const cleaned = String(value ?? "")
            .trim()
            .replace(/[^a-zA-Z0-9_-]+/g, "_")
            .replace(/^_+|_+$/g, "");
        return cleaned || fallback;
    };

    const safeStudent = sanitize(studentName, "Student");
    const safeId = sanitize(studentId, "");
    const safeExam = sanitize(examName, "Result");

    return safeId
        ? `${safeStudent}_${safeId}_${safeExam}_Result.png`
        : `${safeStudent}_${safeExam}_Result.png`;
}
