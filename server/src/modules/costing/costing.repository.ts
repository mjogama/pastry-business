import db from "@app/config/db";
import type { Prisma } from "../../generated/prisma/client";
import type { NoteDoc, PriceUnit, CostingNote, IngredientPrice, SaveCostingNoteInput } from "./costing.schema";

export interface RecipeRow {
  id: string;
  name: string;
  quantity?: number;
  ingredients: { name: string; quantity: number; unit: string }[];
}

export interface ProductRow {
  id: string;
  name: string;
  price: number;
  sizes: { name: string; price: number }[];
  isArchived: boolean;
  costing?: { recipeId: string; yield: number };
}

export interface OrderedItem {
  productId?: string;
  productName: string;
  quantity: number;
}

export interface CostingRepository {
  findPrices(): Promise<IngredientPrice[]>;
  /** Replaces the whole price list. */
  savePrices(items: IngredientPrice[]): Promise<IngredientPrice[]>;
  findRecipes(): Promise<RecipeRow[]>;
  findProducts(): Promise<ProductRow[]>;
  productExists(id: string): Promise<boolean>;
  recipeExists(id: string): Promise<boolean>;
  linkProduct(productId: string, recipeId: string, pieces: number): Promise<void>;
  unlinkProduct(productId: string): Promise<void>;
  /** Lines of the day's new and confirmed orders. */
  findOrderedItems(day: string): Promise<OrderedItem[]>;
  findNotes(): Promise<CostingNote[]>;
  countNotes(): Promise<number>;
  createNote(input: SaveCostingNoteInput): Promise<CostingNote>;
  /** Null when there is no such note. */
  updateNote(id: string, input: SaveCostingNoteInput): Promise<CostingNote | null>;
  deleteNote(id: string): Promise<boolean>;
  findSheetId(): Promise<string | null>;
  saveSheetId(sheetId: string | null): Promise<void>;
}

const SETTINGS_ID = "singleton";

const toPrice = (row: { name: string; unit: string; amount: number; price: Prisma.Decimal }): IngredientPrice => ({
  name: row.name,
  unit: row.unit as PriceUnit,
  amount: row.amount,
  price: row.price.toNumber(),
});

const toNote = (row: {
  id: string;
  title: string;
  content: Prisma.JsonValue;
  createdAt: Date;
  updatedAt: Date;
}): CostingNote => ({
  id: row.id,
  title: row.title,
  content: row.content as unknown as NoteDoc,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

export class PrismaCostingRepository implements CostingRepository {
  async findPrices(): Promise<IngredientPrice[]> {
    return (await db.ingredientPrice.findMany({ orderBy: { position: "asc" } })).map(toPrice);
  }

  async savePrices(items: IngredientPrice[]): Promise<IngredientPrice[]> {
    await db.$transaction([
      db.ingredientPrice.deleteMany({}),
      db.ingredientPrice.createMany({
        data: items.map((item, position) => ({ ...item, key: item.name.trim().toLowerCase(), position })),
      }),
    ]);
    return this.findPrices();
  }

  async findRecipes(): Promise<RecipeRow[]> {
    const rows = await db.recipe.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        quantity: true,
        sections: {
          orderBy: { position: "asc" },
          select: {
            ingredients: {
              orderBy: { position: "asc" },
              select: { ingredient_name: true, quantity: true, unit: true },
            },
          },
        },
      },
    });
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      ...(row.quantity !== null && { quantity: row.quantity }),
      ingredients: row.sections.flatMap((section) =>
        section.ingredients.map((i) => ({ name: i.ingredient_name, quantity: i.quantity, unit: i.unit })),
      ),
    }));
  }

  async findProducts(): Promise<ProductRow[]> {
    const rows = await db.product.findMany({
      orderBy: [{ isArchived: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        price: true,
        isArchived: true,
        variants: { orderBy: { position: "asc" }, select: { name: true, price: true } },
        costing: { select: { recipeId: true, yield: true } },
      },
    });
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      price: row.price.toNumber(),
      sizes: row.variants.map((v) => ({ name: v.name, price: v.price.toNumber() })),
      isArchived: row.isArchived,
      ...(row.costing && { costing: row.costing }),
    }));
  }

  async productExists(id: string): Promise<boolean> {
    return (await db.product.count({ where: { id } })) > 0;
  }

  async recipeExists(id: string): Promise<boolean> {
    return (await db.recipe.count({ where: { id } })) > 0;
  }

  async linkProduct(productId: string, recipeId: string, pieces: number): Promise<void> {
    await db.productCosting.upsert({
      where: { productId },
      create: { productId, recipeId, yield: pieces },
      update: { recipeId, yield: pieces },
    });
  }

  async unlinkProduct(productId: string): Promise<void> {
    await db.productCosting.deleteMany({ where: { productId } });
  }

  async findOrderedItems(day: string): Promise<OrderedItem[]> {
    const rows = await db.preOrderItem.findMany({
      where: {
        preOrder: { pickupDate: new Date(`${day}T00:00:00.000Z`), status: { in: ["pending", "confirmed"] } },
      },
      select: { productId: true, productName: true, quantity: true },
    });
    return rows.map((row) => ({
      ...(row.productId !== null && { productId: row.productId }),
      productName: row.productName,
      quantity: row.quantity,
    }));
  }

  async findNotes(): Promise<CostingNote[]> {
    return (await db.costingNote.findMany({ orderBy: { updatedAt: "desc" } })).map(toNote);
  }

  countNotes(): Promise<number> {
    return db.costingNote.count();
  }

  async createNote({ title, content }: SaveCostingNoteInput): Promise<CostingNote> {
    return toNote(
      await db.costingNote.create({ data: { title, content: content as unknown as Prisma.InputJsonObject } }),
    );
  }

  async updateNote(id: string, { title, content }: SaveCostingNoteInput): Promise<CostingNote | null> {
    const { count } = await db.costingNote.updateMany({
      where: { id },
      data: { title, content: content as unknown as Prisma.InputJsonObject },
    });
    if (count === 0) return null;
    const row = await db.costingNote.findUnique({ where: { id } });
    return row && toNote(row);
  }

  async deleteNote(id: string): Promise<boolean> {
    return (await db.costingNote.deleteMany({ where: { id } })).count > 0;
  }

  async findSheetId(): Promise<string | null> {
    return (await db.costingSettings.findUnique({ where: { id: SETTINGS_ID } }))?.sheetId ?? null;
  }

  async saveSheetId(sheetId: string | null): Promise<void> {
    await db.costingSettings.upsert({
      where: { id: SETTINGS_ID },
      create: { id: SETTINGS_ID, sheetId },
      update: { sheetId },
    });
  }
}
