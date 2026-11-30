import type {
  CostingNote,
  CostingOverview,
  CostingSheet,
  IngredientPrice,
  LinkProductRecipeInput,
  SaveCostingNoteInput,
  SaveCostingSheetInput,
} from "@common/modules/costing";

import { api } from "@/lib/api/client";

/** GET /costing/overview: prices, recipe costs, product costs and the Recipe Book's ingredient names. */
export const getCostingOverview = () => api.get<CostingOverview>("/costing/overview", { cache: "no-store" });

/** PUT /costing/ingredients: replaces the whole price list. */
export const saveIngredientPrices = (items: IngredientPrice[]) =>
  api.put<IngredientPrice[]>("/costing/ingredients", { items });

/** PUT /costing/products/:id: the recipe a product is baked from, and pieces per batch. */
export const linkProductRecipe = (productId: string, input: LinkProductRecipeInput) =>
  api.put<null>(`/costing/products/${productId}`, input);

/** DELETE /costing/products/:id */
export const unlinkProductRecipe = (productId: string) => api.delete<null>(`/costing/products/${productId}`);

/** GET /costing/notes, newest first. */
export const listCostingNotes = () => api.get<CostingNote[]>("/costing/notes", { cache: "no-store" });

/** POST /costing/notes */
export const createCostingNote = (input: SaveCostingNoteInput) => api.post<CostingNote>("/costing/notes", input);

/** PUT /costing/notes/:id */
export const saveCostingNote = (id: string, input: SaveCostingNoteInput) =>
  api.put<CostingNote>(`/costing/notes/${id}`, input);

/** DELETE /costing/notes/:id */
export const deleteCostingNote = (id: string) => api.delete<null>(`/costing/notes/${id}`);

/** GET /costing/sheet: the Google Sheet shown in the Sheet tab. */
export const getCostingSheet = () => api.get<CostingSheet>("/costing/sheet", { cache: "no-store" });

/** PUT /costing/sheet: a Google Sheets link, or null to remove it. */
export const saveCostingSheet = (link: SaveCostingSheetInput["link"]) =>
  api.put<CostingSheet>("/costing/sheet", { link } satisfies SaveCostingSheetInput);
