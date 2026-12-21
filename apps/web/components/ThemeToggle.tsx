"use client";

import { useEffect, useState } from "react";

const THEME_KEY = "lume-theme";
type Theme = "dark" | "light";

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>("dark");

  useEffect(() => {
    const current = document.documentElement.dataset.theme;
    setTheme(current === "light" ? "light" : "dark");
  }, []);

  function toggle(): void {
    const next: Theme = theme === "light" ? "dark" : "light";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Private windows can deny storage; the theme still applies for this visit.
    }
  }

  return (
    <button
      type="button"
      className="theme-toggle"
      data-theme-toggle
      onClick={toggle}
      aria-label="Toggle theme"
      aria-pressed={theme === "light"}
    >
      <span className="theme-toggle-icon" data-icon="sun" aria-hidden="true">
        ☀
      </span>
      <span className="theme-toggle-icon" data-icon="moon" aria-hidden="true">
        ☾
      </span>
    </button>
  );
}
