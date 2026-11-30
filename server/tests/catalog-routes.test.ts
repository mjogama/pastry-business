import { randomUUID } from "node:crypto";
import { CategoriesModule } from "@modules/categories/categories.module";
import type { CategoriesRepository } from "@modules/categories/categories.repository";
import type { Category } from "@modules/categories/categories.schema";
import { MediaModule } from "@modules/media/media.module";
import { ProductsModule } from "@modules/products/products.module";
import type { ProductsRepository } from "@modules/products/products.repository";
import type { Product } from "@modules/products/products.schema";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { authCookie, moduleApp } from "./helpers";

const cookie = authCookie();

const categoriesRepository = (state: { categories: Category[]; productCount: number }): CategoriesRepository => ({
  findAll: async () => state.categories,
  findById: async (id) => state.categories.find((c) => c.id === id) ?? null,
  findByName: async (name) => state.categories.find((c) => c.name.toLowerCase() === name.toLowerCase()) ?? null,
  maxSortOrder: async () => Math.max(-1, ...state.categories.map((c) => c.sortOrder)),
  countProducts: async () => state.productCount,
  create: async (input) => {
    const category = { id: randomUUID(), ...input };
    state.categories.push(category);
    return category;
  },
  update: async (id, input) => {
    const category = { ...(state.categories.find((c) => c.id === id) as Category), ...input };
    state.categories = state.categories.map((c) => (c.id === id ? category : c));
    return category;
  },
  delete: async (id) => {
    state.categories = state.categories.filter((c) => c.id !== id);
  },
});

describe("products routes", () => {
  let products: Product[];
  let app: ReturnType<typeof moduleApp>;
  const category: Category = { id: randomUUID(), name: "Breads", sortOrder: 0 };
  const body = {
    name: "Ube Pandesal",
    categoryId: category.id,
    shortDescription: "Soft.",
    price: 40,
    isAvailable: true,
    isFeatured: false,
    sortOrder: 0,
    isArchived: false,
  };

  beforeEach(() => {
    products = [];
    const repository: ProductsRepository = {
      findAll: async ({ includeArchived } = {}) => products.filter((p) => includeArchived || !p.isArchived),
      findById: async (id) => products.find((p) => p.id === id) ?? null,
      create: async (input) => {
        const product = { id: randomUUID(), ...input } as Product;
        products.push(product);
        return product;
      },
      update: async (id, input) => {
        const next = { ...(products.find((p) => p.id === id) as Product), ...input } as Product;
        products = products.map((p) => (p.id === id ? next : p));
        return next;
      },
      delete: async (id) => {
        products = products.filter((p) => p.id !== id);
      },
    };
    const categories = categoriesRepository({ categories: [category], productCount: 0 });
    app = moduleApp("/products", new ProductsModule({ repository, categories }).router);
  });

  it("creates, reads, lists, updates and deletes a product", async () => {
    const created = await request(app).post("/api/v1/products").set("Cookie", cookie).send(body).expect(201);
    expect(created.body).toMatchObject({ success: true, data: { name: "Ube Pandesal", price: 40 } });
    const id = created.body.data.id as string;

    await request(app).get(`/api/v1/products/${id}`).expect(200);
    const list = await request(app).get("/api/v1/products").expect(200);
    expect(list.body.data).toHaveLength(1);

    const updated = await request(app).patch(`/api/v1/products/${id}`).set("Cookie", cookie).send({ price: 45 });
    expect(updated.status).toBe(200);
    expect(updated.body.data.price).toBe(45);

    await request(app).delete(`/api/v1/products/${id}`).set("Cookie", cookie).expect(200);
    await request(app).get(`/api/v1/products/${id}`).expect(404);
    await request(app).delete(`/api/v1/products/${id}`).set("Cookie", cookie).expect(404);
  });

  it("refuses a product in a category that doesn't exist", async () => {
    const res = await request(app)
      .post("/api/v1/products")
      .set("Cookie", cookie)
      .send({ ...body, categoryId: randomUUID() });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
    expect(products).toHaveLength(0);
  });
});

describe("categories routes", () => {
  let state: { categories: Category[]; productCount: number };
  let app: ReturnType<typeof moduleApp>;

  beforeEach(() => {
    state = { categories: [], productCount: 0 };
    app = moduleApp("/categories", new CategoriesModule({ repository: categoriesRepository(state) }).router);
  });

  it("creates, lists, renames and deletes a category", async () => {
    const created = await request(app).post("/api/v1/categories").set("Cookie", cookie).send({ name: "Cakes" });
    expect(created.status).toBe(201);
    const id = created.body.data.id as string;
    expect((await request(app).get("/api/v1/categories").expect(200)).body.data).toHaveLength(1);
    const renamed = await request(app).patch(`/api/v1/categories/${id}`).set("Cookie", cookie).send({ name: "Tarts" });
    expect(renamed.body.data.name).toBe("Tarts");
    await request(app).delete(`/api/v1/categories/${id}`).set("Cookie", cookie).expect(200);
    await request(app).get(`/api/v1/categories/${id}`).expect(404);
  });

  it("answers 409 for a duplicate name and for a category with products", async () => {
    const { body } = await request(app).post("/api/v1/categories").set("Cookie", cookie).send({ name: "Cakes" });
    await request(app).post("/api/v1/categories").set("Cookie", cookie).send({ name: "cakes" }).expect(409);
    state.productCount = 2;
    await request(app).delete(`/api/v1/categories/${body.data.id}`).set("Cookie", cookie).expect(409);
  });
});

describe("media routes", () => {
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  let uploads: Buffer[];
  let app: ReturnType<typeof moduleApp>;

  beforeEach(() => {
    uploads = [];
    const repository = {
      upload: async (buffer: Buffer) => {
        uploads.push(buffer);
        return { url: "https://res.cloudinary.com/pato/a.png", publicId: "pato/a", width: 10, height: 10 };
      },
    };
    app = moduleApp("/media", new MediaModule({ repository }).router);
  });

  it("uploads a real image", async () => {
    const res = await request(app)
      .post("/api/v1/media/images")
      .set("Cookie", cookie)
      .attach("image", PNG, { filename: "a.png", contentType: "image/png" });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ url: "https://res.cloudinary.com/pato/a.png" });
    expect(uploads).toHaveLength(1);
  });

  it("refuses a file that isn't an image, whatever it claims, and other field names", async () => {
    await request(app)
      .post("/api/v1/media/images")
      .set("Cookie", cookie)
      .attach("image", Buffer.from("<svg/>"), { filename: "a.png", contentType: "image/png" })
      .expect(400);
    await request(app)
      .post("/api/v1/media/images")
      .set("Cookie", cookie)
      .attach("photo", PNG, { filename: "a.png", contentType: "image/png" })
      .expect(400);
    await request(app)
      .post("/api/v1/media/images")
      .attach("image", PNG, { filename: "a.png", contentType: "image/png" })
      .expect(401);
    expect(uploads).toHaveLength(0);
  });
});
