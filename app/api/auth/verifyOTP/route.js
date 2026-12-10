import jwt from "jsonwebtoken";
import connectToDB from "@/lib/db";
import OTP from "@/models/OTP";
import { NextResponse } from "next/server";
import User from "@/models/User";
import CustomRole from "@/models/CustomRole";
import { buildVirtualCustomRoleUser, mergeRoleLists } from "@/lib/userProfile";

export async function POST(req) {
  const { email: rawEmail, otp } = await req.json();
  const email = typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : "";

  if (!email || !otp) {
    return NextResponse.json(
      { message: "Email and OTP are required" },
      { status: 400 }
    );
  }

  try {
    await connectToDB();

    const otpRecord = await OTP.findOne({ email });

    if (!otpRecord) {
      return NextResponse.json(
        { message: "OTP expired or not found" },
        { status: 400 }
      );
    }

    if (otpRecord.attempts >= 3) {
      return NextResponse.json(
        { message: "Maximum OTP attempts exceeded" },
        { status: 403 }
      );
    }

    if (otpRecord.otp !== otp) {
      await OTP.updateOne({ _id: otpRecord._id }, { $inc: { attempts: 1 } });
      return NextResponse.json(
        { message: "Invalid OTP. Try again." },
        { status: 400 }
      );
    }

    await OTP.deleteOne({ _id: otpRecord._id });

    const [user, customRoles] = await Promise.all([
      User.findOne({ email })
        .select("_id email roles name profilePic teacherSpecificField studentSpecificField")
        .lean(),
      CustomRole.find({ "members.email": email })
        .select("name members")
        .lean(),
    ]);

    if (!user && customRoles.length === 0) {
      return NextResponse.json({ message: "User not found" }, { status: 404 });
    }

    if (user?.roles?.includes("Teacher") && user.teacherSpecificField?.status === "Retired") {
      return NextResponse.json(
        { message: "Access denied. Retired teachers cannot log in." },
        { status: 403 }
      );
    }

    const customRoleNames = customRoles.map((r) => r?.name);
    let tokenPayload;
    let rolesForToken;

    if (user) {
      const mergedRoles = mergeRoleLists(user.roles, customRoleNames);
      rolesForToken = mergedRoles.length > 0 ? mergedRoles : user.roles;
      tokenPayload = {
        userId: user._id,
        email: user.email || email,
        roles: rolesForToken,
        name: user.name,
        profilePic: user.profilePic?.url
          ? { url: user.profilePic.url, publicId: user.profilePic.publicId }
          : undefined,
        teacherSpecificField: user.teacherSpecificField?.status
          ? { status: user.teacherSpecificField.status }
          : undefined,
        studentSpecificField: user.studentSpecificField?.status
          ? { status: user.studentSpecificField.status }
          : undefined,
      };
    } else {
      const virtualUser = buildVirtualCustomRoleUser(email, customRoles);
      rolesForToken = virtualUser.roles;
      tokenPayload = {
        userId: virtualUser.userId,
        email: virtualUser.email,
        roles: rolesForToken,
        name: virtualUser.name,
      };
    }

    const token = jwt.sign(tokenPayload, process.env.JWT_SECRET, {
      expiresIn: "1y",
    });

    const response = NextResponse.json({
      message: "OTP verification successful",
      success: true,
      roles: rolesForToken,
    });

    response.cookies.set("auth-token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
      path: "/",
    });

    response.cookies.delete("active-role");
    response.cookies.delete("profile-cache");
    response.cookies.delete("force-profile-refresh");

    return response;
  } catch (error) {
    console.error("Error verifying OTP:", error.message);
    return NextResponse.json(
      { message: "OTP verification failed" },
      { status: 500 }
    );
  }
}
