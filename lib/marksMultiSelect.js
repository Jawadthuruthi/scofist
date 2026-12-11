/**
 * Computes whether all or some of the given options are currently selected.
 */
export function getSelectAllState(filteredOptions = [], selectedValues = []) {
    if (!Array.isArray(filteredOptions) || filteredOptions.length === 0) {
        return { allSelected: false, someSelected: false };
    }

    const selectedSet = new Set(Array.isArray(selectedValues) ? selectedValues : []);
    let selectedCount = 0;

    for (const option of filteredOptions) {
        if (selectedSet.has(option.value)) {
            selectedCount += 1;
        }
    }

    const allSelected = selectedCount === filteredOptions.length;
    return {
        allSelected,
        someSelected: selectedCount > 0 && !allSelected,
    };
}

/**
 * Toggles selection across all options (when search is empty) or only the
 * currently filtered options (when search is active, preserving outside picks).
 */
export function toggleSelectAllValues({
    options = [],
    filteredOptions = [],
    selected = [],
    hasSearch = false,
} = {}) {
    const safeSelected = Array.isArray(selected) ? selected : [];
    const targetOptions = hasSearch ? filteredOptions : options;

    if (!Array.isArray(targetOptions) || targetOptions.length === 0) {
        return safeSelected;
    }

    const selectedSet = new Set(safeSelected);
    const allTargetSelected = targetOptions.every((option) => selectedSet.has(option.value));

    if (!hasSearch) {
        return allTargetSelected
            ? []
            : Array.from(new Set(options.map((option) => option.value)));
    }

    const targetValues = targetOptions.map((option) => option.value);
    if (allTargetSelected) {
        const targetSet = new Set(targetValues);
        return safeSelected.filter((value) => !targetSet.has(value));
    }

    return Array.from(new Set([...safeSelected, ...targetValues]));
}
