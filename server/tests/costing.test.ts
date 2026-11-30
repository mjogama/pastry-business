import { randomUUID } from "node:crypto";
import { CostingModule } from "@modules/costing/costing.module";
import type { CostingRepository, OrderedItem, ProductRow, RecipeRow } from "@modules/costing/costing.repository";
import { type CostingNote, type IngredientPrice, isNoteDoc, sheetIdFromLink } from "@modules/costing/costing.schema";
import { CostingService, ingredientCost } from "@modules/costing/costing.service";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { authCookie, moduleApp } from "./helpers";

const flour: IngredientPrice = { name: "Flour", unit: "kg", amount: 1, price: 60 };
const sugar: IngredientPrice = { name: "Sugar", unit: "g", amount: 500, price: 40 };
const milk: IngredientPrice = { name: "Milk", unit: "l", amount: 1, price: 100 };
const eggs: IngredientPrice = { name: "Eggs", unit: "pc", amount: 12, price: 96 };

describe("costing maths", () => {
  it("converts within mass and volume, and refuses mixing kinds", () => {
    expect(ingredientCost(500, "g", flour)).toBe(30);
    expect(ingredientCost(1, "c", milk)).toBe(24);
    expect(ingredientCost(2, "tbsp", milk)).toBe(3);
    expect(ingredientCost(3, "pc", eggs)).toBe(24);
    expect(ingredientCost(1, "c", flour)).toBeNull();
    expect(ingredientCost(1, "g", eggs)).toBeNull();
  });
});

describe("CostingService", () => {
  let prices: IngredientPrice[];
  let recipes: RecipeRow[];
  let products: ProductRow[];
  let items: OrderedItem[];
  let notes: CostingNote[];
  let sheetId: string | null;
  let repository: CostingRepository;
  let service: CostingService;

  beforeEach(() => {
    prices = [flour, sugar, milk, eggs];
    recipes = [
      {
        id: "r1",
        name: "Pandesal",
        quantity: 24,
        ingredients: [
          { name: "flour", quantity: 1000, unit: "g" },
          { name: " Sugar ", quantity: 100, unit: "g" },
          { name: "Milk", quantity: 1, unit: "c" },
          { name: "Eggs", quantity: 2, unit: "pc" },
          { name: "Salt", quantity: 1, unit: "tsp" },
        ],
      },
    ];
    products = [
      {
        id: "p1",
        name: "Ube Pandesal",
        price: 10,
        sizes: [],
        isArchived: false,
        costing: { recipeId: "r1", yield: 24 },
      },
      {
        id: "p2",
        name: "Cake",
        price: 300,
        sizes: [
          { name: "Small", price: 300 },
          { name: "Large", price: 500 },
        ],
        isArchived: false,
      },
    ];
    items = [];
    notes = [];
    sheetId = null;
    repository = {
      findPrices: async () => prices,
      savePrices: async (next) => {
        prices = next;
        return prices;
      },
      findRecipes: async () => recipes,
      findProducts: async () => products,
      productExists: async (id) => products.some((p) => p.id === id),
      recipeExists: async (id) => recipes.some((r) => r.id === id),
      linkProduct: async (productId, recipeId, pieces) => {
        const product = products.find((p) => p.id === productId) as ProductRow;
        product.costing = { recipeId, yield: pieces };
      },
      unlinkProduct: async (productId) => {
        const product = products.find((p) => p.id === productId) as ProductRow;
        delete product.costing;
      },
      findOrderedItems: async () => items,
      findNotes: async () => notes,
      countNotes: async () => notes.length,
      createNote: async (input) => {
        const note = { id: randomUUID(), ...input, createdAt: "x", updatedAt: "x" };
        notes.push(note);
        return note;
      },
      updateNote: async (id, input) => {
        const note = notes.find((n) => n.id === id);
        return note ? Object.assign(note, input) : null;
      },
      deleteNote: async (id) => {
        const before = notes.length;
        notes = notes.filter((n) => n.id !== id);
        return notes.length < before;
      },
      findSheetId: async () => sheetId,
      saveSheetId: async (id) => {
        sheetId = id;
      },
    };
    service = new CostingService(repository);
  });

  it("costs recipes and products, listing ingredients with no price", async () => {
    const overview = await service.overview();
    // 60 flour + 8 sugar + 24 milk + 16 eggs = 108; salt has no price.
    expect(overview.recipes).toEqual([
      { recipeId: "r1", name: "Pandesal", quantity: 24, cost: 108, missing: ["Salt"] },
    ]);
    expect(overview.products[0]).toMatchObject({ productId: "p1", recipeId: "r1", yield: 24, unitCost: 4.5 });
    expect(overview.products[1]).toEqual({
      productId: "p2",
      name: "Cake",
      prices: [
        { size: "Small", price: 300 },
        { size: "Large", price: 500 },
      ],
      isArchived: false,
    });
    expect(overview.ingredientNames).toEqual(["Eggs", "flour", "Milk", "Salt", "Sugar"]);
  });

  it("gives cost per piece by product name and size name", async () => {
    await service.linkProduct("p2", { recipeId: "r1", yield: 4 });
    const costs = await service.unitCosts();
    expect(costs.get("ube pandesal")).toBe(4.5);
    expect(costs.get("cake (large)")).toBe(27);
    expect(costs.get("cake")).toBe(27);
  });

  it("checks the product and recipe exist before linking", async () => {
    await expect(service.linkProduct("nope", { recipeId: "r1", yield: 1 })).rejects.toMatchObject({ statusCode: 404 });
    await expect(service.linkProduct("p1", { recipeId: "nope", yield: 1 })).rejects.toMatchObject({ statusCode: 404 });
    await service.unlinkProduct("p1");
    expect((await service.overview()).products[0]?.unitCost).toBeUndefined();
  });

  it("scales the recipes for a hand-over day's orders", async () => {
    items = [
      { productId: "p1", productName: "Ube Pandesal", quantity: 30 },
      { productId: "p1", productName: "Ube Pandesal", quantity: 18 },
      { productId: "p2", productName: "Cake (Large)", quantity: 1 },
      { productName: "Old bun", quantity: 2 },
    ];
    const prep = await service.prep("2026-11-26");
    expect(prep.products).toEqual([
      { name: "Cake", quantity: 1 },
      { name: "Old bun", quantity: 2 },
      { name: "Ube Pandesal", quantity: 48, batches: 2 },
    ]);
    expect(prep.unlinked).toEqual(["Cake", "Old bun"]);
    expect(prep.ingredients).toEqual([
      { name: "Eggs", quantity: 4, unit: "pc" },
      { name: "flour", quantity: 2000, unit: "g" },
      { name: "Milk", quantity: 2, unit: "c" },
      { name: "Salt", quantity: 2, unit: "tsp" },
      { name: "Sugar", quantity: 200, unit: "g" },
    ]);
  });

  it("keeps notes and 404s on a missing one", async () => {
    const doc = {
      type: "doc" as const,
      content: [{ type: "paragraph", content: [{ type: "text", text: "Flour ₱60/kg" }] }],
    };
    const note = await service.createNote({ title: "Suppliers", content: doc });
    expect((await service.updateNote(note.id, { title: "Shops", content: doc })).title).toBe("Shops");
    await service.deleteNote(note.id);
    await expect(service.deleteNote(note.id)).rejects.toMatchObject({ statusCode: 404 });
    await expect(service.updateNote(note.id, { title: "", content: doc })).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe("Google Sheet link", () => {
  const id = "1AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789-ab";

  it("takes the id from a sheet link", () => {
    expect(sheetIdFromLink(`https://docs.google.com/spreadsheets/d/${id}/edit?gid=0#gid=0`)).toBe(id);
    expect(sheetIdFromLink(`https://docs.google.com/spreadsheets/d/${id}`)).toBe(id);
  });

  it("refuses other links", () => {
    expect(sheetIdFromLink(`http://docs.google.com/spreadsheets/d/${id}/edit`)).toBeNull();
    expect(sheetIdFromLink(`https://evil.example/spreadsheets/d/${id}/edit`)).toBeNull();
    expect(sheetIdFromLink(`https://docs.google.com/document/d/${id}/edit`)).toBeNull();
    expect(sheetIdFromLink("https://docs.google.com/spreadsheets/d/e/2PACX-1vT/pubhtml")).toBeNull();
    expect(sheetIdFromLink("not a link")).toBeNull();
  });
});

describe("note documents", () => {
  it("accepts editor JSON and refuses anything else", () => {
    expect(
      isNoteDoc({
        type: "doc",
        content: [
          {
            type: "heading",
            attrs: { level: 2 },
            content: [{ type: "text", text: "Flour", marks: [{ type: "bold" }] }],
          },
          { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph" }] }] },
        ],
      }),
    ).toBe(true);
    expect(isNoteDoc({ type: "paragraph" })).toBe(false);
    expect(isNoteDoc({ type: "doc", content: "<script>" })).toBe(false);
    expect(isNoteDoc({ type: "doc", content: [{ type: "text", text: 1 }] })).toBe(false);
    expect(isNoteDoc({ type: "doc", html: "<b>x</b>" })).toBe(false);
    let deep: Record<string, unknown> = { type: "text", text: "x" };
    for (let i = 0; i < 100; i++) deep = { type: "p", content: [deep] };
    expect(isNoteDoc({ type: "doc", content: [deep] })).toBe(false);
  });
});

describe("costing routes", () => {
  const app = moduleApp(
    "/costing",
    new CostingModule({
      repository: {
        findPrices: async () => [],
        savePrices: async (items) => items,
        findRecipes: async () => [],
        findProducts: async () => [],
        productExists: async () => true,
        recipeExists: async () => true,
        linkProduct: async () => undefined,
        unlinkProduct: async () => undefined,
        findOrderedItems: async () => [],
        findNotes: async () => [],
        countNotes: async () => 0,
        createNote: async (input) => ({ id: randomUUID(), ...input, createdAt: "x", updatedAt: "x" }),
        updateNote: async () => null,
        deleteNote: async () => false,
        findSheetId: async () => null,
        saveSheetId: async () => undefined,
      },
    }).router,
  );
  const cookie = authCookie();

  it("is owner only", async () => {
    await request(app).get("/api/v1/costing/overview").expect(401);
    await request(app).get("/api/v1/costing/notes").expect(401);
    await request(app).post("/api/v1/costing/notes").send({}).expect(401);
    await request(app).put("/api/v1/costing/ingredients").send({ items: [] }).expect(401);
    await request(app).get("/api/v1/costing/prep?date=2026-11-26").expect(401);
    await request(app).get("/api/v1/costing/sheet").expect(401);
    await request(app).put("/api/v1/costing/sheet").send({ link: null }).expect(401);
  });

  it("validates prices, links, prep days and notes", async () => {
    for (const items of [
      [{ name: "", unit: "g", amount: 1, price: 1 }],
      [{ name: "Flour", unit: "cup", amount: 1, price: 1 }],
      [{ name: "Flour", unit: "g", amount: 0, price: 1 }],
      [
        { name: "Flour", unit: "g", amount: 1, price: 1 },
        { name: "flour", unit: "kg", amount: 1, price: 1 },
      ],
    ]) {
      await request(app).put("/api/v1/costing/ingredients").set("Cookie", cookie).send({ items }).expect(400);
    }
    await request(app)
      .put(`/api/v1/costing/products/${randomUUID()}`)
      .set("Cookie", cookie)
      .send({ recipeId: randomUUID(), yield: 0 })
      .expect(400);
    await request(app).get("/api/v1/costing/prep?date=2026-02-30").set("Cookie", cookie).expect(400);
    await request(app)
      .post("/api/v1/costing/notes")
      .set("Cookie", cookie)
      .send({ title: "x", content: { type: "doc", content: [{ nope: 1 }] } })
      .expect(400);
  });

  it("saves a price list and creates a note", async () => {
    const prices = await request(app)
      .put("/api/v1/costing/ingredients")
      .set("Cookie", cookie)
      .send({ items: [{ name: " Flour ", unit: "kg", amount: 1, price: 60 }] });
    expect(prices.status).toBe(200);
    expect(prices.body.data).toEqual([{ name: "Flour", unit: "kg", amount: 1, price: 60 }]);
    const note = await request(app)
      .post("/api/v1/costing/notes")
      .set("Cookie", cookie)
      .send({ title: " Suppliers ", content: { type: "doc", content: [] } });
    expect(note.status).toBe(201);
    expect(note.body.data.title).toBe("Suppliers");
    await request(app)
      .put(`/api/v1/costing/notes/${randomUUID()}`)
      .set("Cookie", cookie)
      .send({ title: "", content: { type: "doc" } })
      .expect(404);
  });

  it("saves and removes the sheet link", async () => {
    const id = "1AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789-ab";
    const saved = await request(app)
      .put("/api/v1/costing/sheet")
      .set("Cookie", cookie)
      .send({ link: ` https://docs.google.com/spreadsheets/d/${id}/edit#gid=0 ` });
    expect(saved.status).toBe(200);
    expect(saved.body.data).toEqual({ sheetId: id });
    await request(app)
      .put("/api/v1/costing/sheet")
      .set("Cookie", cookie)
      .send({ link: "https://example.com/sheet" })
      .expect(400);
    const removed = await request(app).put("/api/v1/costing/sheet").set("Cookie", cookie).send({ link: null });
    expect(removed.body.data).toEqual({ sheetId: null });
  });
});
