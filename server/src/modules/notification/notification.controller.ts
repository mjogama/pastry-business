import type { Response } from "express";

import { sendSuccess } from "@shared/http/response";
import type { NotificationService } from "./notification.service";
import type { ValidatedRequest } from "@shared/middlewares/validate";
import type {
  readNotificationsSchemas,
  deleteNotificationsSchemas,
  readNotificationSchemas,
  listNotificationsSchemas,
  deleteNotificationSchemas,
} from "./notification.schema";

export class NotificationController {
  constructor(private readonly service: NotificationService) {}

  list = async (_req: ValidatedRequest<typeof listNotificationsSchemas>, res: Response) => {
    const notifications = await this.service.list();
    sendSuccess(res, { message: "Notifications retrieved", data: notifications });
  };

  markRead = async (req: ValidatedRequest<typeof readNotificationSchemas>, res: Response) => {
    const notification = await this.service.markRead(req.params.id);
    sendSuccess(res, { message: "Notification read", data: notification });
  };

  markManyRead = async (req: ValidatedRequest<typeof readNotificationsSchemas>, res: Response) => {
    const notifications = await this.service.markManyRead(req.body.ids);
    sendSuccess(res, { message: "Notifications read", data: notifications });
  };

  deleteMany = async (req: ValidatedRequest<typeof deleteNotificationsSchemas>, res: Response) => {
    const ids = await this.service.deleteMany(req.body.ids);
    sendSuccess(res, { message: "Notifications deleted", data: { ids } });
  };

  delete = async (req: ValidatedRequest<typeof deleteNotificationSchemas>, res: Response) => {
    await this.service.delete(req.params.id);
    sendSuccess(res, { message: "Notification deleted", data: null });
  };
}
