import { randomUUID } from "node:crypto";
import { createApp } from "@app/app";
import type { PreOrder } from "@common/modules/pre-order";
import type { NewNotification, NotificationRepository } from "@modules/notification/notification.repository";
import type { Notification } from "@modules/notification/notification.schema";
import { NotificationService, orderTotal, type Publish } from "@modules/notification/notification.service";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authCookie } from "./helpers";

const order = (overrides: Partial<PreOrder> = {}): PreOrder => ({
  id: randomUUID(),
  code: "K7M3QX",
  customerName: "Ana Cruz",
  email: "ana@example.com",
  contactNumber: "0917 123 4567",
  handoff: "",
  pickupDate: "2026-12-03",
  note: "Less sugar please",
  status: "pending",
  items: [
    { productId: randomUUID(), productName: "Ube Pandesal", price: 12.5, quantity: 6 },
    { productId: randomUUID(), productName: "Ube Cake (Large)", price: 450, quantity: 1 },
    { productName: "Cookie", price: 0.1, quantity: 3 },
  ],
  createdAt: "2026-11-30T02:00:00.000Z",
  updatedAt: "2026-11-30T02:00:00.000Z",
  ...overrides,
});

describe("NotificationService", () => {
  let rows: (Notification & { preOrderId: string })[];
  let publish: ReturnType<typeof vi.fn<Publish>>;
  let service: NotificationService;

  beforeEach(() => {
    rows = [];
    publish = vi.fn<Publish>();
    const repository: NotificationRepository = {
      findAll: async () => [...rows].reverse(),
      createForOrder: async (input: NewNotification) => {
        const existing = rows.find((row) => row.preOrderId === input.preOrderId);
        if (existing) return { notification: existing, created: false };
        const row = { ...input, id: randomUUID(), createdAt: new Date().toISOString() };
        rows.push(row);
        return { notification: row, created: true };
      },
      markRead: async (id) => {
        const row = rows.find((r) => r.id === id);
        if (!row) return null;
        row.readAt ??= new Date().toISOString();
        return row;
      },
      delete: async (id) => {
        const before = rows.length;
        rows = rows.filter((r) => r.id !== id);
        return rows.length < before;
      },
      markManyRead: async () => [],
      deleteMany: async () => [],
    };
    service = new NotificationService(repository, publish);
  });

  it("adds up the total in cents", () => {
    expect(orderTotal(order().items)).toBe(525.3);
  });

  it("saves only the name, items with quantity and total, and pushes it to the owners", async () => {
    const placed = order();
    const notification = await service.preOrderPlaced(placed);
    expect(notification).toMatchObject({
      preOrderId: placed.id,
      customerName: "Ana Cruz",
      items: [
        { productName: "Ube Pandesal", quantity: 6 },
        { productName: "Ube Cake (Large)", quantity: 1 },
        { productName: "Cookie", quantity: 3 },
      ],
      total: 525.3,
    });
    expect(notification).not.toHaveProperty("email");
    expect(notification).not.toHaveProperty("note");
    expect(publish).toHaveBeenCalledExactlyOnceWith("notification:created", notification);
  });

  it("makes one notification per order, even when called twice", async () => {
    const placed = order();
    const first = await service.preOrderPlaced(placed);
    const second = await service.preOrderPlaced(placed);
    expect(second.id).toBe(first.id);
    expect(rows).toHaveLength(1);
    expect(publish).toHaveBeenCalledTimes(1);
  });

  it("marks read and deletes, telling the other owner tabs", async () => {
    const { id } = await service.preOrderPlaced(order());
    const read = await service.markRead(id);
    expect(read.readAt).toBeDefined();
    expect(publish).toHaveBeenLastCalledWith("notification:updated", read);
    await service.delete(id);
    expect(rows).toHaveLength(0);
    expect(publish).toHaveBeenLastCalledWith("notification:deleted", { id });
    await expect(service.markRead(id)).rejects.toMatchObject({ statusCode: 404 });
    await expect(service.delete(id)).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe("NotificationService selection", () => {
  it("marks the selected read and deletes them, skipping ids already gone", async () => {
    const rows: Notification[] = [1, 2, 3].map((n) => ({
      id: randomUUID(),
      customerName: `C${n}`,
      items: [{ productName: "Cookie", quantity: n }],
      total: n,
      createdAt: new Date().toISOString(),
    }));
    const publish = vi.fn<Publish>();
    const service = new NotificationService(
      {
        findAll: async () => rows,
        createForOrder: async () => ({ notification: rows[0] as Notification, created: false }),
        markRead: async () => null,
        delete: async () => false,
        markManyRead: async (ids) =>
          rows.filter((r) => ids.includes(r.id)).map((r) => Object.assign(r, { readAt: "2026-11-30T03:00:00.000Z" })),
        deleteMany: async (ids) => rows.filter((r) => ids.includes(r.id)).map((r) => r.id),
      },
      publish,
    );
    const [a, b] = rows as [Notification, Notification];
    const missing = randomUUID();

    const read = await service.markManyRead([a.id, b.id, missing]);
    expect(read.map((n) => n.id)).toEqual([a.id, b.id]);
    expect(publish.mock.calls.map(([event]) => event)).toEqual(["notification:updated", "notification:updated"]);

    publish.mockClear();
    expect(await service.deleteMany([a.id, missing])).toEqual([a.id]);
    expect(publish).toHaveBeenCalledExactlyOnceWith("notification:deleted", { id: a.id });
  });
});

describe("notification routes", () => {
  const app = createApp();

  it("need the owner session", async () => {
    await request(app).get("/api/v1/notifications").expect(401);
    await request(app).patch(`/api/v1/notifications/${randomUUID()}/read`).expect(401);
    await request(app).delete(`/api/v1/notifications/${randomUUID()}`).expect(401);
    await request(app)
      .post("/api/v1/notifications/read")
      .send({ ids: [randomUUID()] })
      .expect(401);
    await request(app)
      .post("/api/v1/notifications/delete")
      .send({ ids: [randomUUID()] })
      .expect(401);
  });

  it("validate the selection", async () => {
    const post = (path: string, body: object) =>
      request(app).post(`/api/v1/notifications/${path}`).set("Cookie", authCookie()).send(body);
    await post("read", { ids: [] }).expect(400);
    await post("delete", { ids: ["nope"] }).expect(400);
    await post("delete", { ids: Array.from({ length: 201 }, () => randomUUID()) }).expect(400);
  });

  it("validate the id", async () => {
    await request(app).patch("/api/v1/notifications/nope/read").set("Cookie", authCookie()).expect(400);
    await request(app).delete("/api/v1/notifications/nope").set("Cookie", authCookie()).expect(400);
  });
});
