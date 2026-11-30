import type { Router } from "express";

import { CostingRouter } from "./costing.routes";
import { CostingService } from "./costing.service";
import { CostingController } from "./costing.controller";
import { type CostingRepository, PrismaCostingRepository } from "./costing.repository";

interface CostingModuleDependencies {
  repository?: CostingRepository;
}

export class CostingModule {
  readonly service: CostingService;
  readonly router: Router;

  constructor({ repository = new PrismaCostingRepository() }: CostingModuleDependencies = {}) {
    this.service = new CostingService(repository);
    this.router = new CostingRouter(new CostingController(this.service)).router;
  }
}
