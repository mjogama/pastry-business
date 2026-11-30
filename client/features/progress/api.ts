import type { SalesSummary, SalesSummaryQuery } from "@common/modules/sales-entry";

import { api } from "@/lib/api/client";

/** GET /sales-entries/summary: totals per day, product and weekday, worked out by the server. */
export const getSalesSummary = (query: SalesSummaryQuery) =>
  api.get<SalesSummary>("/sales-entries/summary", { query: { ...query }, cache: "no-store" });
