import db from "@app/config/db";
import { notificationItemsSchema } from "./notification.schema";
import type { Notification, NotificationItem } from "./notification.schema";
import type { Prisma, Notification as NotificationRow } from "../../generated/prisma/client";

/** The newest this many are listed; older ones stay in the database. */
export const LIST_LIMIT = 200;

const toNotification = (row: NotificationRow): Notification => ({
  id: row.id,
  ...(row.preOrderId !== null && { preOrderId: row.preOrderId }),
  customerName: row.customerName,
  items: notificationItemsSchema.parse(row.items),
  total: row.total.toNumber(),
  ...(row.readAt !== null && { readAt: row.readAt.toISOString() }),
  createdAt: row.createdAt.toISOString(),
});

export interface NewNotification {
  preOrderId: string;
  customerName: string;
  items: NotificationItem[];
  total: number;
}

export interface NotificationRepository {
  /** Newest first, at most `LIST_LIMIT`. */
  findAll(): Promise<Notification[]>;
  /** One per order: a second call for the same order returns the first notification and null as `created`. */
  createForOrder(input: NewNotification): Promise<{ notification: Notification; created: boolean }>;
  /** Sets `readAt` (kept if already read); null when it doesn't exist. */
  markRead(id: string): Promise<Notification | null>;
  /** False when it didn't exist. */
  delete(id: string): Promise<boolean>;
  /** Marks these read (read ones keep their time); returns the ones that exist. */
  markManyRead(ids: string[]): Promise<Notification[]>;
  /** Deletes these; returns the ids that existed. */
  deleteMany(ids: string[]): Promise<string[]>;
}

export class PrismaNotificationRepository implements NotificationRepository {
  async findAll(): Promise<Notification[]> {
    const rows = await db.notification.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: LIST_LIMIT,
    });
    return rows.map(toNotification);
  }

  async createForOrder({ preOrderId, customerName, items, total }: NewNotification) {
    const existing = await db.notification.findUnique({ where: { preOrderId } });
    if (existing) {
      return {
        notification: toNotification(existing),
        created: false,
      };
    }
    const row = await db.notification.create({
      data: { preOrderId, customerName, items: items as unknown as Prisma.InputJsonArray, total },
    });
    return { notification: toNotification(row), created: true };
  }

  async markRead(id: string): Promise<Notification | null> {
    await db.notification.updateMany({
      where: { id, readAt: null },
      data: { readAt: new Date() },
    });
    const row = await db.notification.findUnique({
      where: { id },
    });
    return row && toNotification(row);
  }

  async markManyRead(ids: string[]): Promise<Notification[]> {
    await db.notification.updateMany({ where: { id: { in: ids }, readAt: null }, data: { readAt: new Date() } });
    const rows = await db.notification.findMany({ where: { id: { in: ids } } });
    return rows.map(toNotification);
  }

  async deleteMany(ids: string[]): Promise<string[]> {
    return db.$transaction(async (tx) => {
      const found = await tx.notification.findMany({ where: { id: { in: ids } }, select: { id: true } });
      await tx.notification.deleteMany({ where: { id: { in: found.map((row) => row.id) } } });
      return found.map((row) => row.id);
    });
  }

  async delete(id: string): Promise<boolean> {
    const { count } = await db.notification.deleteMany({
      where: { id },
    });
    return count > 0;
  }
}
