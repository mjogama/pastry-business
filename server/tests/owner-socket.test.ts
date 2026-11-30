import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { Notification, NotificationServerEvents } from "@common/modules/notification";
import { attachOwnerSocket, closeOwnerSocket, disconnectUser, emitToOwners } from "@shared/realtime/owner-socket";
import { io as connect, type Socket } from "socket.io-client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authCookie } from "./helpers";

const USER_ID = "00000000-0000-7000-8000-000000000000";

const notification: Notification = {
  id: "0195d6a0-0000-7000-8000-000000000001",
  customerName: "Ana Cruz",
  items: [{ productName: "Ube Pandesal", quantity: 6 }],
  total: 75,
  createdAt: "2026-11-30T02:00:00.000Z",
};

describe("owner socket", () => {
  let server: Server;
  let url: string;
  const open: Socket[] = [];

  const client = (cookie?: string): Socket<NotificationServerEvents> => {
    const socket: Socket<NotificationServerEvents> = connect(url, {
      transports: ["websocket"],
      reconnection: false,
      extraHeaders: cookie ? { Cookie: cookie } : {},
    });
    open.push(socket);
    return socket;
  };

  const connected = (socket: Socket) =>
    new Promise<void>((resolve, reject) => {
      socket.once("connect", () => resolve());
      socket.once("connect_error", reject);
    });

  beforeAll(async () => {
    server = createServer();
    attachOwnerSocket(server);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    for (const socket of open) socket.disconnect();
    closeOwnerSocket();
    await new Promise((resolve) => server.close(resolve));
  });

  it("refuses a socket without the owner's access cookie", async () => {
    await expect(connected(client())).rejects.toThrow("unauthorized");
    await expect(connected(client("access_token=not-a-token"))).rejects.toThrow("unauthorized");
  });

  it("pushes a new notification to a signed-in owner", async () => {
    const socket = client(authCookie());
    await connected(socket);
    const received = new Promise<Notification>((resolve) => socket.once("notification:created", resolve));
    emitToOwners("notification:created", notification);
    expect(await received).toEqual(notification);
  });

  it("drops the owner's sockets on sign out everywhere", async () => {
    const socket = client(authCookie());
    await connected(socket);
    const dropped = new Promise<string>((resolve) => socket.once("disconnect", resolve));
    disconnectUser(USER_ID);
    expect(await dropped).toBe("io server disconnect");
  });
});
