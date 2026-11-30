import type { PriceUnit } from "@common/modules/costing";

export const PRICE_UNITS: { value: PriceUnit; label: string }[] = [
  { value: "g", label: "g" },
  { value: "kg", label: "kg" },
  { value: "mg", label: "mg" },
  { value: "ml", label: "ml" },
  { value: "l", label: "L" },
  { value: "tsp", label: "tsp" },
  { value: "tbsp", label: "tbsp" },
  { value: "c", label: "cup" },
  { value: "pc", label: "pc" },
];

const peso = new Intl.NumberFormat("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const percent = new Intl.NumberFormat("en-PH", { style: "percent", maximumFractionDigits: 0 });

/** `₱4.50`: costs keep their centavos. */
export const formatCost = (value: number) => `₱${peso.format(value)}`;

/** Profit share of the selling price: `63%`. */
export const marginText = (price: number, cost: number) => (price > 0 ? percent.format((price - cost) / price) : "—");

/** `₱0.06 per g` for a pack, or null while the row is incomplete. */
export const perUnitText = (amount: number, price: number, unit: PriceUnit) => {
  if (!(amount > 0) || !(price > 0)) return null;
  const label = PRICE_UNITS.find((u) => u.value === unit)?.label ?? unit;
  const each = price / amount;
  return `₱${each < 0.1 ? each.toFixed(4).replace(/0+$/, "") : peso.format(each)} per ${label}`;
};
