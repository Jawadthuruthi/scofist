/**
 * Computes rank-ordered student results for a single selected subject in an exam.
 */
export function computeSubjectWiseResultStats(exam, subjectIndex) {
    if (!exam || subjectIndex === "" || subjectIndex === null || subjectIndex === undefined) {
        return { subject: null, rows: [] };
    }

    const idx = Number(subjectIndex);
    const rawSubjects = exam.subjects || [];
    if (!Number.isInteger(idx) || idx < 0 || idx >= rawSubjects.length) {
        return { subject: null, rows: [] };
    }

    const rawSubj = rawSubjects[idx];
    const subject =
        typeof rawSubj === "string"
            ? { name: rawSubj, maxMark: 100, passMark: 40, subColumns: [] }
            : { ...rawSubj, subColumns: rawSubj.subColumns || [] };
    const scs = subject.subColumns || [];

    const rows = (exam.students || []).map((entry) => {
        let marksMap = {};
        if (entry.marks instanceof Map) {
            marksMap = Object.fromEntries(entry.marks);
        } else if (entry.marks && typeof entry.marks === "object") {
            marksMap = entry.marks;
        }

        const markVal = marksMap[subject.name];
        let subjTotal = 0;
        let maxMarkTotal = Number(subject.maxMark) || 100;
        let hasMark = false;
        let isFailed = false;
        let subColumnValues = [];

        if (scs.length > 0) {
            maxMarkTotal = 0;
            hasMark = Boolean(
                markVal &&
                    typeof markVal === "object" &&
                    scs.some(
                        (sc) =>
                            markVal[sc.name] !== undefined &&
                            markVal[sc.name] !== null &&
                            markVal[sc.name] !== ""
                    )
            );
            subColumnValues = scs.map((sc) => {
                const rawVal =
                    markVal && typeof markVal === "object" ? markVal[sc.name] : undefined;
                const hasValue = rawVal !== undefined && rawVal !== null && rawVal !== "";
                const numVal = hasValue ? Number(rawVal) || 0 : 0;
                const scPassMark =
                    sc?.passMark !== undefined && sc?.passMark !== null && sc?.passMark !== ""
                        ? Number(sc.passMark)
                        : 0;
                const scFailed = hasValue && numVal < scPassMark;
                subjTotal += numVal;
                maxMarkTotal += Number(sc.maxMark) || 0;
                if (hasMark && numVal < scPassMark) isFailed = true;
                return {
                    name: sc.name,
                    value: hasValue ? rawVal : "-",
                    isFailed: scFailed,
                };
            });
        } else {
            hasMark =
                markVal !== undefined &&
                markVal !== null &&
                markVal !== "" &&
                typeof markVal !== "object";
            subjTotal = hasMark ? Number(markVal) || 0 : 0;
            const passMark =
                subject.passMark !== undefined &&
                subject.passMark !== null &&
                subject.passMark !== ""
                    ? Number(subject.passMark)
                    : 40;
            if (hasMark && subjTotal < passMark) isFailed = true;
        }

        const percentage = !hasMark
            ? null
            : maxMarkTotal > 0
              ? ((subjTotal / maxMarkTotal) * 100).toFixed(1)
              : "0.0";
        const remark = hasMark ? (isFailed ? "Failed" : "Passed") : "-";

        return {
            studentId: entry.studentId?._id || entry.studentId,
            studentName: entry.studentId?.name || entry.studentId,
            subjTotal,
            maxMarkTotal,
            hasMark,
            isFailed,
            displayMark: hasMark ? subjTotal : "-",
            subColumnValues,
            percentage,
            remark,
        };
    });

    const scoredSorted = [...rows]
        .filter((r) => r.hasMark)
        .sort((a, b) => Number(b.subjTotal) - Number(a.subjTotal));

    const rankedRows = rows
        .map((row) => ({
            ...row,
            rank: row.hasMark
                ? scoredSorted.findIndex((s) => Number(s.subjTotal) === Number(row.subjTotal)) + 1
                : null,
        }))
        .sort((a, b) => {
            if (a.hasMark !== b.hasMark) return a.hasMark ? -1 : 1;
            if (a.rank !== b.rank) return (a.rank ?? Number.MAX_SAFE_INTEGER) - (b.rank ?? Number.MAX_SAFE_INTEGER);
            const idA = String(a.studentId || "");
            const idB = String(b.studentId || "");
            return idA.localeCompare(idB, undefined, { numeric: true, sensitivity: "base" });
        });

    return { subject, rows: rankedRows };
}
