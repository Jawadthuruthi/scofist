import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import connectToDB from "@/lib/db";
import User from "@/models/User";
import CustomRole from "@/models/CustomRole";
import { verifyToken } from "@/lib/auth";
import { fetchUserWithMergedRoles } from "@/lib/userProfile";
import {
  escapeRegExp,
  isValidEmail,
  normalizeEmail,
  resolveCanonicalStandardRoleName,
  STANDARD_USER_ROLES,
} from "@/lib/roles";

/**
 * Parses the server-injected x-user header, returning null if absent or malformed.
 */
function parseXUserHeader(headerValue) {
  if (!headerValue || headerValue === "undefined") return null;
  try {
    return JSON.parse(headerValue);
  } catch {
    try {
      return JSON.parse(decodeURIComponent(headerValue));
    } catch {
      return null;
    }
  }
}

/**
 * Verifies that the request is made by an authenticated College Admin or with a valid API key.
 * Returns { authorized: true, user } or { authorized: false, response }.
 */
export async function requireCollegeAdminOrApiKey(req) {
  const apiKey = req.headers.get("api-key") || req.headers.get("x-api-key");
  const expectedApiKey = process.env.API_KEY;
  if (expectedApiKey && apiKey === expectedApiKey) {
    return { authorized: true, isApiKey: true, user: null };
  }

  let user = parseXUserHeader(req.headers.get("x-user"));

  if (!user) {
    const cookieStore = await cookies();
    const token =
      cookieStore.get("auth-token")?.value ||
      cookieStore.get("custom-member-token")?.value;
    if (token) {
      const verified = await verifyToken(token);
      if (verified?.payload) {
        const p = verified.payload;
        user = {
          _id: p.userId || p._id || p.email,
          userId: p.userId || p._id || p.email,
          roles: Array.isArray(p.roles)
            ? p.roles
            : Array.isArray(p.customRoles)
              ? p.customRoles
              : [],
        };
      }
    }
  }

  if (!user) {
    return {
      authorized: false,
      response: NextResponse.json(
        { success: false, message: "Unauthorized", error: "Unauthorized" },
        { status: 401 }
      ),
    };
  }

  let roles = Array.isArray(user.roles) ? user.roles : [];
  if (!roles.includes("College Admin")) {
    const identifier = user._id || user.userId || user.email;
    if (identifier) {
      try {
        await connectToDB();
        const dbUser = await fetchUserWithMergedRoles(String(identifier));
        if (Array.isArray(dbUser?.roles)) {
          roles = dbUser.roles;
          user = { ...user, roles };
        }
      } catch (err) {
        console.warn("Failed to verify College Admin role from DB:", err?.message || err);
      }
    }
  }

  if (!roles.includes("College Admin")) {
    return {
      authorized: false,
      response: NextResponse.json(
        {
          success: false,
          message: "Forbidden: College Admin role required",
          error: "Forbidden: College Admin role required",
        },
        { status: 403 }
      ),
    };
  }

  return { authorized: true, isApiKey: false, user };
}

/**
 * Adds an email member to a CustomRole document, auto-resolving the member's name from User if registered.
 */
export async function addMemberToCustomRoleDoc(roleDoc, rawEmail, rawName = "") {
  const emailLower = normalizeEmail(rawEmail);
  if (!emailLower) {
    return { ok: false, status: 400, message: "Email is required" };
  }
  if (!isValidEmail(emailLower)) {
    return { ok: false, status: 400, message: "Invalid email format" };
  }

  const alreadyMember = roleDoc.members.some(
    (m) => normalizeEmail(m?.email) === emailLower
  );
  if (alreadyMember) {
    return {
      ok: false,
      status: 409,
      message: "This email is already a member of this role",
    };
  }

  let memberName = typeof rawName === "string" ? rawName.trim() : "";
  if (!memberName) {
    const existingUser = await User.findOne({ email: emailLower })
      .select("name")
      .lean();
    if (existingUser?.name) {
      memberName = existingUser.name;
    }
  }

  const updatedRole = await CustomRole.findByIdAndUpdate(
    roleDoc._id,
    {
      ...(roleDoc.isSystemRole ? { $set: { isSystemRole: true } } : {}),
      $push: {
        members: {
          email: emailLower,
          name: memberName,
          addedAt: new Date(),
        },
      },
    },
    { new: true }
  );

  return { ok: true, status: 200, role: updatedRole || roleDoc, email: emailLower };
}

/**
 * Finds or creates the backing CustomRole document used for external members of a standard role.
 */
export async function findOrCreateSystemCustomRole(roleName) {
  const canonicalName = resolveCanonicalStandardRoleName(roleName);
  const nameFilter = {
    name: { $regex: new RegExp(`^${escapeRegExp(canonicalName)}$`, "i") },
  };
  const existing = await CustomRole.findOne(nameFilter);
  if (existing) {
    if (!existing.isSystemRole && STANDARD_USER_ROLES.includes(canonicalName)) {
      existing.isSystemRole = true;
    }
    return existing;
  }

  try {
    return await CustomRole.create({
      name: canonicalName,
      description: "External role members",
      isSystemRole: true,
      members: [],
    });
  } catch (err) {
    if (err?.code === 11000) {
      const concurrent = await CustomRole.findOne(nameFilter);
      if (concurrent) return concurrent;
    }
    throw err;
  }
}
