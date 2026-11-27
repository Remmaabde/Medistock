"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { Button } from "@/components/ui/button";
import { usePreferencesStore } from "@/stores/preferences/preferences-provider";

const THEME_CYCLE = ["light", "dark", "system"] as const;

export function ThemeToggle() {
  const { themeMode, setPreference } = usePreferencesStore(
    useShallow((state) => ({
      themeMode: state.values.theme_mode,
      setPreference: state.setPreference,
    })),
  );

  const cycleTheme = () => {
    const idx = THEME_CYCLE.indexOf(themeMode);
    const next = THEME_CYCLE[(idx + 1) % THEME_CYCLE.length] ?? "light";
    setPreference("theme_mode", next);
  };

  return (
    <Button
      type="button"
      size="icon"
      variant="outline"
      onClick={cycleTheme}
      title={`Theme: ${themeMode} (click to switch Light / Dark / System)`}
      aria-label={`Current theme: ${themeMode}. Click to switch theme`}
    >
      <Monitor className="hidden h-4 w-4 [html[data-theme-mode=system]_&]:block" />
      <Sun className="hidden h-4 w-4 dark:block [html[data-theme-mode=system]_&]:hidden" />
      <Moon className="block h-4 w-4 dark:hidden [html[data-theme-mode=system]_&]:hidden" />
    </Button>
  );
}
