import { apiResponse } from "@/lib/apiResponse";
import connectToDB from "@/lib/db";
import sendOtpEmail from "@/lib/sendOtpEmail";
import { generateSecureOTP } from "@/lib/utils";
import OTP from "@/models/OTP";
import User from "@/models/User";
import CustomRole from "@/models/CustomRole";
import { NextResponse } from "next/server";

export async function POST(req) {
  const { email: rawEmail } = await req.json();
  const email = typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : "";
  if (!email) {
    return NextResponse.json({ message: "Email is required" }, { status: 400 });
  }
  try {
    await connectToDB();
    const [user, customRoleMember] = await Promise.all([
      User.findOne({ email }).select("_id email").lean(),
      CustomRole.findOne({ "members.email": email }).select("_id").lean(),
    ]);

    if (!user && !customRoleMember) {
      return NextResponse.json({ message: "User not found" }, { status: 404 });
    }

    const otp = generateSecureOTP();
    const targetEmail = user?.email || email;

    // Store OTP in the database
    await OTP.findOneAndUpdate(
      { email }, // Find by email
      { otp, attempts: 0, createdAt: new Date() }, // Update OTP and reset attempts
      { upsert: true, new: true } // Create if not exists
    );

    await sendOtpEmail(targetEmail, otp);
    return NextResponse.json(
      { message: "OTP sent successfully!" },
      { status: 200 }
    );
  } catch (error) {
    return apiResponse.error(error);
  }
}
