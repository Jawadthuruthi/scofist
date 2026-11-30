"use client";

import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { Sun, Moon } from "lucide-react";

/**
 * ThemeToggle — Sun/Moon icon button that switches between light and dark themes.
 * Renders a placeholder during SSR to avoid hydration mismatch.
 */
export default function ThemeToggle({ className = "" }) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div
        className={`w-8 h-8 rounded-full bg-[#0d1810] dark:bg-white ${className}`}
        aria-hidden="true"
      />
    );
  }

  const isDark = resolvedTheme === "dark";

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      className={`
        w-8 h-8 rounded-full flex items-center justify-center shrink-0
        transition-all duration-200 cursor-pointer
        border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50
        ${isDark
          ? "bg-white border-neutral-200 text-[#0d1810] hover:bg-neutral-100"
          : "bg-[#0d1810] border-[#23422c]/70 text-white hover:bg-[#15281b]"
        }
        ${className}
      `}
    >
      {isDark ? (
        <Sun className="w-4 h-4" strokeWidth={1.75} />
      ) : (
        <Moon className="w-4 h-4" strokeWidth={1.75} />
      )}
    </button>
  );
}
