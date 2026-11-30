// Contract for /api/v1/costing (owner only): ingredient prices, recipe and product costs, prep lists and notes.
import type { IngredientUnit } from "./recipes";

/** Units an ingredient pack can be priced in. Mass and volume convert within their own kind only. */
export type PriceUnit = "mg" | "g" | "kg" | "tsp" | "tbsp" | "c" | "ml" | "l" | "pc";

export interface IngredientPrice {
  /** 1–60 characters; matched to recipe ingredients ignoring case. Unique. */
  name: string;
  unit: PriceUnit;
  /** Pack size in `unit`, > 0. */
  amount: number;
  /** PHP per pack. */
  price: number;
}

/** `PUT /costing/ingredients`: replaces the whole price list (up to 300). */
export interface SaveIngredientPricesInput {
  items: IngredientPrice[];
}

export interface RecipeCost {
  recipeId: string;
  name: string;
  /** The recipe's yield, when it has one. */
  quantity?: number;
  /** PHP for one batch, counting only priced ingredients. */
  cost: number;
  /** Ingredients with no price, or priced in a unit of another kind (e.g. cups against grams). */
  missing: string[];
}

export interface ProductCost {
  productId: string;
  name: string;
  /** Base price, or each size's price. */
  prices: { size?: string; price: number }[];
  isArchived: boolean;
  recipeId?: string;
  /** Pieces one batch of the recipe makes. */
  yield?: number;
  /** PHP per piece; missing without a recipe. */
  unitCost?: number;
}

/** `GET /costing/overview`. */
export interface CostingOverview {
  ingredients: IngredientPrice[];
  recipes: RecipeCost[];
  products: ProductCost[];
  /** Every ingredient name used in the Recipe Book, for the price list's suggestions. */
  ingredientNames: string[];
}

/** `PUT /costing/products/:productId`. */
export interface LinkProductRecipeInput {
  recipeId: string;
  /** 1–10,000 pieces per batch. */
  yield: number;
}

export interface PrepIngredient {
  name: string;
  quantity: number;
  /** `g`, `ml` or `pc`, or the recipe's own unit. */
  unit: IngredientUnit | "ml";
}

/** `GET /costing/prep?date=`: ingredients to bake a hand-over day's new and confirmed orders. */
export interface PrepList {
  date: string;
  products: { name: string; quantity: number; batches?: number }[];
  ingredients: PrepIngredient[];
  /** Products ordered that day with no recipe linked. */
  unlinked: string[];
}

/** A rich-text node (Tiptap/ProseMirror JSON). */
export interface NoteNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: NoteNode[];
  marks?: { type: string; attrs?: Record<string, unknown> }[];
  text?: string;
}

export interface NoteDoc extends NoteNode {
  type: "doc";
}

export interface CostingNote {
  id: string;
  /** 0–80 characters. */
  title: string;
  content: NoteDoc;
  /** ISO 8601 timestamp. */
  createdAt: string;
  /** ISO 8601 timestamp. */
  updatedAt: string;
}

/** `POST /costing/notes` and `PUT /costing/notes/:id`. */
export interface SaveCostingNoteInput {
  title: string;
  content: NoteDoc;
}

/** `GET /costing/sheet`: the Google Sheet shown in the Sheet tab. */
export interface CostingSheet {
  /** The id from the sheet's link; null when none is set. */
  sheetId: string | null;
}

/** `PUT /costing/sheet`: a Google Sheets link (docs.google.com/spreadsheets/d/…), or null to remove it. */
export interface SaveCostingSheetInput {
  link: string | null;
}
