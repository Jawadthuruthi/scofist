import { NextResponse } from "next/server";
import connectToDB from "@/lib/db";
import { markAbsentTeachers } from "@/lib/teacherAttendanceService";
import Settings from "@/models/Settings";

export const dynamic = "force-dynamic";

export async function GET(req) {
  try {
    const authHeader = req.headers.get("authorization");
    const { searchParams } = new URL(req.url);
    const cronSecretParam = searchParams.get("cronSecret");
    const expectedCronSecret = process.env.CRON_SECRET?.trim();

    if (
      !expectedCronSecret ||
      (authHeader !== `Bearer ${expectedCronSecret}` &&
        cronSecretParam !== expectedCronSecret)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDB();

    const today = new Date();
    const istTime = new Date(today.getTime() + 5.5 * 60 * 60 * 1000);
    const dateString = istTime.toISOString().split("T")[0];

    const settings = await Settings.findOne({}).select("general.isWorkingDay").lean();

    if (!settings?.general?.isWorkingDay) {
      return NextResponse.json(
        { message: "college is closed today" },
        { status: 400 }
      );
    }

    const result = await markAbsentTeachers(dateString);

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("Failed to mark absent teachers:", error);
    return NextResponse.json(
      {
        error: error.message,
        stack: process.env.NODE_ENV === "development" ? error.stack : undefined,
      },
      { status: 500 }
    );
  }
}
