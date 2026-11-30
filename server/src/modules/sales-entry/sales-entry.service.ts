import type { SalesEntryRepository } from "./sales-entry.repository";
import { BadRequestError, NotFoundError } from "@shared/errors/AppError";
import type {
  DayKey,
  SalesEntry,
  SalesSummary,
  LocalDateTime,
  ProductSuggestion,
  CreateSalesEntryInput,
  UpdateSalesEntryInput,
} from "./sales-entry.schema";

/** Manila is UTC+8 all year (no daylight saving). */
const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;

/** Allowance for a client clock running slightly ahead of the server's. */
const CLOCK_SKEW_MS = 5 * 60 * 1000;

export const manilaNow = (now: Date): LocalDateTime =>
  new Date(now.getTime() + MANILA_OFFSET_MS).toISOString().slice(0, 16);

/** Ingredient cost per piece by lowercased product name (with `name (size)` for sizes). */
export interface UnitCostSource {
  unitCosts(): Promise<Map<string, number>>;
}

const noCosts: UnitCostSource = { unitCosts: async () => new Map() };

const DAY_MS = 24 * 60 * 60 * 1000;

/** Calendar days per weekday (Sunday first) from `from` to `to`, both inclusive. */
export const weekdayCounts = (from: DayKey, to: DayKey): number[] => {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  const start = new Date(`${from}T00:00:00Z`).getTime();
  const days = Math.round((new Date(`${to}T00:00:00Z`).getTime() - start) / DAY_MS) + 1;
  const first = new Date(start).getUTCDay();
  for (let weekday = 0; weekday < 7; weekday++) {
    const offset = (weekday - first + 7) % 7;
    counts[weekday] = offset < days ? Math.floor((days - 1 - offset) / 7) + 1 : 0;
  }
  return counts;
};

const cents = (value: number) => Math.round(value * 100) / 100;

export class SalesEntryService {
  constructor(
    private readonly repository: SalesEntryRepository,
    private readonly clock: () => Date = () => new Date(),
    private readonly costs: UnitCostSource = noCosts,
  ) {}

  /** Totals per day, product and weekday for the Progress page, worked out in the database. */
  async summary(from: DayKey, to: DayKey): Promise<SalesSummary> {
    const [{ days, products }, unitCosts] = await Promise.all([
      this.repository.summarize(from, to),
      this.costs.unitCosts(),
    ]);
    const counts = weekdayCounts(from, to);
    const revenue = [0, 0, 0, 0, 0, 0, 0];
    for (const day of days) {
      const weekday = new Date(`${day.day}T00:00:00Z`).getUTCDay();
      revenue[weekday] = (revenue[weekday] ?? 0) + day.revenue;
    }
    return {
      from,
      to,
      days,
      products: products.map((product) => {
        const unitCost = unitCosts.get(product.productName.trim().toLowerCase());
        return unitCost === undefined ? product : { ...product, cost: cents(unitCost * product.quantity) };
      }),
      weekdays: counts.map((count, weekday) => ({ weekday, revenue: cents(revenue[weekday] ?? 0), days: count })),
    };
  }

  list(from?: DayKey, to?: DayKey): Promise<SalesEntry[]> {
    return this.repository.findAll(from, to);
  }

  async getById(id: string): Promise<SalesEntry> {
    const entry = await this.repository.findById(id);
    if (!entry) throw new NotFoundError(`Sales entry ${id} not found`);
    return entry;
  }

  /** Each product name (matched case-insensitively) with the price from its most recent entry, sorted by name. */
  async productSuggestions(): Promise<ProductSuggestion[]> {
    const latest = new Map<string, ProductSuggestion>();
    for (const { productName, price } of await this.repository.findProductSales()) {
      const key = productName.toLowerCase();
      if (!latest.has(key)) latest.set(key, { productName, price });
    }
    return [...latest.values()].sort((a, b) => a.productName.localeCompare(b.productName));
  }

  async create(input: CreateSalesEntryInput): Promise<SalesEntry> {
    this.assertNotFuture(input.date);
    return this.repository.create(input);
  }

  async update(id: string, input: UpdateSalesEntryInput): Promise<SalesEntry> {
    await this.getById(id);
    this.assertNotFuture(input.date);
    return this.repository.update(id, input);
  }

  async delete(id: string): Promise<void> {
    await this.getById(id);
    await this.repository.delete(id);
  }

  private assertNotFuture(date: LocalDateTime) {
    const latestAllowed = manilaNow(new Date(this.clock().getTime() + CLOCK_SKEW_MS));
    if (date > latestAllowed) throw new BadRequestError("The date can’t be in the future.");
  }
}
