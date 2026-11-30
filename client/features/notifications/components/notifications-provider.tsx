"use client";

import type { Notification, NotificationServerEvents } from "@common/modules/notification";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";

import { refreshSession } from "@/lib/api/auth-client";
import { apiErrorMessage } from "@/lib/api/client";
import { env } from "@/lib/env";

import {
  deleteNotification,
  deleteNotifications,
  listNotifications,
  markNotificationRead,
  markNotificationsRead,
} from "../api";

type Change = { kind: "upsert"; notification: Notification } | { kind: "delete"; id: string };

const newestFirst = (a: Notification, b: Notification) =>
  b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id);

const applyChange = (list: Notification[], change: Change): Notification[] =>
  change.kind === "delete"
    ? list.filter((n) => n.id !== change.id)
    : [change.notification, ...list.filter((n) => n.id !== change.notification.id)].sort(newestFirst);

interface NotificationsValue {
  /** Newest first; null until the first load has finished (or when it failed). */
  notifications: Notification[] | null;
  error: string | null;
  markRead: (id: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  /** The selected cards. */
  markManyRead: (ids: string[]) => Promise<void>;
  removeMany: (ids: string[]) => Promise<void>;
}

const NotificationsContext = createContext<NotificationsValue | null>(null);

/** The socket lives at the API's origin; `SERVER_API` ends in `/api/v1`. */
const socketOrigin = () => new URL(env.SERVER_API).origin;

/**
 * Loads the owner's notifications and keeps them live over Socket.IO: a placed pre-order appears at once, and
 * reads and deletes from another tab or device show here too. Every reconnect reloads the list, so nothing
 * placed while offline is missed.
 */
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const [notifications, setNotifications] = useState<Notification[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Applies this tab's own changes; the server's echo of them is applied again, which changes nothing.
  const apply = useRef<(change: Change) => void>(() => {});

  useEffect(() => {
    let closed = false;
    let loadId = 0;
    // Changes that arrive while a load is in flight are replayed over its result, so none is lost.
    let pending: Change[] | null = null;

    const dispatch = (change: Change) => {
      pending?.push(change);
      setNotifications((list) => list && applyChange(list, change));
    };

    const load = async () => {
      const id = ++loadId;
      pending = [];
      try {
        const fetched = (await listNotifications()).sort(newestFirst);
        if (closed || id !== loadId) return;
        const missed = pending ?? [];
        pending = null;
        setNotifications(missed.reduce(applyChange, fetched));
        setError(null);
      } catch (failure) {
        if (closed || id !== loadId) return;
        pending = null;
        setError(apiErrorMessage(failure));
      }
    };

    const socket: Socket<NotificationServerEvents> = io(socketOrigin(), {
      withCredentials: true,
      autoConnect: false,
    });
    socket.on("notification:created", (notification) => dispatch({ kind: "upsert", notification }));
    socket.on("notification:updated", (notification) => dispatch({ kind: "upsert", notification }));
    socket.on("notification:deleted", ({ id }) => dispatch({ kind: "delete", id }));

    let connectedOnce = false;
    let reauthing = false;
    socket.on("connect", () => {
      reauthing = false;
      if (connectedOnce) void load();
      connectedOnce = true;
    });
    // The server refuses or drops the socket when the access token is missing or expired: refresh once, retry.
    const reauth = async () => {
      if (reauthing || closed) return;
      reauthing = true;
      if (await refreshSession()) {
        if (!closed) socket.connect();
      }
    };
    socket.on("connect_error", (failure) => {
      if (failure.message === "unauthorized") void reauth();
    });
    socket.on("disconnect", (reason) => {
      if (reason === "io server disconnect") void reauth();
    });

    apply.current = dispatch;
    // The list call refreshes an expired session first, so the socket then connects with fresh cookies.
    void load().then(() => !closed && socket.connect());

    return () => {
      closed = true;
      socket.disconnect();
    };
  }, []);

  const markRead = useCallback(async (id: string) => {
    apply.current({ kind: "upsert", notification: await markNotificationRead(id) });
  }, []);

  const remove = useCallback(async (id: string) => {
    await deleteNotification(id);
    apply.current({ kind: "delete", id });
  }, []);

  const markManyRead = useCallback(async (ids: string[]) => {
    for (const notification of await markNotificationsRead(ids)) apply.current({ kind: "upsert", notification });
  }, []);

  const removeMany = useCallback(async (ids: string[]) => {
    const { ids: deleted } = await deleteNotifications(ids);
    for (const id of deleted) apply.current({ kind: "delete", id });
  }, []);

  const value = useMemo(
    () => ({ notifications, error, markRead, remove, markManyRead, removeMany }),
    [notifications, error, markRead, remove, markManyRead, removeMany],
  );
  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotifications(): NotificationsValue {
  const value = useContext(NotificationsContext);
  if (!value) throw new Error("useNotifications needs a NotificationsProvider");
  return value;
}
