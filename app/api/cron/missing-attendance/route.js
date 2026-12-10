import { NextResponse } from "next/server";
import { runMissingAttendanceAlert } from "@/lib/missingAttendanceService";

export const dynamic = "force-dynamic";

export async function GET(req) {
  try {
    // 1. Verify cron secret from Authorization header or query param (matches middleware.js)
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

    const force = searchParams.get("force") === "true";
    const dryRun = searchParams.get("dryRun") === "true";

    const result = await runMissingAttendanceAlert({
      source: "http",
      force,
      dryRun,
    });

    return NextResponse.json(result.body, { status: result.status });
  } catch (error) {
    console.error("Error in missing-attendance cron:", error);
    return NextResponse.json(
      {
        error: "Internal server error",
        details: error.message,
        stack: process.env.NODE_ENV === "development" ? error.stack : undefined,
      },
      { status: 500 }
    );
  }
}
