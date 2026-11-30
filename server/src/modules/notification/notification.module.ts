import type { Router } from "express";

import { NotificationRouter } from "./notification.routes";
import { NotificationController } from "./notification.controller";
import { type Publish, NotificationService } from "./notification.service";
import { type NotificationRepository, PrismaNotificationRepository } from "./notification.repository";

interface NotificationModuleDependencies {
  repository?: NotificationRepository;
  publish?: Publish;
}

export class NotificationModule {
  readonly service: NotificationService;
  readonly router: Router;

  constructor({ repository = new PrismaNotificationRepository(), publish }: NotificationModuleDependencies = {}) {
    this.service = new NotificationService(repository, publish);
    this.router = new NotificationRouter(new NotificationController(this.service)).router;
  }
}
