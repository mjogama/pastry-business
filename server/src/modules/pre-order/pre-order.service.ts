import { randomInt } from "node:crypto";

import { logger } from "@shared/logger";
import type { Product } from "@common/modules/product";
import { DEFAULT_SETTINGS } from "../menu/menu.service";
import type { BusinessSettings } from "@common/modules/menu";
import type { MenuRepository } from "../menu/menu.repository";
import type { PreOrderRepository } from "./pre-order.repository";
import { orderTotal, type PreOrderMailer } from "./pre-order.mailer";
import type { ProductsRepository } from "../products/products.repository";
import type { PreOrderNotifier } from "../notification/notification.service";
import { BadRequestError, ConflictError, NotFoundError } from "@shared/errors/AppError";
import type {
  DayKey,
  FullDays,
  PreOrder,
  PreOrderItem,
  PreOrderLookup,
  PreOrderEmailKind,
  ListPreOrdersQuery,
  CreatePreOrderInput,
  UpdatePreOrderStatusInput,
} from "./pre-order.schema";

/** Manila is UTC+8 all year (no daylight saving). */
const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** How far ahead a hand-over day can be. */
export const MAX_DAYS_AHEAD = 14;

/** No 0/O or 1/I, so a code read aloud or copied by hand is never ambiguous. */
const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

const manilaNow = (now: Date) => new Date(now.getTime() + MANILA_OFFSET_MS).toISOString();

export const addDays = (day: DayKey, days: number): DayKey =>
  new Date(new Date(`${day}T00:00:00Z`).getTime() + days * DAY_MS).toISOString().slice(0, 10);

/** 0 (Sunday) to 6 (Saturday). */
export const weekdayOf = (day: DayKey) => new Date(`${day}T00:00:00Z`).getUTCDay();

const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** `Thursdays`, `Tuesdays and Thursdays`. */
const daysText = (days: number[]) => {
  const names = days.map((d) => `${WEEKDAY_NAMES[d]}s`);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : (names[0] ?? "");
};

/** The product's price per piece on `day`: the sale applies while `day` ≤ `discountEndsAt` (as on the menu). */
export const priceOn = (product: Pick<Product, "price" | "discountPrice" | "discountEndsAt">, day: DayKey) => {
  const { price, discountPrice, discountEndsAt } = product;
  const onSale =
    discountPrice != null && discountPrice > 0 && discountPrice < price && (!discountEndsAt || day <= discountEndsAt);
  return onSale ? Math.round((price - discountPrice) * 100) / 100 : price;
};

const newCode = () => Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");

export class PreOrderService {
  constructor(
    private readonly repository: PreOrderRepository,
    private readonly products: Pick<ProductsRepository, "findById">,
    private readonly settings: Pick<MenuRepository, "findSettings">,
    private readonly mailer: PreOrderMailer,
    private readonly notifier: PreOrderNotifier,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  list(query: ListPreOrdersQuery = {}): Promise<PreOrder[]> {
    return this.repository.findAll(query);
  }

  async getById(id: string): Promise<PreOrder> {
    const order = await this.repository.findById(id);
    if (!order) throw new NotFoundError(`Pre-order ${id} not found`);
    return order;
  }

  async create({ website, items, ...input }: CreatePreOrderInput): Promise<PreOrder> {
    if (website) throw new BadRequestError("Your pre-order couldn’t be sent.");
    const settings = (await this.settings.findSettings()) ?? DEFAULT_SETTINGS;
    if (!settings.preOrdersOpen) throw new ConflictError("We’re not taking pre-orders right now.");
    this.assertPickupDate(input.pickupDate, settings);

    const order = await this.repository.create(
      {
        ...input,
        note: input.note ?? "",
        code: await this.uniqueCode(),
        items: await this.priceItems(items, input.pickupDate),
      },
      settings.preOrderDailyLimit,
    );
    if (!order) throw new ConflictError("That day is full. Please pick another day.");
    // Emails go out after the response; how the customer's went is saved on the order.
    void this.emailCustomer("placed", order, settings);
    void this.mailer.sendOwnerAlert(order, settings);
    // The order is saved, so a failed notification must not fail the customer's request.
    await this.notifier
      .preOrderPlaced(order)
      .catch((error: unknown) => logger.error({ err: error, code: order.code }, "Pre-order notification failed"));
    return order;
  }

  async updateStatus(id: string, { status, reason }: UpdatePreOrderStatusInput): Promise<PreOrder> {
    const current = await this.getById(id);
    const allowedFrom = { confirmed: ["pending"], completed: ["confirmed"], cancelled: ["pending", "confirmed"] }[
      status
    ];
    if (!allowedFrom.includes(current.status)) {
      throw new ConflictError(`A ${current.status} pre-order can’t be ${status}.`);
    }

    const updated =
      status === "completed"
        ? await this.repository.complete(id, {
            date: this.completionDate(current.pickupDate),
            title: `Pre-order ${current.code}`,
            note: [current.customerName, current.handoff].filter(Boolean).join(" · "),
          })
        : await this.repository.setStatus(id, current.status, status, reason || undefined);
    if (!updated) throw new ConflictError("This pre-order was just changed. Reload and try again.");

    if (status === "completed") return updated;
    const settings = (await this.settings.findSettings()) ?? DEFAULT_SETTINGS;
    return this.emailCustomer(status, updated, settings);
  }

  /** Sends the email for the order's current status again (not for handed-over orders). */
  async resendEmail(id: string): Promise<PreOrder> {
    const order = await this.getById(id);
    if (order.status === "completed") throw new ConflictError("A handed-over pre-order has no email to send.");
    const settings = (await this.settings.findSettings()) ?? DEFAULT_SETTINGS;
    const kind = order.status === "pending" ? "placed" : order.status;
    const updated = await this.emailCustomer(kind, order, settings);
    if (updated.lastEmail?.status === "skipped") throw new ConflictError("Emails aren’t set up on the server.");
    return updated;
  }

  /** Hand-over days from today on that reached the daily limit. */
  async fullDays(): Promise<FullDays> {
    const settings = (await this.settings.findSettings()) ?? DEFAULT_SETTINGS;
    if (settings.preOrderDailyLimit === undefined) return { days: [] };
    const today = manilaNow(this.clock()).slice(0, 10);
    return { days: await this.repository.fullDays(today, settings.preOrderDailyLimit) };
  }

  /** What the customer sees on `/order/<code>`: no email, number or note. */
  async lookup(code: string): Promise<PreOrderLookup> {
    const order = await this.repository.findByCode(code);
    if (!order) throw new NotFoundError("No pre-order with that code.");
    const settings = (await this.settings.findSettings()) ?? DEFAULT_SETTINGS;
    return {
      code: order.code,
      firstName: order.customerName.trim().split(/\s+/)[0] ?? "",
      pickupDate: order.pickupDate,
      status: order.status,
      ...(order.status === "cancelled" && order.cancelReason && { cancelReason: order.cancelReason }),
      items: order.items.map(({ productName, price, quantity }) => ({ productName, price, quantity })),
      total: orderTotal(order),
      handoffTime: settings.preOrderHandoffTime,
    };
  }

  /** Emails the customer and saves how it went; returns the order with `lastEmail`. */
  private async emailCustomer(kind: PreOrderEmailKind, order: PreOrder, settings: BusinessSettings) {
    const status = await this.mailer.send(kind, order, settings);
    try {
      return (await this.repository.setEmail(order.id, kind, status)) ?? order;
    } catch (error) {
      logger.error({ err: error, code: order.code }, "Couldn’t save the pre-order email status");
      return order;
    }
  }

  /**
   * The Sales Tracker entry's date: the hand-over day (at noon, or now when that is today), so a late click
   * doesn't move the sale. An order completed before its day is dated now, as entries can't be in the future.
   */
  private completionDate(pickupDate: DayKey) {
    const now = manilaNow(this.clock()).slice(0, 16);
    const today = now.slice(0, 10);
    if (pickupDate < today) return `${pickupDate}T12:00`;
    return now;
  }

  async delete(id: string): Promise<void> {
    const order = await this.getById(id);
    if (order.status !== "cancelled") throw new ConflictError("Only a cancelled pre-order can be deleted.");
    await this.repository.delete(id);
  }

  /** One of the owner's selling weekdays, before its cut-off (day and time, Manila), up to `MAX_DAYS_AHEAD` days ahead. */
  private assertPickupDate(day: DayKey, { preOrderDays, preOrderCutoffDays, preOrderCutoffTime }: BusinessSettings) {
    if (!preOrderDays.includes(weekdayOf(day))) {
      throw new BadRequestError(`We only hand over pre-orders on ${daysText(preOrderDays)}.`);
    }
    const now = manilaNow(this.clock()).slice(0, 16);
    if (now >= `${addDays(day, -preOrderCutoffDays)}T${preOrderCutoffTime}`) {
      throw new BadRequestError("Orders for that day are closed. Please pick the next one.");
    }
    if (day > addDays(now.slice(0, 10), MAX_DAYS_AHEAD)) {
      throw new BadRequestError(`Pick a day within the next ${MAX_DAYS_AHEAD} days.`);
    }
  }

  /** Merges repeated products (and sizes) and copies each one's name and price on the hand-over day. */
  private async priceItems(items: CreatePreOrderInput["items"], day: DayKey): Promise<PreOrderItem[]> {
    const lines = new Map<string, { productId: string; variant: string | undefined; quantity: number }>();
    for (const { productId, variant, quantity } of items) {
      const key = `${productId}\u0000${variant?.toLowerCase() ?? ""}`;
      lines.set(key, { productId, variant, quantity: (lines.get(key)?.quantity ?? 0) + quantity });
    }
    const priced: PreOrderItem[] = [];
    for (const { productId, variant, quantity } of lines.values()) {
      const product = await this.products.findById(productId);
      if (!product || product.isArchived) throw new BadRequestError("An item in your bag is no longer on the menu.");
      const size = this.pickSize(product, variant);
      const name = size ? `${product.name} (${size.name})` : product.name;
      if (!(size ?? product).isAvailable) throw new BadRequestError(`${name} is out of stock right now.`);
      if (quantity > 50) throw new BadRequestError(`At most 50 of ${name}.`);
      const price = size
        ? priceOn({ ...size, ...(product.discountEndsAt && { discountEndsAt: product.discountEndsAt }) }, day)
        : priceOn(product, day);
      priced.push({ productId, productName: name, price, quantity });
    }
    return priced;
  }

  /** The size asked for: required when the product has sizes, refused when it has none. */
  private pickSize(product: Product, variant: string | undefined) {
    const sizes = product.variants ?? [];
    if (sizes.length === 0) {
      if (variant !== undefined) throw new BadRequestError(`${product.name} doesn’t come in sizes.`);
      return undefined;
    }
    if (variant === undefined) throw new BadRequestError(`Pick a size for ${product.name}.`);
    const size = sizes.find((v) => v.name.toLowerCase() === variant.toLowerCase());
    if (!size) throw new BadRequestError(`${product.name} no longer comes in ${variant}.`);
    return size;
  }

  private async uniqueCode(): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = newCode();
      if (!(await this.repository.codeExists(code))) return code;
    }
    throw new ConflictError("Couldn’t place the pre-order. Please try again.");
  }
}
