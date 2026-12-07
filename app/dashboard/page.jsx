import ErrorPage from "@/components/ErrorPage";
import Dashboard from "@/components/Dashboard";
import StudentDashboard from "@/components/StudentDashboard";
import { WEEKDAYS, getISTDateString } from "@/lib/utils";
import { cookies, headers } from "next/headers";
import FestDashboard from "@/components/FestDashboard";
import SparkDashboardClient from "./spark/SparkDashboardClient";
import { getSparkStats } from "@/libservices/spark-services";
import connectToDB from "@/lib/db";
import User from "@/models/User";
import { resolveLayoutUserAndRole } from "@/lib/userProfile";
import { getCachedSettings } from "@/lib/settings";
import { GET as getClasses } from "@/app/api/classes/route";
import { GET as getBatches } from "@/app/api/batches/route";
import { GET as getUsers } from "@/app/api/users/route";
import { GET as getPeriods } from "@/app/api/periods/route";
import { GET as getAttendances } from "@/app/api/attendances/route";
import { GET as getLeaveRecords } from "@/app/api/leave-records/route";
import { GET as getTeachersLeaveRecords } from "@/app/api/teachers-leave-record/route";
import { GET as getUpdates } from "@/app/api/updates/route";
import { GET as getTimeTables } from "@/app/api/timeTables/route";
import { GET as getDebtors } from "@/app/api/debtors/route";

async function callRouteGet(handler, pathname, searchParams = "", key = pathname) {
  const qs = searchParams ? `?${searchParams}` : "";
  const url = `http://localhost/api/${pathname}${qs}`;
  try {
    const req = new Request(url, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        "api-key": process.env.API_KEY || "",
      },
    });
    const res = await handler(req);
    if (!res?.ok) {
      console.error(`In-process GET failed for ${pathname}${qs}: ${res?.status}`);
      return [];
    }
    const data = await res.json();
    return data[key] || [];
  } catch (error) {
    console.error(`Error loading ${pathname}${qs}:`, error?.message || error);
    return [];
  }
}

const getApiEndpoints = (dateStr) => [
  {
    handler: getClasses,
    pathname: "classes",
    searchParams: "status=Active&projection=_id,name,shortname,batchId,teacherId,section,status,coreSubjects,majorSubjects",
  },
  {
    handler: getBatches,
    pathname: "batches",
  },
  {
    handler: getUsers,
    pathname: "users",
    searchParams:
      "projection=_id,name,email,profilePic,contactNumber,dateOfBirth,address,place,district,teacherSpecificField.status&roles=Teacher&status=Active,Principal,Guest",
  },
  {
    handler: getPeriods,
    pathname: "periods",
    searchParams: `date=${dateStr}`,
  },
  {
    handler: getAttendances,
    pathname: "attendances",
    searchParams: `date=${dateStr}`,
  },
  {
    handler: getLeaveRecords,
    pathname: "leave-records",
    searchParams: "isArrived=false",
    key: "leave-records",
  },
  {
    handler: getTeachersLeaveRecords,
    pathname: "teachers-leave-record",
    searchParams: `date=${dateStr}`,
    key: "teachersLeaveRecord",
  },
  {
    handler: getUpdates,
    pathname: "updates",
    searchParams: "limit=10",
    key: "updates",
  },
];

export default async function DashboardPage({ searchParams }) {
  try {
    const query = await searchParams;
    const dateParam = query?.date;
    const todayIST = getISTDateString();
    const dateStr = dateParam || todayIST;

    const cookieStore = await cookies();
    const headersList = await headers();
    const { user, activeRole: resolvedActiveRole } =
      await resolveLayoutUserAndRole(headersList, cookieStore);
    const activeRole =
      resolvedActiveRole ||
      cookieStore.get("active-role")?.value ||
      headersList.get("active-role") ||
      user?.roles?.[0];
    const apiKey = process.env.API_KEY;

    if (["Program Committee", "Program Leader"].includes(activeRole)) {
      return <FestDashboard activeRole={activeRole} apiKey={apiKey} user={user} />;
    }

    if (activeRole === "Spark Admin") {
      try {
        const stats = await getSparkStats();
        return <SparkDashboardClient {...stats} />;
      } catch (error) {
        console.error("Error loading spark stats:", error);
      }
    }

    if (activeRole === "Student") {
      const userId = user?._id || user?.id;

      await connectToDB();
      const [classes, batches, updatesData, debtsList, fullStudent] = await Promise.all([
        callRouteGet(getClasses, "classes", "status=Active&projection=_id,name,shortname,batchId,status"),
        callRouteGet(getBatches, "batches"),
        callRouteGet(getUpdates, "updates", "limit=10", "updates"),
        userId
          ? callRouteGet(getDebtors, "debtors", `studentId=${encodeURIComponent(userId)}`, "debts")
          : Promise.resolve([]),
        userId ? User.findById(userId).lean() : null,
      ]);

      const debtBalances = (debtsList || [])
        .filter((d) => d.totalAmount - (d.payments || []).reduce((s, p) => s + p.amount, 0) > 0)
        .map((d) => ({
          category: d.category,
          year: d.year,
          balance: d.totalAmount - (d.payments || []).reduce((s, p) => s + p.amount, 0),
        }));

      const updates = Array.isArray(updatesData) ? updatesData : updatesData?.updates || [];
      const hydratedStudent = fullStudent
        ? JSON.parse(JSON.stringify({ ...user, ...fullStudent, _id: fullStudent._id?.toString() }))
        : user;
      return <StudentDashboard user={hydratedStudent} apiKey={apiKey} classes={classes} batches={batches} updates={updates} debtBalances={debtBalances} showKinship={true} />;
    }

    const [yNum, mNum, dNum] = dateStr.split("-").map(Number);
    const dayName = WEEKDAYS[new Date(Date.UTC(yNum, mNum - 1, dNum)).getUTCDay()];
    const shouldPreloadTimeTable =
      dayName &&
      dayName !== "Friday" &&
      ["Teacher", "College Admin"].includes(activeRole);

    const [
      settings,
      [
        classes,
        batches,
        teachers,
        periods,
        attendances,
        leaveRecords,
        teachersLeaveRecord,
        updatesData,
      ],
      timeTables,
    ] = await Promise.all([
      getCachedSettings(),
      Promise.all(
        getApiEndpoints(dateStr).map((endpoint) =>
          callRouteGet(
            endpoint.handler,
            endpoint.pathname,
            endpoint.searchParams,
            endpoint.key
          )
        )
      ),
      shouldPreloadTimeTable
        ? callRouteGet(
            getTimeTables,
            "timeTables",
            `page=0&limit=0&day=${encodeURIComponent(dayName)}`,
            "timeTables"
          )
        : Promise.resolve([]),
    ]);

    const filteredLeaveRecords = leaveRecords.filter(
      (record) => record.studentStatus === "Active"
    );

    return (
      <Dashboard
        apiKey={apiKey}
        classes={classes}
        batches={batches}
        teachers={teachers}
        timeTable={timeTables}
        periods={periods}
        attendances={attendances}
        settings={settings}
        activeRole={activeRole}
        leaveRecords={filteredLeaveRecords}
        teachersLeaveRecord={teachersLeaveRecord}
      />
    );
  } catch (error) {
    console.error("Error loading batches:", error.message);
    return (
      <ErrorPage
        statusCode={500}
        title="Internal Server Error"
        description="An unexpected error occurred while processing your request."
      />
    );
  }
}

export const revalidate = 0;
