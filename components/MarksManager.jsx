"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Trash2, Save, Plus, Printer, Trophy, Edit, Settings, X, User, Check, Minus, ChevronsUpDown, ChevronDown, Users, Search, FileSpreadsheet, Lock, Unlock, Eye, EyeOff, AlertTriangle, Loader2, Download, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { sortClasses } from "@/lib/utils";
import {
    prepareSubColumnsForEdit,
    buildSavedSubject,
    remapMarksOnSubjectEdit,
} from "@/lib/marksSubjectEdit";
import {
    buildExcelImportPlan,
    applyImportedRowsToMarksData,
} from "@/lib/marksExcelImport";
import {
    getAdjacentResultStudents,
    resolveSwipeNavigationDirection,
    isEditableEventTarget,
    getKeyboardNavigatedStudentId,
} from "@/lib/marksResultNavigation";
import { computeSubjectWiseResultStats } from "@/lib/marksSubjectWiseResult";
import { getSelectAllState, toggleSelectAllValues } from "@/lib/marksMultiSelect";
import {
    hasEnteredMark,
    evaluateSingleSubjectResult,
    evaluateStudentSubjects,
    resolveExamRemark,
    filterPopulatedSubjects,
    buildIndividualResultFilename,
} from "@/lib/marksResults";
import ResultColumnManager from "@/components/ResultColumnManager";
import {
    MARK_ENTRY_FROZEN_COLUMNS,
    RESULT_FROZEN_COLUMN_SPECS,
    computeFrozenColumnsLayout,
    buildResultColumnDefinitions,
    isResultColumnVisible,
    toggleResultColumnVisibility,
    toggleAllResultColumnsVisibility,
    getResultColumnSelectionSummary,
} from "@/lib/marksTableColumns";
import Cookies from "js-cookie";
import { useReactToPrint } from "react-to-print";
import { ComboBox } from "@/components/ui/combobox";
import { waitForImages, fixSvgElements } from "@/hooks/useDownloadPopup";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
    DialogClose,
} from "@/components/ui/dialog";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

// ─── Multi-Select Dropdown ────────────────────────────────────────────────────
function MultiSelect({ options = [], selected = [], onChange, placeholder = "Select...", disabled = false, showSelectAll = false }) {
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState("");
    const [focusedIndex, setFocusedIndex] = useState(-1);
    const ref = useRef(null);

    useEffect(() => {
        if (focusedIndex >= 0) {
            const el = document.getElementById(`marks-multiselect-option-${focusedIndex}`);
            if (el) el.scrollIntoView({ block: "nearest" });
        }
    }, [focusedIndex]);

    useEffect(() => {
        const handleClick = (e) => {
            if (ref.current && !ref.current.contains(e.target)) {
                setOpen(false);
                setFocusedIndex(-1);
            }
        };
        document.addEventListener("mousedown", handleClick);
        return () => document.removeEventListener("mousedown", handleClick);
    }, []);

    const filtered = options.filter(o => o.label.toLowerCase().includes(search.toLowerCase()));
    const selectedSet = new Set(selected);
    const selectedLabels = options.filter(o => selectedSet.has(o.value)).map(o => o.label);
    const hasSelectAll = showSelectAll && filtered.length > 0;
    const selectAllOffset = hasSelectAll ? 1 : 0;
    const totalNavigable = filtered.length + selectAllOffset;
    const { allSelected, someSelected } = getSelectAllState(filtered, selected);

    const toggle = (value) => {
        if (selectedSet.has(value)) onChange(selected.filter(v => v !== value));
        else onChange([...selected, value]);
    };

    const handleSelectAll = () => {
        onChange(
            toggleSelectAllValues({
                options,
                filteredOptions: filtered,
                selected,
                hasSearch: search.length > 0,
            })
        );
    };

    return (
        <div ref={ref} className="relative">
            <button
                type="button"
                disabled={disabled}
                onClick={() => {
                    setOpen(o => {
                        if (o) setFocusedIndex(-1);
                        return !o;
                    });
                }}
                className={`flex items-center justify-between w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed min-h-9 ${disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer hover:bg-accent/30"}`}
            >
                <span className={`truncate flex-1 text-left ${selectedLabels.length === 0 ? "text-muted-foreground" : ""}`}>
                    {selectedLabels.length === 0
                        ? placeholder
                        : selectedLabels.length <= 2
                            ? selectedLabels.join(", ")
                            : `${selectedLabels.slice(0, 2).join(", ")} +${selectedLabels.length - 2} more`}
                </span>
                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </button>
            {open && (
                <div className="absolute z-50 mt-1 w-full rounded-md border bg-popover shadow-md animate-in fade-in-0 zoom-in-95">
                    <div className="flex items-center gap-2 px-2 py-1.5 border-b">
                        <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                        <input
                            autoFocus
                            className="flex-1 text-sm bg-transparent outline-none placeholder:text-muted-foreground"
                            placeholder="Search..."
                            value={search}
                            onChange={e => {
                                setSearch(e.target.value);
                                setFocusedIndex(-1);
                            }}
                            onKeyDown={e => {
                                if (e.key === "ArrowDown") {
                                    e.preventDefault();
                                    setFocusedIndex(prev => prev < totalNavigable - 1 ? prev + 1 : prev);
                                } else if (e.key === "ArrowUp") {
                                    e.preventDefault();
                                    setFocusedIndex(prev => prev > 0 ? prev - 1 : -1);
                                } else if (e.key === "Enter") {
                                    e.preventDefault();
                                    if (hasSelectAll && focusedIndex === 0) {
                                        handleSelectAll();
                                    } else if (focusedIndex >= selectAllOffset && focusedIndex < totalNavigable) {
                                        toggle(filtered[focusedIndex - selectAllOffset].value);
                                    }
                                } else if (e.key === "Escape") {
                                    setOpen(false);
                                    setFocusedIndex(-1);
                                }
                            }}
                        />
                        {search && <button type="button" onClick={() => setSearch("")}><X className="h-3 w-3 text-muted-foreground" /></button>}
                    </div>
                    <div className="max-h-52 overflow-y-auto py-1">
                        {filtered.length === 0 ? (
                            <div className="py-6 text-center text-xs text-muted-foreground">No results</div>
                        ) : (
                            <>
                                {hasSelectAll && (
                                    <div className="border-b pb-1 mb-1">
                                        <button
                                            id="marks-multiselect-option-0"
                                            type="button"
                                            role="checkbox"
                                            aria-checked={allSelected ? true : someSelected ? "mixed" : false}
                                            className={`flex items-center gap-2 w-full px-3 py-1.5 text-sm font-medium rounded-sm transition-colors ${focusedIndex === 0 ? "bg-accent" : "hover:bg-accent"}`}
                                            onClick={handleSelectAll}
                                            onMouseEnter={() => setFocusedIndex(0)}
                                        >
                                            <div
                                                className={`h-4 w-4 rounded border shrink-0 flex items-center justify-center ${
                                                    allSelected
                                                        ? "bg-primary border-primary"
                                                        : someSelected
                                                            ? "bg-primary/15 border-primary"
                                                            : "border-input"
                                                }`}
                                            >
                                                {allSelected ? (
                                                    <Check className="h-3 w-3 text-primary-foreground" />
                                                ) : someSelected ? (
                                                    <Minus className="h-3 w-3 text-primary" />
                                                ) : null}
                                            </div>
                                            <span className="flex-1 text-left truncate">Select All</span>
                                        </button>
                                    </div>
                                )}
                                {filtered.map((o, index) => {
                                    const optionNavIndex = index + selectAllOffset;
                                    const isSelected = selectedSet.has(o.value);
                                    return (
                                        <button
                                            id={`marks-multiselect-option-${optionNavIndex}`}
                                            key={o.value}
                                            type="button"
                                            className={`flex items-center gap-2 w-full px-3 py-1.5 text-sm rounded-sm transition-colors ${focusedIndex === optionNavIndex ? "bg-accent" : "hover:bg-accent"}`}
                                            onClick={() => toggle(o.value)}
                                            onMouseEnter={() => setFocusedIndex(optionNavIndex)}
                                        >
                                            <div className={`h-4 w-4 rounded border shrink-0 flex items-center justify-center ${isSelected ? "bg-primary border-primary" : "border-input"}`}>
                                                {isSelected && <Check className="h-3 w-3 text-primary-foreground" />}
                                            </div>
                                            <span className="flex-1 text-left truncate">{o.label}</span>
                                        </button>
                                    );
                                })}
                            </>
                        )}
                    </div>
                    {selected.length > 0 && (
                        <div className="border-t px-2 py-1.5">
                            <button
                                type="button"
                                className="text-xs text-muted-foreground hover:text-destructive w-full text-left"
                                onClick={() => onChange([])}
                            >Clear all</button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

// ─── Shared Subject Delete Confirmation Content ───────────────────────────────
function SubjectDeleteAlertContent({
    subjectName,
    description,
    confirmLabel = "Confirm Delete",
    onCancel,
    onConfirm,
}) {
    return (
        <AlertDialogContent className="sm:max-w-md flex flex-col p-0 gap-0 overflow-hidden rounded-2xl [&>button.absolute]:hidden border shadow-2xl">
            <AlertDialogHeader className="flex flex-row items-center gap-3 mx-0 px-5 py-4 border-b space-y-0 bg-destructive/5 dark:bg-destructive/10 sticky top-0 z-20 backdrop-blur-md shrink-0 text-left">
                <div className="p-2 rounded-lg bg-destructive/10 shrink-0 text-destructive">
                    <AlertTriangle className="h-5 w-5" />
                </div>
                <div className="flex-1 text-left space-y-0.5 min-w-0">
                    <AlertDialogTitle className="text-lg font-bold m-0 text-destructive">
                        Delete Subject?
                    </AlertDialogTitle>
                    <AlertDialogDescription className="m-0 text-xs text-muted-foreground pt-0.5">
                        This action cannot be undone
                    </AlertDialogDescription>
                </div>
                <AlertDialogCancel asChild>
                    <button
                        type="button"
                        onClick={onCancel}
                        className="p-1.5 -mr-1.5 ml-1 rounded-lg border hover:bg-muted transition-colors text-muted-foreground hover:text-foreground focus:outline-none cursor-pointer shrink-0"
                        aria-label="Close"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </AlertDialogCancel>
            </AlertDialogHeader>
            <div className="p-5 text-sm text-muted-foreground leading-relaxed">
                Are you sure you want to delete{" "}
                <strong className="text-foreground">{subjectName || "this subject"}</strong>?{" "}
                {description}
            </div>
            <AlertDialogFooter className="px-5 py-3.5 border-t bg-muted/20 flex flex-row items-center justify-end gap-2 w-full">
                <AlertDialogCancel onClick={onCancel} className="h-9 px-4 text-xs mt-0">
                    Cancel
                </AlertDialogCancel>
                <AlertDialogAction
                    onClick={onConfirm}
                    className="h-9 px-4 text-xs bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                    {confirmLabel}
                </AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
    );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function MarksManager({ apiKey, activeRole: serverRole }) {
    const [batches, setBatches] = useState([]);
    const [classes, setClasses] = useState([]);

    // ── Multi-select filters (for fetching students / creating a new exam)
    const [selectedBatches, setSelectedBatches] = useState([]);
    const [selectedClasses, setSelectedClasses] = useState([]);

    // ── All available students fetched from selected batches/classes
    const [availableStudents, setAvailableStudents] = useState([]);
    // ── Students hand-picked by admin for the new exam
    const [selectedStudentIds, setSelectedStudentIds] = useState([]);
    // ── Students used in the marks table (locked after "Open Marks Table")
    const [students, setStudents] = useState([]);

    const [examName, setExamName] = useState("");
    const [subjects, setSubjects] = useState([{ name: "", maxMark: 100, passMark: 40, subColumns: [] }]);
    const [marksData, setMarksData] = useState({});

    // ── All saved exams (loaded on mount, always available regardless of class filter)
    const [allExams, setAllExams] = useState([]);

    const [selectedExam, setSelectedExam] = useState(null);
    const [examReady, setExamReady] = useState(false);
    const [savingMarks, setSavingMarks] = useState(false);
    const [showResult, setShowResult] = useState(false);
    const [resultExam, setResultExam] = useState(null);
    const [selectedSubjectIndex, setSelectedSubjectIndex] = useState(null);
    const [isAddingNewExam, setIsAddingNewExam] = useState(false);
    const [resultType, setResultType] = useState("class-wise");
    const [selectedStudentForIndividual, setSelectedStudentForIndividual] = useState("");
    const [selectedSubjectForResult, setSelectedSubjectForResult] = useState("");
    const [resultHiddenColsByType, setResultHiddenColsByType] = useState({
        "class-wise": {},
        "subject-wise": {},
    });
    const [institutionName, setInstitutionName] = useState("");
    const [institutionData, setInstitutionData] = useState({});
    const [showSavedPopup, setShowSavedPopup] = useState(false);

    const [isSubjectDialogOpen, setIsSubjectDialogOpen] = useState(false);
    const [editingSubjectIndex, setEditingSubjectIndex] = useState(null);
    const [subjectForm, setSubjectForm] = useState({ name: "", maxMark: 100, passMark: 40, subColumns: [] });
    const [subjectToDeleteIndex, setSubjectToDeleteIndex] = useState(null);

    const [gradingScale, setGradingScale] = useState([]);
    const [isGradingDialogOpen, setIsGradingDialogOpen] = useState(false);

    const printRef = useRef(null);
    const individualCardRef = useRef(null);
    const individualTouchStartRef = useRef(null);
    const renderWaiterRef = useRef(null);
    const bulkAbortRef = useRef(false);
    const fileInputRef = useRef(null);
    const [downloadingIndividual, setDownloadingIndividual] = useState(false);
    const [bulkDownloadProgress, setBulkDownloadProgress] = useState(null);
    const [preserveUnselectedExamStudents, setPreserveUnselectedExamStudents] = useState(false);
    const clientRole = Cookies.get("active-role");
    const activeRole = serverRole || clientRole;

    useEffect(() => {
        return () => {
            bulkAbortRef.current = true;
            if (renderWaiterRef.current) {
                const { reject } = renderWaiterRef.current;
                renderWaiterRef.current = null;
                reject(new Error("Component unmounted"));
            }
        };
    }, []);

    const handleFileUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        try {
            const XLSX = await import("xlsx");
            const data = await file.arrayBuffer();
            const workbook = XLSX.read(data);
            const worksheet = workbook.Sheets[workbook.SheetNames[0]];
            const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

            if (jsonData.length < 2) {
                toast.error("File is empty or invalid format");
                return;
            }

            const plan = buildExcelImportPlan(jsonData, subjects);
            const dataRows = jsonData.slice(plan.dataStartIndex);
            const nonEmptyRowCount = dataRows.filter(
                (row) => Array.isArray(row) && row.some((cell) => cell !== undefined && cell !== null && String(cell).trim() !== "")
            ).length;

            let currentAvailableStudents = [...availableStudents];
            let importResult = applyImportedRowsToMarksData(
                dataRows,
                currentAvailableStudents,
                marksData,
                plan
            );

            if (currentAvailableStudents.length === 0 || importResult.matchedStudentIds.length < nonEmptyRowCount) {
                try {
                    const res = await fetch("/api/users?roles=Student&limit=5000");
                    const resData = await res.json();
                    if (resData.users) {
                        const mergedMap = new Map();
                        currentAvailableStudents.forEach((s) => {
                            if (s && s._id) mergedMap.set(String(s._id), s);
                        });
                        resData.users.forEach((u) => {
                            if (!u || !u._id) return;
                            const existing = mergedMap.get(String(u._id));
                            mergedMap.set(
                                String(u._id),
                                existing
                                    ? {
                                          ...u,
                                          ...existing,
                                          studentSpecificField: {
                                              ...u.studentSpecificField,
                                              ...existing.studentSpecificField,
                                          },
                                      }
                                    : u
                            );
                        });
                        currentAvailableStudents = Array.from(mergedMap.values());
                        setAvailableStudents(currentAvailableStudents);
                        importResult = applyImportedRowsToMarksData(
                            dataRows,
                            currentAvailableStudents,
                            marksData,
                            plan
                        );
                    }
                } catch (err) {
                    console.error("Failed to fetch all students", err);
                }
            }

            if (importResult.matchedStudentIds.length > 0) {
                if (plan.newSubjects.length > 0) {
                    setSubjects(plan.newSubjects);
                }
                setMarksData(importResult.newMarksData);
                const newSelected = [...new Set([...selectedStudentIds, ...importResult.matchedStudentIds])];
                setSelectedStudentIds(newSelected);
                const studentMap = new Map();
                students.forEach((s) => {
                    if (s && s._id) studentMap.set(String(s._id), s);
                });
                currentAvailableStudents.forEach((s) => {
                    if (s && s._id && newSelected.includes(s._id)) {
                        const existing = studentMap.get(String(s._id));
                        studentMap.set(String(s._id), existing ? { ...s, ...existing } : s);
                    }
                });
                setStudents(Array.from(studentMap.values()));
                setExamReady(true);
                toast.success(`Marks loaded! Matched ${importResult.matchedStudentIds.length} student(s).`);
            } else {
                toast.error("No students could be matched from the file. Please check Admission No, ID, or Name.");
            }
        } catch (error) {
            console.error(error);
            toast.error("Failed to parse file");
        }
        
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    // ── Refresh all exams helper
    const refreshAllExams = useCallback(async () => {
        try {
            const res = await fetch("/api/marks", { 
                cache: "no-store",
                headers: { "api-key": apiKey } 
            });
            const d = await res.json();
            const sortedExams = (d.data || []).sort((a, b) => {
                const dateA = new Date(a.updatedAt || a.createdAt || 0);
                const dateB = new Date(b.updatedAt || b.createdAt || 0);
                return dateB - dateA;
            });
            setAllExams(sortedExams);
        } catch (e) {
            console.error("Failed to refresh exams", e);
        }
    }, []);

    // ── Initial load: classes, batches, institution settings, all exams
    useEffect(() => {
        if (!apiKey) return;
        const reqHeaders = { "api-key": apiKey };
        Promise.all([
            fetch("/api/classes?status=Active", { headers: reqHeaders }).then(r => r.json()),
            fetch("/api/batches", { headers: reqHeaders }).then(r => r.json()),
            fetch("/api/settings", { headers: reqHeaders }).then(r => r.json()).catch(() => ({})),
            fetch("/api/marks", { cache: "no-store", headers: reqHeaders }).then(r => r.json()).catch(() => ({ data: [] })),
        ]).then(([classesData, batchesData, settingsData, marksData]) => {
            const fetchedClasses = (classesData.classes || [])
                .filter((c) => c?.status !== "Closed")
                .sort((a, b) => {
                const classCompare = sortClasses(a, b);
                if (classCompare !== 0) return classCompare;
                return String(a.name || "").localeCompare(String(b.name || ""));
            });
            setClasses(fetchedClasses);
            setBatches(
                (batchesData.batches || []).sort((a, b) => {
                    const aYear = a.endYear || a.startYear || 0;
                    const bYear = b.endYear || b.startYear || 0;
                    if (aYear !== bYear) return bYear - aYear;
                    return (b.name || "").localeCompare(a.name || "");
                })
            );
            if (settingsData?.settings?.institution) {
                const inst = settingsData.settings.institution;
                setInstitutionName(inst.name || "");
                setInstitutionData(inst);
            }
            const sortedInitialExams = (marksData.data || []).sort((a, b) => {
                const dateA = new Date(a.updatedAt || a.createdAt || 0);
                const dateB = new Date(b.updatedAt || b.createdAt || 0);
                return dateB - dateA;
            });
            setAllExams(sortedInitialExams);
        }).catch(err => console.error("Failed to fetch initial data", err));
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    // ── Fetch students whenever selected batches or classes change
    useEffect(() => {
        if (selectedBatches.length === 0 && selectedClasses.length === 0) {
            if (students.length === 0) {
                setAvailableStudents([]);
                setSelectedStudentIds([]);
            } else {
                setAvailableStudents(students);
            }
            return;
        }

        // Build fetch URLs for each selection
        const promises = [];
        selectedBatches.forEach(batchId => {
            promises.push(
                fetch(`/api/users?roles=Student&batchId=${batchId}`).then(r => r.json())
            );
        });
        selectedClasses.forEach(classId => {
            promises.push(
                fetch(`/api/users?roles=Student&classId=${classId}&status=Active`).then(r => r.json())
            );
        });

        Promise.all(promises).then(results => {
            const map = new Map();
            // Retain students from the loaded exam so they aren't lost
            students.forEach(u => {
                if (u && u._id) map.set(u._id, u);
            });
            results.forEach(d => {
                (d.users || []).forEach(u => map.set(u._id, u));
            });
            const merged = Array.from(map.values());
            setAvailableStudents(prevAvailable => {
                const prevAvailableIds = new Set(prevAvailable.map(u => u._id));
                
                // Mix the previously selected students with the newly fetched ones
                setSelectedStudentIds(prevSelected => {
                    const newIds = new Set(prevSelected);
                    results.forEach(d => {
                        (d.users || []).forEach(u => {
                            if (!prevAvailableIds.has(u._id)) {
                                newIds.add(u._id);
                            }
                        });
                    });
                    return Array.from(newIds);
                });
                
                return merged;
            });
        }).catch(err => console.error("Failed to fetch students", err));
    }, [selectedBatches, selectedClasses, students]);

    const loadExam = (exam, targetStudentId = null) => {
        setSelectedExam(exam);
        setExamName(exam.examName);
        const examSubjects = exam.subjects?.length
            ? exam.subjects.map(s =>
                typeof s === "string"
                    ? { name: s, maxMark: 100, passMark: 40, subColumns: [] }
                    : { ...s, subColumns: s.subColumns || [] }
            )
            : [{ name: "", maxMark: 100, passMark: 40, subColumns: [] }];
        setSubjects(examSubjects);
        setGradingScale(exam.gradingScale || []);

        // Load students from the saved exam (independent of class filter)
        const examStudents = (exam.students || []).map(entry => {
            const sid = entry.studentId;
            if (sid && typeof sid === "object") return sid; // populated
            return { _id: sid, name: sid }; // fallback
        }).filter(Boolean);
        const targetStudent = targetStudentId
            ? examStudents.find(s => String(s._id) === String(targetStudentId))
            : null;
        setSelectedBatches([]);
        setSelectedClasses([]);
        setStudents(examStudents);
        setAvailableStudents(examStudents);
        setSelectedStudentIds(targetStudent ? [targetStudent._id] : examStudents.map(s => s._id));
        setPreserveUnselectedExamStudents(Boolean(targetStudent));

        const md = {};
        (exam.students || []).forEach(entry => {
            const sid = entry.studentId?._id || entry.studentId;
            let marksObj = {};
            if (entry.marks instanceof Map) {
                marksObj = Object.fromEntries(entry.marks);
            } else if (entry.marks && typeof entry.marks === "object") {
                marksObj = entry.marks;
            }
            md[sid] = {};
            examSubjects.forEach((subj, i) => {
                const key = subj.name || `col${i}`;
                const val = marksObj[key];
                if (subj.subColumns && subj.subColumns.length > 0) {
                    if (val && typeof val === "object") {
                        md[sid][i] = subj.subColumns.reduce((acc, sc, j) => {
                            if (val[sc.name] !== undefined) acc[j] = val[sc.name];
                            return acc;
                        }, {});
                    }
                } else {
                    if (val !== undefined) md[sid][i] = val;
                }
            });
        });
        setMarksData(md);
        setExamReady(true);
        setShowResult(false);
        setSelectedSubjectIndex(null);
        setResultType("class-wise");
        setSelectedStudentForIndividual("");
        setSelectedSubjectForResult("");
        setIsAddingNewExam(false);
    };

    const handleOpenTable = () => {
        if (!examName.trim()) {
            alert("Please enter an exam name.");
            return;
        }
        const pickedStudents = availableStudents.filter(s => selectedStudentIds.includes(s._id));
        if (pickedStudents.length === 0) {
            alert("Please select at least one student.");
            return;
        }
        setStudents(pickedStudents);
        const init = {};
        pickedStudents.forEach(st => (init[st._id] = {}));
        setMarksData(init);
        setExamReady(true);
        setShowResult(false);
    };

    const handleDeleteExam = async (examId) => {
        try {
            const res = await fetch(`/api/marks/${examId}`, { method: "DELETE" });
            const data = await res.json();
            if (data.success) {
                toast.success("Exam deleted successfully!");
                setResultExam(null);
                await refreshAllExams();
            } else {
                toast.error(data.message || "Failed to delete exam");
            }
        } catch (error) {
            console.error("Delete error:", error);
            toast.error("An error occurred while deleting");
        }
    };

    const openSubjectDialog = (index = null) => {
        if (index !== null) {
            setEditingSubjectIndex(index);
            setSubjectForm({
                ...subjects[index],
                subColumns: prepareSubColumnsForEdit(subjects[index].subColumns),
            });
        } else {
            setEditingSubjectIndex(null);
            setSubjectForm({ name: "", maxMark: 100, passMark: 40, subColumns: [] });
        }
        setIsSubjectDialogOpen(true);
    };

    const parseNumericInput = (val) => (val === "" ? "" : Number(val));

    const saveSubject = () => {
        if (!subjectForm.name.trim()) {
            toast.error("Subject name is required");
            return;
        }
        const hasSubs = (subjectForm.subColumns || []).length > 0;
        if (hasSubs) {
            const hasEmptySubMark = subjectForm.subColumns.some(
                sc => sc.maxMark === "" || sc.maxMark === undefined || sc.passMark === "" || sc.passMark === undefined
            );
            if (hasEmptySubMark) {
                toast.error("Please enter Max and Pass marks for all sub-columns");
                return;
            }
        } else {
            if (subjectForm.maxMark === "" || subjectForm.maxMark === undefined) {
                toast.error("Maximum mark is required");
                return;
            }
            if (subjectForm.passMark === "" || subjectForm.passMark === undefined) {
                toast.error("Pass mark is required");
                return;
            }
        }

        const { formSubColumns, finalSubject } = buildSavedSubject(subjectForm);
        const targetIndex = editingSubjectIndex;
        const hadSubsBefore = targetIndex !== null && (subjects[targetIndex]?.subColumns || []).length > 0;

        setSubjects(prev => {
            const updated = [...prev];
            if (targetIndex !== null) {
                updated[targetIndex] = finalSubject;
            } else {
                updated.push(finalSubject);
            }
            return updated;
        });
        if (targetIndex !== null) {
            setMarksData(prev =>
                remapMarksOnSubjectEdit(prev, targetIndex, formSubColumns, hadSubsBefore)
            );
        }
        setIsSubjectDialogOpen(false);
    };

    const confirmRemoveSubject = (targetIndex) => {
        const index = typeof targetIndex === "number" ? targetIndex : subjectToDeleteIndex;
        if (index === null || index === undefined) return;
        setSubjects(prev => prev.filter((_, i) => i !== index));
        const updated = { ...marksData };
        Object.keys(updated).forEach(id => {
            const newRow = {};
            let offset = 0;
            for (let j = 0; j <= subjects.length; j++) {
                if (j === index) { offset = 1; continue; }
                if (updated[id][j] !== undefined) newRow[j - offset] = updated[id][j];
            }
            updated[id] = newRow;
        });
        setMarksData(updated);
        if (typeof targetIndex !== "number") {
            setSubjectToDeleteIndex(null);
        }
    };

    const handleMarkChange = (studentId, subjIdx, value, subColIdx = null) => {
        if (subColIdx === null) {
            const maxMark = subjects[subjIdx]?.maxMark || 100;
            let finalValue = value === "" ? "" : Number(value);
            if (finalValue !== "" && finalValue > maxMark) finalValue = maxMark;
            setMarksData(prev => ({
                ...prev,
                [studentId]: { ...prev[studentId], [subjIdx]: finalValue },
            }));
        } else {
            const sc = subjects[subjIdx]?.subColumns?.[subColIdx];
            const maxMark = sc?.maxMark || 100;
            let finalValue = value === "" ? "" : Number(value);
            if (finalValue !== "" && finalValue > maxMark) finalValue = maxMark;
            setMarksData(prev => {
                const prevSubj = prev[studentId]?.[subjIdx];
                const prevObj = (prevSubj && typeof prevSubj === "object") ? prevSubj : {};
                return {
                    ...prev,
                    [studentId]: {
                        ...prev[studentId],
                        [subjIdx]: { ...prevObj, [subColIdx]: finalValue },
                    },
                };
            });
        }
    };

    // Combine loaded students (from loaded exam) and fetched availableStudents (from current batch/class selections)
    const studentPool = [];
    const seenIds = new Set();
    students.forEach(s => {
        if (s && s._id && !seenIds.has(s._id)) {
            studentPool.push(s);
            seenIds.add(s._id);
        }
    });
    availableStudents.forEach(s => {
        if (s && s._id && !seenIds.has(s._id)) {
            studentPool.push(s);
            seenIds.add(s._id);
        }
    });
    const activeStudents = studentPool
        .filter(st => selectedStudentIds.includes(st._id))
        .sort((a, b) => {
            const idA = String(a._id || "");
            const idB = String(b._id || "");
            return idA.localeCompare(idB, undefined, { numeric: true, sensitivity: "base" });
        });

    const computeStats = () => {
        const currentSubjects = (activeRole === "Teacher" && selectedSubjectIndex !== null)
            ? [subjects[selectedSubjectIndex]]
            : subjects;
        const currentIndices = (activeRole === "Teacher" && selectedSubjectIndex !== null)
            ? [selectedSubjectIndex]
            : subjects.map((_, i) => i);

        const populatedSubjects = filterPopulatedSubjects(
            currentSubjects,
            activeStudents,
            (st, _, subjIdx) => marksData[st._id]?.[currentIndices[subjIdx]],
            { subColByIndex: true }
        );

        const totals = activeStudents.map(st => {
            const { total, maxTotal, hasFailed, hasAnyMark } = evaluateStudentSubjects(
                populatedSubjects,
                (subj) => marksData[st._id]?.[currentIndices[subj._origIndex]],
                { subColByIndex: true, defaultMaxMark: 0, defaultPassMark: 0 }
            );
            const percentage = maxTotal > 0 ? ((total / maxTotal) * 100).toFixed(1) : "0.0";
            const remark = resolveExamRemark({
                hasAnyMark,
                hasFailed,
                percentage,
                gradingScale,
            });
            return { studentId: st._id, total, percentage, remark };
        });
        const sorted = [...totals].sort((a, b) => Number(b.total) - Number(a.total));
        return totals.map(t => ({
            ...t,
            rank: sorted.findIndex(s => Number(s.total) === Number(t.total)) + 1,
        }));
    };

    const stats = computeStats();
    const hasAnySubCols = subjects.some(s => (s.subColumns || []).length > 0);

    const executeSave = async (
        currentExamName,
        currentSubjects,
        currentClasses,
        currentBatches,
        currentActiveStudents,
        currentMarksData,
        currentGradingScale,
        currentSelectedExam
    ) => {
        setSavingMarks(true);
        const validatedSubjects = currentSubjects.map((s, i) => ({
            ...s,
            name: s.name.trim() || `Subject ${i + 1}`,
        }));

        // Build classIds from current selections
        const classIds = [...new Set([...currentClasses, ...currentBatches])];
        // Also include class IDs from the existing exam if editing
        if (currentSelectedExam?.classIds?.length) {
            currentSelectedExam.classIds.forEach(id => { if (!classIds.includes(id)) classIds.push(id); });
        }
        if (currentSelectedExam?.classId && !classIds.includes(currentSelectedExam.classId)) {
            classIds.push(currentSelectedExam.classId);
        }

        const serializeStudentMarks = (studentId) =>
            validatedSubjects.reduce((acc, subj, i) => {
                if (subj.subColumns && subj.subColumns.length > 0) {
                    const markObj = currentMarksData[studentId]?.[i];
                    if (markObj && typeof markObj === "object") {
                        const scData = subj.subColumns.reduce((scAcc, sc, j) => {
                            const v = markObj[j];
                            if (v !== undefined && v !== "") scAcc[sc.name] = v;
                            return scAcc;
                        }, {});
                        if (Object.keys(scData).length > 0) acc[subj.name] = scData;
                    }
                } else {
                    const val = currentMarksData[studentId]?.[i];
                    if (val !== undefined && val !== "") acc[subj.name] = val;
                }
                return acc;
            }, {});

        const existingStudentMap = new Map(
            (currentSelectedExam?.students || []).map(entry => [
                String(entry.studentId?._id || entry.studentId || ""),
                entry,
            ])
        );

        const activeIdSet = new Set(currentActiveStudents.map(st => String(st._id)));
        const serializedActive = currentActiveStudents.map(st => {
            const existingEntry = existingStudentMap.get(String(st._id));
            return {
                studentId: st._id,
                marks: serializeStudentMarks(st._id),
                ...(existingEntry?.manualRemark ? { manualRemark: existingEntry.manualRemark } : {}),
            };
        });

        let studentsPayload = serializedActive;
        if (preserveUnselectedExamStudents && currentSelectedExam?.students?.length) {
            const preservedOthers = currentSelectedExam.students
                .filter(entry => {
                    const sid = String(entry.studentId?._id || entry.studentId || "");
                    return sid && !activeIdSet.has(sid);
                })
                .map(entry => {
                    const sid = entry.studentId?._id || entry.studentId;
                    const marks = currentMarksData[sid]
                        ? serializeStudentMarks(sid)
                        : (entry.marks instanceof Map ? Object.fromEntries(entry.marks) : (entry.marks || {}));
                    return {
                        studentId: sid,
                        marks,
                        ...(entry.manualRemark ? { manualRemark: entry.manualRemark } : {}),
                    };
                });
            studentsPayload = [...serializedActive, ...preservedOthers];
        }

        const payload = {
            examName: currentExamName,
            classIds,
            classId: classIds[0] || currentSelectedExam?.classId || "",
            subjects: validatedSubjects,
            gradingScale: (currentGradingScale || []).map(g => ({
                ...g,
                min: g.min === "" ? 0 : Number(g.min),
                max: g.max === "" ? 100 : Number(g.max),
            })),
            students: studentsPayload,
        };

        const method = currentSelectedExam ? "PUT" : "POST";
        const url = currentSelectedExam ? `/api/marks/${currentSelectedExam._id}` : `/api/marks`;

        try {
            const res = await fetch(url, {
                method,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            const data = await res.json();
            if (data.success) {
                setShowSavedPopup(true);
                setTimeout(() => setShowSavedPopup(false), 2000);
                const savedId = data.data?._id || currentSelectedExam?._id;
                await refreshAllExams();
                const updated = await fetch("/api/marks", { cache: "no-store", headers: { "api-key": apiKey } }).then(r => r.json());
                const exams = updated.data || [];
                const thisExam = exams.find(e => e._id === savedId);
                if (thisExam) {
                    setResultExam(thisExam);
                    setSubjects(thisExam.subjects);
                    setSelectedExam(thisExam);
                } else if (!currentSelectedExam) {
                    setSelectedExam(data.data);
                }
            } else {
                toast.error(data.message || "Failed to save marks");
            }
        } catch (error) {
            console.error("Save error:", error);
            toast.error("Network error occurred while saving");
        }
        setSavingMarks(false);
    };

    const saveMarks = async () => {
        await executeSave(
            examName,
            subjects,
            selectedClasses,
            selectedBatches,
            activeStudents,
            marksData,
            gradingScale,
            selectedExam
        );
    };

    const saveSettings = async () => {
        const activeExamId = showResult ? resultExam?._id : selectedExam?._id;
        if (!activeExamId) return;

        if (gradingScale.some(g => g.min === "" || g.min === undefined || g.max === "" || g.max === undefined)) {
            toast.error("Please enter Min and Max percentages for all ranges");
            return;
        }

        const normalizedScale = gradingScale.map(g => ({
            ...g,
            min: Number(g.min),
            max: Number(g.max),
        }));

        setSavingMarks(true);
        try {
            const res = await fetch(`/api/marks/${activeExamId}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ gradingScale: normalizedScale }),
            });
            const data = await res.json();
            if (data.success) {
                setGradingScale(normalizedScale);
                toast.success("Grading settings saved!");
                await refreshAllExams();
                setIsGradingDialogOpen(false);
            } else {
                toast.error(data.message || "Failed to save settings");
            }
        } catch (error) {
            console.error("Save settings error:", error);
            toast.error("Network error");
        }
        setSavingMarks(false);
    };

    // Derive a display label for the class/batch context of a result exam
    const getExamContextLabel = (exam) => {
        if (!exam) return "";
        const ids = exam.classIds?.length ? exam.classIds : (exam.classId ? [exam.classId] : []);
        const labels = ids.map(id => {
            const actualId = (id && typeof id === "object") ? id._id : id;
            const cls = classes.find(c => c._id === actualId);
            if (cls) return cls.name;
            const bat = batches.find(b => b._id === actualId);
            if (bat) return `${bat.name}${bat.endYear ? ` (${bat.endYear})` : ""}`;
            if (id && typeof id === "object" && id.name) return id.name;
            return null;
        }).filter(Boolean);
        return labels.join(", ");
    };

    const prepareImagesForCanvas = async (clonedContainer) => {
        if (!clonedContainer) return;
        const imgs = Array.from(clonedContainer.querySelectorAll("img"));
        await Promise.all(
            imgs.map(async (img) => {
                const src = img.getAttribute("src");
                if (!src) return;
                try {
                    if (!src.startsWith("data:")) {
                        const res = await fetch(src, { mode: "cors", cache: "no-store" });
                        if (!res.ok) return;
                        const blob = await res.blob();
                        const dataUrl = await new Promise((resolve, reject) => {
                            const reader = new FileReader();
                            reader.onloadend = () => resolve(reader.result);
                            reader.onerror = reject;
                            reader.readAsDataURL(blob);
                        });
                        img.src = dataUrl;
                    }
                    if (img.className?.includes("object-cover")) {
                        const loadedImg = new Image();
                        await new Promise((resolve) => {
                            loadedImg.onload = resolve;
                            loadedImg.onerror = resolve;
                            loadedImg.src = img.src;
                        });
                        if (loadedImg.naturalWidth && loadedImg.naturalHeight) {
                            const targetSize = Math.min(Math.max(loadedImg.naturalWidth, loadedImg.naturalHeight, 256), 512);
                            const canvas = clonedContainer.ownerDocument.createElement("canvas");
                            canvas.width = targetSize;
                            canvas.height = targetSize;
                            const ctx = canvas.getContext("2d");
                            if (ctx) {
                                const natRatio = loadedImg.naturalWidth / loadedImg.naturalHeight;
                                let sx = 0, sy = 0, sw = loadedImg.naturalWidth, sh = loadedImg.naturalHeight;
                                if (natRatio > 1) {
                                    sw = loadedImg.naturalHeight;
                                    sx = (loadedImg.naturalWidth - sw) / 2;
                                } else if (natRatio < 1) {
                                    sh = loadedImg.naturalWidth;
                                    sy = (loadedImg.naturalHeight - sh) / 2;
                                }
                                ctx.drawImage(loadedImg, sx, sy, sw, sh, 0, 0, targetSize, targetSize);
                                img.src = canvas.toDataURL("image/png");
                            }
                        }
                    }
                } catch (err) {
                    console.warn("Could not inline image for download:", err);
                }
            })
        );
    };

    const triggerBlobDownload = (blob, filename) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.download = filename;
        link.href = url;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    const captureIndividualCardBlob = async (cardEl, html2canvas) => {
        const originalSvgs = Array.from(cardEl.querySelectorAll("svg"));
        try {
            originalSvgs.forEach((svg, idx) => {
                svg.setAttribute("data-icon-idx", String(idx));
            });

            if (typeof document !== "undefined" && document.fonts?.ready) {
                try {
                    await document.fonts.ready;
                } catch (fontErr) {
                    console.warn("Font readiness check failed:", fontErr);
                }
            }

            await waitForImages(cardEl);
            await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

            const rect = cardEl.getBoundingClientRect();
            const currentWidth = Math.ceil(rect.width) || cardEl.offsetWidth || 600;
            const tableWrapper = cardEl.querySelector('[data-individual-table-wrapper="true"]');
            const tableEl = tableWrapper?.querySelector("table");
            const horizontalOverflow = tableWrapper && tableEl
                ? Math.max(0, tableEl.scrollWidth - tableWrapper.clientWidth)
                : 0;
            const captureWidth = currentWidth + horizontalOverflow;

            const isDarkMode = typeof document !== "undefined" && document.documentElement.classList.contains("dark");
            const computedBg = typeof window !== "undefined" ? window.getComputedStyle(cardEl).backgroundColor : "";
            const defaultBg = isDarkMode ? "#020617" : "#ffffff";
            const resolvedBg =
                computedBg && computedBg !== "rgba(0, 0, 0, 0)" && computedBg !== "transparent"
                    ? computedBg
                    : defaultBg;

            const viewportWidth = typeof window !== "undefined" ? window.innerWidth : captureWidth;

            const canvas = await html2canvas(cardEl, {
                scale: 3,
                width: captureWidth,
                windowWidth: viewportWidth,
                useCORS: true,
                allowTaint: false,
                backgroundColor: resolvedBg,
                scrollX: 0,
                scrollY: 0,
                logging: false,
                imageTimeout: 15000,
                onclone: async (clonedDoc) => {
                    if (isDarkMode) {
                        clonedDoc.documentElement.classList.add("dark");
                    } else {
                        clonedDoc.documentElement.classList.remove("dark");
                    }

                    const style = clonedDoc.createElement("style");
                    style.innerHTML = `
                        *, *::before, *::after {
                            animation: none !important;
                            animation-duration: 0s !important;
                            transition: none !important;
                            transition-duration: 0s !important;
                        }
                    `;
                    clonedDoc.head.appendChild(style);

                    const clonedCard = clonedDoc.querySelector('[data-individual-card="true"]');
                    if (!clonedCard) return;

                    // Expand ancestor shell/main containers so tall subject lists never clip
                    clonedDoc.documentElement.style.overflow = "visible";
                    clonedDoc.documentElement.style.height = "auto";
                    clonedDoc.body.style.overflow = "visible";
                    clonedDoc.body.style.height = "auto";
                    let ancestor = clonedCard.parentElement;
                    while (ancestor && ancestor !== clonedDoc.body) {
                        ancestor.style.overflow = "visible";
                        ancestor.style.height = "auto";
                        ancestor.style.maxHeight = "none";
                        ancestor.scrollTop = 0;
                        ancestor = ancestor.parentElement;
                    }

                    clonedCard.style.width = `${captureWidth}px`;
                    clonedCard.style.maxWidth = `${captureWidth}px`;
                    clonedCard.style.minWidth = `${captureWidth}px`;
                    clonedCard.style.margin = "0";
                    clonedCard.style.boxShadow = "none";
                    clonedCard.style.overflow = "visible";
                    clonedCard.style.height = "auto";
                    clonedCard.style.maxHeight = "none";

                    clonedCard.querySelectorAll('[data-individual-table-wrapper="true"]').forEach((div) => {
                        div.style.maxHeight = "none";
                        div.style.height = "auto";
                        div.style.overflow = "visible";
                    });

                    clonedCard.querySelectorAll(".sticky").forEach((el) => {
                        el.style.position = "relative";
                        el.style.top = "auto";
                    });

                    clonedCard.querySelectorAll('[data-download-line="true"]').forEach((span) => {
                        span.style.display = "block";
                        span.style.whiteSpace = "nowrap";
                    });

                    const titleEl = clonedCard.querySelector('[data-download-title="true"]');
                    if (titleEl && titleEl.clientWidth > 0 && titleEl.scrollWidth > titleEl.clientWidth) {
                        const currentFs = parseFloat(clonedDoc.defaultView?.getComputedStyle(titleEl).fontSize || "16");
                        const ratio = titleEl.clientWidth / titleEl.scrollWidth;
                        titleEl.style.fontSize = `${Math.floor(currentFs * ratio * 10) / 10}px`;
                    }

                    await prepareImagesForCanvas(clonedCard);
                    await fixSvgElements(clonedCard, cardEl);
                    await waitForImages(clonedCard);
                },
            });

            const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
            if (!blob) {
                throw new Error("Failed to encode result PNG");
            }
            return blob;
        } finally {
            originalSvgs.forEach((svg) => {
                svg.removeAttribute("data-icon-idx");
            });
        }
    };

    const waitForStudentCardRender = (studentId) => {
        const expectedId = String(studentId);
        if (
            individualCardRef.current &&
            individualCardRef.current.getAttribute("data-student-id") === expectedId
        ) {
            return new Promise((resolve) => {
                requestAnimationFrame(() =>
                    requestAnimationFrame(() => resolve(individualCardRef.current))
                );
            });
        }

        return new Promise((resolve, reject) => {
            const timeoutId = setTimeout(() => {
                if (renderWaiterRef.current?.studentId === expectedId) {
                    renderWaiterRef.current = null;
                    reject(new Error(`Timed out rendering result for student ${expectedId}`));
                }
            }, 5000);

            renderWaiterRef.current = {
                studentId: expectedId,
                resolve: (el) => {
                    clearTimeout(timeoutId);
                    resolve(el);
                },
                reject: (err) => {
                    clearTimeout(timeoutId);
                    reject(err);
                },
            };
            setSelectedStudentForIndividual(studentId);
        });
    };

    const handleDownloadIndividual = async () => {
        const cardEl = individualCardRef.current;
        if (!cardEl || downloadingIndividual) return;

        const stat = resultViewStats.find(s => s.studentId === selectedStudentForIndividual);
        const toastId = toast.loading("Preparing result download...");
        setDownloadingIndividual(true);

        try {
            const html2canvas = (await import("html2canvas")).default;
            const blob = await captureIndividualCardBlob(cardEl, html2canvas);
            const filename = buildIndividualResultFilename(
                stat?.studentName,
                stat?.studentId,
                resultExam?.examName
            );
            triggerBlobDownload(blob, filename);
            toast.success("Result downloaded successfully!", { id: toastId });
        } catch (error) {
            console.error("Failed to download individual result:", error);
            toast.error("Failed to download result image", { id: toastId });
        } finally {
            setDownloadingIndividual(false);
        }
    };

    const handleDownloadAllIndividual = async () => {
        if (downloadingIndividual || resultViewStats.length === 0) return;

        const studentsToDownload = [...resultViewStats];
        const previousStudentId = selectedStudentForIndividual;
        const total = studentsToDownload.length;
        bulkAbortRef.current = false;
        setDownloadingIndividual(true);
        setBulkDownloadProgress({ current: 0, total });
        const toastId = toast.loading(`Preparing 0/${total} results...`);
        let downloadedCount = 0;

        try {
            const html2canvas = (await import("html2canvas")).default;

            for (let i = 0; i < total; i++) {
                if (bulkAbortRef.current) break;

                const st = studentsToDownload[i];
                setBulkDownloadProgress({ current: i + 1, total });
                toast.loading(`Downloading ${i + 1}/${total}: ${st.studentName}...`, {
                    id: toastId,
                });

                const cardEl = await waitForStudentCardRender(st.studentId);
                if (bulkAbortRef.current || !cardEl) break;

                const blob = await captureIndividualCardBlob(cardEl, html2canvas);
                if (bulkAbortRef.current) break;

                const filename = buildIndividualResultFilename(
                    st.studentName,
                    st.studentId,
                    resultExam?.examName
                );
                triggerBlobDownload(blob, filename);
                downloadedCount += 1;

                if (i < total - 1 && !bulkAbortRef.current) {
                    await new Promise((resolve) => setTimeout(resolve, 250));
                }
            }

            if (bulkAbortRef.current) {
                toast.info(`Download stopped (${downloadedCount}/${total} saved).`, { id: toastId });
            } else {
                toast.success(`Downloaded ${downloadedCount} result(s)!`, { id: toastId });
            }
        } catch (error) {
            if (bulkAbortRef.current) {
                toast.info(`Download stopped (${downloadedCount}/${total} saved).`, { id: toastId });
            } else {
                console.error("Failed to download all individual results:", error);
                toast.error(`Failed after ${downloadedCount}/${total} downloads`, { id: toastId });
            }
        } finally {
            renderWaiterRef.current = null;
            setBulkDownloadProgress(null);
            setDownloadingIndividual(false);
            if (!bulkAbortRef.current) {
                setSelectedStudentForIndividual(previousStudentId);
            }
        }
    };

    const subjectWiseResult = computeSubjectWiseResultStats(resultExam, selectedSubjectForResult);

    const handleIndividualTouchStart = (e) => {
        if (e.touches && e.touches.length === 1) {
            const scrollEl = e.target?.closest?.('[data-individual-table-wrapper="true"]') || null;
            individualTouchStartRef.current = {
                x: e.touches[0].clientX,
                y: e.touches[0].clientY,
                scrollEl,
                startScrollLeft: scrollEl ? scrollEl.scrollLeft : 0,
            };
        }
    };

    const handleIndividualTouchEnd = (e, prevStudent, nextStudent) => {
        const start = individualTouchStartRef.current;
        individualTouchStartRef.current = null;
        if (downloadingIndividual || !start || !e.changedTouches || e.changedTouches.length === 0) return;

        const endPoint = {
            x: e.changedTouches[0].clientX,
            y: e.changedTouches[0].clientY,
        };
        const tableScrolledHorizontally = start.scrollEl
            ? Math.abs(start.scrollEl.scrollLeft - start.startScrollLeft) > 5
            : false;

        const direction = resolveSwipeNavigationDirection(
            start,
            endPoint,
            tableScrolledHorizontally
        );
        if (direction === "next" && nextStudent) {
            setSelectedStudentForIndividual(nextStudent.studentId);
        } else if (direction === "prev" && prevStudent) {
            setSelectedStudentForIndividual(prevStudent.studentId);
        }
    };

    const handlePrint = useReactToPrint({
        contentRef: printRef,
        documentTitle:
            showResult && resultType === "subject-wise" && subjectWiseResult.subject?.name
                ? `${resultExam?.examName || examName} — ${subjectWiseResult.subject.name} Result`
                : `${resultExam?.examName || examName} — Result`,
    });

    const handleExportToExcel = async () => {
        try {
            const XLSX = await import("xlsx");
            const table = printRef.current?.querySelector("table");
            if (!table) return;

            const clonedTable = table.cloneNode(true);
            const originalInputs = table.querySelectorAll("input");
            const clonedInputs = clonedTable.querySelectorAll("input");
            clonedInputs.forEach((input, index) => {
                const val = originalInputs[index]?.value || "";
                input.parentNode.replaceChild(document.createTextNode(val), input);
            });

            const wb = XLSX.utils.table_to_book(clonedTable, { sheet: "Sheet1" });
            const fileName = showResult
                ? resultType === "subject-wise" && subjectWiseResult.subject?.name
                    ? `${resultExam?.examName || "Result"}_${subjectWiseResult.subject.name}.xlsx`
                    : `${resultExam?.examName || "Result"}.xlsx`
                : `${examName || "MarkEntry"}.xlsx`;
            XLSX.writeFile(wb, fileName);
        } catch (error) {
            console.error("Excel export error:", error);
            toast.error("Failed to export to Excel");
        }
    };

    const computeResultStats = (exam) => {
        if (!exam) return [];
        const examStudents = exam.students || [];
        const examSubjects = (exam.subjects || []).map(s =>
            typeof s === "string"
                ? { name: s, maxMark: 100, passMark: 40, subColumns: [] }
                : { ...s, subColumns: s.subColumns || [] }
        );

        const studentEntries = examStudents.map(entry => {
            let marksMap = {};
            if (entry.marks instanceof Map) {
                marksMap = Object.fromEntries(entry.marks);
            } else if (entry.marks && typeof entry.marks === "object") {
                marksMap = entry.marks;
            }
            return { entry, marksMap };
        });

        const visibleSubjects = filterPopulatedSubjects(
            examSubjects,
            studentEntries,
            (item, subj) => item.marksMap[subj.name],
            { subColByIndex: false }
        );

        const totals = studentEntries.map(({ entry, marksMap }) => {
            const { total, maxTotal, hasFailed, hasAnyMark } = evaluateStudentSubjects(
                visibleSubjects,
                subj => marksMap[subj.name],
                { subColByIndex: false, defaultMaxMark: 100, defaultPassMark: 0 }
            );

            const percentage = maxTotal > 0 ? ((total / maxTotal) * 100).toFixed(1) : "0.0";
            const remark = resolveExamRemark({
                hasAnyMark,
                hasFailed,
                percentage,
                gradingScale: exam.gradingScale,
            });
            return {
                studentId: entry.studentId?._id || entry.studentId,
                studentName: entry.studentId?.name || entry.studentId,
                studentClass: entry.studentId?.studentSpecificField?.classId?.name || "",
                profilePic: entry.studentId?.profilePic,
                total,
                maxTotal,
                percentage,
                marksMap,
                remark,
                examSubjects,
            };
        });
        const sorted = [...totals].sort((a, b) => Number(b.total) - Number(a.total));
        return totals
            .map(t => ({
                ...t,
                rank: sorted.findIndex(s => Number(s.total) === Number(t.total)) + 1,
            }))
            .sort((a, b) => {
                if (a.rank !== b.rank) return a.rank - b.rank;
                const idA = String(a.studentId || "");
                const idB = String(b.studentId || "");
                return idA.localeCompare(idB, undefined, { numeric: true, sensitivity: "base" });
            });
    };

    const resultViewStats = computeResultStats(resultExam);

    useEffect(() => {
        setResultHiddenColsByType({
            "class-wise": {},
            "subject-wise": {},
        });
    }, [resultExam?._id]);

    const currentResultHiddenCols = resultHiddenColsByType[resultType] || {};
    const resultColumnDefinitions = buildResultColumnDefinitions({
        resultType,
        resultExam,
        selectedSubjectIndex: selectedSubjectForResult,
        subjectWiseSubject: subjectWiseResult.subject,
    });
    const resultColumnSummary = getResultColumnSelectionSummary(
        resultColumnDefinitions,
        currentResultHiddenCols
    );
    const isTabularResultView =
        resultType === "class-wise" ||
        (resultType === "subject-wise" && Boolean(subjectWiseResult.subject));
    const hasNoVisibleResultColumns =
        isTabularResultView &&
        resultColumnDefinitions.length > 0 &&
        resultColumnSummary.visibleCount === 0;

    const handleToggleResultColumn = (columnId) => {
        setResultHiddenColsByType((prev) => ({
            ...prev,
            [resultType]: toggleResultColumnVisibility(prev[resultType] || {}, columnId),
        }));
    };

    const handleToggleAllResultColumns = () => {
        setResultHiddenColsByType((prev) => ({
            ...prev,
            [resultType]: toggleAllResultColumnsVisibility(
                resultColumnDefinitions,
                prev[resultType] || {}
            ),
        }));
    };

    const handleResetResultColumns = () => {
        setResultHiddenColsByType((prev) => ({
            ...prev,
            [resultType]: {},
        }));
    };

    useEffect(() => {
        if (!showResult || resultType !== "individual") {
            bulkAbortRef.current = true;
            if (renderWaiterRef.current) {
                const { reject } = renderWaiterRef.current;
                renderWaiterRef.current = null;
                reject(new Error("Result view closed"));
            }
            return;
        }

        if (renderWaiterRef.current && individualCardRef.current) {
            const renderedId = individualCardRef.current.getAttribute("data-student-id");
            if (renderedId === String(renderWaiterRef.current.studentId)) {
                const { resolve } = renderWaiterRef.current;
                renderWaiterRef.current = null;
                const el = individualCardRef.current;
                requestAnimationFrame(() => requestAnimationFrame(() => resolve(el)));
            }
        }
    }, [selectedStudentForIndividual, resultExam, showResult, resultType]);

    useEffect(() => {
        if (
            !showResult ||
            resultType !== "individual" ||
            !resultExam ||
            !selectedStudentForIndividual
        ) {
            return;
        }

        const handleKeyDown = (e) => {
            if (e.defaultPrevented) return;
            const hasOpenOverlay = Boolean(
                isSubjectDialogOpen ||
                    isGradingDialogOpen ||
                    document.querySelector(
                        '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [aria-expanded="true"][role="combobox"], [data-radix-popper-content-wrapper]'
                    )
            );
            const nextStudentId = getKeyboardNavigatedStudentId({
                eventOptions: {
                    key: e.key,
                    ctrlKey: e.ctrlKey,
                    metaKey: e.metaKey,
                    altKey: e.altKey,
                    shiftKey: e.shiftKey,
                    isEditable: isEditableEventTarget(e.target),
                    hasOpenOverlay,
                    isDisabled: downloadingIndividual,
                },
                resultViewStats,
                selectedStudentId: selectedStudentForIndividual,
            });
            if (nextStudentId) {
                e.preventDefault();
                setSelectedStudentForIndividual(nextStudentId);
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [
        showResult,
        resultType,
        resultExam,
        selectedStudentForIndividual,
        downloadingIndividual,
        isSubjectDialogOpen,
        isGradingDialogOpen,
        resultViewStats,
    ]);

    const getRemarkTextClass = (status) => {
        if (status === "Passed") {
            return "text-emerald-700 dark:text-emerald-400 print:text-emerald-800";
        }
        if (status === "Failed") {
            return "text-rose-700 dark:text-rose-400 print:text-rose-800";
        }
        return "text-teal-900 dark:text-teal-300 print:text-black";
    };

    const FROZEN_RIGHT_SHADOW =
        "shadow-[2px_0_5px_-2px_rgba(0,0,0,0.12)] dark:shadow-[2px_0_5px_-2px_rgba(0,0,0,0.45)] print:!shadow-none";

    const getResultFrozenBodyBg = (rank) => {
        if (rank === 1) return "bg-yellow-50 dark:bg-yellow-950";
        if (rank === 2) return "bg-slate-50 dark:bg-slate-900";
        if (rank === 3) return "bg-orange-50 dark:bg-orange-950";
        return "bg-background group-hover:bg-zinc-50 dark:group-hover:bg-zinc-900";
    };

    const getFrozenCellProps = (
        layoutEntry,
        {
            isHeader = false,
            bodyBg = "bg-background group-hover:bg-zinc-50 dark:group-hover:bg-zinc-900",
        } = {}
    ) => {
        if (!layoutEntry?.visible) {
            return { className: "", style: undefined };
        }
        const widthStyle =
            typeof layoutEntry.width === "number"
                ? {
                      width: `${layoutEntry.width}px`,
                      minWidth: `${layoutEntry.width}px`,
                      maxWidth: `${layoutEntry.width}px`,
                  }
                : {};
        return {
            className: `sticky ${
                isHeader ? "z-30 bg-muted print:!bg-gray-100" : `z-10 ${bodyBg} print:!bg-transparent`
            } ${
                layoutEntry.isLastFrozen ? FROZEN_RIGHT_SHADOW : ""
            } print:!static print:!left-auto print:!w-auto print:!min-w-0 print:!max-w-none`,
            style: {
                left: `${layoutEntry.left}px`,
                ...widthStyle,
            },
        };
    };

    const RESULT_TABLE_PRINT_CSS = `
        @media print {
            @page { size: auto; margin: 10mm; }
            html, body { width: 100% !important; max-width: 100% !important; min-width: 0 !important; margin: 0 !important; padding: 0 !important; background: white !important; overflow: visible !important; }
            * { overflow: visible !important; -webkit-overflow-scrolling: auto !important; }
            table { width: 100% !important; border-collapse: collapse !important; border-spacing: 0 !important; font-size: 9pt !important; }
            th, td { position: static !important; left: auto !important; box-shadow: none !important; border: 0.5pt solid black !important; padding: 3px 6px !important; line-height: 1.2 !important; background-color: transparent !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; white-space: normal !important; word-break: break-word !important; }
            tr { break-inside: avoid; }
        }
    `;

    const renderNoVisibleResultColumns = () => (
        <div className="py-12 px-4 text-center text-sm text-muted-foreground border rounded bg-muted/10 print:hidden">
            <p className="font-medium text-foreground">No columns selected</p>
            <p className="text-xs mt-1">
                Select one or more column headings from the column manager above to view or print results.
            </p>
            <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3 h-8 text-xs"
                onClick={handleResetResultColumns}
            >
                Show All Columns
            </Button>
        </div>
    );

    const renderResultLeadingHeaderCells = ({
        showRank,
        showAdmNo,
        showStudent,
        resultFrozenLayout,
        rowSpan,
    }) => {
        const rankHeaderProps = getFrozenCellProps(resultFrozenLayout.rank, { isHeader: true });
        const admHeaderProps = getFrozenCellProps(resultFrozenLayout.studentId, { isHeader: true });
        const studentHeaderProps = getFrozenCellProps(resultFrozenLayout.studentName, { isHeader: true });
        return (
            <>
                {showRank && (
                    <th
                        className={`p-3 px-1.5 text-center border-r border-b font-bold whitespace-nowrap ${rankHeaderProps.className}`}
                        style={rankHeaderProps.style}
                        rowSpan={rowSpan}
                    >
                        Rank
                    </th>
                )}
                {showAdmNo && (
                    <th
                        className={`p-3 px-2 text-left border-r border-b font-bold whitespace-nowrap ${admHeaderProps.className}`}
                        style={admHeaderProps.style}
                        rowSpan={rowSpan}
                    >
                        Adm. No
                    </th>
                )}
                {showStudent && (
                    <th
                        className={`p-3 text-left border-r border-b font-bold min-w-[110px] sm:min-w-[150px] ${studentHeaderProps.className}`}
                        style={studentHeaderProps.style}
                        rowSpan={rowSpan}
                    >
                        Student
                    </th>
                )}
            </>
        );
    };

    const renderResultLeadingBodyCells = ({
        showRank,
        showAdmNo,
        showStudent,
        resultFrozenLayout,
        rank,
        rankDisplay,
        studentId,
        studentName,
    }) => {
        const bodyBg = getResultFrozenBodyBg(rank);
        const rankBodyProps = getFrozenCellProps(resultFrozenLayout.rank, { bodyBg });
        const admBodyProps = getFrozenCellProps(resultFrozenLayout.studentId, { bodyBg });
        const studentBodyProps = getFrozenCellProps(resultFrozenLayout.studentName, { bodyBg });
        return (
            <>
                {showRank && (
                    <td
                        className={`p-2 px-1.5 text-center font-bold text-lg border-r border-b ${rankBodyProps.className}`}
                        style={rankBodyProps.style}
                    >
                        {rankDisplay}
                    </td>
                )}
                {showAdmNo && (
                    <td
                        className={`p-2 font-medium border-r border-b ${admBodyProps.className}`}
                        style={admBodyProps.style}
                    >
                        <div
                            className="truncate max-w-[68px] print:max-w-none print:whitespace-normal print:overflow-visible"
                            title={String(studentId || "")}
                        >
                            {studentId}
                        </div>
                    </td>
                )}
                {showStudent && (
                    <td
                        className={`p-2 font-medium border-r border-b min-w-[110px] sm:min-w-[150px] ${studentBodyProps.className}`}
                        style={studentBodyProps.style}
                    >
                        {studentName}
                    </td>
                )}
            </>
        );
    };

    const getIndividualSubjectResult = (subj, marksMap) => {
        const subjName = typeof subj === "string" ? subj : subj.name;
        const scs = subj?.subColumns || [];
        const markVal = marksMap?.[subjName];
        const {
            subjTotal,
            maxMarkTotal,
            passMarkTotal,
            hasMark,
            isFailed,
        } = evaluateSingleSubjectResult(subj, markVal, {
            subColByIndex: false,
            defaultMaxMark: 100,
            defaultPassMark: 40,
        });

        const remarkText = hasMark ? (isFailed ? "Failed" : "Passed") : "-";
        const textClass = hasMark ? getRemarkTextClass(remarkText) : "text-muted-foreground";

        return {
            subjName,
            scs,
            markVal,
            subjTotal,
            maxMarkTotal,
            passMarkTotal,
            hasMark,
            isFailed,
            displayMark: hasMark ? subjTotal : "N/A",
            remarkText,
            textClass,
        };
    };

    const getTotalRemarkDisplay = (remark) => {
        if (!remark || remark === "-") {
            return {
                text: "-",
                textClass: "text-muted-foreground",
            };
        }
        const normalized = remark === "Pass" ? "Passed" : remark === "Fail" ? "Failed" : remark;
        return {
            text: normalized,
            textClass: getRemarkTextClass(normalized),
        };
    };

    const renderResultPrintHeader = (subjectTitle = "") => (
        <div className="hidden print:block mb-4">
            <div className="flex items-center justify-between px-6 py-4 border-b-2 border-gray-300">
                <div className="flex items-center gap-4">
                    {institutionData?.logo?.url && (
                        <img src={institutionData.logo.url} alt="Logo" className="w-16 h-16 object-contain" />
                    )}
                    <div>
                        <h1 className="text-xl font-bold text-gray-900">{renderInstitutionName(institutionData?.name || institutionName)}</h1>
                        {institutionData?.tagline && <p className="text-sm text-gray-600 italic">{institutionData.tagline}</p>}
                    </div>
                </div>
                <div className="text-right text-xs text-gray-600 space-y-0.5">
                    {institutionData?.address && <p>{institutionData.address}</p>}
                    {institutionData?.contact?.primaryPhone && <p>Phone: {institutionData.contact.primaryPhone}{institutionData?.contact?.secondaryPhone ? `, ${institutionData.contact.secondaryPhone}` : ""}</p>}
                    {institutionData?.contact?.email && <p>Email: {institutionData.contact.email}</p>}
                </div>
            </div>
            <div className="bg-black text-white text-center py-1.5">
                <h2 className="text-base font-semibold">Result</h2>
            </div>
            {(resultExam?.examName || subjectTitle) && (
                <div className="bg-gray-100 text-center py-1 border-b border-gray-300">
                    <p className="text-sm font-medium text-gray-700">
                        {resultExam?.examName}
                        {subjectTitle ? ` — ${subjectTitle}` : ""}
                    </p>
                </div>
            )}
        </div>
    );

    const renderInstitutionName = (rawName) => {
        const name = String(rawName || "INSTITUTION").replace(/\s+/g, " ").trim();
        if (name.toLowerCase() === "sa-adiya college of integrated studies") {
            return (
                <>
                    <span className="block sm:whitespace-nowrap print:block print:whitespace-nowrap" data-download-line="true">
                        Sa-adiya College of
                    </span>
                    <span className="block sm:whitespace-nowrap print:block print:whitespace-nowrap" data-download-line="true">
                        Integrated Studies
                    </span>
                </>
            );
        }
        const words = name.split(" ").filter(Boolean);
        if (words.length >= 2) {
            const splitIndex = Math.ceil(words.length / 2);
            return (
                <>
                    <span className="block sm:whitespace-nowrap print:block print:whitespace-nowrap" data-download-line="true">
                        {words.slice(0, splitIndex).join(" ")}
                    </span>
                    <span className="block sm:whitespace-nowrap print:block print:whitespace-nowrap" data-download-line="true">
                        {words.slice(splitIndex).join(" ")}
                    </span>
                </>
            );
        }
        return name;
    };

    // ── Class options filtered by selected batches
    const filteredClasses = selectedBatches.length > 0
        ? classes.filter(c => {
            // If class has a batchId field, filter by it
            return selectedBatches.some(bId => c.batchId === bId || (Array.isArray(c.batchIds) && c.batchIds.includes(bId)));
        })
        : classes;

    // Use all classes if none match (fall back to show all)
    const classOptions = (filteredClasses.length > 0 ? filteredClasses : classes).map(c => ({ value: c._id, label: c.name }));
    const batchOptions = batches.map(b => ({ value: b._id, label: `${b.name}${b.endYear ? ` (${b.endYear})` : ""}` }));
    const studentOptions = availableStudents.map(s => ({ value: s._id, label: `${s.name} (${s._id})` }));

    const handleToggleLock = async () => {
        if (!selectedExam) return;
        const newLockState = !selectedExam.isLocked;
        try {
            const res = await fetch(`/api/marks/${selectedExam._id}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ isLocked: newLockState }),
            });
            const data = await res.json();
            if (data.success) {
                toast.success(newLockState ? "Exam locked successfully" : "Exam unlocked successfully");
                setSelectedExam({ ...selectedExam, isLocked: newLockState });
                setAllExams(prev => prev.map(e => e._id === selectedExam._id ? { ...e, isLocked: newLockState } : e));
            } else {
                toast.error(data.message || "Failed to update lock state");
            }
        } catch (error) {
            console.error(error);
            toast.error("Network error");
        }
    };

    const handleToggleVisibility = async () => {
        if (!selectedExam) return;
        // Default to true if undefined
        const currentVisibility = selectedExam.isVisibleToTeachers !== false;
        const newVisibility = !currentVisibility;
        try {
            const res = await fetch(`/api/marks/${selectedExam._id}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ isVisibleToTeachers: newVisibility }),
            });
            const data = await res.json();
            if (data.success) {
                toast.success(newVisibility ? "Results visible to teachers" : "Results hidden from teachers");
                setSelectedExam({ ...selectedExam, isVisibleToTeachers: newVisibility });
                setAllExams(prev => prev.map(e => e._id === selectedExam._id ? { ...e, isVisibleToTeachers: newVisibility } : e));
            } else {
                toast.error(data.message || "Failed to update visibility state");
            }
        } catch (error) {
            console.error(error);
            toast.error("Network error");
        }
    };

    return (
        <div className="space-y-6">
            {/* Centered Save Success Popup */}
            {showSavedPopup && (
                <div className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none">
                    <div className="bg-background border border-border shadow-2xl rounded-xl px-8 py-5 flex items-center gap-3 animate-in fade-in zoom-in-95 duration-200">
                        <div className="flex items-center justify-center w-10 h-10 rounded-full bg-green-100 dark:bg-green-900/40">
                            <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 text-green-600 dark:text-green-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                        </div>
                        <div>
                            <p className="font-semibold text-base text-foreground">Saved Successfully!</p>
                            <p className="text-xs text-muted-foreground">Marks have been saved.</p>
                        </div>
                    </div>
                </div>
            )}

            {/* ── Top Control Bar ────────────────────────────────────────────── */}
            <div className="space-y-3 print:hidden">
                {!showResult ? (
                    // Marks Entry Controls
                    activeRole === "Teacher" ? (
                        // Teacher: mode, exam name, subject
                        <div className={`space-y-3 md:space-y-0 md:grid md:gap-3 md:items-end ${examReady ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
                            {/* Row 1 on mobile: Mode + Subject side by side */}
                            <div className={`grid gap-3 md:contents ${examReady ? 'grid-cols-2' : 'grid-cols-1'}`}>
                                {/* Mode */}
                                <div className="md:order-1">
                                    <label className="text-sm font-medium mb-1 block">Mode</label>
                                    <Select
                                        value="entry"
                                        onValueChange={val => {
                                            if (val === "result") {
                                                setShowResult(true);
                                                setResultExam(null);
                                                setResultType("class-wise");
                                                setSelectedStudentForIndividual("");
                                                setSelectedSubjectForResult("");
                                                setPreserveUnselectedExamStudents(false);
                                            }
                                        }}
                                    >
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="entry">Marks Entry</SelectItem>
                                            <SelectItem value="result">Result View</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>

                                {/* Subject */}
                                {examReady && (
                                    <div className="md:order-3">
                                        <label className="text-sm font-medium mb-1 block">Subject</label>
                                        <Select
                                            disabled={!examReady || subjects.length === 0}
                                            value={selectedSubjectIndex !== null ? selectedSubjectIndex.toString() : ""}
                                            onValueChange={val => setSelectedSubjectIndex(val === "" ? null : Number(val))}
                                        >
                                            <SelectTrigger><SelectValue placeholder={!examReady ? "Select exam first..." : "Select subject..."} /></SelectTrigger>
                                            <SelectContent>
                                                {subjects.map((subj, i) => (
                                                    <SelectItem key={i} value={i.toString()}>{subj.name || `Subject ${i + 1}`}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                )}
                            </div>

                            {/* Exam Name — full width on mobile, middle col on md+ */}
                            <div className="md:order-2">
                                <label className="text-sm font-medium mb-1 block">Exam Name</label>
                                <Select
                                    value={selectedExam?._id || ""}
                                    onValueChange={val => {
                                        const exam = allExams.find(e => e._id === val);
                                        if (exam) { loadExam(exam); }
                                        else { setSelectedExam(null); setExamName(""); setSubjects([{ name: "", maxMark: 100, passMark: 40, subColumns: [] }]); setGradingScale([]); setExamReady(false); }
                                    }}
                                >
                                    <SelectTrigger><SelectValue placeholder="Select exam..." /></SelectTrigger>
                                    <SelectContent>
                                        {allExams.map(exam => (
                                            <SelectItem key={exam._id} value={exam._id}>{exam.examName}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                    ) : (
                        // College Admin: mode, batch, class, students, exam name
                        <div className="space-y-3">
                            {/* Row 1: Mode, Batch, Class */}
                            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 items-end">
                                {/* Mode */}
                                <div className="col-span-1">
                                    <label className="text-sm font-medium mb-1 block">Mode</label>
                                    <Select
                                        value="entry"
                                        onValueChange={val => {
                                            if (val === "result") {
                                                setShowResult(true);
                                                setResultExam(null);
                                                setResultType("class-wise");
                                                setSelectedStudentForIndividual("");
                                                setSelectedSubjectForResult("");
                                                setPreserveUnselectedExamStudents(false);
                                            }
                                        }}
                                    >
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="entry">Marks Entry</SelectItem>
                                            <SelectItem value="result">Result View</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>

                                {/* Batch */}
                                <div className="col-span-1">
                                    <label className="text-sm font-medium mb-1 block">Batch(es)</label>
                                    <MultiSelect
                                        options={batchOptions}
                                        selected={selectedBatches}
                                        onChange={setSelectedBatches}
                                        placeholder="Select batches..."
                                    />
                                </div>

                                {/* Class */}
                                <div className="col-span-2 md:col-span-1">
                                    <label className="text-sm font-medium mb-1 block">Class(es)</label>
                                    <MultiSelect
                                        options={classOptions}
                                        selected={selectedClasses}
                                        onChange={setSelectedClasses}
                                        placeholder="Select classes..."
                                    />
                                </div>
                            </div>

                            {/* Row 2: Students, Exam Name */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
                                {/* Students */}
                                <div>
                                    <label className="text-sm font-medium mb-1 block">
                                        Students
                                        {availableStudents.length > 0 && (
                                            <span className="ml-1 text-[10px] text-muted-foreground font-normal">
                                                ({selectedStudentIds.length}/{availableStudents.length})
                                            </span>
                                        )}
                                    </label>
                                    <MultiSelect
                                        options={studentOptions}
                                        selected={selectedStudentIds}
                                        onChange={setSelectedStudentIds}
                                        placeholder={availableStudents.length === 0 ? "Select class/batch..." : "Select students..."}
                                        disabled={availableStudents.length === 0}
                                        showSelectAll
                                    />
                                </div>

                                {/* Exam Name */}
                                <div>
                                    <label className="text-sm font-medium mb-1 block">Exam Name</label>
                                    {(!selectedExam && !isAddingNewExam) ? (
                                        <Select
                                            value=""
                                            onValueChange={val => {
                                                if (val === "NEW_EXAM") {
                                                    setIsAddingNewExam(true); setSelectedExam(null); setExamName(""); setGradingScale([]); setExamReady(false); setStudents([]); setMarksData({}); setPreserveUnselectedExamStudents(false);
                                                    return;
                                                }
                                                const exam = allExams.find(e => e._id === val);
                                                if (exam) { loadExam(exam); }
                                                else { setSelectedExam(null); setIsAddingNewExam(false); setExamName(""); setSubjects([{ name: "", maxMark: 100, passMark: 40, subColumns: [] }]); setGradingScale([]); setExamReady(false); setPreserveUnselectedExamStudents(false); }
                                            }}
                                        >
                                            <SelectTrigger><SelectValue placeholder="Select exam..." /></SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="NEW_EXAM" className="font-semibold text-primary">+ Add New Exam</SelectItem>
                                                {allExams.map(exam => (
                                                    <SelectItem key={exam._id} value={exam._id}>{exam.examName}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    ) : (
                                        <div className="flex items-center gap-2">
                                            <Input
                                                value={examName}
                                                onChange={e => setExamName(e.target.value)}
                                                placeholder={isAddingNewExam ? "Enter New Exam Name" : "Edit Exam Name"}
                                                onKeyDown={e => {
                                                    if (e.key === "Enter" && isAddingNewExam && examName.trim()) {
                                                        handleOpenTable();
                                                    }
                                                }}
                                                autoFocus
                                            />
                                            <Button
                                                size="icon" variant="ghost" className="h-9 w-9 shrink-0 text-muted-foreground hover:text-destructive border border-input bg-background"
                                                onClick={() => { setIsAddingNewExam(false); setSelectedExam(null); setExamName(""); setExamReady(false); setStudents([]); setMarksData({}); setSelectedBatches([]); setSelectedClasses([]); setSelectedStudentIds([]); setPreserveUnselectedExamStudents(false); }}
                                                title="Cancel"
                                            >
                                                <X className="w-4 h-4" />
                                            </Button>
                                            {selectedExam && (
                                                <>
                                                    <Button
                                                        type="button"
                                                        size="icon"
                                                        variant="outline"
                                                        className="h-9 w-9 shrink-0 border border-input bg-background text-muted-foreground hover:text-foreground"
                                                        onClick={() => fileInputRef.current?.click()}
                                                        disabled={!examName.trim()}
                                                        title="Import from Excel"
                                                        aria-label="Import from Excel"
                                                    >
                                                        <FileSpreadsheet className="w-4 h-4" />
                                                    </Button>
                                                    <Button
                                                        size="icon" variant={selectedExam.isVisibleToTeachers !== false ? "outline" : "secondary"} className={`h-9 w-9 shrink-0 border ${selectedExam.isVisibleToTeachers !== false ? 'border-input bg-background text-muted-foreground hover:text-foreground' : 'text-muted-foreground'}`}
                                                        onClick={handleToggleVisibility}
                                                        title={selectedExam.isVisibleToTeachers !== false ? "Hide Results from Teachers" : "Show Results to Teachers"}
                                                    >
                                                        {selectedExam.isVisibleToTeachers !== false ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                                                    </Button>
                                                    <Button
                                                        size="icon" variant={selectedExam.isLocked ? "destructive" : "outline"} className={`h-9 w-9 shrink-0 border ${selectedExam.isLocked ? '' : 'border-input bg-background text-muted-foreground hover:text-foreground'}`}
                                                        onClick={handleToggleLock}
                                                        title={selectedExam.isLocked ? "Unblock Marks Entry" : "Block Marks Entry"}
                                                    >
                                                        {selectedExam.isLocked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                                                    </Button>
                                                </>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )
                ) : (
                    // Result View Controls: mode, exam name, result type, select student / subject
                    <div className={`grid grid-cols-2 gap-3 items-end ${resultType === "individual" || resultType === "subject-wise" ? "md:grid-cols-4" : "md:grid-cols-3"}`}>
                        {/* Mode */}
                        <div className="col-span-1 order-1 md:order-1">
                            <label className="text-sm font-medium mb-1 block">Mode</label>
                            <Select
                                value="result"
                                onValueChange={val => {
                                    if (val === "entry") {
                                        setShowResult(false);
                                        setResultExam(null);
                                        setResultType("class-wise");
                                        setSelectedStudentForIndividual("");
                                        setSelectedSubjectForResult("");
                                    }
                                }}
                            >
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="entry">Marks Entry</SelectItem>
                                    <SelectItem value="result">Result View</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        {/* Result Type */}
                        <div className="col-span-1 order-2 md:order-3">
                            <label className="text-sm font-medium mb-1 block">Result Type</label>
                            <Select
                                disabled={!resultExam}
                                value={resultExam ? resultType : ""}
                                onValueChange={val => {
                                    setResultType(val);
                                    if (val !== "individual") setSelectedStudentForIndividual("");
                                    if (val !== "subject-wise") setSelectedSubjectForResult("");
                                }}
                            >
                                <SelectTrigger><SelectValue placeholder="Type..." /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="class-wise">Class Wise</SelectItem>
                                    <SelectItem value="subject-wise">Subject Wise</SelectItem>
                                    <SelectItem value="individual">Individual</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        {/* Exam Name */}
                        <div className="col-span-2 md:col-span-1 order-3 md:order-2">
                            <label className="text-sm font-medium mb-1 block">Exam Name</label>
                            <Select
                                value={resultExam?._id || ""}
                                onValueChange={val => {
                                    const exam = allExams.find(e => e._id === val);
                                    setResultExam(exam || null);
                                    if (exam && activeRole !== "Teacher") {
                                        setExamName(exam.examName);
                                        setGradingScale(exam.gradingScale || []);
                                    }
                                    setResultType("class-wise");
                                    setSelectedStudentForIndividual("");
                                    setSelectedSubjectForResult("");
                                }}
                            >
                                <SelectTrigger><SelectValue placeholder="Select exam..." /></SelectTrigger>
                                <SelectContent>
                                    {allExams.map(exam => (
                                        <SelectItem key={exam._id} value={exam._id}>{exam.examName}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        {/* Select Student */}
                        {resultType === "individual" && (
                            <div className="col-span-2 md:col-span-1 order-4 md:order-4">
                                <label className="text-sm font-medium mb-1 block">Select Student</label>
                                <ComboBox
                                    items={resultViewStats.map(st => ({
                                        value: st.studentId,
                                        label: `${st.studentName} (${st.studentId})`
                                    }))}
                                    value={selectedStudentForIndividual}
                                    onSelect={setSelectedStudentForIndividual}
                                    placeholder="Search student..."
                                />
                            </div>
                        )}

                        {/* Select Subject */}
                        {resultType === "subject-wise" && (
                            <div className="col-span-2 md:col-span-1 order-4 md:order-4">
                                <label className="text-sm font-medium mb-1 block">Select Subject</label>
                                <Select
                                    disabled={!resultExam || (resultExam.subjects || []).length === 0}
                                    value={selectedSubjectForResult}
                                    onValueChange={setSelectedSubjectForResult}
                                >
                                    <SelectTrigger><SelectValue placeholder="Select subject..." /></SelectTrigger>
                                    <SelectContent>
                                        {(resultExam?.subjects || []).map((subj, i) => {
                                            const subjName = typeof subj === "string" ? subj : (subj.name || `Subject ${i + 1}`);
                                            return (
                                                <SelectItem key={i} value={String(i)}>
                                                    {subjName}
                                                </SelectItem>
                                            );
                                        })}
                                    </SelectContent>
                                </Select>
                            </div>
                        )}
                    </div>
                )}

                {/* Extras/Secondary line for adding new exam or result configuration */}
                {!showResult && activeRole !== "Teacher" && (
                    <input
                        type="file"
                        accept=".xlsx, .xls, .csv"
                        className="hidden"
                        ref={fileInputRef}
                        onChange={handleFileUpload}
                    />
                )}
                {/* 1. Add New Exam Extra Inputs (College Admin in Mark Entry mode) */}
                {!showResult && activeRole !== "Teacher" && isAddingNewExam && (
                    <div className="flex flex-col sm:flex-row gap-3 items-center justify-end p-3 bg-muted/10 border border-dashed rounded-lg">
                        <Button
                            variant="outline"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={!examName.trim()}
                            className="gap-2 w-full sm:w-auto"
                        >
                            <FileSpreadsheet className="w-4 h-4" />
                            Import from Excel
                        </Button>
                        <Button
                            onClick={handleOpenTable}
                            disabled={!examName.trim() || selectedStudentIds.length === 0}
                            className="gap-2 w-full sm:w-auto"
                        >
                            <Save className="w-4 h-4" />
                            Open Marks Table
                        </Button>
                    </div>
                )}
            </div>



            {/* ── Results View ──────────────────────────────────────────────── */}
            {showResult && (
                <div className="rounded border overflow-hidden print:border-none print:overflow-visible">
                    <div className="bg-muted px-4 py-3 flex items-center justify-between border-b print:hidden">
                        <div className="flex items-center gap-2">
                            <Trophy className="w-4 h-4 text-yellow-500" />
                            <span className="font-semibold text-sm">Results</span>
                        </div>
                        {resultExam && (
                            <div className="flex items-center gap-2">
                                {resultType === "individual" && (
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                className="h-8 py-0 border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-300 dark:hover:bg-blue-900"
                                                disabled={downloadingIndividual || resultViewStats.length === 0}
                                            >
                                                {downloadingIndividual ? (
                                                    <Loader2 className="w-3.5 h-3.5 sm:mr-1.5 animate-spin" />
                                                ) : (
                                                    <Download className="w-3.5 h-3.5 sm:mr-1.5" />
                                                )}
                                                <span className="hidden sm:inline">
                                                    {bulkDownloadProgress
                                                        ? `Downloading (${bulkDownloadProgress.current}/${bulkDownloadProgress.total})`
                                                        : downloadingIndividual
                                                            ? "Downloading..."
                                                            : "Download"}
                                                </span>
                                                <ChevronDown className="w-3.5 h-3.5 ml-1 opacity-70" />
                                            </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end" className="w-56">
                                            <DropdownMenuItem
                                                onClick={handleDownloadIndividual}
                                                disabled={!selectedStudentForIndividual || downloadingIndividual}
                                                className="cursor-pointer"
                                            >
                                                <Download className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                                                <span>Download Current Result</span>
                                            </DropdownMenuItem>
                                            <DropdownMenuItem
                                                onClick={handleDownloadAllIndividual}
                                                disabled={resultViewStats.length === 0 || downloadingIndividual}
                                                className="cursor-pointer"
                                            >
                                                <Users className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                                                <span>Download All ({resultViewStats.length})</span>
                                            </DropdownMenuItem>
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                )}
                                <ResultColumnManager
                                    columns={resultColumnDefinitions}
                                    hiddenColumns={currentResultHiddenCols}
                                    onToggleColumn={handleToggleResultColumn}
                                    onToggleAll={handleToggleAllResultColumns}
                                    onReset={handleResetResultColumns}
                                />
                                {activeRole === "College Admin" && (
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        className="h-8 py-0 border-green-200 bg-green-50 text-green-700 hover:bg-green-100"
                                        onClick={handleExportToExcel}
                                        disabled={
                                            (resultType === "subject-wise" && !subjectWiseResult.subject) ||
                                            (resultType === "individual" && !selectedStudentForIndividual) ||
                                            hasNoVisibleResultColumns
                                        }
                                    >
                                        <FileSpreadsheet className="w-3.5 h-3.5 sm:mr-1.5" />
                                        <span className="hidden sm:inline">Excel</span>
                                    </Button>
                                )}
                                <Button
                                    size="sm"
                                    variant="default"
                                    className="h-8 py-0 bg-black text-white hover:bg-black/90 dark:bg-white dark:text-black dark:hover:bg-white/90 border-0 btn-print"
                                    onClick={handlePrint}
                                    disabled={
                                        (resultType === "subject-wise" && !subjectWiseResult.subject) ||
                                        (resultType === "individual" && !selectedStudentForIndividual) ||
                                        hasNoVisibleResultColumns
                                    }
                                >
                                    <Printer className="w-3.5 h-3.5 sm:mr-1.5" />
                                    <span className="hidden sm:inline">Print</span>
                                </Button>
                                {activeRole !== "Teacher" && (
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        className="h-8 py-0"
                                        onClick={() => loadExam(resultExam, resultType === "individual" && selectedStudentForIndividual ? selectedStudentForIndividual : null)}
                                    >
                                        <Edit className="w-3.5 h-3.5 sm:mr-1.5" />
                                        <span className="hidden sm:inline">Edit</span>
                                    </Button>
                                )}
                                {activeRole === "College Admin" && (
                                    <AlertDialog>
                                        <AlertDialogTrigger asChild>
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                className="h-8 py-0 text-red-500 hover:text-red-700 hover:bg-red-50"
                                            >
                                                <Trash2 className="w-3.5 h-3.5 sm:mr-1.5" />
                                                <span className="hidden sm:inline">Delete</span>
                                            </Button>
                                        </AlertDialogTrigger>
                                        <AlertDialogContent>
                                            <AlertDialogHeader>
                                                <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                                                <AlertDialogDescription>
                                                    This action cannot be undone. This will permanently delete the
                                                    exam <strong>{resultExam.examName}</strong> and all its marks.
                                                </AlertDialogDescription>
                                            </AlertDialogHeader>
                                            <AlertDialogFooter>
                                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                <AlertDialogAction
                                                    onClick={() => handleDeleteExam(resultExam._id)}
                                                    className="bg-red-500 hover:bg-red-600"
                                                >
                                                    Delete Permanent
                                                </AlertDialogAction>
                                            </AlertDialogFooter>
                                        </AlertDialogContent>
                                    </AlertDialog>
                                )}
                            </div>
                        )}
                    </div>
                    {resultExam ? (
                        resultType === "class-wise" ? (() => {
                            const showRank = isResultColumnVisible(currentResultHiddenCols, "rank");
                            const showAdmNo = isResultColumnVisible(currentResultHiddenCols, "studentId");
                            const showStudent = isResultColumnVisible(currentResultHiddenCols, "studentName");
                            const showTotal = isResultColumnVisible(currentResultHiddenCols, "total");
                            const showPct = isResultColumnVisible(currentResultHiddenCols, "percentage");
                            const showRemark = isResultColumnVisible(currentResultHiddenCols, "remark");
                            const visibleClassWiseSubjects = (resultExam.subjects || [])
                                .map((subj, idx) => ({ subj, idx }))
                                .filter(({ idx }) =>
                                    isResultColumnVisible(currentResultHiddenCols, `subject:${idx}`)
                                );
                            const hasVisibleSubColsResult = visibleClassWiseSubjects.some(
                                ({ subj }) => (subj.subColumns || []).length > 0
                            );
                            const resultFrozenLayout = computeFrozenColumnsLayout([
                                { ...RESULT_FROZEN_COLUMN_SPECS[0], visible: showRank },
                                { ...RESULT_FROZEN_COLUMN_SPECS[1], visible: showAdmNo },
                                { ...RESULT_FROZEN_COLUMN_SPECS[2], visible: showStudent },
                            ]);

                            return (
                            <div ref={printRef} className="p-0 sm:p-4 bg-white dark:bg-transparent print:p-0">
                                {renderResultPrintHeader()}

                                {hasNoVisibleResultColumns ? (
                                    renderNoVisibleResultColumns()
                                ) : (
                                <div className="overflow-auto max-h-[68dvh] md:max-h-[max(320px,calc(100dvh-19rem))] sm:rounded sm:border print:border-none print:overflow-visible print:max-h-none">
                                    <table className="w-full text-sm border-separate border-spacing-0 [&_thead>tr:first-child>th:last-child]:border-r-0 [&_tbody>tr>td:last-child]:border-r-0 [&_tbody>tr:last-child>td]:border-b-0 print:border-collapse">
                                        <thead className="sticky top-0 z-20 bg-muted print:static print:bg-gray-100">
                                            <tr>
                                                {renderResultLeadingHeaderCells({
                                                    showRank,
                                                    showAdmNo,
                                                    showStudent,
                                                    resultFrozenLayout,
                                                    rowSpan: hasVisibleSubColsResult ? 2 : 1,
                                                })}
                                                {visibleClassWiseSubjects.map(({ subj: s, idx: i }) => {
                                                    const scs = s.subColumns || [];
                                                    if (scs.length > 0) {
                                                        return (
                                                            <th key={i} colSpan={scs.length + 1} className="p-2 text-center border-r border-b font-bold bg-muted">
                                                                {s.name || `Col ${i + 1}`}
                                                            </th>
                                                        );
                                                    }
                                                    return (
                                                        <th key={i} rowSpan={hasVisibleSubColsResult ? 2 : 1} className="p-3 text-center border-r border-b bg-muted font-bold">
                                                            {typeof s === "string" ? s : (s.name || `Col ${i + 1}`)}
                                                            {s.maxMark && <div className="text-[10px] font-normal opacity-70">Max: {s.maxMark}</div>}
                                                        </th>
                                                    );
                                                })}
                                                {showTotal && (
                                                    <th className="p-3 text-center border-r border-b font-bold bg-blue-50 dark:bg-blue-950 text-blue-900 dark:text-blue-200 print:text-black" rowSpan={hasVisibleSubColsResult ? 2 : 1}>Total</th>
                                                )}
                                                {showPct && (
                                                    <th className="p-3 text-center border-r border-b font-bold bg-green-50 dark:bg-green-950 text-green-900 dark:text-green-200 print:text-black" rowSpan={hasVisibleSubColsResult ? 2 : 1}>%</th>
                                                )}
                                                {showRemark && (
                                                    <th className="p-3 text-center border-r border-b font-bold bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 print:text-black" rowSpan={hasVisibleSubColsResult ? 2 : 1}>Remark</th>
                                                )}
                                            </tr>
                                            {hasVisibleSubColsResult && (
                                                <tr>
                                                    {visibleClassWiseSubjects.map(({ subj: s, idx: i }) => {
                                                        const scs = s.subColumns || [];
                                                        if (scs.length > 0) {
                                                            return (
                                                                <React.Fragment key={i}>
                                                                    {scs.map((sc, j) => (
                                                                        <th key={`${i}-${j}`} className="p-2 text-center border-r border-b bg-muted font-bold text-xs">
                                                                            <div>{sc.name}</div>
                                                                            <div className="text-[9px] font-normal opacity-70">({sc.passMark}/{sc.maxMark})</div>
                                                                        </th>
                                                                    ))}
                                                                    <th key={`${i}-sub`} className="p-2 text-center border-r border-b font-bold text-xs bg-blue-50 dark:bg-blue-950 text-foreground">Total</th>
                                                                </React.Fragment>
                                                            );
                                                        }
                                                        return null;
                                                    })}
                                                </tr>
                                            )}
                                        </thead>
                                        <tbody>
                                            {resultViewStats.map(stat => (
                                                <tr
                                                    key={stat.studentId}
                                                    className={`group ${stat.rank === 1
                                                        ? "bg-yellow-50 dark:bg-yellow-950/30"
                                                        : stat.rank === 2
                                                            ? "bg-slate-50 dark:bg-slate-800/30"
                                                            : stat.rank === 3
                                                                ? "bg-orange-50 dark:bg-orange-950/30"
                                                                : "hover:bg-muted/30"
                                                        }`}
                                                >
                                                    {renderResultLeadingBodyCells({
                                                        showRank,
                                                        showAdmNo,
                                                        showStudent,
                                                        resultFrozenLayout,
                                                        rank: stat.rank,
                                                        rankDisplay:
                                                            stat.rank === 1
                                                                ? "🥇"
                                                                : stat.rank === 2
                                                                    ? "🥈"
                                                                    : stat.rank === 3
                                                                        ? "🥉"
                                                                        : stat.rank,
                                                        studentId: stat.studentId,
                                                        studentName: stat.studentName,
                                                    })}
                                                    {visibleClassWiseSubjects.map(({ subj, idx: i }) => {
                                                        const subjName = typeof subj === "string" ? subj : subj.name;
                                                        const scs = subj.subColumns || [];
                                                        const markVal = stat.marksMap[subjName];
                                                        if (scs.length > 0) {
                                                            const subjTotal = scs.reduce((sum, sc) => {
                                                                return sum + ((markVal && typeof markVal === "object") ? (Number(markVal[sc.name]) || 0) : 0);
                                                            }, 0);
                                                            return (
                                                                <React.Fragment key={i}>
                                                                    {scs.map((sc, j) => {
                                                                        const val = (markVal && typeof markVal === "object") ? markVal[sc.name] : undefined;
                                                                        const isFailed = hasEnteredMark(val) && Number(val) < (Number(sc.passMark) || 0);
                                                                        return (
                                                                            <td key={`${i}-${j}`} className={`p-2 text-center border-r border-b ${isFailed ? "text-red-600 font-bold" : ""}`}>
                                                                                {val ?? "-"}
                                                                            </td>
                                                                        );
                                                                    })}
                                                                    <td className="p-2 text-center font-semibold text-blue-800 dark:text-blue-300 bg-blue-50/30 dark:bg-blue-950/30 border-r border-b">{subjTotal || "-"}</td>
                                                                </React.Fragment>
                                                            );
                                                        }
                                                        const isFailed = hasEnteredMark(markVal) && Number(markVal) < (Number(subj.passMark) || 0);
                                                        return (
                                                            <td key={i} className={`p-2 text-center border-r border-b ${isFailed ? "text-red-600 font-bold" : ""}`}>
                                                                {typeof markVal === "object" ? "-" : (markVal ?? "-")}
                                                            </td>
                                                        );
                                                    })}
                                                    {showTotal && (
                                                        <td className="p-2 text-center font-bold border-r border-b text-blue-700 dark:text-blue-300 print:text-black">{stat.total}</td>
                                                    )}
                                                    {showPct && (
                                                        <td className="p-2 text-center font-bold border-r border-b text-green-700 dark:text-green-300 print:text-black">{stat.percentage}%</td>
                                                    )}
                                                    {showRemark && (
                                                        <td className={`p-2 text-center font-bold border-r border-b ${stat.remark === "Pass" || stat.remark === "Passed" ? "text-green-600 print:text-green-700" : stat.remark === "Fail" || stat.remark === "Failed" ? "text-red-600 print:text-red-700" : stat.remark === "-" || !stat.remark ? "text-muted-foreground" : "text-blue-600 print:text-blue-700"}`}>
                                                            {stat.remark === "Pass" ? "Passed" : stat.remark === "Fail" ? "Failed" : (stat.remark ?? "-")}
                                                        </td>
                                                    )}
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                )}

                                <style jsx global>{RESULT_TABLE_PRINT_CSS}</style>
                            </div>
                            );
                        })() : resultType === "subject-wise" ? (
                            subjectWiseResult.subject ? (() => {
                                const subj = subjectWiseResult.subject;
                                const scs = subj.subColumns || [];
                                const hasSubCols = scs.length > 0;
                                const showRank = isResultColumnVisible(currentResultHiddenCols, "rank");
                                const showAdmNo = isResultColumnVisible(currentResultHiddenCols, "studentId");
                                const showStudent = isResultColumnVisible(currentResultHiddenCols, "studentName");
                                const showSubjectCol = isResultColumnVisible(
                                    currentResultHiddenCols,
                                    `subject:${selectedSubjectForResult}`
                                );
                                const showPct = isResultColumnVisible(currentResultHiddenCols, "percentage");
                                const showRemark = isResultColumnVisible(currentResultHiddenCols, "remark");
                                const hasVisibleSubColsSubjectWise = hasSubCols && showSubjectCol;
                                const resultFrozenLayout = computeFrozenColumnsLayout([
                                    { ...RESULT_FROZEN_COLUMN_SPECS[0], visible: showRank },
                                    { ...RESULT_FROZEN_COLUMN_SPECS[1], visible: showAdmNo },
                                    { ...RESULT_FROZEN_COLUMN_SPECS[2], visible: showStudent },
                                ]);

                                return (
                                    <div ref={printRef} className="p-0 sm:p-4 bg-white dark:bg-transparent print:p-0">
                                        {renderResultPrintHeader(subj.name)}

                                        {hasNoVisibleResultColumns ? (
                                            renderNoVisibleResultColumns()
                                        ) : (
                                        <div className="overflow-auto max-h-[68dvh] md:max-h-[max(320px,calc(100dvh-19rem))] sm:rounded sm:border print:border-none print:overflow-visible print:max-h-none">
                                            <table className="w-full text-sm border-separate border-spacing-0 [&_thead>tr:first-child>th:last-child]:border-r-0 [&_tbody>tr>td:last-child]:border-r-0 [&_tbody>tr:last-child>td]:border-b-0 print:border-collapse">
                                                <thead className="sticky top-0 z-20 bg-muted print:static print:bg-gray-100">
                                                    <tr>
                                                        {renderResultLeadingHeaderCells({
                                                            showRank,
                                                            showAdmNo,
                                                            showStudent,
                                                            resultFrozenLayout,
                                                            rowSpan: hasVisibleSubColsSubjectWise ? 2 : 1,
                                                        })}
                                                        {showSubjectCol && (hasSubCols ? (
                                                            <th colSpan={scs.length + 1} className="p-2 text-center border-r border-b font-bold bg-muted">
                                                                {subj.name}
                                                            </th>
                                                        ) : (
                                                            <th className="p-3 text-center border-r border-b bg-muted font-bold">
                                                                {subj.name}
                                                                {subj.maxMark && <div className="text-[10px] font-normal opacity-70">Max: {subj.maxMark}</div>}
                                                            </th>
                                                        ))}
                                                        {showPct && (
                                                            <th className="p-3 text-center border-r border-b font-bold bg-green-50 dark:bg-green-950 text-green-900 dark:text-green-200 print:text-black" rowSpan={hasVisibleSubColsSubjectWise ? 2 : 1}>%</th>
                                                        )}
                                                        {showRemark && (
                                                            <th className="p-3 text-center border-r border-b font-bold bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 print:text-black" rowSpan={hasVisibleSubColsSubjectWise ? 2 : 1}>Remark</th>
                                                        )}
                                                    </tr>
                                                    {hasVisibleSubColsSubjectWise && (
                                                        <tr>
                                                            {scs.map((sc, j) => (
                                                                <th key={j} className="p-2 text-center border-r border-b bg-muted font-bold text-xs">
                                                                    <div>{sc.name}</div>
                                                                    <div className="text-[9px] font-normal opacity-70">({sc.passMark}/{sc.maxMark})</div>
                                                                </th>
                                                            ))}
                                                            <th className="p-2 text-center border-r border-b font-bold text-xs bg-blue-50 dark:bg-blue-950 text-foreground">Total</th>
                                                        </tr>
                                                    )}
                                                </thead>
                                                <tbody>
                                                    {subjectWiseResult.rows.map(row => (
                                                        <tr
                                                            key={row.studentId}
                                                            className={`group ${row.rank === 1
                                                                ? "bg-yellow-50 dark:bg-yellow-950/30"
                                                                : row.rank === 2
                                                                    ? "bg-slate-50 dark:bg-slate-800/30"
                                                                    : row.rank === 3
                                                                        ? "bg-orange-50 dark:bg-orange-950/30"
                                                                        : "hover:bg-muted/30"
                                                                }`}
                                                        >
                                                            {renderResultLeadingBodyCells({
                                                                showRank,
                                                                showAdmNo,
                                                                showStudent,
                                                                resultFrozenLayout,
                                                                rank: row.rank,
                                                                rankDisplay:
                                                                    row.rank === 1
                                                                        ? "🥇"
                                                                        : row.rank === 2
                                                                            ? "🥈"
                                                                            : row.rank === 3
                                                                                ? "🥉"
                                                                                : row.rank ?? "-",
                                                                studentId: row.studentId,
                                                                studentName: row.studentName,
                                                            })}
                                                            {showSubjectCol && (hasSubCols ? (
                                                                <>
                                                                    {row.subColumnValues.map((scVal, j) => (
                                                                        <td key={j} className={`p-2 text-center border-r border-b ${scVal.isFailed ? "text-red-600 font-bold" : ""}`}>
                                                                            {scVal.value}
                                                                        </td>
                                                                    ))}
                                                                    <td className="p-2 text-center font-semibold text-blue-800 dark:text-blue-300 bg-blue-50/30 dark:bg-blue-950/30 border-r border-b">
                                                                        {row.displayMark}
                                                                    </td>
                                                                </>
                                                            ) : (
                                                                <td className={`p-2 text-center border-r border-b ${row.isFailed ? "text-red-600 font-bold" : ""}`}>
                                                                    {row.displayMark}
                                                                </td>
                                                            ))}
                                                            {showPct && (
                                                                <td className="p-2 text-center font-bold border-r border-b text-green-700 dark:text-green-300 print:text-black">
                                                                    {row.percentage !== null ? `${row.percentage}%` : "-"}
                                                                </td>
                                                            )}
                                                            {showRemark && (
                                                                <td className={`p-2 text-center font-bold border-r border-b ${row.remark === "Passed" ? "text-green-600 print:text-green-700" : row.remark === "Failed" ? "text-red-600 print:text-red-700" : "text-muted-foreground"}`}>
                                                                    {row.remark}
                                                                </td>
                                                            )}
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                        )}

                                        <style jsx global>{RESULT_TABLE_PRINT_CSS}</style>
                                    </div>
                                );
                            })() : (
                                <div className="py-20 text-center text-muted-foreground w-full">
                                    Please select a subject from the dropdown to view its results.
                                </div>
                            )
                        ) : (
                            <div ref={printRef} className="p-0 sm:p-8 bg-white dark:bg-transparent flex justify-center">
                                {selectedStudentForIndividual ? (
                                    (() => {
                                        const { stat, prevStudent, nextStudent } = getAdjacentResultStudents(
                                            resultViewStats,
                                            selectedStudentForIndividual
                                        );
                                        if (!stat) return <div>Student not found.</div>;

                                        const individualSubjects = filterPopulatedSubjects(
                                            stat.examSubjects || [],
                                            [{ marksMap: stat.marksMap }],
                                            (item, subj) => item.marksMap[subj.name],
                                            { subColByIndex: false }
                                        );

                                        const individualEval = evaluateStudentSubjects(
                                            individualSubjects,
                                            subj => stat.marksMap?.[subj.name],
                                            { subColByIndex: false, defaultMaxMark: 100, defaultPassMark: 0 }
                                        );
                                        const individualTotal = individualEval.total;
                                        const individualMaxTotal = individualEval.maxTotal;
                                        const individualPercentage = individualMaxTotal > 0
                                            ? ((individualTotal / individualMaxTotal) * 100).toFixed(1)
                                            : "0.0";
                                        const individualRemark = resolveExamRemark({
                                            hasAnyMark: individualEval.hasAnyMark,
                                            hasFailed: individualEval.hasFailed,
                                            percentage: individualPercentage,
                                            gradingScale: resultExam.gradingScale,
                                        });

                                        // Collect all unique sub-column names across subjects entered for this student
                                        const uniqueSubColNames = [];
                                        individualSubjects.forEach(subj => {
                                            if (subj.subColumns && subj.subColumns.length > 0) {
                                                subj.subColumns.forEach(sc => {
                                                    if (!uniqueSubColNames.includes(sc.name)) {
                                                        uniqueSubColNames.push(sc.name);
                                                    }
                                                });
                                            }
                                        });

                                        const totalRemark = getTotalRemarkDisplay(individualRemark);
                                        const institutionMeta = institutionData?.address || "";

                                        return (
                                            <div
                                                className="w-full flex flex-col sm:flex-row items-center justify-center sm:gap-4 print:block"
                                                onTouchStart={handleIndividualTouchStart}
                                                onTouchEnd={(e) => handleIndividualTouchEnd(e, prevStudent, nextStudent)}
                                            >
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="icon"
                                                    onClick={() => prevStudent && setSelectedStudentForIndividual(prevStudent.studentId)}
                                                    disabled={!prevStudent || downloadingIndividual}
                                                    title={prevStudent ? `Previous: ${prevStudent.studentName} (Rank ${prevStudent.rank}) — Left Arrow` : "No previous result"}
                                                    aria-label="Previous result"
                                                    className="hidden sm:inline-flex h-10 w-10 rounded-full shrink-0 shadow-sm bg-background/90 hover:bg-accent disabled:opacity-40 print:hidden"
                                                >
                                                    <ChevronLeft className="w-5 h-5" />
                                                </Button>

                                                <div
                                                    ref={individualCardRef}
                                                    data-individual-card="true"
                                                    data-student-id={String(stat.studentId)}
                                                    className="border-2 border-teal-900/25 dark:border-teal-600/35 rounded-lg w-full sm:flex-1 sm:min-w-0 max-w-3xl shadow-sm bg-white dark:bg-slate-950 p-1.5 sm:p-2 relative print-poster"
                                                >
                                                    <div className="border border-amber-600/35 dark:border-amber-500/25 rounded-md p-4 sm:p-7 space-y-5 print:p-5">
                                                        {/* ── Classic Institutional Masthead ────────────── */}
                                                        <div className="text-center space-y-2 pb-1">
                                                            <div className="flex flex-row items-center justify-center gap-2 sm:gap-4">
                                                                {institutionData?.logo?.url && (
                                                                    <img
                                                                        src={institutionData.logo.url}
                                                                        alt="Institution Logo"
                                                                        className="w-7 h-7 sm:w-16 sm:h-16 print:w-16 print:h-16 object-contain shrink-0"
                                                                    />
                                                                )}
                                                                <div className="min-w-0 text-center">
                                                                    <h2
                                                                        data-download-title="true"
                                                                        className="text-base sm:text-2xl font-bold uppercase tracking-normal sm:tracking-wide text-teal-950 dark:text-teal-50 leading-snug"
                                                                    >
                                                                        {renderInstitutionName(institutionData?.name || institutionName)}
                                                                    </h2>
                                                                    {institutionData?.tagline && (
                                                                        <p className="text-[11px] sm:text-xs text-muted-foreground italic mt-0.5">
                                                                            {institutionData.tagline}
                                                                        </p>
                                                                    )}
                                                                    {institutionMeta && (
                                                                        <p className="text-[10px] sm:text-[11px] text-muted-foreground mt-0.5">
                                                                            {institutionMeta}
                                                                        </p>
                                                                    )}
                                                                </div>
                                                            </div>

                                                            <div className="pt-2 flex items-center gap-3">
                                                                <div className="h-px flex-1 bg-amber-600/40 dark:bg-amber-500/30" />
                                                                <span className="px-3.5 py-1 rounded-full border border-teal-900/20 dark:border-teal-400/30 bg-teal-50/80 dark:bg-teal-950/60 text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.2em] text-teal-900 dark:text-teal-200 print:bg-slate-100 print:text-black print:border-slate-500">
                                                                    Statement of Marks
                                                                </span>
                                                                <div className="h-px flex-1 bg-amber-600/40 dark:bg-amber-500/30" />
                                                            </div>

                                                            <p className="text-sm sm:text-base font-semibold text-slate-800 dark:text-slate-200 tracking-wide pt-0.5">
                                                                {resultExam.examName}
                                                            </p>
                                                        </div>

                                                        {/* ── Candidate Ledger Card ────────────────────── */}
                                                        <div className="rounded-md border border-teal-900/15 dark:border-teal-700/35 bg-teal-50/35 dark:bg-teal-950/25 p-3.5 sm:p-4 print:bg-transparent print:border-slate-400">
                                                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
                                                                <div className="flex items-center gap-3.5 min-w-0">
                                                                    <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-md bg-white dark:bg-slate-900 border-2 border-amber-600/30 dark:border-amber-500/30 p-0.5 flex items-center justify-center overflow-hidden shrink-0">
                                                                        {stat.profilePic?.url ? (
                                                                            <img src={stat.profilePic.url} alt="Student" className="w-full h-full object-cover rounded-sm" />
                                                                        ) : (
                                                                            <User className="w-7 h-7 text-slate-400" />
                                                                        )}
                                                                    </div>
                                                                    <div className="min-w-0 space-y-1">
                                                                        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-teal-800/80 dark:text-teal-300/80 leading-none">
                                                                            Candidate
                                                                        </p>
                                                                        <h3 className="text-base sm:text-xl font-bold text-slate-900 dark:text-slate-50 break-words leading-snug">
                                                                            {stat.studentName}
                                                                        </h3>
                                                                        <p className="text-xs text-muted-foreground">
                                                                            Admission No:{" "}
                                                                            <strong className="font-semibold text-foreground tabular-nums">
                                                                                {stat.studentId}
                                                                            </strong>
                                                                        </p>
                                                                    </div>
                                                                </div>

                                                                <div className="hidden sm:flex print:flex sm:flex-col sm:items-end justify-between gap-1.5 sm:border-l sm:pl-4 border-teal-900/15 dark:border-teal-800/40 shrink-0">
                                                                    <div className="text-right">
                                                                        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
                                                                            Class Standing
                                                                        </span>
                                                                        <span className="text-sm font-bold text-teal-950 dark:text-teal-100 tabular-nums">
                                                                            {individualRemark && individualRemark !== "-" ? `Rank #${stat.rank}` : "-"}
                                                                        </span>
                                                                    </div>
                                                                    {individualRemark && individualRemark !== "-" && (
                                                                        <span className={`text-xs font-bold uppercase tracking-wider ${totalRemark.textClass}`}>
                                                                            {totalRemark.text}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {/* ── Transcript Marks Table ───────────────────── */}
                                                        <div
                                                            data-individual-table-wrapper="true"
                                                            className="overflow-auto max-h-[65dvh] rounded-md border border-teal-900/20 dark:border-teal-700/40 print:border-slate-400 print:overflow-visible print:max-h-none"
                                                        >
                                                            {individualSubjects.length === 0 ? (
                                                                <div className="py-10 text-center text-sm text-muted-foreground bg-muted/20">
                                                                    No marks entered for this student yet.
                                                                </div>
                                                            ) : uniqueSubColNames.length > 0 ? (
                                                                <table className="w-full text-left border-collapse text-xs sm:text-sm print:text-xs">
                                                                    <thead className="sticky top-0 z-10 bg-teal-50 text-teal-950 dark:bg-teal-950/90 dark:text-teal-50 print:static print:bg-slate-100 print:text-black">
                                                                        <tr className="border-b-2 border-teal-900/20 dark:border-teal-700">
                                                                            <th className="hidden sm:table-cell print:table-cell w-10 px-2 py-2.5 text-center border-r border-teal-900/10 dark:border-teal-800/60 print:border-slate-400 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider">Sl.</th>
                                                                            <th className="min-w-[115px] sm:min-w-0 print:min-w-0 px-2.5 sm:px-3 print:px-3 py-2.5 text-left border-r border-teal-900/10 dark:border-teal-800/60 print:border-slate-400 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider">Subject</th>
                                                                            {uniqueSubColNames.map(name => (
                                                                                <th key={name} className="px-2.5 py-2.5 text-center border-r border-teal-900/10 dark:border-teal-800/60 print:border-slate-400 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider whitespace-nowrap">{name}</th>
                                                                            ))}
                                                                            <th className="px-2.5 py-2.5 text-center border-r border-teal-900/10 dark:border-teal-800/60 print:border-slate-400 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider whitespace-nowrap">Total</th>
                                                                            <th className="w-14 sm:w-24 print:w-24 px-1 sm:px-2.5 print:px-2.5 py-2.5 text-center print:border-slate-400 text-[10px] sm:text-[11px] font-bold uppercase tracking-normal sm:tracking-wider print:tracking-wider">Status</th>
                                                                        </tr>
                                                                    </thead>
                                                                    <tbody>
                                                                        {individualSubjects.map((subj, i) => {
                                                                            const {
                                                                                subjName,
                                                                                scs,
                                                                                markVal,
                                                                                maxMarkTotal,
                                                                                isFailed,
                                                                                displayMark,
                                                                                remarkText,
                                                                                textClass,
                                                                            } = getIndividualSubjectResult(subj, stat.marksMap);

                                                                            return (
                                                                                <tr
                                                                                    key={i}
                                                                                    className="odd:bg-white even:bg-teal-50/25 dark:odd:bg-slate-950 dark:even:bg-teal-950/15 print:even:bg-transparent"
                                                                                >
                                                                                    <td className="hidden sm:table-cell print:table-cell px-2 py-2.5 border-b border-r border-slate-200/80 dark:border-slate-800 text-center text-muted-foreground tabular-nums font-medium">
                                                                                        {i + 1}
                                                                                    </td>
                                                                                    <td className="px-2.5 sm:px-3 print:px-3 py-2.5 border-b border-r border-slate-200/80 dark:border-slate-800 font-semibold text-slate-900 dark:text-slate-100 break-words">
                                                                                        {subjName}
                                                                                    </td>
                                                                                    {uniqueSubColNames.map(name => {
                                                                                        let val = "-";
                                                                                        let subFailed = false;
                                                                                        if (scs.length > 0) {
                                                                                            const sc = scs.find(col => col.name === name);
                                                                                            if (sc) {
                                                                                                const scVal = (markVal && typeof markVal === "object") ? markVal[sc.name] : undefined;
                                                                                                const hasVal = hasEnteredMark(scVal);
                                                                                                val = hasVal ? scVal : "-";
                                                                                                const scPassMark = sc?.passMark !== undefined && sc?.passMark !== null && sc?.passMark !== "" ? Number(sc.passMark) : 0;
                                                                                                if (hasVal && Number(scVal) < scPassMark) {
                                                                                                    subFailed = true;
                                                                                                }
                                                                                            }
                                                                                        }
                                                                                        return (
                                                                                            <td
                                                                                                key={name}
                                                                                                className={`px-2.5 py-2.5 border-b border-r border-slate-200/80 dark:border-slate-800 text-center tabular-nums ${
                                                                                                    subFailed
                                                                                                        ? "text-rose-700 dark:text-rose-400 font-bold"
                                                                                                        : "text-slate-800 dark:text-slate-200"
                                                                                                }`}
                                                                                            >
                                                                                                {val}
                                                                                            </td>
                                                                                        );
                                                                                    })}
                                                                                    <td
                                                                                        className={`px-2.5 py-2.5 border-b border-r border-slate-200/80 dark:border-slate-800 text-center font-bold tabular-nums whitespace-nowrap ${
                                                                                            isFailed
                                                                                                ? "text-rose-700 dark:text-rose-400 print:text-rose-800"
                                                                                                : "text-slate-900 dark:text-slate-50"
                                                                                        }`}
                                                                                    >
                                                                                        {displayMark !== "N/A" ? (
                                                                                            <>
                                                                                                <span>{displayMark}</span>{" "}
                                                                                                <span className="text-[11px] font-normal text-muted-foreground">/ {maxMarkTotal}</span>
                                                                                            </>
                                                                                        ) : "-"}
                                                                                    </td>
                                                                                    <td className={`px-1 sm:px-2.5 print:px-2.5 py-2.5 border-b border-slate-200/80 dark:border-slate-800 text-center font-normal whitespace-nowrap ${textClass}`}>
                                                                                        {remarkText}
                                                                                    </td>
                                                                                </tr>
                                                                            );
                                                                        })}
                                                                    </tbody>
                                                                    <tfoot>
                                                                        <tr className="border-t-2 border-teal-900/20 dark:border-teal-700 bg-teal-50/60 dark:bg-teal-950/40 font-bold print:bg-slate-100">
                                                                            <td className="hidden sm:table-cell print:table-cell px-2 py-2.5" aria-hidden="true" />
                                                                            <td className="px-3 py-2.5 border-r border-teal-900/10 dark:border-teal-800/60 text-xs uppercase tracking-wider text-teal-950 dark:text-teal-100">
                                                                                Total
                                                                            </td>
                                                                            {uniqueSubColNames.map(name => {
                                                                                let hasAny = false;
                                                                                const subTotal = individualSubjects.reduce((sum, subj) => {
                                                                                    const subjName = typeof subj === "string" ? subj : subj.name;
                                                                                    const sc = (subj.subColumns || []).find(col => col.name === name);
                                                                                    if (!sc) return sum;
                                                                                    const markVal = stat.marksMap?.[subjName];
                                                                                    const scVal = markVal && typeof markVal === "object" ? markVal[sc.name] : undefined;
                                                                                    if (hasEnteredMark(scVal)) {
                                                                                        hasAny = true;
                                                                                        return sum + (Number(scVal) || 0);
                                                                                    }
                                                                                    return sum;
                                                                                }, 0);
                                                                                return (
                                                                                    <td key={name} className="px-2.5 py-2.5 border-r border-teal-900/10 dark:border-teal-800/60 text-center tabular-nums">
                                                                                        {hasAny ? subTotal : "-"}
                                                                                    </td>
                                                                                );
                                                                            })}
                                                                            <td className="px-2.5 py-2.5 border-r border-teal-900/10 dark:border-teal-800/60 text-center tabular-nums whitespace-nowrap">
                                                                                <span>{individualTotal}</span>{" "}
                                                                                <span className="text-[11px] font-medium text-muted-foreground">/ {individualMaxTotal}</span>
                                                                            </td>
                                                                            <td className={`px-1 sm:px-2.5 print:px-2.5 py-2.5 text-center font-bold sm:whitespace-nowrap print:whitespace-nowrap ${totalRemark.textClass}`}>
                                                                                {totalRemark.text}
                                                                            </td>
                                                                        </tr>
                                                                    </tfoot>
                                                                </table>
                                                            ) : (
                                                                <table className="w-full text-left border-collapse text-xs sm:text-sm print:text-xs">
                                                                    <thead className="sticky top-0 z-10 bg-teal-50 text-teal-950 dark:bg-teal-950/90 dark:text-teal-50 print:static print:bg-slate-100 print:text-black">
                                                                        <tr className="border-b-2 border-teal-900/20 dark:border-teal-700">
                                                                            <th className="hidden sm:table-cell print:table-cell w-10 px-2 py-2.5 text-center border-r border-teal-900/10 dark:border-teal-800/60 print:border-slate-400 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider">Sl.</th>
                                                                            <th className="min-w-[115px] sm:min-w-0 print:min-w-0 px-2.5 sm:px-3 print:px-3 py-2.5 text-left border-r border-teal-900/10 dark:border-teal-800/60 print:border-slate-400 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider">Subject</th>
                                                                            <th className="w-14 sm:w-20 px-2 py-2.5 text-center border-r border-teal-900/10 dark:border-teal-800/60 print:border-slate-400 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider">
                                                                                <span className="block sm:inline print:inline">Max</span>{" "}
                                                                                <span className="block sm:inline print:inline">Mark</span>
                                                                            </th>
                                                                            <th className="w-14 sm:w-20 px-2 py-2.5 text-center border-r border-teal-900/10 dark:border-teal-800/60 print:border-slate-400 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider">
                                                                                <span className="block sm:inline print:inline">Pass</span>{" "}
                                                                                <span className="block sm:inline print:inline">Mark</span>
                                                                            </th>
                                                                            <th className="w-20 sm:w-24 px-2 py-2.5 text-center border-r border-teal-900/10 dark:border-teal-800/60 print:border-slate-400 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider">
                                                                                <span className="block sm:inline print:inline">Marks</span>{" "}
                                                                                <span className="block sm:inline print:inline">Obtained</span>
                                                                            </th>
                                                                            <th className="w-14 sm:w-24 print:w-24 px-1 sm:px-2.5 print:px-2.5 py-2.5 text-center print:border-slate-400 text-[10px] sm:text-[11px] font-bold uppercase tracking-normal sm:tracking-wider print:tracking-wider">Status</th>
                                                                        </tr>
                                                                    </thead>
                                                                    <tbody>
                                                                        {individualSubjects.map((subj, i) => {
                                                                            const {
                                                                                subjName,
                                                                                markVal,
                                                                                maxMarkTotal,
                                                                                passMarkTotal,
                                                                                hasMark,
                                                                                isFailed,
                                                                                remarkText,
                                                                                textClass,
                                                                            } = getIndividualSubjectResult(subj, stat.marksMap);
                                                                            return (
                                                                                <tr
                                                                                    key={i}
                                                                                    className="odd:bg-white even:bg-teal-50/25 dark:odd:bg-slate-950 dark:even:bg-teal-950/15 print:even:bg-transparent"
                                                                                >
                                                                                    <td className="hidden sm:table-cell print:table-cell px-2 py-2.5 border-b border-r border-slate-200/80 dark:border-slate-800 text-center text-muted-foreground tabular-nums font-medium">
                                                                                        {i + 1}
                                                                                    </td>
                                                                                    <td className="px-2.5 sm:px-3 print:px-3 py-2.5 border-b border-r border-slate-200/80 dark:border-slate-800 font-semibold text-slate-900 dark:text-slate-100 break-words">
                                                                                        {subjName}
                                                                                    </td>
                                                                                    <td className="px-2 py-2.5 border-b border-r border-slate-200/80 dark:border-slate-800 text-center text-muted-foreground tabular-nums">
                                                                                        {maxMarkTotal}
                                                                                    </td>
                                                                                    <td className="px-2 py-2.5 border-b border-r border-slate-200/80 dark:border-slate-800 text-center text-muted-foreground tabular-nums">
                                                                                        {passMarkTotal}
                                                                                    </td>
                                                                                    <td
                                                                                        className={`px-2 py-2.5 border-b border-r border-slate-200/80 dark:border-slate-800 text-center font-bold tabular-nums ${
                                                                                            isFailed
                                                                                                ? "text-rose-700 dark:text-rose-400 print:text-rose-800"
                                                                                                : "text-slate-900 dark:text-slate-50"
                                                                                        }`}
                                                                                    >
                                                                                        {hasMark ? markVal : "-"}
                                                                                    </td>
                                                                                    <td className={`px-1 sm:px-2.5 print:px-2.5 py-2.5 border-b border-slate-200/80 dark:border-slate-800 text-center font-normal whitespace-nowrap ${textClass}`}>
                                                                                        {remarkText}
                                                                                    </td>
                                                                                </tr>
                                                                            );
                                                                        })}
                                                                    </tbody>
                                                                    <tfoot>
                                                                        <tr className="border-t-2 border-teal-900/20 dark:border-teal-700 bg-teal-50/60 dark:bg-teal-950/40 font-bold print:bg-slate-100">
                                                                            <td className="hidden sm:table-cell print:table-cell px-2 py-2.5" aria-hidden="true" />
                                                                            <td className="px-3 py-2.5 border-r border-teal-900/10 dark:border-teal-800/60 text-xs uppercase tracking-wider text-teal-950 dark:text-teal-100">
                                                                                Total
                                                                            </td>
                                                                            <td className="px-2 py-2.5 border-r border-teal-900/10 dark:border-teal-800/60 text-center tabular-nums">
                                                                                {individualMaxTotal}
                                                                            </td>
                                                                            <td className="px-2 py-2.5 border-r border-teal-900/10 dark:border-teal-800/60 text-center text-muted-foreground">
                                                                                —
                                                                            </td>
                                                                            <td className="px-2 py-2.5 border-r border-teal-900/10 dark:border-teal-800/60 text-center tabular-nums">
                                                                                {individualTotal}
                                                                            </td>
                                                                            <td className={`px-1 sm:px-2.5 print:px-2.5 py-2.5 text-center font-bold sm:whitespace-nowrap print:whitespace-nowrap ${totalRemark.textClass}`}>
                                                                                {totalRemark.text}
                                                                            </td>
                                                                        </tr>
                                                                    </tfoot>
                                                                </table>
                                                            )}
                                                        </div>

                                                        {/* ── Academic Summary Bar ─────────────────────── */}
                                                        {individualSubjects.length > 0 && (
                                                            <div className="grid grid-cols-3 divide-x divide-teal-900/15 dark:divide-teal-800/50 rounded-md border border-teal-900/15 dark:border-teal-800/50 bg-teal-50/40 dark:bg-teal-950/20 print:border-slate-400 print:bg-transparent">
                                                                <div className="px-3 py-2.5 text-center">
                                                                    <div className="text-[10px] font-semibold uppercase tracking-wider text-teal-900/70 dark:text-teal-300/80">
                                                                        Total Marks
                                                                    </div>
                                                                    <div className="mt-0.5 text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                                                                        {individualTotal}{" "}
                                                                        <span className="text-xs font-medium text-muted-foreground">/ {individualMaxTotal}</span>
                                                                    </div>
                                                                </div>
                                                                <div className="px-3 py-2.5 text-center">
                                                                    <div className="text-[10px] font-semibold uppercase tracking-wider text-teal-900/70 dark:text-teal-300/80">
                                                                        Percentage
                                                                    </div>
                                                                    <div className="mt-0.5 text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                                                                        {individualPercentage}%
                                                                    </div>
                                                                </div>
                                                                <div className="px-3 py-2.5 text-center">
                                                                    <div className="text-[10px] font-semibold uppercase tracking-wider text-teal-900/70 dark:text-teal-300/80">
                                                                        Class Rank
                                                                    </div>
                                                                    <div className="mt-0.5 text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                                                                        {individualRemark && individualRemark !== "-" ? `#${stat.rank}` : "-"}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        )}

                                                        {/* ── Official Signature Line ──────────────────── */}
                                                        <div className="pt-4 flex items-end justify-between gap-4 text-[10px] sm:text-[11px] text-muted-foreground">
                                                            <span>Official Academic Transcript</span>
                                                            <div className="text-center">
                                                                <div className="w-36 sm:w-44 border-b border-slate-400 dark:border-slate-600 mb-1" />
                                                                <span className="font-semibold text-slate-700 dark:text-slate-300 tracking-wide">
                                                                    Controller of Examinations
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <style jsx global>{`
                                                        @media print {
                                                            @page { size: A4 portrait; margin: 10mm; }
                                                            html, body { width: 100% !important; max-width: 100% !important; min-width: 0 !important; height: 100% !important; margin: 0 !important; padding: 0 !important; background: white !important; overflow: visible !important; }
                                                            * { overflow: visible !important; -webkit-overflow-scrolling: auto !important; }
                                                            table { width: 100% !important; border-collapse: collapse !important; }
                                                            th, td { border: 0.5pt solid #475569 !important; padding: 5px 7px !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; white-space: normal !important; word-break: break-word !important; }
                                                            .print-poster { width: 100% !important; max-width: 100% !important; height: auto !important; page-break-inside: avoid; break-inside: avoid; page-break-after: avoid; page-break-before: avoid; box-shadow: none !important; border: 1.5px solid #334155 !important; margin: 0 !important; padding: 4px !important; }
                                                        }
                                                    `}</style>
                                                </div>

                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="icon"
                                                    onClick={() => nextStudent && setSelectedStudentForIndividual(nextStudent.studentId)}
                                                    disabled={!nextStudent || downloadingIndividual}
                                                    title={nextStudent ? `Next: ${nextStudent.studentName} (Rank ${nextStudent.rank}) — Right Arrow` : "No next result"}
                                                    aria-label="Next result"
                                                    className="hidden sm:inline-flex h-10 w-10 rounded-full shrink-0 shadow-sm bg-background/90 hover:bg-accent disabled:opacity-40 print:hidden"
                                                >
                                                    <ChevronRight className="w-5 h-5" />
                                                </Button>
                                                <p className="sm:hidden print:hidden text-[11px] text-muted-foreground py-2 text-center">
                                                    Swipe left or right to view next / previous result
                                                </p>
                                            </div>
                                        );
                                    })()
                                ) : (
                                    <div className="py-20 text-center text-muted-foreground w-full">
                                        Please select a student from the dropdown to view their result.
                                    </div>
                                )}
                            </div>
                        )
                    ) : (
                        <div className="p-6 text-center text-sm text-muted-foreground">
                            Select an exam above to view results.
                        </div>
                    )}
                </div>
            )}

            {/* ── Marks Entry Table ────────────────────────────────────────── */}
            {examReady && !showResult && activeStudents.length === 0 && (
                <div className="p-10 text-center border rounded bg-muted/20 text-muted-foreground mt-4">
                    <p className="font-medium">No students found for this exam.</p>
                </div>
            )}
            {examReady && !showResult && activeStudents.length > 0 && (
                activeRole !== "Teacher" || selectedSubjectIndex !== null ? (() => {
                    const markEntryFrozenLayout = computeFrozenColumnsLayout(MARK_ENTRY_FROZEN_COLUMNS);
                    const slHeaderProps = getFrozenCellProps(markEntryFrozenLayout.slNo, { isHeader: true });
                    const admHeaderProps = getFrozenCellProps(markEntryFrozenLayout.admNo, { isHeader: true });
                    const nameHeaderProps = getFrozenCellProps(markEntryFrozenLayout.name, { isHeader: true });
                    const slBodyProps = getFrozenCellProps(markEntryFrozenLayout.slNo);
                    const admBodyProps = getFrozenCellProps(markEntryFrozenLayout.admNo);
                    const nameBodyProps = getFrozenCellProps(markEntryFrozenLayout.name);

                    return (
                    <div className="space-y-3">
                        <div className="overflow-auto max-h-[68dvh] md:max-h-[max(320px,calc(100dvh-19rem))] rounded border print:overflow-visible print:max-h-none" ref={printRef}>
                            <table className="w-full text-sm border-separate border-spacing-0 [&_thead>tr:first-child>th:last-child]:border-r-0 [&_tbody>tr>td:last-child]:border-r-0 [&_tbody>tr:last-child>td]:border-b-0 print:border-collapse">
                                <thead className="sticky top-0 z-20 bg-muted print:static">
                                    <tr>
                                        <th
                                            className={`p-2 px-1.5 text-center border-r border-b whitespace-nowrap ${slHeaderProps.className}`}
                                            style={slHeaderProps.style}
                                            rowSpan={hasAnySubCols ? 2 : 1}
                                        >
                                            Sl No
                                        </th>
                                        <th
                                            className={`p-2 text-left border-r border-b whitespace-nowrap ${admHeaderProps.className}`}
                                            style={admHeaderProps.style}
                                            rowSpan={hasAnySubCols ? 2 : 1}
                                        >
                                            Adm. No
                                        </th>
                                        <th
                                            className={`p-2 text-left border-r border-b min-w-[110px] sm:min-w-[150px] ${nameHeaderProps.className}`}
                                            style={nameHeaderProps.style}
                                            rowSpan={hasAnySubCols ? 2 : 1}
                                        >
                                            Name
                                        </th>
                                        {subjects.map((subj, i) => {
                                            if (activeRole === "Teacher" && selectedSubjectIndex !== null && selectedSubjectIndex !== i) return null;
                                            const scs = subj.subColumns || [];
                                            const hasSubCols = scs.length > 0;
                                            return (
                                                <th
                                                    key={i}
                                                    colSpan={hasSubCols ? scs.length + 1 : undefined}
                                                    rowSpan={!hasSubCols && hasAnySubCols ? 2 : undefined}
                                                    className={`p-1 text-center border-r border-b bg-muted ${hasSubCols ? "" : "w-auto"}`}
                                                >
                                                    <div className="flex flex-col items-center gap-1 group">
                                                        <div className="flex items-center justify-center gap-1.5">
                                                            <span
                                                                className={`text-xs font-semibold leading-tight text-center whitespace-normal break-words [overflow-wrap:anywhere] ${
                                                                    hasSubCols ? "max-w-[160px]" : "max-w-[100px]"
                                                                }`}
                                                            >
                                                                {subj.name || `Sub ${i + 1}`}
                                                            </span>
                                                            {activeRole !== "Teacher" && (
                                                                <div className="flex items-center gap-1 shrink-0">
                                                                    <Edit className="w-3 h-3 cursor-pointer text-muted-foreground hover:text-primary transition-colors" onClick={() => openSubjectDialog(i)} />
                                                                    <Trash2 className="w-3 h-3 cursor-pointer text-red-500 hover:text-red-700 transition-colors" onClick={e => { e.stopPropagation(); if (subjects.length <= 1) { toast.error("At least one subject is required."); return; } setSubjectToDeleteIndex(i); }} />
                                                                </div>
                                                            )}
                                                        </div>
                                                        {!hasSubCols && (
                                                            <div className="text-[9px] text-muted-foreground leading-none">({subj.passMark}/{subj.maxMark})</div>
                                                        )}
                                                    </div>
                                                </th>
                                            );
                                        })}
                                        {activeRole !== "Teacher" && (
                                            <th className="p-2 border-r border-b bg-muted w-10" rowSpan={hasAnySubCols ? 2 : 1}>
                                                <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => openSubjectDialog()} title="Add subject column">
                                                    <Plus className="w-4 h-4 text-primary" />
                                                </Button>
                                            </th>
                                        )}
                                        <th className="p-3 text-center border-r border-b bg-blue-50 dark:bg-blue-950 min-w-[60px]" rowSpan={hasAnySubCols ? 2 : 1}>Total</th>
                                        <th className="p-3 text-center border-r border-b bg-green-50 dark:bg-green-950 min-w-[60px]" rowSpan={hasAnySubCols ? 2 : 1}>%</th>
                                        <th className="p-3 text-center border-r border-b bg-yellow-50 dark:bg-yellow-950 min-w-[60px]" rowSpan={hasAnySubCols ? 2 : 1}>Rank</th>
                                        <th
                                            className={`p-3 text-center border-r border-b bg-slate-50 dark:bg-slate-900 min-w-[70px] ${activeRole !== "Teacher" ? "cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors group" : ""}`}
                                            onClick={() => activeRole !== "Teacher" && setIsGradingDialogOpen(true)}
                                            title={activeRole !== "Teacher" ? "Click to change remark settings" : ""}
                                            rowSpan={hasAnySubCols ? 2 : 1}
                                        >
                                            <div className="flex items-center justify-center gap-1">
                                                Remark
                                                {activeRole !== "Teacher" && <Settings className="w-3 h-3 text-muted-foreground group-hover:text-primary" />}
                                            </div>
                                        </th>
                                    </tr>
                                    {hasAnySubCols && (
                                        <tr>
                                            {subjects.map((subj, i) => {
                                                if (activeRole === "Teacher" && selectedSubjectIndex !== null && selectedSubjectIndex !== i) return null;
                                                const scs = subj.subColumns || [];
                                                if (scs.length > 0) {
                                                    return (
                                                        <React.Fragment key={i}>
                                                            {scs.map((sc, j) => (
                                                                <th key={`${i}-${j}`} className="p-1 text-center border-r border-b bg-muted text-xs font-semibold">
                                                                    <div>{sc.name}</div>
                                                                    <div className="text-[9px] text-muted-foreground">({sc.passMark}/{sc.maxMark})</div>
                                                                </th>
                                                            ))}
                                                            <th key={`${i}-sub`} className="p-1 text-center border-r border-b text-xs font-semibold bg-blue-50 dark:bg-blue-950 min-w-[50px]">Total</th>
                                                        </React.Fragment>
                                                    );
                                                }
                                                return null;
                                            })}
                                        </tr>
                                    )}
                                </thead>
                                <tbody>
                                    {activeStudents.map((st, idx) => {
                                        const stat = stats.find(s => s.studentId === st._id);
                                        return (
                                            <tr key={st._id} className="group hover:bg-muted/30">
                                                <td
                                                    className={`p-2 px-1.5 text-center text-muted-foreground border-r border-b ${slBodyProps.className}`}
                                                    style={slBodyProps.style}
                                                >
                                                    {idx + 1}
                                                </td>
                                                <td
                                                    className={`p-2 text-muted-foreground border-r border-b ${admBodyProps.className}`}
                                                    style={admBodyProps.style}
                                                >
                                                    <div
                                                        className="truncate max-w-[68px] print:max-w-none print:whitespace-normal print:overflow-visible"
                                                        title={String(st._id || "")}
                                                    >
                                                        {st._id}
                                                    </div>
                                                </td>
                                                <td
                                                    className={`p-2 font-medium border-r border-b min-w-[110px] sm:min-w-[150px] ${nameBodyProps.className}`}
                                                    style={nameBodyProps.style}
                                                >
                                                    {st.name}
                                                </td>
                                                {subjects.map((subj, i) => {
                                                    if (activeRole === "Teacher" && selectedSubjectIndex !== null && selectedSubjectIndex !== i) return null;
                                                    const scs = subj.subColumns || [];
                                                    if (scs.length > 0) {
                                                        const markObj = marksData[st._id]?.[i];
                                                        const subjTotal = scs.reduce((sum, _, j) => sum + ((markObj && typeof markObj === "object") ? (Number(markObj[j]) || 0) : 0), 0);
                                                        return (
                                                            <React.Fragment key={i}>
                                                                {scs.map((sc, j) => {
                                                                    const val = (markObj && typeof markObj === "object") ? markObj[j] : undefined;
                                                                    const isFailed = hasEnteredMark(val) && Number(val) < (Number(sc.passMark) || 0);
                                                                    return (
                                                                        <td key={`${i}-${j}`} className="p-1 text-center border-r border-b">
                                                                            <Input
                                                                                id={`mark-${idx}-${i}-${j}`}
                                                                                type="number" min={0} max={sc.maxMark || 100}
                                                                                className={`w-14 mx-auto text-center h-7 text-xs scroll-mt-24 scroll-ml-36 sm:scroll-ml-72 ${isFailed ? "text-red-600 font-bold" : ""}`}
                                                                                value={val ?? ""}
                                                                                disabled={activeRole === "Teacher" && selectedExam?.isLocked}
                                                                                onChange={e => handleMarkChange(st._id, i, e.target.value, j)}
                                                                                onKeyDown={e => {
                                                                                    if (e.key === "Enter") {
                                                                                        e.preventDefault();
                                                                                        const nextSub = document.getElementById(`mark-${idx}-${i}-${j + 1}`);
                                                                                        if (nextSub) { nextSub.focus(); return; }
                                                                                        const nextSubj = document.getElementById(`mark-${idx}-${i + 1}-0`);
                                                                                        if (nextSubj) { nextSubj.focus(); return; }
                                                                                        const nextSimple = document.getElementById(`mark-${idx}-${i + 1}`);
                                                                                        if (nextSimple) { nextSimple.focus(); return; }
                                                                                        const nextRow = document.getElementById(`mark-${idx + 1}-${i}-0`);
                                                                                        if (nextRow) nextRow.focus();
                                                                                    }
                                                                                }}
                                                                            />
                                                                        </td>
                                                                    );
                                                                })}
                                                                <td className="p-2 text-center font-semibold text-blue-700 dark:text-blue-300 border-r border-b bg-blue-50/30 dark:bg-blue-950/30">
                                                                    {subjTotal || "-"}
                                                                </td>
                                                            </React.Fragment>
                                                        );
                                                    }
                                                    return (() => {
                                                        const val = marksData[st._id]?.[i];
                                                        const isFailed = hasEnteredMark(val) && Number(val) < (Number(subj.passMark) || 0);
                                                        return (
                                                            <td key={i} className="p-1 text-center border-r border-b">
                                                                <Input
                                                                    id={`mark-${idx}-${i}`}
                                                                    type="number" min={0} max={subj.maxMark || 100}
                                                                    className={`w-14 mx-auto text-center h-7 text-xs scroll-mt-24 scroll-ml-36 sm:scroll-ml-72 ${isFailed ? "text-red-600 font-bold" : ""}`}
                                                                    value={val ?? ""}
                                                                    disabled={activeRole === "Teacher" && selectedExam?.isLocked}
                                                                    onChange={e => handleMarkChange(st._id, i, e.target.value)}
                                                                    onKeyDown={e => {
                                                                        if (e.key === "Enter") {
                                                                            e.preventDefault();
                                                                            if (activeRole === "Teacher" && selectedSubjectIndex !== null) {
                                                                                const nextRow = document.getElementById(`mark-${idx + 1}-${i}`);
                                                                                if (nextRow) nextRow.focus();
                                                                                return;
                                                                            }
                                                                            const nextCol = document.getElementById(`mark-${idx}-${i + 1}`);
                                                                            if (nextCol) { nextCol.focus(); }
                                                                            else { const nextRow = document.getElementById(`mark-${idx + 1}-0`); if (nextRow) nextRow.focus(); }
                                                                        }
                                                                    }}
                                                                />
                                                            </td>
                                                        );
                                                    })();
                                                })}
                                                {activeRole !== "Teacher" && <td className="border-r border-b" />}
                                                <td className="p-2 text-center font-semibold text-blue-700 dark:text-blue-300 border-r border-b">{stat?.total ?? 0}</td>
                                                <td className="p-2 text-center font-semibold text-green-700 dark:text-green-300 border-r border-b">{stat?.percentage ?? 0}%</td>
                                                <td className="p-2 text-center font-semibold text-yellow-700 dark:text-yellow-300 border-r border-b">{stat?.rank ?? "-"}</td>
                                                <td className={`p-2 text-center font-bold border-r border-b ${stat?.remark === "Passed" || stat?.remark === "Pass" ? "text-green-600" : stat?.remark === "Failed" || stat?.remark === "Fail" ? "text-red-600" : stat?.remark === "-" || !stat?.remark ? "text-muted-foreground" : "text-blue-600"}`}>
                                                    {stat?.remark === "Pass" ? "Passed" : stat?.remark === "Fail" ? "Failed" : (stat?.remark ?? "-")}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        <div className="flex justify-end items-center gap-3">
                            {activeRole === "Teacher" && selectedExam?.isLocked && (
                                <span className="text-sm font-medium text-destructive">Marks entry is locked by Admin</span>
                            )}
                            <Button onClick={saveMarks} disabled={savingMarks || (activeRole === "Teacher" && selectedExam?.isLocked)}>
                                <Save className="w-4 h-4 mr-2" />
                                {savingMarks ? "Saving..." : "Save Marks"}
                            </Button>
                        </div>
                    </div>
                    );
                })() : (
                    activeRole === "Teacher" && !showResult && examReady && (
                        <div className="p-10 text-center border rounded border-dashed bg-muted/20 text-muted-foreground mt-4">
                            <p className="font-medium">Please select a subject to start entering marks.</p>
                            <p className="text-xs">Subject dropdown is available at the top.</p>
                        </div>
                    )
                )
            )}

            {/* ── Subject Dialog ───────────────────────────────────────────── */}
            <Dialog open={isSubjectDialogOpen} onOpenChange={setIsSubjectDialogOpen}>
                <DialogContent className="w-[95vw] sm:max-w-[500px] p-0 gap-0 overflow-hidden rounded-2xl max-h-[90dvh] flex flex-col [&>button.absolute]:hidden border shadow-2xl">
                    <DialogHeader className="flex flex-row items-center gap-3 mx-0 px-5 py-4 border-b space-y-0 bg-blue-500/10 dark:bg-blue-500/20 backdrop-blur-md sticky top-0 z-20 shrink-0">
                        <div className="p-2 rounded-lg bg-blue-500/20 dark:bg-blue-500/30 shrink-0 text-blue-600 dark:text-blue-400">
                            {editingSubjectIndex !== null ? <Edit className="h-5 w-5" /> : <Plus className="h-5 w-5" />}
                        </div>
                        <div className="flex-1 text-left space-y-0.5 min-w-0">
                            <DialogTitle className="text-lg sm:text-xl font-bold m-0 text-foreground">
                                {editingSubjectIndex !== null ? "Edit Subject" : "Add New Subject"}
                            </DialogTitle>
                            <DialogDescription className="text-xs text-muted-foreground m-0">
                                {editingSubjectIndex !== null
                                    ? "Update subject name, sub-columns, and mark limits"
                                    : "Configure subject name, sub-columns, and mark limits"}
                            </DialogDescription>
                        </div>
                        <DialogClose asChild>
                            <button
                                type="button"
                                onClick={() => setIsSubjectDialogOpen(false)}
                                className="p-1.5 -mr-1.5 ml-1 rounded-lg border hover:bg-muted transition-colors text-muted-foreground hover:text-foreground focus:outline-none cursor-pointer shrink-0"
                                aria-label="Close"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </DialogClose>
                    </DialogHeader>

                    <div className="p-5 space-y-4 overflow-y-auto flex-1 min-h-0">
                        <div className="space-y-1.5">
                            <Label htmlFor="subjectNameInput" className="text-xs font-semibold">
                                Subject Name <span className="text-destructive">*</span>
                            </Label>
                            <Input
                                id="subjectNameInput"
                                placeholder="e.g. Mathematics"
                                value={subjectForm.name}
                                onChange={e => setSubjectForm({ ...subjectForm, name: e.target.value.toUpperCase() })}
                                onKeyDown={e => {
                                    if (e.key === "Enter") {
                                        e.preventDefault();
                                        saveSubject();
                                    }
                                }}
                                className="h-10 text-sm"
                                autoFocus
                            />
                        </div>

                        <div className="space-y-2.5 rounded-xl border bg-muted/20 p-3.5">
                            <div className="flex items-center justify-between gap-2">
                                <Label className="text-xs font-semibold">
                                    Sub Columns{" "}
                                    <span className="text-[11px] text-muted-foreground font-normal">(e.g. CE, TE)</span>
                                </Label>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-7 text-xs px-2.5 bg-background"
                                    onClick={() => setSubjectForm(prev => ({ ...prev, subColumns: [...(prev.subColumns || []), { name: "", maxMark: 50, passMark: 20 }] }))}
                                >
                                    <Plus className="w-3.5 h-3.5 mr-1" /> Add
                                </Button>
                            </div>
                            {(subjectForm.subColumns || []).length === 0 ? (
                                <p className="text-xs text-muted-foreground">No sub-columns — single mark input per subject.</p>
                            ) : (
                                <div className="space-y-2 pt-0.5">
                                    <div className="grid grid-cols-[1fr_64px_64px_32px] gap-1.5 text-[11px] text-muted-foreground font-medium px-1">
                                        <span>Name</span><span className="text-center">Max</span><span className="text-center">Pass</span><span />
                                    </div>
                                    <div className="space-y-1.5 max-h-[180px] overflow-y-auto pr-0.5">
                                        {(subjectForm.subColumns || []).map((sc, j) => (
                                            <div key={j} className="grid grid-cols-[1fr_64px_64px_32px] gap-1.5 items-center">
                                                <Input
                                                    placeholder="CE"
                                                    className="h-8 text-xs bg-background"
                                                    value={sc.name}
                                                    onChange={e => { const u = [...(subjectForm.subColumns || [])]; u[j] = { ...u[j], name: e.target.value.toUpperCase() }; setSubjectForm(p => ({ ...p, subColumns: u })); }}
                                                />
                                                <Input
                                                    type="number"
                                                    min={0}
                                                    placeholder="Max"
                                                    className="h-8 text-xs text-center bg-background"
                                                    value={sc.maxMark ?? ""}
                                                    onChange={e => { const u = [...(subjectForm.subColumns || [])]; u[j] = { ...u[j], maxMark: parseNumericInput(e.target.value) }; setSubjectForm(p => ({ ...p, subColumns: u })); }}
                                                />
                                                <Input
                                                    type="number"
                                                    min={0}
                                                    placeholder="Pass"
                                                    className="h-8 text-xs text-center bg-background"
                                                    value={sc.passMark ?? ""}
                                                    onChange={e => { const u = [...(subjectForm.subColumns || [])]; u[j] = { ...u[j], passMark: parseNumericInput(e.target.value) }; setSubjectForm(p => ({ ...p, subColumns: u })); }}
                                                />
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    className="h-8 w-8 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                                                    onClick={() => { const u = (subjectForm.subColumns || []).filter((_, k) => k !== j); setSubjectForm(p => ({ ...p, subColumns: u })); }}
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </Button>
                                            </div>
                                        ))}
                                    </div>
                                    <div className="text-xs text-muted-foreground border-t pt-2 flex items-center gap-4">
                                        <span>Auto Max: <strong className="text-foreground">{(subjectForm.subColumns || []).reduce((s, sc) => s + (Number(sc.maxMark) || 0), 0)}</strong></span>
                                        <span>Auto Pass: <strong className="text-foreground">{(subjectForm.subColumns || []).reduce((s, sc) => s + (Number(sc.passMark) || 0), 0)}</strong></span>
                                    </div>
                                </div>
                            )}
                        </div>

                        {(subjectForm.subColumns || []).length === 0 && (
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <Label htmlFor="subjectMaxMarkInput" className="text-xs font-semibold">Maximum Mark</Label>
                                    <Input
                                        id="subjectMaxMarkInput"
                                        type="number"
                                        min={0}
                                        placeholder="100"
                                        className="h-10 text-sm"
                                        value={subjectForm.maxMark ?? ""}
                                        onChange={e => setSubjectForm({ ...subjectForm, maxMark: parseNumericInput(e.target.value) })}
                                        onKeyDown={e => {
                                            if (e.key === "Enter") {
                                                e.preventDefault();
                                                saveSubject();
                                            }
                                        }}
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="subjectPassMarkInput" className="text-xs font-semibold">Pass Mark</Label>
                                    <Input
                                        id="subjectPassMarkInput"
                                        type="number"
                                        min={0}
                                        placeholder="40"
                                        className="h-10 text-sm"
                                        value={subjectForm.passMark ?? ""}
                                        onChange={e => setSubjectForm({ ...subjectForm, passMark: parseNumericInput(e.target.value) })}
                                        onKeyDown={e => {
                                            if (e.key === "Enter") {
                                                e.preventDefault();
                                                saveSubject();
                                            }
                                        }}
                                    />
                                </div>
                            </div>
                        )}
                    </div>

                    <DialogFooter className="px-5 py-3.5 border-t bg-muted/30 dark:bg-muted/10 flex flex-row justify-between items-center sm:justify-between gap-2 sm:space-x-0 shrink-0">
                        {editingSubjectIndex !== null && subjects.length > 1 ? (
                            <AlertDialog>
                                <AlertDialogTrigger asChild>
                                    <Button type="button" variant="ghost" className="h-9 px-3 text-xs text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30">
                                        <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                                        Delete
                                    </Button>
                                </AlertDialogTrigger>
                                <SubjectDeleteAlertContent
                                    subjectName={subjectForm.name}
                                    description="All marks for this subject will be permanently removed."
                                    confirmLabel="Confirm Delete"
                                    onConfirm={() => {
                                        const idxToRemove = editingSubjectIndex;
                                        setIsSubjectDialogOpen(false);
                                        confirmRemoveSubject(idxToRemove);
                                    }}
                                />
                            </AlertDialog>
                        ) : <div />}
                        <div className="flex items-center gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setIsSubjectDialogOpen(false)}
                                className="h-9 px-4 text-xs"
                            >
                                Cancel
                            </Button>
                            <Button
                                type="button"
                                onClick={saveSubject}
                                className="h-9 px-4 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white"
                            >
                                <Check className="w-3.5 h-3.5 mr-1.5" />
                                Save Subject
                            </Button>
                        </div>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* ── Grading Scale Dialog ─────────────────────────────────────── */}
            <Dialog open={isGradingDialogOpen} onOpenChange={setIsGradingDialogOpen}>
                <DialogContent className="w-[95vw] sm:max-w-[500px] p-0 gap-0 overflow-hidden rounded-2xl max-h-[90dvh] flex flex-col [&>button.absolute]:hidden border shadow-2xl">
                    <DialogHeader className="flex flex-row items-center gap-3 mx-0 px-5 py-4 border-b space-y-0 bg-muted/50 dark:bg-muted/20 sticky top-0 z-20 backdrop-blur-md shrink-0">
                        <div className="p-2 rounded-lg bg-primary/10 text-primary shrink-0">
                            <Settings className="h-5 w-5" />
                        </div>
                        <div className="flex-1 text-left space-y-0.5 min-w-0">
                            <DialogTitle className="text-lg sm:text-xl font-bold m-0 text-foreground">
                                Remarks Settings
                            </DialogTitle>
                            <DialogDescription className="text-xs text-muted-foreground m-0">
                                Define percentage ranges and custom remarks for results
                            </DialogDescription>
                        </div>
                        <DialogClose asChild>
                            <button
                                type="button"
                                onClick={() => setIsGradingDialogOpen(false)}
                                className="p-1.5 -mr-1.5 ml-1 rounded-lg border hover:bg-muted transition-colors text-muted-foreground hover:text-foreground focus:outline-none cursor-pointer shrink-0"
                                aria-label="Close"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </DialogClose>
                    </DialogHeader>

                    <div className="p-5 space-y-4 overflow-y-auto flex-1 min-h-0">
                        {gradingScale.length === 0 ? (
                            <div className="rounded-xl border border-dashed bg-muted/20 p-5 text-center text-xs text-muted-foreground">
                                No remark ranges configured yet. Click &ldquo;Add Range&rdquo; below to add one.
                            </div>
                        ) : (
                            <div className="space-y-2">
                                <div className="grid grid-cols-[68px_12px_68px_1fr_32px] gap-1.5 text-[11px] font-medium text-muted-foreground px-1">
                                    <span className="text-center">Min %</span>
                                    <span />
                                    <span className="text-center">Max %</span>
                                    <span>Remark</span>
                                    <span />
                                </div>
                                <div className="space-y-2 max-h-[280px] overflow-y-auto pr-0.5">
                                    {gradingScale.map((item, idx) => (
                                        <div key={idx} className="grid grid-cols-[68px_12px_68px_1fr_32px] gap-1.5 items-center">
                                            <Input
                                                type="number"
                                                min={0}
                                                max={100}
                                                className="h-9 text-xs text-center"
                                                placeholder="Min"
                                                value={item.min ?? ""}
                                                onChange={e => {
                                                    const updated = [...gradingScale];
                                                    updated[idx] = { ...updated[idx], min: parseNumericInput(e.target.value) };
                                                    setGradingScale(updated);
                                                }}
                                            />
                                            <span className="text-muted-foreground text-center text-xs">-</span>
                                            <Input
                                                type="number"
                                                min={0}
                                                max={100}
                                                className="h-9 text-xs text-center"
                                                placeholder="Max"
                                                value={item.max ?? ""}
                                                onChange={e => {
                                                    const updated = [...gradingScale];
                                                    updated[idx] = { ...updated[idx], max: parseNumericInput(e.target.value) };
                                                    setGradingScale(updated);
                                                }}
                                            />
                                            <Input
                                                className="h-9 text-xs"
                                                placeholder="Remark (e.g. Good)"
                                                value={item.remark}
                                                onChange={e => {
                                                    const updated = [...gradingScale];
                                                    updated[idx] = { ...updated[idx], remark: e.target.value };
                                                    setGradingScale(updated);
                                                }}
                                            />
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                className="h-9 w-9 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                                                onClick={() => setGradingScale(prev => prev.filter((_, i) => i !== idx))}
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </Button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="w-full h-9 text-xs border-dashed"
                            onClick={() => setGradingScale(prev => [...prev, { min: 0, max: 100, remark: "" }])}
                        >
                            <Plus className="w-3.5 h-3.5 mr-1.5" />
                            Add Range
                        </Button>
                    </div>

                    <DialogFooter className="px-5 py-3.5 border-t bg-muted/30 dark:bg-muted/10 flex flex-row items-center justify-end gap-2 sm:space-x-0 shrink-0">
                        {activeRole !== "Teacher" && (selectedExam || resultExam) ? (
                            <>
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => setIsGradingDialogOpen(false)}
                                    disabled={savingMarks}
                                    className="h-9 px-4 text-xs"
                                >
                                    Cancel
                                </Button>
                                <Button
                                    type="button"
                                    onClick={saveSettings}
                                    disabled={savingMarks}
                                    className="h-9 px-4 text-xs font-medium"
                                >
                                    {savingMarks ? (
                                        <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                                    ) : (
                                        <Save className="w-3.5 h-3.5 mr-1.5" />
                                    )}
                                    {savingMarks ? "Saving..." : "Save Settings"}
                                </Button>
                            </>
                        ) : (
                            <Button
                                type="button"
                                onClick={() => setIsGradingDialogOpen(false)}
                                className="h-9 px-4 text-xs font-medium"
                            >
                                Done
                            </Button>
                        )}
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* ── Global Subject Delete Confirmation ──────────────────────── */}
            <AlertDialog
                open={subjectToDeleteIndex !== null}
                onOpenChange={open => !open && setSubjectToDeleteIndex(null)}
            >
                <SubjectDeleteAlertContent
                    subjectName={subjects[subjectToDeleteIndex]?.name}
                    description="This will clear all marks entered for this subject."
                    confirmLabel="Delete Column"
                    onCancel={() => setSubjectToDeleteIndex(null)}
                    onConfirm={() => confirmRemoveSubject()}
                />
            </AlertDialog>
        </div>
    );
}
