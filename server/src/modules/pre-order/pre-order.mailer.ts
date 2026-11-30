import { env } from "@app/config/env";
import { logger } from "@shared/logger";
import type { BusinessSettings } from "@common/modules/menu";
import type { PreOrder, PreOrderEmailKind, PreOrderEmailStatus } from "./pre-order.schema";

export type { PreOrderEmailKind, PreOrderEmailStatus } from "./pre-order.schema";

export interface PreOrderMailer {
  /** Emails the customer. Never throws: a failure is logged and returned as `failed`. */
  send(kind: PreOrderEmailKind, order: PreOrder, settings: BusinessSettings): Promise<PreOrderEmailStatus>;
  /** Tells the owner (`OWNER_EMAIL`) about a new order. Never throws. */
  sendOwnerAlert(order: PreOrder, settings: BusinessSettings): Promise<PreOrderEmailStatus>;
}

/** The customer's order status page, on the first site origin. */
export const orderStatusUrl = (code: string, base = env.BASE_URL[0] ?? "") =>
  `${base.replace(/\/$/, "")}/order/${code}`;

const peso = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });

const dayText = (day: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" }).format(
    new Date(`${day}T00:00:00Z`),
  );

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);

export const orderTotal = (order: Pick<PreOrder, "items">) =>
  Math.round(order.items.reduce((sum, item) => sum + item.price * item.quantity, 0) * 100) / 100;

/** Subject and HTML body for one email. Exported for tests. */
export const renderPreOrderEmail = (
  kind: PreOrderEmailKind,
  order: PreOrder,
  { businessName, preOrderHandoffTime }: Pick<BusinessSettings, "businessName" | "preOrderHandoffTime">,
) => {
  const day = dayText(order.pickupDate);
  const when = preOrderHandoffTime ? ` · ${escapeHtml(preOrderHandoffTime)}` : "";
  const onTime = preOrderHandoffTime
    ? ` We’re only there ${escapeHtml(preOrderHandoffTime)}, so please come on time.`
    : "";
  const heading = {
    placed: `We got your pre-order for ${day}`,
    confirmed: `Your pre-order for ${day} is confirmed`,
    cancelled: `Your pre-order for ${day} was cancelled`,
  }[kind];
  const message = {
    placed: `We’ll confirm it soon. You pay when we hand it over at school.${onTime}`,
    confirmed: `We’ll bake it for you and hand it over at school. Please have ${peso.format(orderTotal(order))} ready.${onTime}`,
    cancelled: order.cancelReason
      ? `Reason: ${escapeHtml(order.cancelReason)}`
      : "Sorry about that. You can place a new pre-order on our menu anytime.",
  }[kind];
  const html = `<div style="font-family:system-ui,sans-serif;color:#2b2118;max-width:520px">
<h2 style="margin:0 0 8px">${escapeHtml(heading)}</h2>
<p style="margin:0 0 16px">Hi ${escapeHtml(order.customerName)}, ${message}</p>
<p style="margin:0 0 8px"><strong>Order ${order.code}</strong> · ${escapeHtml(day)}${when}</p>
${itemsTable(order)}
<p style="margin:16px 0 0"><a href="${escapeHtml(orderStatusUrl(order.code))}" style="color:#7a5200">Check your order’s status</a></p>
<p style="margin:24px 0 0;color:#6b5d4f">${escapeHtml(businessName)}</p></div>`;
  return { subject: `${heading} · ${order.code}`, html };
};

const itemsTable = (order: PreOrder) => {
  const rows = order.items
    .map(
      (item) =>
        `<tr><td style="padding:4px 12px 4px 0">${item.quantity} × ${escapeHtml(item.productName)}</td><td style="padding:4px 0;text-align:right">${peso.format(item.price * item.quantity)}</td></tr>`,
    )
    .join("");
  return `<table style="border-collapse:collapse;width:100%">${rows}
<tr><td style="padding:8px 12px 0 0;border-top:1px solid #ddd"><strong>Total</strong></td><td style="padding:8px 0 0;border-top:1px solid #ddd;text-align:right"><strong>${peso.format(orderTotal(order))}</strong></td></tr></table>`;
};

/** The owner's "new pre-order" email. Exported for tests. */
export const renderOwnerAlert = (order: PreOrder) => {
  const day = dayText(order.pickupDate);
  const contact = [order.email, order.contactNumber].filter(Boolean).map(escapeHtml).join(" · ");
  const note = order.note ? `<p style="margin:0 0 12px">Note: ${escapeHtml(order.note)}</p>` : "";
  const html = `<div style="font-family:system-ui,sans-serif;color:#2b2118;max-width:520px">
<h2 style="margin:0 0 8px">New pre-order for ${escapeHtml(day)}</h2>
<p style="margin:0 0 12px"><strong>${escapeHtml(order.customerName)}</strong> · ${contact}</p>
${note}<p style="margin:0 0 8px"><strong>Order ${order.code}</strong></p>
${itemsTable(order)}</div>`;
  return { subject: `New pre-order ${order.code} · ${order.customerName} · ${day}`, html };
};

/** Sends through the Resend HTTP API. Skipped when `RESEND_API_KEY` or `EMAIL_FROM` is unset. */
export class ResendPreOrderMailer implements PreOrderMailer {
  constructor(
    private readonly apiKey = env.RESEND_API_KEY,
    private readonly from = env.EMAIL_FROM,
    private readonly owner = env.OWNER_EMAIL,
  ) {}

  send(kind: PreOrderEmailKind, order: PreOrder, settings: BusinessSettings): Promise<PreOrderEmailStatus> {
    return this.deliver(order.email, renderPreOrderEmail(kind, order, settings), { code: order.code, kind });
  }

  sendOwnerAlert(order: PreOrder): Promise<PreOrderEmailStatus> {
    if (!this.owner) return Promise.resolve("skipped");
    return this.deliver(this.owner, renderOwnerAlert(order), { code: order.code, kind: "owner" });
  }

  private async deliver(
    to: string,
    { subject, html }: { subject: string; html: string },
    log: { code: string; kind: string },
  ): Promise<PreOrderEmailStatus> {
    if (!this.apiKey || !this.from) return "skipped";
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: this.from, to: [to], subject, html }),
        signal: AbortSignal.timeout(10_000),
      });
      if (response.ok) return "sent";
      logger.warn({ status: response.status, ...log }, "Pre-order email was not sent");
    } catch (error) {
      logger.warn({ err: error, ...log }, "Pre-order email failed");
    }
    return "failed";
  }
}
