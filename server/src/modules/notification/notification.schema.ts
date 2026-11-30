import { z } from "zod";

import type { Notification, NotificationItem, NotificationIdsInput } from "@common/modules/notification";

export type { Notification, NotificationItem } from "@common/modules/notification";

export const notificationItemSchema = z.object({
  productName: z.string().min(1),
  quantity: z.number().int().min(1),
}) satisfies z.ZodType<NotificationItem>;

/** The stored `items` JSON, checked when read back. */
export const notificationItemsSchema = z.array(notificationItemSchema);

export const notificationSchema = z.object({
  id: z.uuid(),
  preOrderId: z.uuid().exactOptional(),
  customerName: z.string(),
  items: notificationItemsSchema,
  total: z.number().nonnegative(),
  readAt: z.iso.datetime().exactOptional(),
  createdAt: z.iso.datetime(),
}) satisfies z.ZodType<Notification>;

const idParams = z.object({ id: z.uuid() });

export const listNotificationsSchemas = {};

export const readNotificationSchemas = { params: idParams };

export const deleteNotificationSchemas = { params: idParams };

/** At most what one list shows; repeats are dropped. */
export const MAX_SELECTED = 200;

const idsBody = z.object({
  ids: z
    .array(z.uuid())
    .min(1)
    .max(MAX_SELECTED)
    .transform((ids) => [...new Set(ids)]),
}) satisfies z.ZodType<NotificationIdsInput, unknown>;

export const readNotificationsSchemas = { body: idsBody };

export const deleteNotificationsSchemas = { body: idsBody };
