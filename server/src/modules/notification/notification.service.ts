import { NotFoundError } from "@shared/errors/AppError";
import type { Notification } from "./notification.schema";
import type { PreOrder } from "@common/modules/pre-order";
import { emitToOwners } from "@shared/realtime/owner-socket";
import type { NotificationRepository } from "./notification.repository";
import type { NotificationServerEvents } from "@common/modules/notification";

/** What the pre-order service needs: tell the owner about a just-placed order. */
export interface PreOrderNotifier {
  preOrderPlaced(order: PreOrder): Promise<unknown>;
}

/** Sends a socket event to the owners; `emitToOwners` in the app, a spy in tests. */
export type Publish = (event: keyof NotificationServerEvents, payload: Notification | { id: string }) => void;

/** Cents, so ₱0.10 × 3 is ₱0.30 and not ₱0.30000000000000004. */
export const orderTotal = (items: PreOrder["items"]) =>
  items.reduce((cents, { price, quantity }) => cents + Math.round(price * 100) * quantity, 0) / 100;

export class NotificationService implements PreOrderNotifier {
  constructor(
    private readonly repository: NotificationRepository,
    private readonly publish: Publish = emitToOwners,
  ) {}

  list(): Promise<Notification[]> {
    return this.repository.findAll();
  }

  /**
   * Saves the notification for a just-placed order (its name, lines and total, as stored on the order) and
   * pushes it to every signed-in owner. Called once per order; a repeat call sends nothing new.
   */
  async preOrderPlaced(order: PreOrder): Promise<Notification> {
    const { notification, created } = await this.repository.createForOrder({
      preOrderId: order.id,
      customerName: order.customerName,
      items: order.items.map(({ productName, quantity }) => ({ productName, quantity })),
      total: orderTotal(order.items),
    });
    if (created) this.publish("notification:created", notification);
    return notification;
  }

  async markRead(id: string): Promise<Notification> {
    const notification = await this.repository.markRead(id);
    if (!notification) throw new NotFoundError(`Notification ${id} not found`);
    this.publish("notification:updated", notification);
    return notification;
  }

  async delete(id: string): Promise<void> {
    if (!(await this.repository.delete(id))) throw new NotFoundError(`Notification ${id} not found`);
    this.publish("notification:deleted", { id });
  }

  /** The selected cards. Ids already gone (deleted in another tab) are skipped, not an error. */
  async markManyRead(ids: string[]): Promise<Notification[]> {
    const notifications = await this.repository.markManyRead(ids);
    for (const notification of notifications) this.publish("notification:updated", notification);
    return notifications;
  }

  /** The selected cards; returns the ids that were deleted. Ids already gone are skipped. */
  async deleteMany(ids: string[]): Promise<string[]> {
    const deleted = await this.repository.deleteMany(ids);
    for (const id of deleted) this.publish("notification:deleted", { id });
    return deleted;
  }
}
