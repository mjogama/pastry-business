"use client";

import type { PrepList } from "@common/modules/costing";
import Link from "next/link";
import { useEffect, useState } from "react";

import { apiErrorMessage } from "@/lib/api/errors";

import { getPrepList } from "../api";

const amount = new Intl.NumberFormat("en-PH", { maximumFractionDigits: 2 });

/** `1.25 kg`, `350 g`, `2 c`, `3 pc`. */
const quantityText = ({ quantity, unit }: PrepList["ingredients"][number]) => {
  if (unit === "g" && quantity >= 1000) return `${amount.format(quantity / 1000)} kg`;
  if (unit === "ml" && quantity >= 1000) return `${amount.format(quantity / 1000)} L`;
  return `${amount.format(quantity)} ${unit}`;
};

/**
 * The day's ingredients, scaled from each product's recipe on the Costing page (new and confirmed orders).
 * `version` changes when the day's orders do, so the list reloads.
 */
export function PrepIngredients({ date, version }: { date: string; version: string }) {
  const [prep, setPrep] = useState<PrepList | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void version;
    setError(null);
    getPrepList(date).then(
      (result) => !cancelled && setPrep(result),
      (e) => !cancelled && setError(apiErrorMessage(e)),
    );
    return () => {
      cancelled = true;
    };
  }, [date, version]);

  return (
    <details className="group border-t border-border pt-3 text-body" open>
      <summary className="w-fit cursor-pointer rounded-control font-semibold text-foreground">Ingredients</summary>
      <div className="mt-3 flex flex-col gap-3">
        {error ? (
          <p role="alert" className="m-0 text-label text-destructive">
            {error}
          </p>
        ) : !prep || prep.date !== date ? (
          <p className="m-0 text-label text-muted-foreground">Working out the ingredients…</p>
        ) : (
          <>
            {prep.ingredients.length > 0 ? (
              <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(14rem,100%),1fr))] gap-x-6 gap-y-1.5 p-0">
                {prep.ingredients.map((ingredient) => (
                  <li
                    key={`${ingredient.name}-${ingredient.unit}`}
                    className="flex justify-between gap-3 border-b border-dashed border-border pb-1"
                  >
                    <span className="min-w-0 truncate text-foreground">{ingredient.name}</span>
                    <span className="shrink-0 font-semibold text-foreground tabular">{quantityText(ingredient)}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {prep.products.some((p) => p.batches !== undefined) && (
              <p className="m-0 text-label text-muted-foreground">
                Batches:{" "}
                {prep.products
                  .filter((p) => p.batches !== undefined)
                  .map((p) => `${p.name} × ${amount.format(p.batches ?? 0)}`)
                  .join(" · ")}
              </p>
            )}
            {prep.unlinked.length > 0 && (
              <p className="m-0 text-label text-muted-foreground">
                No recipe linked for {prep.unlinked.join(", ")}. Link one on the{" "}
                <Link
                  href="/cms/costing?tab=products"
                  className="font-medium text-honey underline-offset-4 hover:underline"
                >
                  Costing page
                </Link>
                .
              </p>
            )}
          </>
        )}
      </div>
    </details>
  );
}
