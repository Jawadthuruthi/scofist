import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import connectToDB from "@/lib/db";
import User from "@/models/User";
import CustomRole from "@/models/CustomRole";
import apiResponse from "@/lib/apiResponse";
import {
  escapeRegExp,
  isValidEmail,
  normalizeEmail,
  resolveCanonicalStandardRoleName,
  STANDARD_USER_ROLES,
} from "@/lib/roles";
import {
  addMemberToCustomRoleDoc,
  findOrCreateSystemCustomRole,
  requireCollegeAdminOrApiKey,
} from "@/lib/roleMembership";

export async function POST(req) {
  try {
    const auth = await requireCollegeAdminOrApiKey(req);
    if (!auth.authorized) return auth.response;

    await connectToDB();
    const body = await req.json().catch(() => ({}));
    const rawRoleName = typeof body?.roleName === "string" ? body.roleName.trim() : "";
    const emailLower = normalizeEmail(body?.email);
    const name = typeof body?.name === "string" ? body.name.trim() : "";

    if (!rawRoleName) {
      return NextResponse.json({ success: false, message: "Role name is required" }, { status: 400 });
    }
    if (!emailLower) {
      return NextResponse.json({ success: false, message: "Email is required" }, { status: 400 });
    }
    if (!isValidEmail(emailLower)) {
      return NextResponse.json({ success: false, message: "Invalid email format" }, { status: 400 });
    }

    const canonicalRole = resolveCanonicalStandardRoleName(rawRoleName);
    const existingUser = await User.findOne({ email: emailLower })
      .select("_id name email roles")
      .lean();

    if (existingUser && STANDARD_USER_ROLES.includes(canonicalRole)) {
      const currentRoles = Array.isArray(existingUser.roles)
        ? existingUser.roles.filter((r) => typeof r === "string" && r.trim() !== "")
        : typeof existingUser.roles === "string" && existingUser.roles.trim()
          ? [existingUser.roles.trim()]
          : [];
      if (currentRoles.some((r) => String(r).toLowerCase() === canonicalRole.toLowerCase())) {
        return NextResponse.json(
          { success: false, message: "User already has this role" },
          { status: 409 }
        );
      }

      await User.updateOne(
        { _id: existingUser._id },
        { $set: { roles: [...currentRoles, canonicalRole] } }
      );

      // Remove any pre-existing external placeholder for this email in the same role
      await CustomRole.updateOne(
        { name: { $regex: new RegExp(`^${escapeRegExp(canonicalRole)}$`, "i") } },
        { $pull: { members: { email: emailLower } } }
      );

      revalidatePath("/dashboard/students-contacts", "layout");
      return NextResponse.json(
        {
          success: true,
          source: "user",
          email: emailLower,
          roleName: canonicalRole,
          message: "Member added successfully!",
        },
        { status: 200 }
      );
    }

    const roleDoc = await findOrCreateSystemCustomRole(canonicalRole);
    const result = await addMemberToCustomRoleDoc(roleDoc, emailLower, name);
    if (!result.ok) {
      return NextResponse.json(
        { success: false, message: result.message },
        { status: result.status }
      );
    }

    return NextResponse.json(
      {
        success: true,
        source: "customRole",
        role: result.role,
        email: emailLower,
        roleName: canonicalRole,
        message: "Member added successfully!",
      },
      { status: 200 }
    );
  } catch (error) {
    return apiResponse.error(error);
  }
}

export async function DELETE(req) {
  try {
    const auth = await requireCollegeAdminOrApiKey(req);
    if (!auth.authorized) return auth.response;

    await connectToDB();
    const url = new URL(req.url);
    const body = await req.json().catch(() => ({}));

    const rawRoleName =
      typeof body?.roleName === "string"
        ? body.roleName.trim()
        : (url.searchParams.get("roleName") || "").trim();
    const emailLower = normalizeEmail(
      body?.email ?? url.searchParams.get("email") ?? ""
    );
    const userId =
      typeof body?.userId === "string"
        ? body.userId.trim()
        : (url.searchParams.get("userId") || "").trim();
    const customRoleId =
      typeof body?.customRoleId === "string"
        ? body.customRoleId.trim()
        : (url.searchParams.get("customRoleId") || "").trim();

    if (!rawRoleName && !customRoleId) {
      return NextResponse.json(
        { success: false, message: "Role name or customRoleId is required" },
        { status: 400 }
      );
    }

    const canonicalRole = resolveCanonicalStandardRoleName(rawRoleName);
    let removedFromCustomRole = false;
    let removedFromUser = false;

    if (emailLower) {
      const roleFilter = customRoleId
        ? { _id: customRoleId }
        : { name: { $regex: new RegExp(`^${escapeRegExp(canonicalRole)}$`, "i") } };

      const customRoleDoc = await CustomRole.findOne(roleFilter);
      if (customRoleDoc) {
        const beforeCount = customRoleDoc.members.length;
        customRoleDoc.members = customRoleDoc.members.filter(
          (m) => normalizeEmail(m?.email) !== emailLower
        );
        if (customRoleDoc.members.length < beforeCount) {
          await customRoleDoc.save();
          removedFromCustomRole = true;
        }
      }
    }

    if (userId || emailLower) {
      const user = userId
        ? await User.findById(userId)
        : await User.findOne({ email: emailLower });

      if (user && Array.isArray(user.roles) && user.roles.includes(canonicalRole)) {
        const newRoles = user.roles.filter((r) => r !== canonicalRole);
        if (newRoles.length === 0) {
          if (!removedFromCustomRole) {
            return NextResponse.json(
              {
                success: false,
                message: "Cannot remove the user's only role. Assign another role first.",
              },
              { status: 400 }
            );
          }
        } else {
          user.roles = newRoles;
          await user.save();
          revalidatePath("/dashboard/students-contacts", "layout");
          removedFromUser = true;
        }
      }
    }

    if (!removedFromCustomRole && !removedFromUser) {
      return NextResponse.json(
        { success: false, message: "Member not found in this role" },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { success: true, message: "Member removed successfully!" },
      { status: 200 }
    );
  } catch (error) {
    return apiResponse.error(error);
  }
}
