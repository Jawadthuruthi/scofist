"use client";

import { usePathname } from "next/navigation";

const MOBILE_BOTTOM_NAV_PREFIXES = [
  "/results",
  "/team-points",
  "/schedule",
  "/gallery",
];

/**
 * Returns true on public festival routes that display the fixed MobileBottomNav.
 */
export function hasMobileBottomNav(pathname) {
  if (!pathname) return false;
  return MOBILE_BOTTOM_NAV_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

/**
 * Wraps client pages and applies mobile bottom padding only when MobileBottomNav is visible.
 */
export default function ClientMain({ children }) {
  const pathname = usePathname();
  const showBottomNav = hasMobileBottomNav(pathname);

  return (
    <main className={showBottomNav ? "pb-20 lg:pb-0" : undefined}>
      {children}
    </main>
  );
}
