"use client";

import { useSyncExternalStore } from "react";
import { currentTheme, onThemeChange, type Theme } from "@/lib/theme";

export const useTheme = (): Theme => useSyncExternalStore(onThemeChange, currentTheme, () => "light");
