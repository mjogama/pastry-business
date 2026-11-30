"use client";

import type { CostingOverview, ProductCost } from "@common/modules/costing";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Switch } from "@/features/admin/components/switch";
import { apiErrorMessage } from "@/lib/api/errors";
import { cn } from "@/lib/utils";

import { linkProductRecipe, unlinkProductRecipe } from "../api";
import { formatCost, marginText } from "../lib/costing";

/**
 * Each product's recipe and how many pieces a batch makes, giving its ingredient cost per piece and margin.
 * Recipe costs below list the ingredients that still need a price.
 */
export function ProductsPanel({ overview, onChanged }: { overview: CostingOverview; onChanged: () => Promise<void> }) {
  const [showArchived, setShowArchived] = useState(false);
  const products = overview.products.filter((p) => showArchived || !p.isArchived);

  return (
    <div className="flex flex-col gap-section">
      <section aria-labelledby="products-title" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 id="products-title" className="m-0 font-display text-section font-bold text-foreground">
              Products
            </h2>
            <p className="m-0 text-body text-muted-foreground">
              Pick the recipe each product is baked from. Sizes share one cost per piece.
            </p>
          </div>
          <Switch label="Show archived" checked={showArchived} onCheckedChange={setShowArchived} />
        </div>
        {products.length === 0 ? (
          <p className="m-0 text-body text-muted-foreground">No products yet. Add them on the CMS Menu page.</p>
        ) : (
          <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(22rem,100%),1fr))] gap-3 p-0">
            {products.map((product) => (
              <ProductRow key={product.productId} product={product} overview={overview} onChanged={onChanged} />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="recipes-title" className="flex flex-col gap-3">
        <h2 id="recipes-title" className="m-0 font-display text-section font-bold text-foreground">
          Recipe costs
        </h2>
        {overview.recipes.length === 0 ? (
          <p className="m-0 text-body text-muted-foreground">No recipes in the Recipe Book yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-card border border-border bg-surface-product">
            <table className="w-full min-w-[32rem] border-collapse text-left text-body">
              <thead className="text-label text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    Recipe
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">
                    Batch cost
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">
                    Per piece
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    Needs a price
                  </th>
                </tr>
              </thead>
              <tbody>
                {overview.recipes.map((recipe) => (
                  <tr key={recipe.recipeId} className="border-t border-border align-top">
                    <th scope="row" className="px-4 py-2.5 font-semibold text-foreground">
                      {recipe.name}
                      {recipe.quantity ? (
                        <span className="block text-label font-normal text-muted-foreground">
                          Makes {recipe.quantity}
                        </span>
                      ) : null}
                    </th>
                    <td className="px-4 py-2.5 text-right tabular">{formatCost(recipe.cost)}</td>
                    <td className="px-4 py-2.5 text-right tabular text-foreground-2">
                      {recipe.quantity ? formatCost(recipe.cost / recipe.quantity) : "—"}
                    </td>
                    <td className="px-4 py-2.5 text-label text-muted-foreground">
                      {recipe.missing.length ? recipe.missing.join(", ") : "All priced"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function ProductRow({
  product,
  overview,
  onChanged,
}: {
  product: ProductCost;
  overview: CostingOverview;
  onChanged: () => Promise<void>;
}) {
  const [recipeId, setRecipeId] = useState(product.recipeId ?? "");
  const [pieces, setPieces] = useState(product.yield ? String(product.yield) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recipe = overview.recipes.find((r) => r.recipeId === recipeId);
  const piecesValid = Number.isInteger(Number(pieces)) && Number(pieces) >= 1 && Number(pieces) <= 10_000;
  const changed = recipeId !== (product.recipeId ?? "") || (recipeId !== "" && Number(pieces) !== product.yield);

  function pickRecipe(id: string) {
    setRecipeId(id);
    setError(null);
    const next = overview.recipes.find((r) => r.recipeId === id);
    if (next?.quantity && !pieces) setPieces(String(next.quantity));
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      if (recipeId) await linkProductRecipe(product.productId, { recipeId, yield: Number(pieces) });
      else await unlinkProductRecipe(product.productId);
      await onChanged();
    } catch (e) {
      setError(apiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li
      className={cn(
        "flex flex-col gap-3 rounded-card border border-border bg-surface-product px-4 py-3.5",
        product.isArchived && "opacity-70",
      )}
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate font-semibold text-foreground">{product.name}</span>
        {product.isArchived && <span className="shrink-0 text-label text-muted-foreground">Archived</span>}
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <Label className="flex min-w-0 flex-1 flex-col items-stretch gap-1 text-label font-normal text-muted-foreground">
          Recipe
          <NativeSelect value={recipeId} onChange={(e) => pickRecipe(e.target.value)} wrapperClassName="w-full">
            <NativeSelectOption value="">No recipe</NativeSelectOption>
            {overview.recipes.map((r) => (
              <NativeSelectOption key={r.recipeId} value={r.recipeId}>
                {r.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Label>
        {recipeId && (
          <Label className="flex w-28 flex-col items-stretch gap-1 text-label font-normal text-muted-foreground">
            Pieces a batch
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              max={10000}
              step={1}
              value={pieces}
              onChange={(e) => setPieces(e.target.value)}
              aria-invalid={!piecesValid || undefined}
              className="h-9"
            />
          </Label>
        )}
        {changed && (
          <Button size="sm" disabled={busy || (recipeId !== "" && !piecesValid)} onClick={() => void save()}>
            {busy ? "Saving…" : "Save"}
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="m-0 text-label text-destructive">
          {error}
        </p>
      )}
      {product.unitCost !== undefined && !changed ? (
        <CostLines product={product} unitCost={product.unitCost} missing={recipe?.missing ?? []} />
      ) : null}
    </li>
  );
}

function CostLines({ product, unitCost, missing }: { product: ProductCost; unitCost: number; missing: string[] }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-1 border-t border-border p-0 pt-2.5 text-label">
      <li className="flex justify-between gap-3 text-muted-foreground">
        <span>Ingredients per piece</span>
        <span className="font-semibold text-foreground tabular">{formatCost(unitCost)}</span>
      </li>
      {product.prices.map(({ size, price }) => (
        <li key={size ?? "base"} className="flex justify-between gap-3 text-muted-foreground">
          <span>
            {size ? `${size} · ` : ""}sells at {formatCost(price)}
          </span>
          <span className="tabular">
            <span className="font-semibold text-foreground">{formatCost(price - unitCost)}</span> profit ·{" "}
            {marginText(price, unitCost)}
          </span>
        </li>
      ))}
      {missing.length > 0 && <li className="text-destructive">Not counted (no price): {missing.join(", ")}</li>}
    </ul>
  );
}
