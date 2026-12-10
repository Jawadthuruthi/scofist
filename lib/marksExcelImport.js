/**
 * Parses a 2D spreadsheet array into updated subjects and per-student marks,
 * preserving existing subjects/marks when importing into a selected exam.
 */
export function buildExcelImportPlan(jsonData, existingSubjects = []) {
    const headers = jsonData[0] || [];

    const admNoIndex = headers.findIndex(
        (h) => h && typeof h === "string" && h.toLowerCase().replace(/\./g, "").includes("adm")
    );
    const nameIndex = headers.findIndex(
        (h) =>
            h &&
            typeof h === "string" &&
            (h.toLowerCase().includes("student") || h.toLowerCase() === "name")
    );
    const idIndex = headers.findIndex(
        (h) => h && typeof h === "string" && h.toLowerCase() === "id"
    );

    let dataStartIndex = 1;
    let subHeaders = null;

    if (jsonData.length > 1) {
        const row2 = jsonData[1] || [];
        const nameCell = nameIndex >= 0 ? row2[nameIndex] : null;
        const admCell = admNoIndex >= 0 ? row2[admNoIndex] : null;
        const hasSubColText = row2.some(
            (cell, idx) =>
                idx > Math.max(nameIndex, admNoIndex, idIndex) &&
                cell &&
                typeof cell === "string"
        );

        if (!nameCell && !admCell && hasSubColText) {
            subHeaders = row2;
            dataStartIndex = 2;
        }
    }

    const startIndex = Math.max(nameIndex, admNoIndex, idIndex) + 1;
    const nonSubjectCols = ["rank", "total", "%", "remark"];
    const subjectHeaders = [];
    const newSubjects = (existingSubjects || []).map((s) => ({
        ...s,
        subColumns: (s.subColumns || []).map((sc) => ({ ...sc })),
    }));

    let currentSubjIndex = -1;
    const maxLen = Math.max(headers.length, subHeaders ? subHeaders.length : 0);

    for (let i = startIndex; i < maxLen; i++) {
        const h = headers[i];
        const sh = subHeaders ? subHeaders[i] : null;

        const lowerH = h && typeof h === "string" ? h.toLowerCase().trim() : "";
        if (lowerH && nonSubjectCols.includes(lowerH)) {
            currentSubjIndex = -1;
            continue;
        }

        if (h && typeof h === "string" && h.trim() !== "") {
            let sIndex = newSubjects.findIndex(
                (s) => s.name.toLowerCase() === h.toLowerCase().trim()
            );
            if (sIndex === -1) {
                sIndex = newSubjects.length;
                newSubjects.push({ name: h.trim(), maxMark: 100, passMark: 40, subColumns: [] });
            }
            currentSubjIndex = sIndex;
        }

        if (currentSubjIndex !== -1) {
            if (sh && typeof sh === "string" && sh.trim() !== "") {
                if (sh.toLowerCase().trim() === "total") {
                    continue;
                }
                const subj = newSubjects[currentSubjIndex];
                if (!subj.subColumns) subj.subColumns = [];
                let scIndex = subj.subColumns.findIndex(
                    (sc) => sc.name.toLowerCase() === sh.toLowerCase().trim()
                );
                if (scIndex === -1) {
                    scIndex = subj.subColumns.length;
                    subj.subColumns.push({ name: sh.trim(), maxMark: 100, passMark: 40 });
                }
                subjectHeaders.push({ index: i, subjIndex: currentSubjIndex, subColIndex: scIndex });
            } else {
                subjectHeaders.push({ index: i, subjIndex: currentSubjIndex, subColIndex: -1 });
            }
        }
    }

    return {
        admNoIndex,
        nameIndex,
        idIndex,
        dataStartIndex,
        subjectHeaders,
        newSubjects,
    };
}

/**
 * Matches a spreadsheet row against known student records by ID, admission number, or name.
 */
export function findMatchedStudentForImportRow(row, availableStudents, indices) {
    const { admNoIndex, nameIndex, idIndex } = indices;
    const rowAdmNo = admNoIndex >= 0 ? String(row[admNoIndex] || "").trim() : "";
    const rowName = nameIndex >= 0 ? String(row[nameIndex] || "").trim() : "";
    const rowId = idIndex >= 0 ? String(row[idIndex] || "").trim() : "";

    if (!rowAdmNo && !rowName && !rowId) return null;

    return (
        availableStudents.find((s) => {
            if (!s) return false;
            if (rowId && String(s._id) === rowId) return true;
            if (rowAdmNo) {
                const admCandidates = [
                    s._id,
                    s.admissionNumber,
                    s.admissionNo,
                    s.studentSpecificField?.admissionNumber,
                ]
                    .filter((val) => val !== undefined && val !== null && val !== "")
                    .map((val) => String(val).trim());
                if (admCandidates.includes(rowAdmNo)) return true;
            }
            if (rowName && typeof s.name === "string" && s.name.trim().toLowerCase() === rowName.toLowerCase()) {
                return true;
            }
            return false;
        }) || null
    );
}

/**
 * Applies imported spreadsheet rows onto existing marksData without mutating inputs.
 */
export function applyImportedRowsToMarksData(
    rows,
    availableStudents,
    existingMarksData,
    plan
) {
    const newMarksData = { ...existingMarksData };
    const matchedStudentIds = [];
    const seenMatchedIds = new Set();

    rows.forEach((row) => {
        const matchedStudent = findMatchedStudentForImportRow(row, availableStudents, plan);
        if (!matchedStudent) return;

        const sid = matchedStudent._id;
        if (!seenMatchedIds.has(sid)) {
            seenMatchedIds.add(sid);
            matchedStudentIds.push(sid);
        }

        const studentMarks = { ...(newMarksData[sid] || {}) };
        plan.subjectHeaders.forEach((sh) => {
            const val = row[sh.index];
            if (val === undefined || val === null || val === "" || String(val).trim() === "-") {
                return;
            }
            if (sh.subColIndex !== -1) {
                const prevSubj = studentMarks[sh.subjIndex];
                const subObj =
                    prevSubj && typeof prevSubj === "object" && !Array.isArray(prevSubj)
                        ? { ...prevSubj }
                        : {};
                subObj[sh.subColIndex] = Number(val) || 0;
                studentMarks[sh.subjIndex] = subObj;
            } else {
                studentMarks[sh.subjIndex] = Number(val) || 0;
            }
        });
        newMarksData[sid] = studentMarks;
    });

    return { newMarksData, matchedStudentIds };
}
