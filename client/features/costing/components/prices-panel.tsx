"use client";

import type { CostingOverview, IngredientPrice, PriceUnit } from "@common/modules/costing";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { type FormEvent, useId, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { apiErrorMessage } from "@/lib/api/errors";
import { cn } from "@/lib/utils";

import { saveIngredientPrices } from "../api";
import { PRICE_UNITS, perUnitText } from "../lib/costing";

interface Row {
  key: number;
  name: string;
  unit: PriceUnit;
  amount: string;
  price: string;
}

let nextKey = 0;
const toRow = (price?: Partial<IngredientPrice>): Row => ({
  key: nextKey++,
  name: price?.name ?? "",
  unit: price?.unit ?? "g",
  amount: price?.amount !== undefined ? String(price.amount) : "",
  price: price?.price !== undefined ? String(price.price) : "",
});

const rowError = (row: Row, rows: Row[]) => {
  if (!row.name.trim()) return "Name it";
  if (rows.some((r) => r !== row && r.name.trim().toLowerCase() === row.name.trim().toLowerCase()))
    return "Listed twice";
  if (!(Number(row.amount) > 0)) return "Pack size?";
  if (!(Number(row.price) > 0) || !/^\d+(\.\d{1,2})?$/.test(row.price.trim())) return "Price?";
  return null;
};

/**
 * What each ingredient costs to buy: a pack size and its price. Recipe ingredients with the same name (any case)
 * are costed from it; grams, kilos and milligrams convert, as do teaspoons, cups and litres (5 ml, 240 ml).
 */
export function PricesPanel({
  overview,
  onSaved,
}: {
  overview: CostingOverview;
  onSaved: (prices: IngredientPrice[]) => void;
}) {
  const id = useId();
  const [rows, setRows] = useState<Row[]>(() =>
    overview.ingredients.length ? overview.ingredients.map(toRow) : [toRow()],
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const [showErrors, setShowErrors] = useState(false);

  const priced = useMemo(() => new Set(rows.map((r) => r.name.trim().toLowerCase())), [rows]);
  const unpriced = overview.ingredientNames.filter((name) => !priced.has(name.toLowerCase()));

  const update = (key: number, patch: Partial<Row>) => {
    setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));
    setMessage(null);
  };

  async function save(event: FormEvent) {
    event.preventDefault();
    const filled = rows.filter((r) => r.name.trim() || r.amount || r.price);
    if (filled.some((r) => rowError(r, filled))) {
      setShowErrors(true);
      setMessage({ error: true, text: "Fix the highlighted rows first." });
      return;
    }
    setSaving(true);
    try {
      const saved = await saveIngredientPrices(
        filled.map((r) => ({ name: r.name.trim(), unit: r.unit, amount: Number(r.amount), price: Number(r.price) })),
      );
      setRows(saved.length ? saved.map(toRow) : [toRow()]);
      setShowErrors(false);
      setMessage({ error: false, text: "Prices saved. Recipe and product costs are updated." });
      onSaved(saved);
    } catch (e) {
      setMessage({ error: true, text: apiErrorMessage(e) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-4">
      <p className="m-0 text-body text-muted-foreground">
        Enter what you pay for a pack. Names match the ingredients in your recipes, ignoring capitals.
      </p>

      {unpriced.length > 0 && (
        <div className="flex flex-col gap-2 rounded-card border border-dashed border-input bg-surface-note px-4 py-3">
          <span className="text-label font-semibold text-foreground">In your recipes, no price yet</span>
          <div className="flex flex-wrap gap-1.5">
            {unpriced.map((name) => (
              <Button
                key={name}
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setRows((all) => [...all.filter((r) => r.name.trim() || r.amount || r.price), toRow({ name })])
                }
              >
                <PlusIcon aria-hidden="true" />
                {name}
              </Button>
            ))}
          </div>
        </div>
      )}

      <datalist id={`${id}-names`}>
        {overview.ingredientNames.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      <div className="overflow-x-auto rounded-card border border-border bg-surface-product">
        <table className="w-full min-w-[40rem] border-collapse text-left text-body">
          <thead className="text-label text-muted-foreground">
            <tr>
              <th scope="col" className="px-3 py-2.5 font-medium">
                Ingredient
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium">
                Pack size
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium">
                Pack price (₱)
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium">
                Works out to
              </th>
              <th scope="col" className="w-12 px-1 py-2.5">
                <span className="sr-only">Remove</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => {
              const problem = showErrors && (row.name.trim() || row.amount || row.price) ? rowError(row, rows) : null;
              return (
                <tr key={row.key} className={cn("border-t border-border align-top", problem && "bg-danger-bg")}>
                  <td className="px-3 py-2">
                    <Input
                      aria-label={`Ingredient ${index + 1}`}
                      list={`${id}-names`}
                      maxLength={60}
                      value={row.name}
                      onChange={(e) => update(row.key, { name: e.target.value })}
                      placeholder="e.g. Bread flour"
                      className="h-10"
                    />
                    {problem && <span className="mt-1 block text-label text-destructive">{problem}</span>}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex gap-1.5">
                      <Input
                        aria-label={`Pack size ${index + 1}`}
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="any"
                        value={row.amount}
                        onChange={(e) => update(row.key, { amount: e.target.value })}
                        placeholder="1"
                        className="h-10 w-24"
                      />
                      <NativeSelect
                        aria-label={`Unit ${index + 1}`}
                        value={row.unit}
                        onChange={(e) => update(row.key, { unit: e.target.value as PriceUnit })}
                        wrapperClassName="w-24"
                      >
                        {PRICE_UNITS.map((u) => (
                          <NativeSelectOption key={u.value} value={u.value}>
                            {u.label}
                          </NativeSelectOption>
                        ))}
                      </NativeSelect>
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <Input
                      aria-label={`Pack price ${index + 1}`}
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="0.01"
                      value={row.price}
                      onChange={(e) => update(row.key, { price: e.target.value })}
                      placeholder="0.00"
                      className="h-10 w-28"
                    />
                  </td>
                  <td className="px-3 py-2 pt-4 text-label text-muted-foreground tabular">
                    {perUnitText(Number(row.amount), Number(row.price), row.unit) ?? "—"}
                  </td>
                  <td className="px-1 py-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-touch"
                      aria-label={`Remove ${row.name.trim() || `row ${index + 1}`}`}
                      onClick={() =>
                        setRows((all) => (all.length > 1 ? all.filter((r) => r.key !== row.key) : [toRow()]))
                      }
                    >
                      <Trash2Icon aria-hidden="true" />
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button type="button" variant="outline" size="pill" onClick={() => setRows((all) => [...all, toRow()])}>
          <PlusIcon aria-hidden="true" />
          Add ingredient
        </Button>
        <div className="flex flex-wrap items-center gap-3">
          <p
            role={message ? (message.error ? "alert" : "status") : undefined}
            className={cn("m-0 text-label", message?.error ? "text-destructive" : "text-foreground-2")}
          >
            {message?.text}
          </p>
          <Button type="submit" size="pill" disabled={saving}>
            {saving ? "Saving…" : "Save prices"}
          </Button>
        </div>
      </div>
    </form>
  );
}
