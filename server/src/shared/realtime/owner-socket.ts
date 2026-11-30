import { Server } from "socket.io";
import type { Server as HttpServer } from "node:http";

import { env } from "@app/config/env";
import { logger } from "@shared/logger";
import { currentTokenVersion } from "@shared/auth/session";
import { ACCESS_COOKIE, verifyToken } from "@shared/auth/tokens";
import type { NotificationServerEvents } from "@common/modules/notification";

type OwnerServer = Server<Record<string, never>, NotificationServerEvents, Record<string, never>, { userId: string }>;
type ServerEvent = keyof NotificationServerEvents;

/** Every signed-in owner's socket joins this room. */
const OWNERS = "owners";
const userRoom = (userId: string) => `user:${userId}`;
/** setTimeout's longest delay (about 24.8 days). */
const MAX_TIMER_MS = 2 ** 31 - 1;

let io: OwnerServer | null = null;

const readCookie = (header: string | undefined, name: string): string | undefined => {
  for (const part of header?.split(";") ?? []) {
    const at = part.indexOf("=");
    if (at > 0 && part.slice(0, at).trim() === name) {
      try {
        return decodeURIComponent(part.slice(at + 1).trim());
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
};

/**
 * Starts Socket.IO on the API's HTTP server (path `/socket.io`). A socket connects only with the same access
 * cookie and token version `requireAuth` checks, and is dropped when that token expires, so the client refreshes
 * the session and reconnects.
 */
export const attachOwnerSocket = (server: HttpServer): OwnerServer => {
  const socketServer: OwnerServer = new Server(server, {
    cors: { origin: env.BASE_URL, credentials: true },
    serveClient: false,
  });

  socketServer.use(async (socket, next) => {
    try {
      const token = readCookie(socket.handshake.headers.cookie, ACCESS_COOKIE);
      if (!token) return next(new Error("unauthorized"));
      const { userId, version, expiresAt } = verifyToken("access", token);
      if ((await currentTokenVersion(userId)) !== version) return next(new Error("unauthorized"));
      socket.data.userId = userId;
      if (expiresAt !== undefined) {
        const timer = setTimeout(
          () => socket.disconnect(true),
          Math.min(Math.max(expiresAt - Date.now(), 0), MAX_TIMER_MS),
        );
        socket.once("disconnect", () => clearTimeout(timer));
      }
      next();
    } catch {
      next(new Error("unauthorized"));
    }
  });

  socketServer.on("connection", (socket) => {
    void socket.join([OWNERS, userRoom(socket.data.userId)]);
  });

  io = socketServer;
  logger.debug("Owner socket ready");
  return socketServer;
};

/** Sends an event to every signed-in owner. Does nothing when the socket isn't running (tests). */
export const emitToOwners = <E extends ServerEvent>(event: E, ...args: Parameters<NotificationServerEvents[E]>) => {
  io?.to(OWNERS).emit(event, ...args);
};

/** Drops every socket of this user ("sign out everywhere"). */
export const disconnectUser = (userId: string) => {
  io?.in(userRoom(userId)).disconnectSockets(true);
};

/** Drops every socket, so the HTTP server can close on shutdown. */
export const closeOwnerSocket = () => {
  io?.disconnectSockets(true);
  io = null;
};
