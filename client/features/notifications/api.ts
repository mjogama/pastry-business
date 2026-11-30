import type { Notification } from "@common/modules/notification";

import { api } from "@/lib/api/client";

/** GET /notifications (owner): newest first, fresh on every call. */
export const listNotifications = () => api.get<Notification[]>("/notifications", { cache: "no-store" });

/** PATCH /notifications/:id/read (owner). */
export const markNotificationRead = (id: string) => api.patch<Notification>(`/notifications/${id}/read`);

/** DELETE /notifications/:id (owner). */
export const deleteNotification = (id: string) => api.delete<null>(`/notifications/${id}`);

/** POST /notifications/read (owner): the selected cards. Returns the ones that still exist. */
export const markNotificationsRead = (ids: string[]) => api.post<Notification[]>("/notifications/read", { ids });

/** POST /notifications/delete (owner): the selected cards. Returns the ids that were deleted. */
export const deleteNotifications = (ids: string[]) => api.post<{ ids: string[] }>("/notifications/delete", { ids });
