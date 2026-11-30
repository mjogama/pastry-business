# CMS order notifications

- **Status:** done
- **Date:** 2026-11-30
- **Pages / modules:** `/cms` (sidebar), `server/src/modules/notification`, `server/src/shared/realtime`
- **Requested by:** owner

## Summary

When a customer places a pre-order on `/menu`, every signed-in owner sees a notification in the CMS at once (Socket.IO). A bell beside the theme switch in the sidebar shows how many notification cards there are and opens them.

## Scope

**In scope**

- One notification per placed pre-order, saved in the database (survives reloads) and pushed live.
- Panel styled after a social-app notification list: title + ⋯ (Mark all as read, Select to read or delete), **All / Unread** pills, rows with name, items × quantity, total, time ago, unread dot. Each row's ⋯ (top right) holds **Mark as read** and **Delete notification**.
- Bell + count (total cards, `99+` above 99) next to the theme switch: side by side when the rail is open, stacked when collapsed, also in the phone drawer.
- **Select** (header ⋯): a tick on each card and a bar with Select all / *n* selected, **Mark as read** (the unread ones picked) and **Delete** (asks *Keep* / *Delete n* first). **Done** leaves it.
- Reads and deletes sync across the owner's tabs and devices.

**Out of scope**

- Sounds, browser push, toasts, notifications for other events (confirm, cancel).

## Design

- **Data:** `Notification` model (`notifications` table): `preOrderId` (unique, `SET NULL` when the order is deleted), `customerName`, `items` JSON (`{ productName, quantity }[]`), `total` (`DECIMAL(10,2)`), `readAt`, `createdAt`. Name, items and total are copied from the saved order (the server-priced lines), so they always match it. Total is summed in centavos.
- **Created:** `PreOrderService.create` calls `NotificationService.preOrderPlaced(order)` after the order is saved. `preOrderId` is unique, so an order never gets two. A failure is logged and never fails the customer's order.
- **API (owner only):** `GET /notifications` (newest 200), `PATCH /notifications/:id/read`, `DELETE /notifications/:id`, and for a selection `POST /notifications/read` and `POST /notifications/delete` with `{ ids }` (1–200 uuids; ids already gone are skipped, so two tabs can't make it fail). Contract: `shared/modules/notification.ts`.
- **Real-time:** Socket.IO on the API's HTTP server, path `/socket.io`, CORS `BASE_URL` with credentials. The handshake checks the same `access_token` cookie and token version as `requireAuth`; sockets are dropped when the token expires and on "sign out everywhere". Events: `notification:created`, `notification:updated`, `notification:deleted`, sent to the `owners` room.
- **Client:** `NotificationsProvider` (in `AdminShell`) loads the list, connects, applies events (events that arrive during a load are replayed over it), reloads on every reconnect, and on an `unauthorized` refusal refreshes the session once and reconnects.

## Open questions

- Count shows **all** cards (as asked), not only unread ones.

## Changes

- Server: `prisma/schema.prisma` + migration `20261130120000_add_notifications`; `src/modules/notification/*`; `src/shared/realtime/owner-socket.ts`; `server.ts` (attach, shutdown); `routes/v1/routes.ts`; `pre-order.service.ts` / `.module.ts` (notifier); `auth.service.ts` (drop sockets on sign out everywhere); `shared/auth/tokens.ts` (`expiresAt`). Packages: `socket.io`, dev `socket.io-client`.
- Shared: `shared/modules/notification.ts`.
- Client: `features/notifications/` (`api.ts`, `notifications-provider.tsx`, `notification-bell.tsx`), `features/admin/components/admin-shell.tsx`. Package: `socket.io-client`.
- Tests: `tests/notification.test.ts`, `tests/owner-socket.test.ts`, `tests/pre-order.test.ts`. `npm run check` passes.
- Deploy: run `npm run server:migrate`; the host must allow WebSockets (Railway does). No new env vars.
