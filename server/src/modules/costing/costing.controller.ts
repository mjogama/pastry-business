import type { Request, Response } from "express";

import { sendSuccess } from "@shared/http/response";
import type { CostingService } from "./costing.service";
import type { ValidatedRequest } from "@shared/middlewares/validate";
import type {
  saveSheetSchemas,
  prepListSchemas,
  createNoteSchemas,
  deleteNoteSchemas,
  updateNoteSchemas,
  linkProductRecipeSchemas,
  unlinkProductRecipeSchemas,
  saveIngredientPricesSchemas,
} from "./costing.schema";

export class CostingController {
  constructor(private readonly service: CostingService) {}

  overview = async (_req: Request, res: Response) => {
    sendSuccess(res, { message: "Costing retrieved", data: await this.service.overview() });
  };

  savePrices = async (req: ValidatedRequest<typeof saveIngredientPricesSchemas>, res: Response) => {
    const prices = await this.service.savePrices(req.body.items);
    sendSuccess(res, { message: "Ingredient prices saved", data: prices });
  };

  linkProduct = async (req: ValidatedRequest<typeof linkProductRecipeSchemas>, res: Response) => {
    await this.service.linkProduct(req.params.productId, req.body);
    sendSuccess(res, { message: "Recipe linked", data: null });
  };

  unlinkProduct = async (req: ValidatedRequest<typeof unlinkProductRecipeSchemas>, res: Response) => {
    await this.service.unlinkProduct(req.params.productId);
    sendSuccess(res, { message: "Recipe unlinked", data: null });
  };

  prep = async (req: ValidatedRequest<typeof prepListSchemas>, res: Response) => {
    sendSuccess(res, { message: "Prep list retrieved", data: await this.service.prep(req.query.date) });
  };

  listNotes = async (_req: Request, res: Response) => {
    sendSuccess(res, { message: "Notes retrieved", data: await this.service.listNotes() });
  };

  createNote = async (req: ValidatedRequest<typeof createNoteSchemas>, res: Response) => {
    const note = await this.service.createNote(req.body);
    sendSuccess(res, { statusCode: 201, message: "Note created", data: note });
  };

  updateNote = async (req: ValidatedRequest<typeof updateNoteSchemas>, res: Response) => {
    const note = await this.service.updateNote(req.params.id, req.body);
    sendSuccess(res, { message: "Note saved", data: note });
  };

  deleteNote = async (req: ValidatedRequest<typeof deleteNoteSchemas>, res: Response) => {
    await this.service.deleteNote(req.params.id);
    sendSuccess(res, { message: "Note deleted", data: null });
  };

  sheet = async (_req: Request, res: Response) => {
    sendSuccess(res, { message: "Sheet retrieved", data: await this.service.sheet() });
  };

  saveSheet = async (req: ValidatedRequest<typeof saveSheetSchemas>, res: Response) => {
    sendSuccess(res, { message: "Sheet saved", data: await this.service.saveSheet(req.body) });
  };
}
