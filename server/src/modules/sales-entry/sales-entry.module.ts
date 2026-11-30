import type { Router } from "express";

import { SalesEntryRouter } from "./sales-entry.routes";
import { CostingModule } from "../costing/costing.module";
import { SalesEntryService } from "./sales-entry.service";
import type { UnitCostSource } from "./sales-entry.service";
import { SalesEntryController } from "./sales-entry.controller";
import { type SalesEntryRepository, PrismaSalesEntryRepository } from "./sales-entry.repository";

interface SalesEntryModuleDependencies {
  repository?: SalesEntryRepository;
  costs?: UnitCostSource;
}

export class SalesEntryModule {
  readonly service: SalesEntryService;
  readonly router: Router;

  constructor({
    repository = new PrismaSalesEntryRepository(),
    costs = new CostingModule().service,
  }: SalesEntryModuleDependencies = {}) {
    this.service = new SalesEntryService(repository, undefined, costs);
    this.router = new SalesEntryRouter(new SalesEntryController(this.service)).router;
  }
}
