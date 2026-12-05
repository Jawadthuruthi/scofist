"use client";

import { useMemo } from "react";
import DataTableComponent from "@/components/DataTableComponent";
import Header from "@/components/Header";
import { formatOptions, sortClasses } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

export default function LeaveHistory({ classes, students, apiKey, role, teacherClassIds }) {
    const sortedClasses = useMemo(() => {
        return [...classes].sort((a, b) => sortClasses(a, b));
    }, [classes]);

    const formattedStudents = useMemo(() => {
        return students.map(student => ({
            ...student,
            classId: student.studentSpecificField?.classId
        }));
    }, [students]);

    // Lock (disable) the class dropdown only if the teacher is assigned to exactly one class.
    // If they have multiple classes, show all of them in the dropdown but keep it enabled.
    const isTeacherLocked = Array.isArray(teacherClassIds) && teacherClassIds.length === 1;
    const singleTeacherClassId = isTeacherLocked ? teacherClassIds[0] : null;
    const lockedClass = isTeacherLocked ? classes.find(c => c._id === singleTeacherClassId) : null;
    const isTeacher = Array.isArray(teacherClassIds); // true for any teacher (single or multi-class)

    // apiFilters: for teachers, always scope records to only their assigned classes
    const apiFilters = useMemo(() => {
        if (isTeacherLocked && singleTeacherClassId) {
            // Single class teacher — scope to that one class
            return { classId: singleTeacherClassId };
        }
        if (isTeacher && Array.isArray(teacherClassIds) && teacherClassIds.length > 1) {
            // Multi-class teacher — let the dropdown drive the classId filter;
            // pass the allowed class IDs so the API won't return other classes
            return { classIds: teacherClassIds.join(",") };
        }
        return {};
    }, [isTeacherLocked, singleTeacherClassId, isTeacher, teacherClassIds]);

    const columnsConfig = [
        {
            id: "select",
            header: "Select",
            type: ["checkbox"],
            width: 50,
            maxWidth: 50,
            minWidth: 50,
        },
        {
            accessorKey: "serialNo",
            header: "Sl.No",
            type: ["serialNo"],
            meta: { className: "tight-column !pr-1" },
        },
        {
            accessorKey: "studentId",
            header: "ID",
            meta: { className: "tight-column !px-1" },
        },
        {
            accessorKey: "studentName",
            header: "Student Name",
            meta: { className: "pl-1" },
        },
        { accessorKey: "className", header: "Class" },
        { accessorKey: "dateOfLeave", header: "Date of Leave", type: ["date", "withDay"], minWidth: 115 },
        { accessorKey: "leaveReason", header: "Leave Reason" },
        { accessorKey: "dateOfArrival", header: "Exp. Arrival", type: ["date", "withDay"], minWidth: 115 },
        { accessorKey: "arrivedDate", header: "Actual Arrival", type: ["date", "withDay"], minWidth: 115 },
        { accessorKey: "lateReason", header: "Late Reason" },
        {
            accessorKey: "remark",
            header: "Remark",
            cell: ({ row }) => {
                const remark = row.original.remark;
                if (!remark) return <span className="text-muted-foreground">-</span>;

                const variants = {
                    "Very Good": "default",
                    Good: "default",
                    Acceptable: "secondary",
                    Bad: "destructive",
                    "Very Bad": "destructive",
                };

                return <Badge variant={variants[remark] || "outline"}>{remark}</Badge>;
            }
        },
    ];

    const filterConfig = [
        {
            id: "classId",
            label: "Class",
            inputType: "select",
            options: formatOptions(sortedClasses),
            // Lock the dropdown only when teacher has exactly one class
            ...(isTeacherLocked ? { disabled: true } : {}),
        },
        {
            id: "studentId",
            label: "Student Name",
            inputType: "select",
            options: formatOptions(formattedStudents),
            filters: [
                {
                    dependentField: "classId",
                }
            ]
        },
        {
            id: "isArrived",
            label: "Status",
            inputType: "select",
            options: [
                { label: "Pending", value: "false" },
                { label: "Returned", value: "true" },
            ],
        },
    ];

    const formFields = [
        {
            name: "classId",
            label: "Class",
            type: "text",
            inputType: "select",
            options: formatOptions(sortedClasses),
            required: true,
            placeholder: "Select Class",
            // Lock to their single class only if teacher has exactly one class
            ...(isTeacherLocked ? { defaultValue: singleTeacherClassId, disabled: true } : {}),
        },
        {
            name: "studentId",
            label: "Student",
            type: "text",
            inputType: "select",
            options: formatOptions(formattedStudents),
            required: true,
            placeholder: "Select Student",
            filters: [
                {
                    dependentField: "classId",
                }
            ]
        },
        {
            name: "dateOfLeave",
            label: "Date of Leave",
            type: "date",
            required: true,
            validators: {
                maxDate: new Date().toISOString().split("T")[0],
                maxDateMessage: "Date cannot be in the future",
            },
        },
        {
            name: "leaveReason",
            label: "Leave Reason",
            type: "text",
            required: true,
            placeholder: "Reason for Leave",
        },
        {
            name: "dateOfArrival",
            label: "Date of Arrival",
            type: "date",
            required: true,
            validators: {
                compareWith: [
                    {
                        field: "dateOfLeave",
                        operator: ">=",
                        message: "Arrival date must be on or after the leave date",
                        errorPath: "dateOfArrival",
                    },
                ],
            },
        },
        {
            name: "arrivedDate",
            label: "Arrived Date",
            type: "date",
            placeholder: "Actual Arrival Date",
        },
        {
            name: "lateReason",
            label: "Late Reason",
            type: "text",
            placeholder: "Reason for being late (optional)",
        },
        {
            name: "remark",
            label: "Remark",
            type: "text",
            inputType: "select",
            options: [
                { value: "Very Good", label: "Very Good" },
                { value: "Good", label: "Good" },
                { value: "Acceptable", label: "Acceptable" },
                { value: "Bad", label: "Bad" },
                { value: "Very Bad", label: "Very Bad" },
            ],
            placeholder: "Select Remark",
            conditionalRender: {
                dependentField: "arrivedDate",
            },
        }
    ];

    return (
        <div
            data-fixed-viewport="true"
            className="flex-1 min-h-0 flex flex-col print:block print:h-auto"
        >
            <Header
                title="LEAVE HISTORY"
                subTitle={isTeacherLocked && lockedClass ? `Leave Records — ${lockedClass.name}` : "View and Manage All Leave Records"}
                className="shrink-0"
            />
            <DataTableComponent
                resource="leave-records"
                columnsConfig={columnsConfig}
                formFields={formFields}
                apiKey={apiKey}
                createFormTitle="Add Leave Record"
                editFormTitle="Edit Leave Record"
                deleteFormTitle="Delete Leave Record"
                filterConfig={filterConfig}
                filterTitle="Leave Records"
                printTitle="Leave Records"
                limit={2000}
                enableDefaultSort={false}
                fillHeight={true}
                createButtonClass="bg-blue-600 text-white hover:bg-blue-700 border-none"
                createButtonText="Add Record"
                enableSearch={true}
                mobileSearchPlaceholder="Search student..."
                desktopSearchPlaceholder="Search student by name or ID..."
                apiFilters={apiFilters}
            />
        </div>
    );
}
