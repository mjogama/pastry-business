"use client";

import type { CostingOverview } from "@common/modules/costing";
import { useCallback, useEffect, useState } from "react";

import { ThemeToggle } from "@/components/theme-toggle";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { SignOutButton } from "@/features/auth/components/sign-out";
import { apiErrorMessage } from "@/lib/api/errors";

import { getCostingOverview } from "../api";
import { NotesPanel } from "./notes-panel";
import { PricesPanel } from "./prices-panel";
import { ProductsPanel } from "./products-panel";
import { SheetPanel } from "./sheet-panel";

export type CostingTab = "notes" | "sheet" | "prices" | "products";

const TABS: { id: CostingTab; label: string }[] = [
  { id: "notes", label: "Notes" },
  { id: "sheet", label: "Sheet" },
  { id: "prices", label: "Ingredient prices" },
  { id: "products", label: "Products & margins" },
];

const isCostingTab = (value: unknown): value is CostingTab => TABS.some((tab) => tab.id === value);

/**
 * `/costing` and `/cms/costing`: free notes (rich text), an embedded Google Sheet, the ingredient price list, and each product's recipe,
 * cost per piece and margin. Loaded in the browser (owner session).
 */
export function CostingPage({ showThemeToggle = false }: { showThemeToggle?: boolean }) {
  const [tab, setTab] = useState<CostingTab>("notes");
  const [overview, setOverview] = useState<CostingOverview | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setOverview(await getCostingOverview());
      setError(null);
    } catch (e) {
      setOverview((current) => current ?? null);
      setError(apiErrorMessage(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Open the tab named in `?tab=` (links from other pages); read in the browser so the page stays static.
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("tab");
    if (isCostingTab(requested)) setTab(requested);
  }, []);

  function changeTab(next: CostingTab) {
    setTab(next);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", next);
      window.history.replaceState(null, "", url);
    } catch {}
  }

  return (
    <main className="page-padding mx-auto flex w-full max-w-content flex-1 flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="m-0 font-display text-display-fluid font-bold tracking-display text-foreground">Costing</h1>
          <p className="m-0 mt-1 text-body text-muted-foreground">
            Notes on ingredients, what they cost, and what each product earns.
          </p>
        </div>
        {showThemeToggle && (
          <div className="flex items-center gap-1.5">
            <ThemeToggle />
            <SignOutButton />
          </div>
        )}
      </header>

      <ToggleGroup
        aria-label="Costing sections"
        variant="chip"
        size="chip"
        spacing={2.5}
        value={[tab]}
        onValueChange={(next) => isCostingTab(next[0]) && changeTab(next[0])}
        className="scrollbar-none max-w-full overflow-x-auto rounded-none p-1"
      >
        {TABS.map((t) => (
          <ToggleGroupItem key={t.id} value={t.id}>
            {t.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      {tab === "notes" ? (
        <NotesPanel />
      ) : tab === "sheet" ? (
        <SheetPanel />
      ) : overview === undefined ? (
        <p className="m-0 text-body text-muted-foreground">Loading costs…</p>
      ) : overview === null ? (
        <p role="alert" className="m-0 rounded-card bg-danger-bg px-5 py-4 text-body text-danger-alert-text">
          Couldn’t load costs. {error}
        </p>
      ) : tab === "prices" ? (
        <PricesPanel overview={overview} onSaved={() => void load()} />
      ) : (
        <ProductsPanel overview={overview} onChanged={load} />
      )}
    </main>
  );
}
