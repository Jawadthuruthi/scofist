export const STANDARD_USER_ROLES = [
  "College Admin",
  "Org Admin",
  "Teacher",
  "Student",
  "Library Manager",
  "Program Committee",
  "Program Leader",
  "Finance",
  "Literary Leader",
  "Spark Admin",
  "Librarian",
  "Judge",
];

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Normalizes and validates an email address string.
 */
export function normalizeEmail(rawEmail) {
  if (typeof rawEmail !== "string") return "";
  return rawEmail.trim().toLowerCase();
}

/**
 * Checks whether a normalized or raw string is a valid email address.
 */
export function isValidEmail(email) {
  const normalized = normalizeEmail(email);
  return Boolean(normalized && EMAIL_REGEX.test(normalized));
}

/**
 * Escapes special regular-expression characters in a user-supplied string.
 */
export function escapeRegExp(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Returns true if the given role name matches one of the built-in system roles (case-insensitive).
 */
export function isStandardRoleName(roleName) {
  if (typeof roleName !== "string") return false;
  const target = roleName.trim().toLowerCase();
  if (!target) return false;
  return STANDARD_USER_ROLES.some((r) => r.toLowerCase() === target);
}

/**
 * Resolves the canonical casing for a built-in system role name, or returns the trimmed input.
 */
export function resolveCanonicalStandardRoleName(roleName) {
  if (typeof roleName !== "string") return "";
  const trimmed = roleName.trim();
  const match = STANDARD_USER_ROLES.find(
    (r) => r.toLowerCase() === trimmed.toLowerCase()
  );
  return match || trimmed;
}
