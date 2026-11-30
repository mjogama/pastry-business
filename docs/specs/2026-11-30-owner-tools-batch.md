# Owner tools batch (from SUGGESTIONS.md)

- **Status:** done
- **Date:** 2026-11-30
- **Pages / modules:** `/progress`, `/cms/pre-orders`, `/menu` checkout, `/order/<code>`, `server/src/modules/{pre-order,sales-entry,menu,costing}`, `.github/workflows/check.yml`
- **Requested by:** owner ("implement the features in SUGGESTIONS.md, except the CSV and backups")

## Summary

Everything left in `SUGGESTIONS.md` except CSV export and backups: sessions that expire in production, server-side Progress totals, saved email results with a resend button, completed orders dated on their hand-over day, more route tests, CI, an owner email per new order, a daily order limit, ingredients on the bake list, ingredient costs and margins, and a public order status page.

## Scope

**In scope**

- **Token expiry required in production:** `JWT_ACCESS_TTL_SECONDS` and `JWT_REFRESH_TTL_SECONDS` must be set when `NODE_ENV=production`, or the API won't start.
- **Progress summary:** `GET /sales-entries/summary?from&to` returns totals per day, product (names merged ignoring case) and weekday, worked out in SQL. Progress loads two summaries per range (this one and the previous one) instead of every entry.
- **Email tracking:** each order saves its last customer email (`placed` / `confirmed` / `cancelled`, `sent` / `failed` / `skipped`, when). The CMS card shows it, with **Resend email** (`POST /pre-orders/:id/email`, the email for the current status; 409 for handed-over orders or when email isn't set up).
- **Completion date:** the Sales Tracker entry made by **Handed over** is dated on the hand-over day (noon), or now when that is today or the order is completed early (entries can't be in the future).
- **Owner alert:** `OWNER_EMAIL` (optional) gets an email for every new order with name, email, number, note and items.
- **Daily limit:** `BusinessSettings.preOrderDailyLimit` (1–500, or none), set in the Hand-over schedule. Orders that aren't cancelled count. Checked under a Postgres advisory lock per day so two customers can't take the last place. `GET /pre-orders/full-days` (public) lists full days from today on; checkout shows them as "· full" and can't pick them.
- **Prep list:** under the bake list, the day's ingredients scaled from each product's recipe (`GET /costing/prep?date=`), batches, and the products with no recipe linked.
- **Costs and margins:** ingredient prices, product → recipe links and margins live on `/costing` (`docs/specs/2026-11-30-costing.md`). Progress's Top products shows cost and profit for products with a cost.
- **Order lookup:** `/order/<code>` (public) shows status steps, day, items and total, but no email, number or note. `GET /pre-orders/lookup/:code`, 30 lookups per IP per 15 minutes. Emails and the "Pre-order sent!" view link to it; `/order` has a code box.
- **Route tests:** products, categories and media routes run end to end on fake repositories (`moduleApp()` in `tests/helpers.ts`).
- **CI:** GitHub Actions runs `npm run check` on pull requests and pushes to `main`, with a Postgres service and the migrations applied.

**Out of scope**

- CSV export, backups (left open in `SUGGESTIONS.md`); SMS alerts; a per-product daily limit.

## Design

- Migration `20261130140000_suggestions_and_costing`: `business_settings.preOrderDailyLimit`, `pre_orders.emailKind/emailStatus/emailAt` (enums `PreOrderEmailKind`, `PreOrderEmailStatus`), plus the costing tables.
- `PreOrderMailer.send` returns the result; `sendOwnerAlert` is new. `PreOrderRepository.create(input, dailyLimit?)` returns null when the day is full (409 "That day is full").
- Contracts: `shared/modules/pre-order.ts` (`PreOrderEmail`, `FullDays`, `PreOrderLookup`, `dailyLimit`), `shared/modules/sales-entry.ts` (`SalesSummary`), `shared/modules/menu.ts` (`preOrderDailyLimit`).
- Sizes share one ingredient cost per piece (a product links one recipe).

## Open questions

- None blocking. A cost per size would need a recipe (or a scale) per size.

## Changes

- Server: `pre-order.{mailer,repository,service,controller,routes,schema}.ts`, `menu.{schema,repository,service}.ts`, `sales-entry.{repository,service,schema,controller,routes,module}.ts`, `app/config/env.ts`, `.env.example` (`OWNER_EMAIL`).
- Client: `features/progress/` (new `api.ts`; `lib/progress.ts`, `progress.tsx`, `progress-loader.tsx`, `top-products.tsx`), `features/pre-orders/` (`api.ts`, `admin-pre-orders.tsx`, `checkout-sheet.tsx`, new `prep-ingredients.tsx`, `order-status.tsx`), `app/(site)/order/`, `features/menu/lib/normalize.ts`.
- Tests: `pre-order.test.ts`, `menu.test.ts`, `sales-entry.service.test.ts`, new `catalog-routes.test.ts`, `costing.test.ts`; `tests/helpers.ts` (`moduleApp`).
- CI: `.github/workflows/check.yml`.
- Checked with `npm run check` (server: 16 files, 140 tests); the summary SQL was run against the local database.
