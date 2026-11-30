import type { PrepList } from "@common/modules/costing";
import type { BusinessSettings } from "@common/modules/menu";
import type {
  CreatePreOrderInput,
  FullDays,
  ListPreOrdersQuery,
  PreOrder,
  PreOrderLookup,
  UpdatePreOrderSettingsInput,
  UpdatePreOrderStatusInput,
} from "@common/modules/pre-order";

import { normalizeSettings } from "@/features/menu/lib/normalize";
import { api } from "@/lib/api/client";

/** POST /pre-orders (public). */
export const createPreOrder = (input: CreatePreOrderInput) => api.post<PreOrder>("/pre-orders", input);

/** GET /pre-orders (owner), fresh on every call. */
export const listPreOrders = (query: ListPreOrdersQuery = {}) =>
  api.get<PreOrder[]>("/pre-orders", { query: { ...query }, cache: "no-store" });

/** PATCH /pre-orders/:id/status (owner). */
export const updatePreOrderStatus = (id: string, input: UpdatePreOrderStatusInput) =>
  api.patch<PreOrder>(`/pre-orders/${id}/status`, input);

/** DELETE /pre-orders/:id (owner); cancelled orders only. */
export const deletePreOrder = (id: string) => api.delete<null>(`/pre-orders/${id}`);

/** GET /menu/settings, fresh (the CMS switch must show the saved value). */
export const getPreOrderSettings = async () =>
  normalizeSettings(await api.get<BusinessSettings>("/menu/settings", { cache: "no-store" }));

/** PUT /menu/settings/pre-orders (owner): the switch, hand-over days, cut-off and time. */
export const savePreOrderSettings = async (input: UpdatePreOrderSettingsInput) =>
  normalizeSettings(await api.put<BusinessSettings>("/menu/settings/pre-orders", input));

/** POST /pre-orders/:id/email (owner): sends the email for the order's current status again. */
export const resendPreOrderEmail = (id: string) => api.post<PreOrder>(`/pre-orders/${id}/email`, {});

/** GET /pre-orders/full-days (public): hand-over days that reached the owner's daily limit. */
export const getFullDays = async () =>
  (await api.get<FullDays>("/pre-orders/full-days", { cache: "no-store" })).days ?? [];

/** GET /pre-orders/lookup/:code (public): a customer's own order, without contact details. */
export const lookupPreOrder = (code: string) =>
  api.get<PreOrderLookup>(`/pre-orders/lookup/${encodeURIComponent(code)}`, { cache: "no-store" });

/** GET /costing/prep?date= (owner): ingredients for a hand-over day's new and confirmed orders. */
export const getPrepList = (date: string) => api.get<PrepList>("/costing/prep", { query: { date }, cache: "no-store" });
