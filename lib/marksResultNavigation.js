/**
 * Finds the current student's entry and its rank-ordered previous/next neighbors
 * from the already rank-sorted resultViewStats list.
 */
export function getAdjacentResultStudents(resultViewStats = [], selectedStudentId) {
    if (!selectedStudentId || !Array.isArray(resultViewStats) || resultViewStats.length === 0) {
        return { stat: null, currentIndex: -1, prevStudent: null, nextStudent: null };
    }

    const currentIndex = resultViewStats.findIndex(
        (s) => String(s.studentId) === String(selectedStudentId)
    );
    if (currentIndex === -1) {
        return { stat: null, currentIndex: -1, prevStudent: null, nextStudent: null };
    }

    return {
        stat: resultViewStats[currentIndex],
        currentIndex,
        prevStudent: currentIndex > 0 ? resultViewStats[currentIndex - 1] : null,
        nextStudent:
            currentIndex < resultViewStats.length - 1
                ? resultViewStats[currentIndex + 1]
                : null,
    };
}
