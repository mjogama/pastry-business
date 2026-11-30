import { z } from "zod";

import { dayKey, money } from "@shared/validation/primitives";
import type {
  NoteDoc,
  NoteNode,
  PriceUnit,
  IngredientPrice,
  SaveCostingNoteInput,
  SaveCostingSheetInput,
  LinkProductRecipeInput,
  SaveIngredientPricesInput,
} from "@common/modules/costing";

export type {
  NoteDoc,
  NoteNode,
  PrepList,
  PriceUnit,
  RecipeCost,
  CostingNote,
  ProductCost,
  CostingSheet,
  PrepIngredient,
  IngredientPrice,
  CostingOverview,
  SaveCostingNoteInput,
  SaveCostingSheetInput,
  LinkProductRecipeInput,
  SaveIngredientPricesInput,
} from "@common/modules/costing";

export const PRICE_UNITS = [
  "mg",
  "g",
  "kg",
  "tsp",
  "tbsp",
  "c",
  "ml",
  "l",
  "pc",
] as const satisfies readonly PriceUnit[];

export const MAX_PRICES = 300;
export const MAX_NOTES = 200;
/** Characters of the note's JSON; the request body limit (100kb) is the hard stop. */
export const MAX_NOTE_LENGTH = 90_000;
const MAX_NOTE_DEPTH = 40;

const ingredientPrice = z.object({
  name: z.string().trim().min(1, "Name the ingredient").max(60),
  unit: z.enum(PRICE_UNITS),
  amount: z.number().positive("Pack size must be more than 0").max(1_000_000),
  price: money,
}) satisfies z.ZodType<IngredientPrice>;

export const saveIngredientPricesSchemas = {
  body: z.object({
    items: z
      .array(ingredientPrice)
      .max(MAX_PRICES, `At most ${MAX_PRICES} ingredients`)
      .refine(
        (items) => new Set(items.map((i) => i.name.toLowerCase())).size === items.length,
        "Each ingredient can be listed once",
      ),
  }) satisfies z.ZodType<SaveIngredientPricesInput>,
};

const productParams = z.object({ productId: z.uuid() });

export const linkProductRecipeSchemas = {
  params: productParams,
  body: z.object({
    recipeId: z.uuid(),
    yield: z.number().int().min(1, "At least 1 piece").max(10_000),
  }) satisfies z.ZodType<LinkProductRecipeInput>,
};

export const unlinkProductRecipeSchemas = { params: productParams };

export const prepListSchemas = { query: z.object({ date: dayKey }) };

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * A rich-text document as the editor saves it: nodes with a `type`, optional `attrs`, `marks`, `text` and
 * `content`. Checked without recursion so a deeply nested body can't exhaust the stack.
 */
export const isNoteDoc = (value: unknown): value is NoteDoc => {
  if (!isPlainObject(value) || value.type !== "doc") return false;
  const stack: { node: unknown; depth: number }[] = [{ node: value, depth: 0 }];
  while (stack.length > 0) {
    const { node, depth } = stack.pop() as { node: unknown; depth: number };
    if (depth > MAX_NOTE_DEPTH || !isPlainObject(node)) return false;
    const { type, attrs, marks, text, content, ...rest } = node as Partial<NoteNode> & Record<string, unknown>;
    if (Object.keys(rest).length > 0) return false;
    if (typeof type !== "string" || type.length === 0 || type.length > 40) return false;
    if (attrs !== undefined && !isPlainObject(attrs)) return false;
    if (text !== undefined && typeof text !== "string") return false;
    if (marks !== undefined) {
      if (!Array.isArray(marks)) return false;
      for (const mark of marks) {
        if (!isPlainObject(mark) || typeof mark.type !== "string") return false;
        if (mark.attrs !== undefined && !isPlainObject(mark.attrs)) return false;
      }
    }
    if (content !== undefined) {
      if (!Array.isArray(content)) return false;
      for (const child of content) stack.push({ node: child, depth: depth + 1 });
    }
  }
  return true;
};

const noteBody = z.object({
  title: z.string().trim().max(80),
  content: z
    .custom<NoteDoc>(isNoteDoc, "Not a valid note")
    .refine((doc) => JSON.stringify(doc).length <= MAX_NOTE_LENGTH, "This note is too long; split it into two"),
}) satisfies z.ZodType<SaveCostingNoteInput>;

const noteParams = z.object({ id: z.uuid() });

export const listNotesSchemas = {};
export const createNoteSchemas = { body: noteBody };
export const updateNoteSchemas = { params: noteParams, body: noteBody };
export const deleteNoteSchemas = { params: noteParams };

/** The sheet id from a Google Sheets link, or null when it isn't one. Published links (`/d/e/…`) don't match. */
export const sheetIdFromLink = (link: string): string | null => {
  try {
    const url = new URL(link);
    if (url.protocol !== "https:" || url.hostname !== "docs.google.com") return null;
    return /^\/spreadsheets\/d\/([\w-]{20,100})(?:\/|$)/.exec(url.pathname)?.[1] ?? null;
  } catch {
    return null;
  }
};

export const saveSheetSchemas = {
  body: z.object({
    link: z
      .string()
      .trim()
      .max(500)
      .refine(
        (link) => sheetIdFromLink(link) !== null,
        "Paste the link of a Google Sheet (docs.google.com/spreadsheets/d/…)",
      )
      .nullable(),
  }) satisfies z.ZodType<SaveCostingSheetInput>,
};
