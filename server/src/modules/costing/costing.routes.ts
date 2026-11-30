import { Router } from "express";

import { validate } from "@shared/middlewares/validate";
import type { CostingController } from "./costing.controller";
import { requireAuth } from "@shared/middlewares/requireAuth";
import {
  saveSheetSchemas,
  prepListSchemas,
  listNotesSchemas,
  createNoteSchemas,
  deleteNoteSchemas,
  updateNoteSchemas,
  linkProductRecipeSchemas,
  unlinkProductRecipeSchemas,
  saveIngredientPricesSchemas,
} from "./costing.schema";

export class CostingRouter {
  readonly router: Router = Router();

  constructor(controller: CostingController) {
    // Every route is the owner's: costs, margins and notes are private.
    this.router.get("/overview", requireAuth, controller.overview);
    this.router.put("/ingredients", requireAuth, validate(saveIngredientPricesSchemas), controller.savePrices);
    this.router.put("/products/:productId", requireAuth, validate(linkProductRecipeSchemas), controller.linkProduct);
    this.router.delete(
      "/products/:productId",
      requireAuth,
      validate(unlinkProductRecipeSchemas),
      controller.unlinkProduct,
    );
    this.router.get("/prep", requireAuth, validate(prepListSchemas), controller.prep);
    this.router.get("/notes", requireAuth, validate(listNotesSchemas), controller.listNotes);
    this.router.post("/notes", requireAuth, validate(createNoteSchemas), controller.createNote);
    this.router.put("/notes/:id", requireAuth, validate(updateNoteSchemas), controller.updateNote);
    this.router.delete("/notes/:id", requireAuth, validate(deleteNoteSchemas), controller.deleteNote);
    this.router.get("/sheet", requireAuth, controller.sheet);
    this.router.put("/sheet", requireAuth, validate(saveSheetSchemas), controller.saveSheet);
  }
}
