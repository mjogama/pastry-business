import Link from "next/link";

import { formatPeso } from "@/features/sales-tracker/lib/money";

import type { ProductTotal, ProfitTotal } from "../lib/progress";

const percent = new Intl.NumberFormat("en-PH", { style: "percent", maximumFractionDigits: 0 });

/** `Cost ₱27 · profit ₱45 (63%)`, from the ingredient costs on the Costing page. */
const profitText = (revenue: number, cost: number) =>
  `Cost ${formatPeso(cost)} · profit ${formatPeso(Math.round((revenue - cost) * 100) / 100)}${
    revenue > 0 ? ` (${percent.format((revenue - cost) / revenue)})` : ""
  }`;

/**
 * Products ranked by revenue: name and quantity on top, a 10px bar (4px rounded end, square at the
 * start) under it in `--chart-1`, the amount at the right. Every value is printed, so no tooltip is needed.
 */
export function TopProducts({ products, profit }: { products: ProductTotal[]; profit: ProfitTotal }) {
  const max = Math.max(0, ...products.map((product) => product.revenue));
  if (!products.length) return <p className="m-0 text-body text-muted-foreground">No products sold in this range.</p>;
  return (
    <div className="flex flex-col gap-4">
      <ol className="m-0 flex list-none flex-col gap-3.5 p-0">
        {products.map((product) => (
          <li key={product.productName} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3 text-body">
              <span className="min-w-0 truncate font-medium text-foreground">
                {product.productName}
                <span className="ml-2 font-normal text-muted-foreground tabular">× {product.quantity}</span>
              </span>
              <span className="shrink-0 font-semibold text-foreground tabular">{formatPeso(product.revenue)}</span>
            </div>
            <div aria-hidden="true" className="h-2.5 w-full">
              <div
                className="h-full rounded-r-tag bg-chart-1"
                style={{ width: `${max > 0 ? Math.max(1, (product.revenue / max) * 100) : 0}%` }}
              />
            </div>
            {product.cost !== undefined && (
              <p className="m-0 text-label text-muted-foreground tabular">
                {profitText(product.revenue, product.cost)}
              </p>
            )}
          </li>
        ))}
      </ol>
      <p className="m-0 border-t border-border pt-3 text-label text-muted-foreground">
        {profit.costed > 0 ? (
          <>
            <span className="font-semibold text-foreground tabular">{profitText(profit.revenue, profit.cost)}</span> on{" "}
            {profit.costed} of {profit.sold} products sold.{" "}
          </>
        ) : (
          "No ingredient costs yet. "
        )}
        <Link href="/costing" className="font-medium text-honey underline-offset-4 hover:underline">
          Costing
        </Link>{" "}
        links products to recipes and ingredient prices.
      </p>
    </div>
  );
}
