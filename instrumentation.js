export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.NODE_ENV === "production"
  ) {
    const { startMissingAttendanceScheduler } = await import(
      "@/lib/missingAttendanceScheduler"
    );
    startMissingAttendanceScheduler();
  }
}
