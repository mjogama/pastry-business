import { Router } from "express";

import { validate } from "@shared/middlewares/validate";
import { requireAuth } from "@shared/middlewares/requireAuth";
import type { NotificationController } from "./notification.controller";
import {
  readNotificationSchemas,
  readNotificationsSchemas,
  listNotificationsSchemas,
  deleteNotificationSchemas,
  deleteNotificationsSchemas,
} from "./notification.schema";

export class NotificationRouter {
  readonly router: Router = Router();

  constructor(controller: NotificationController) {
    // Every route is the owner's: notifications name customers.
    this.router.get("/", requireAuth, validate(listNotificationsSchemas), controller.list);
    this.router.post("/read", requireAuth, validate(readNotificationsSchemas), controller.markManyRead);
    this.router.post("/delete", requireAuth, validate(deleteNotificationsSchemas), controller.deleteMany);
    this.router.patch("/:id/read", requireAuth, validate(readNotificationSchemas), controller.markRead);
    this.router.delete("/:id", requireAuth, validate(deleteNotificationSchemas), controller.delete);
  }
}
