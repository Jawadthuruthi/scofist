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

/**
 * Resolves a horizontal touch swipe into "next" / "prev" navigation when the
 * gesture is clearly horizontal and did not scroll a wide inner table.
 */
export function resolveSwipeNavigationDirection(startPoint, endPoint, tableScrolledHorizontally = false) {
    if (!startPoint || !endPoint || tableScrolledHorizontally) {
        return null;
    }

    const deltaX = endPoint.x - startPoint.x;
    const deltaY = endPoint.y - startPoint.y;

    if (Math.abs(deltaX) > 45 && Math.abs(deltaX) > Math.abs(deltaY) * 1.4) {
        return deltaX < 0 ? "next" : "prev";
    }

    return null;
}
