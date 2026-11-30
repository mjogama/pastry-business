import { ConflictError, NotFoundError } from "@shared/errors/AppError";
import type { UnitCostSource } from "../sales-entry/sales-entry.service";
import type { RecipeRow, ProductRow, CostingRepository } from "./costing.repository";
import {
  MAX_NOTES,
  sheetIdFromLink,
  type PrepList,
  type CostingSheet,
  type RecipeCost,
  type CostingNote,
  type ProductCost,
  type PrepIngredient,
  type CostingOverview,
  type IngredientPrice,
  type SaveCostingNoteInput,
  type SaveCostingSheetInput,
  type LinkProductRecipeInput,
} from "./costing.schema";

type Kind = "mass" | "volume" | "count";

/** Each unit's kind and size in that kind's base unit: grams, millilitres (5 ml teaspoon, 240 ml cup) or pieces. */
const UNITS: Record<string, { kind: Kind; base: number }> = {
  mg: { kind: "mass", base: 0.001 },
  g: { kind: "mass", base: 1 },
  kg: { kind: "mass", base: 1000 },
  tsp: { kind: "volume", base: 5 },
  tbsp: { kind: "volume", base: 15 },
  c: { kind: "volume", base: 240 },
  ml: { kind: "volume", base: 1 },
  l: { kind: "volume", base: 1000 },
  pc: { kind: "count", base: 1 },
};

const keyOf = (name: string) => name.trim().toLowerCase();
const round = (value: number, places = 2) => Math.round(value * 10 ** places) / 10 ** places;

/** PHP for `quantity` `unit` of an ingredient priced as `price`; null when the units are of different kinds. */
export const ingredientCost = (quantity: number, unit: string, price: IngredientPrice): number | null => {
  const used = UNITS[unit];
  const pack = UNITS[price.unit];
  if (!used || !pack || used.kind !== pack.kind) return null;
  return ((quantity * used.base) / (price.amount * pack.base)) * price.price;
};

export const recipeCost = (recipe: RecipeRow, prices: Map<string, IngredientPrice>): RecipeCost => {
  let cost = 0;
  const missing = new Set<string>();
  for (const ingredient of recipe.ingredients) {
    const price = prices.get(keyOf(ingredient.name));
    const value = price ? ingredientCost(ingredient.quantity, ingredient.unit, price) : null;
    if (value === null) missing.add(ingredient.name.trim());
    else cost += value;
  }
  return {
    recipeId: recipe.id,
    name: recipe.name,
    ...(recipe.quantity !== undefined && { quantity: recipe.quantity }),
    cost: round(cost),
    missing: [...missing],
  };
};

export class CostingService implements UnitCostSource {
  constructor(private readonly repository: CostingRepository) {}

  async overview(): Promise<CostingOverview> {
    const [ingredients, recipes, products] = await Promise.all([
      this.repository.findPrices(),
      this.repository.findRecipes(),
      this.repository.findProducts(),
    ]);
    const recipeCosts = this.recipeCosts(recipes, ingredients);
    const names = new Map<string, string>();
    for (const recipe of recipes) for (const i of recipe.ingredients) names.set(keyOf(i.name), i.name.trim());
    return {
      ingredients,
      recipes: [...recipeCosts.values()],
      products: products.map((product) => this.productCost(product, recipeCosts)),
      ingredientNames: [...names.values()].sort((a, b) => a.localeCompare(b)),
    };
  }

  savePrices(items: IngredientPrice[]): Promise<IngredientPrice[]> {
    return this.repository.savePrices(items);
  }

  async linkProduct(productId: string, { recipeId, yield: pieces }: LinkProductRecipeInput): Promise<void> {
    if (!(await this.repository.productExists(productId))) throw new NotFoundError("That product no longer exists.");
    if (!(await this.repository.recipeExists(recipeId))) throw new NotFoundError("That recipe no longer exists.");
    await this.repository.linkProduct(productId, recipeId, pieces);
  }

  unlinkProduct(productId: string): Promise<void> {
    return this.repository.unlinkProduct(productId);
  }

  /** Ingredient cost per piece by lowercased product name, also as `name (size)` for each size. */
  async unitCosts(): Promise<Map<string, number>> {
    const [ingredients, recipes, products] = await Promise.all([
      this.repository.findPrices(),
      this.repository.findRecipes(),
      this.repository.findProducts(),
    ]);
    const recipeCosts = this.recipeCosts(recipes, ingredients);
    const costs = new Map<string, number>();
    for (const product of products) {
      const { unitCost } = this.productCost(product, recipeCosts);
      if (unitCost === undefined) continue;
      costs.set(keyOf(product.name), unitCost);
      for (const size of product.sizes) costs.set(keyOf(`${product.name} (${size.name})`), unitCost);
    }
    return costs;
  }

  /** What to bake for a hand-over day: pieces per product, batches, and the ingredients scaled from the recipes. */
  async prep(date: string): Promise<PrepList> {
    const [items, products, recipes] = await Promise.all([
      this.repository.findOrderedItems(date),
      this.repository.findProducts(),
      this.repository.findRecipes(),
    ]);
    const productsById = new Map(products.map((p) => [p.id, p]));
    const recipesById = new Map(recipes.map((r) => [r.id, r]));

    const ordered = new Map<string, { name: string; quantity: number; product?: ProductRow }>();
    for (const item of items) {
      const product = item.productId ? productsById.get(item.productId) : undefined;
      const key = product?.id ?? keyOf(item.productName);
      const line = ordered.get(key) ?? {
        name: product?.name ?? item.productName,
        quantity: 0,
        ...(product && { product }),
      };
      line.quantity += item.quantity;
      ordered.set(key, line);
    }

    const totals = new Map<string, { name: string; kind: Kind; amount: number; units: Set<string> }>();
    const unlinked: string[] = [];
    const lines: PrepList["products"] = [];
    for (const { name, quantity, product } of ordered.values()) {
      const recipe = product?.costing && recipesById.get(product.costing.recipeId);
      if (!product?.costing || !recipe) {
        unlinked.push(name);
        lines.push({ name, quantity });
        continue;
      }
      const batches = quantity / product.costing.yield;
      lines.push({ name, quantity, batches: round(batches) });
      for (const ingredient of recipe.ingredients) {
        const unit = UNITS[ingredient.unit];
        if (!unit) continue;
        const key = `${keyOf(ingredient.name)}\u0000${unit.kind}`;
        const total = totals.get(key) ?? { name: ingredient.name.trim(), kind: unit.kind, amount: 0, units: new Set() };
        total.amount += ingredient.quantity * unit.base * batches;
        total.units.add(ingredient.unit);
        totals.set(key, total);
      }
    }

    const ingredients: PrepIngredient[] = [...totals.values()]
      .map(({ name, kind, amount, units }): PrepIngredient => {
        if (kind === "mass") return { name, quantity: round(amount), unit: "g" };
        if (kind === "count") return { name, quantity: round(amount), unit: "pc" };
        const [only] = [...units];
        if (units.size === 1 && only && only !== "ml") {
          return { name, quantity: round(amount / (UNITS[only]?.base ?? 1)), unit: only as PrepIngredient["unit"] };
        }
        return { name, quantity: round(amount), unit: "ml" };
      })
      .sort((a, b) => a.name.localeCompare(b.name));

    return { date, products: lines.sort((a, b) => a.name.localeCompare(b.name)), ingredients, unlinked };
  }

  listNotes(): Promise<CostingNote[]> {
    return this.repository.findNotes();
  }

  async createNote(input: SaveCostingNoteInput): Promise<CostingNote> {
    if ((await this.repository.countNotes()) >= MAX_NOTES) {
      throw new ConflictError(`You can keep up to ${MAX_NOTES} notes. Delete one first.`);
    }
    return this.repository.createNote(input);
  }

  async updateNote(id: string, input: SaveCostingNoteInput): Promise<CostingNote> {
    const note = await this.repository.updateNote(id, input);
    if (!note) throw new NotFoundError("This note was deleted.");
    return note;
  }

  async deleteNote(id: string): Promise<void> {
    if (!(await this.repository.deleteNote(id))) throw new NotFoundError("This note was already deleted.");
  }

  async sheet(): Promise<CostingSheet> {
    return { sheetId: await this.repository.findSheetId() };
  }

  async saveSheet({ link }: SaveCostingSheetInput): Promise<CostingSheet> {
    const sheetId = link === null ? null : sheetIdFromLink(link);
    await this.repository.saveSheetId(sheetId);
    return { sheetId };
  }

  private recipeCosts(recipes: RecipeRow[], ingredients: IngredientPrice[]) {
    const prices = new Map(ingredients.map((price) => [keyOf(price.name), price]));
    return new Map(recipes.map((recipe) => [recipe.id, recipeCost(recipe, prices)]));
  }

  private productCost(product: ProductRow, recipeCosts: Map<string, RecipeCost>): ProductCost {
    const recipe = product.costing && recipeCosts.get(product.costing.recipeId);
    return {
      productId: product.id,
      name: product.name,
      prices: product.sizes.length
        ? product.sizes.map((size) => ({ size: size.name, price: size.price }))
        : [{ price: product.price }],
      isArchived: product.isArchived,
      ...(product.costing &&
        recipe && {
          recipeId: product.costing.recipeId,
          yield: product.costing.yield,
          unitCost: round(recipe.cost / product.costing.yield),
        }),
    };
  }
}
