import { useState, useEffect } from "react";
import type { TTheme } from "../types/hooks.types";

const THEME_STORAGE_KEY = "theme";

function isTheme(value: string | null): value is TTheme {
  return value === "light" || value === "dark";
}

export function useTheme() {
  const [theme, setTheme] = useState<TTheme>(() => {
    try {
      const storedTheme = localStorage.getItem(THEME_STORAGE_KEY);
      return isTheme(storedTheme) ? storedTheme : "dark";
    } catch {
      return "dark";
    }
  });

  function toggleTheme() {
    setTheme(theme === "dark" ? "light" : "dark");
  }

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Theme changes remain available for this session when storage is blocked.
      return;
    }
  }, [theme]);

  return { theme, toggleTheme };
}
