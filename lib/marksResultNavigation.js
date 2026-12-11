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

/**
 * Returns true when the event target is an editable field where arrow keys
 * must preserve native cursor movement or selection editing.
 */
export function isEditableEventTarget(target) {
    if (!target) return false;
    const tag = String(target.tagName || "").toUpperCase();
    return (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        Boolean(target.isContentEditable)
    );
}

/**
 * Resolves a Left/Right Arrow keyboard event into "prev" / "next" navigation
 * when no modifier key is pressed and no editable target or modal blocks it.
 */
export function resolveArrowKeyDirection({
    key,
    ctrlKey = false,
    metaKey = false,
    altKey = false,
    shiftKey = false,
    isEditable = false,
    hasOpenOverlay = false,
    isDisabled = false,
} = {}) {
    if (ctrlKey || metaKey || altKey || shiftKey || isEditable || hasOpenOverlay || isDisabled) {
        return null;
    }
    if (key === "ArrowLeft") return "prev";
    if (key === "ArrowRight") return "next";
    return null;
}

/**
 * Resolves the target studentId for an ArrowLeft / ArrowRight key press in Individual Result view,
 * or returns null when ignored or already at the first/last boundary.
 */
export function getKeyboardNavigatedStudentId({
    eventOptions,
    resultViewStats = [],
    selectedStudentId,
}) {
    const direction = resolveArrowKeyDirection(eventOptions);
    if (!direction) return null;

    const { prevStudent, nextStudent } = getAdjacentResultStudents(
        resultViewStats,
        selectedStudentId
    );
    const targetStudent = direction === "prev" ? prevStudent : nextStudent;
    return targetStudent ? targetStudent.studentId : null;
}
