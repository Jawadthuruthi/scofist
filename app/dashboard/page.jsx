import ErrorPage from "@/components/ErrorPage";
import Dashboard from "@/components/Dashboard";
import StudentDashboard from "@/components/StudentDashboard";
import { getISTDateString } from "@/lib/utils";
import { cookies, headers } from "next/headers";
import FestDashboard from "@/components/FestDashboard";
import SparkDashboardClient from "./spark/SparkDashboardClient";
import { getSparkStats } from "@/libservices/spark-services";
import { resolveLayoutUserAndRole } from "@/lib/userProfile";
import { loadDashboardData, loadStudentDashboardData } from "@/lib/dashboardData";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function DashboardPage({ searchParams }) {
  try {
    const query = await searchParams;
    const rawDateParam = typeof query?.date === "string" ? query.date : "";
    const todayIST = getISTDateString();
    const validDateParam =
      /^\d{4}-\d{2}-\d{2}$/.test(rawDateParam) && rawDateParam <= todayIST
        ? rawDateParam
        : null;
    const dateStr = validDateParam || todayIST;

    const [cookieStore, headersList] = await Promise.all([cookies(), headers()]);
    const { user, activeRole } = await resolveLayoutUserAndRole(headersList, cookieStore);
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
      const { classes, batches, updates, debtBalances, fullStudent } =
        await loadStudentDashboardData(userId);

      const hydratedStudent = fullStudent
        ? { ...user, ...fullStudent, _id: fullStudent._id?.toString() }
        : user;

      return (
        <StudentDashboard
          user={hydratedStudent}
          apiKey={apiKey}
          classes={classes}
          batches={batches}
          updates={updates}
          debtBalances={debtBalances}
          showKinship={true}
        />
      );
    }

    const {
      settings,
      classes,
      batches,
      teachers,
      periods,
      attendances,
      leaveRecords,
      teachersLeaveRecord,
      timeTables,
      dayName,
    } = await loadDashboardData({ dateStr, activeRole });

    return (
      <Dashboard
        apiKey={apiKey}
        classes={classes}
        batches={batches}
        teachers={teachers}
        timeTable={timeTables}
        timeTableDay={dayName}
        initialDateStr={dateStr}
        todayIST={todayIST}
        periods={periods}
        attendances={attendances}
        settings={settings}
        activeRole={activeRole}
        leaveRecords={leaveRecords}
        teachersLeaveRecord={teachersLeaveRecord}
      />
    );
  } catch (error) {
    console.error("Error loading dashboard:", error?.message || error);
    return (
      <ErrorPage
        statusCode={500}
        title="Internal Server Error"
        description="An unexpected error occurred while processing your request."
      />
    );
  }
}
