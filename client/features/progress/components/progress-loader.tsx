"use client";

import type { ReactNode } from "react";

import { useNow } from "@/features/sales-tracker/hooks/use-environment";

import { Progress } from "./progress";

/** The Progress page loads its totals in the browser (the route needs the owner's session); today is Manila's date. */
export function ProgressLoader({
  fallback,
  showThemeToggle = false,
}: {
  fallback: ReactNode;
  showThemeToggle?: boolean;
}) {
  // Manila now from the browser clock; null while prerendering (a render can't read the clock).
  const now = useNow();
  if (!now) return fallback;
  return <Progress today={now.slice(0, 10)} showThemeToggle={showThemeToggle} fallback={fallback} />;
}
