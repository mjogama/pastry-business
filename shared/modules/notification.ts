// Contract for /api/v1/notifications and the owner's real-time socket. The server's Zod schemas are checked against these types.

export interface NotificationItem {
  /** As on the order, with the size, e.g. `Ube Cake (Large)`. */
  productName: string;
  /** Integer 1–50. */
  quantity: number;
}

/** One placed pre-order, as the owner sees it in the CMS. Copied from the order when it was placed. */
export interface Notification {
  id: string;
  /** The order it was made for; missing once that order was deleted. */
  preOrderId?: string;
  customerName: string;
  items: NotificationItem[];
  /** PHP: the sum of each line's price × quantity. */
  total: number;
  /** ISO 8601 timestamp; missing while unread. */
  readAt?: string;
  /** ISO 8601 timestamp. */
  createdAt: string;
}

/** `POST /notifications/read` and `POST /notifications/delete`: the selected cards, 1–200 ids. */
export interface NotificationIdsInput {
  ids: string[];
}

/** Socket.IO events the server sends to signed-in owners. */
export interface NotificationServerEvents {
  "notification:created": (notification: Notification) => void;
  "notification:updated": (notification: Notification) => void;
  "notification:deleted": (payload: { id: string }) => void;
}

