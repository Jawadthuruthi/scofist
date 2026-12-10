/**
 * Clones subject sub-columns for editing while tagging each row with its
 * original index so marks stay bound to surviving sub-columns after deletions.
 */
export function prepareSubColumnsForEdit(subColumns = []) {
    return (subColumns || []).map((sc, index) => ({
        ...sc,
        _origIndex: index,
    }));
}

/**
 * Strips internal edit-tracking fields from subjectForm and computes derived
 * max/pass totals when sub-columns exist.
 */
export function buildSavedSubject(subjectForm) {
    const formSubColumns = subjectForm?.subColumns || [];
    const hasSubs = formSubColumns.length > 0;
    const subjectRest = { ...subjectForm };
    delete subjectRest.subColumns;

    if (!hasSubs) {
        return {
            formSubColumns,
            finalSubject: {
                ...subjectRest,
                subColumns: [],
                maxMark: Number(subjectForm.maxMark),
                passMark: Number(subjectForm.passMark),
            },
        };
    }

    const cleanedSubColumns = formSubColumns.map((sc) => {
        const scRest = { ...sc };
        delete scRest._origIndex;
        return {
            ...scRest,
            maxMark: Number(sc.maxMark),
            passMark: Number(sc.passMark),
        };
    });

    return {
        formSubColumns,
        finalSubject: {
            ...subjectRest,
            subColumns: cleanedSubColumns,
            maxMark: cleanedSubColumns.reduce((sum, sc) => sum + (Number(sc.maxMark) || 0), 0),
            passMark: cleanedSubColumns.reduce((sum, sc) => sum + (Number(sc.passMark) || 0), 0),
        },
    };
}

/**
 * Remaps per-student marks for an edited subject so deleting or renaming
 * sub-columns removes only the deleted sub-column marks and keeps other columns unchanged.
 */
export function remapMarksOnSubjectEdit(prevMarks, targetIndex, formSubColumns, hadSubsBefore) {
    if (targetIndex === null || targetIndex === undefined) {
        return prevMarks;
    }

    const hasSubs = (formSubColumns || []).length > 0;
    const nextMarks = { ...prevMarks };

    Object.keys(nextMarks).forEach((studentId) => {
        const studentRow = nextMarks[studentId];
        if (!studentRow || studentRow[targetIndex] === undefined) return;

        const updatedRow = { ...studentRow };
        const prevSubjMarks = updatedRow[targetIndex];

        if (hasSubs) {
            if (prevSubjMarks && typeof prevSubjMarks === "object" && !Array.isArray(prevSubjMarks)) {
                const remapped = {};
                formSubColumns.forEach((sc, newIdx) => {
                    if (sc._origIndex === undefined) return;
                    const existingVal = prevSubjMarks[sc._origIndex];
                    if (existingVal !== undefined && existingVal !== "") {
                        remapped[newIdx] = existingVal;
                    }
                });
                if (Object.keys(remapped).length > 0) {
                    updatedRow[targetIndex] = remapped;
                } else {
                    delete updatedRow[targetIndex];
                }
            } else {
                // Subject previously held a single scalar mark; clear it when converting to sub-columns.
                delete updatedRow[targetIndex];
            }
        } else if (hadSubsBefore) {
            // All sub-columns were removed; clear stale object map so single-mark input starts empty.
            delete updatedRow[targetIndex];
        }

        nextMarks[studentId] = updatedRow;
    });

    return nextMarks;
}
