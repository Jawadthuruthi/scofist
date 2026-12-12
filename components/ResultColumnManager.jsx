"use client";

import React from "react";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover";
import {
    getResultColumnSelectionSummary,
    isResultColumnVisible,
} from "@/lib/marksTableColumns";

/**
 * Column visibility selector rendered in the Results View action bar before Excel
 * to choose which top-level column headings appear on screen and in print.
 */
export default function ResultColumnManager({
    columns = [],
    hiddenColumns = {},
    onToggleColumn,
    onToggleAll,
    onReset,
}) {
    if (columns.length === 0) return null;

    const { totalCount, visibleCount, allVisible } =
        getResultColumnSelectionSummary(columns, hiddenColumns);
    const hasHiddenColumns = visibleCount < totalCount;

    return (
        <Popover>
            <PopoverTrigger asChild>
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className={`relative h-8 w-8 p-0 flex items-center justify-center shrink-0 ${
                        hasHiddenColumns ? "border-primary/60 text-primary" : ""
                    }`}
                    title={
                        hasHiddenColumns
                            ? `Manage columns (${visibleCount}/${totalCount} visible)`
                            : "Manage columns to view and print"
                    }
                    aria-label="Manage columns to view and print"
                >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    {hasHiddenColumns && (
                        <span
                            aria-hidden="true"
                            className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-primary"
                        />
                    )}
                </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-60 p-0">
                <div className="px-3 py-2 border-b bg-muted/40 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-foreground">
                        Columns to View &amp; Print
                    </span>
                    <div className="flex items-center gap-2">
                        {hasHiddenColumns && (
                            <button
                                type="button"
                                onClick={onReset}
                                className="text-[11px] font-medium text-primary hover:underline"
                            >
                                Reset
                            </button>
                        )}
                        <span className="text-[11px] text-muted-foreground tabular-nums">
                            {visibleCount}/{totalCount}
                        </span>
                    </div>
                </div>
                <div className="px-3 py-2 border-b">
                    <div className="flex items-center space-x-2">
                        <Checkbox
                            id="marks-result-select-all-columns"
                            checked={allVisible}
                            onCheckedChange={() => onToggleAll()}
                        />
                        <label
                            htmlFor="marks-result-select-all-columns"
                            className="text-sm font-medium leading-none cursor-pointer flex-1 select-none"
                        >
                            Select All
                        </label>
                    </div>
                </div>
                <div className="max-h-[260px] overflow-y-auto py-1.5 px-1.5 space-y-0.5">
                    {columns.map((col) => {
                        const checkboxId = `marks-result-col-${col.id}`;
                        const checked = isResultColumnVisible(hiddenColumns, col.id);
                        return (
                            <div
                                key={col.id}
                                className="flex items-center space-x-2 rounded-sm px-2 py-1.5 hover:bg-accent/60 transition-colors"
                            >
                                <Checkbox
                                    id={checkboxId}
                                    checked={checked}
                                    onCheckedChange={() => onToggleColumn(col.id)}
                                />
                                <label
                                    htmlFor={checkboxId}
                                    className="text-sm leading-snug cursor-pointer flex-1 truncate select-none"
                                    title={col.label}
                                >
                                    {col.label}
                                </label>
                            </div>
                        );
                    })}
                </div>
            </PopoverContent>
        </Popover>
    );
}
