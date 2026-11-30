# Pre-orders: `/menu` bag and `/cms/pre-orders`

Students reserve items for a school day from `/menu`; the owner hands them over at school, and the customer pays then. The CMS page shows a **bake list** per day so enough is baked. Spec: `docs/specs/2026-11-26-pre-orders.md`.

## How it works

- **Open/closed:** `BusinessSettings.preOrdersOpen`, switched with `PUT /menu/settings/pre-orders` (the CMS page's switch, which then expires the `menu` cache tag). When closed, `/menu` renders no `BagProvider`, so every pre-order control hides (`useBag()` returns null), and `POST /pre-orders` answers 409.
- **Customer side (`/menu`):** `MenuContent` wraps the menu in `BagProvider` (bag in `localStorage`, key `pato.preorder.bag`; unavailable or removed products drop out). CTAs: the landing hero's **Pre-order for school** (`/menu#pre-order`), `PreOrderNotice` in the page header beside the title (under it below 768px) (`app/(site)/menu/page.tsx`; a server component reading the settings, shown only while pre-orders are open: a card with the hand-over days and time), **Add to pre-order** in the product sheet (`AddToBag`; Call becomes an outline button), and the sticky `BagBar`. `CheckoutSheet` takes the day, name, email, contact number and note (name, email and number are remembered, key `pato.preorder.customer`). **Place pre-order** first opens `HandoffConfirm` (a modal over the checkout: day and time, be on time, amount to pay, confirmation email, contact us if you can't make it); the order is sent only after the customer ticks **I understand** and confirms there. It no longer asks for a grade & section: `handoff` is `""` on new orders and kept on older ones (shown on their CMS card).
- **Schedule:** `BusinessSettings.preOrderDays` (weekdays 1–5, default Thursday), `preOrderCutoffDays` and `preOrderCutoffTime` (orders close that many days before, 1–6, at that Manila time `HH:mm`, default `23:59`) and `preOrderHandoffTime` (free text, ≤ 80), saved through the same `PUT /menu/settings/pre-orders` (any of `open`, `days`, `cutoffDays`, `cutoffTime`, `handoffTime`). `BagProvider` gets them as `schedule`; the notice and the day picker read it, and the placed/confirmed emails show the time.
- **Owner side (`/cms/pre-orders`):** `AdminPreOrders` loads in the browser (the list needs the owner cookie, which a server component doesn't send): the last 30 days and everything after. The **Hand-over schedule** sits under the header, collapsed by default (its header shows a one-line summary); open, the days are a checklist in a select-style popover (`DaysSelect`) beside the cut-off and the time, all on one row on wide screens. Two selects side by side (stacked on phones): **Hand-over day** (All days, then each day with orders still to do and its count; starts on All days) and **Status** (To do, New, Confirmed, Handed over, Cancelled); then the bake list (confirmed + new per product, when one day is picked) and order cards with Confirm → Handed over, Cancel (optional reason) and Delete (cancelled only).
- **Daily limit** (`docs/specs/2026-11-30-owner-tools-batch.md`): `BusinessSettings.preOrderDailyLimit` (optional, 1–500, in the Hand-over schedule as "Most orders per day", `dailyLimit` in `PUT /menu/settings/pre-orders`; `null` removes it). Orders that aren't cancelled count, checked under an advisory lock per day in `PrismaPreOrderRepository.create`. Checkout loads `GET /pre-orders/full-days` when it opens and shows full days as "· full".
- **Ingredients:** under the bake list, `PrepIngredients` shows the day's ingredients scaled from each product's recipe (`GET /costing/prep`, `docs/architecture/costing.md`) and names products with no recipe.
- **Order status page** `/order/<code>` (public, `/order` has a code box): status steps, day, items, total; never email, number or note (`GET /pre-orders/lookup/:code`, 30 per IP per 15 min). Linked from every customer email and the "Pre-order sent!" view.
- **Handed over** (`status: completed`) creates a Sales Tracker entry in the same transaction, dated on the hand-over day at noon (or now when that is today or later) (`Pre-order <code>`, the order's items, note `<name>`, plus `· <section>` on older orders), so Progress counts it.
- **CMS notification:** each placed order makes one notification (name, items, total) pushed live to the CMS bell (`docs/architecture/admin.md`).
- **Emails** (`pre-order.mailer.ts`, Resend HTTP API): placed, confirmed, cancelled, each with a link to `/order/<code>`; plus a "New pre-order" email to `OWNER_EMAIL` when set. Skipped without `RESEND_API_KEY` and `EMAIL_FROM`; a failure is logged and never fails the request. The last customer email's kind, result (`sent` / `failed` / `skipped`) and time are saved on the order (`lastEmail`); the CMS card shows it with **Resend email** (`POST /pre-orders/:id/email`, the current status's email).

## Rules that must stay true

- Hand-over day: one of `preOrderDays` whose cut-off (`day − preOrderCutoffDays` at `preOrderCutoffTime`, Manila) is still ahead, up to 14 days ahead; `pickupDays()` in `client/features/pre-orders/lib/days.ts` and `assertPickupDate()` in `server/src/modules/pre-order/pre-order.service.ts` must agree. `MAX_DAYS_AHEAD` is in both.
- Prices come from the products on the server, at the hand-over day's price (sale while that day ≤ `discountEndsAt`), and are copied into the order.
- **Contact number** (`docs/specs/2026-11-27-pre-order-contact-number.md`): required on new orders, 7–15 digits (spaces, dashes, dots, brackets, a leading +), up to 20 characters; orders placed before it have `""`, and the CMS card hides it then.
- Only available, non-archived products; 1–20 lines, 1–50 each.
- **Sizes** (`docs/specs/2026-11-27-product-sizes.md`): a product with sizes needs an available size (`variant`) per line; the bag keys lines `productId::size`, and the order line is saved as `Name (Size)` at that size's price, so the bake list, emails and Sales Tracker show the size.
- Order reads and changes need the owner session (orders hold customers' emails and numbers). Public: `POST /pre-orders` (its hidden `website` field must stay empty), `GET /pre-orders/full-days` and `GET /pre-orders/lookup/:code` (no contact details).

## Where to change what

| To change | Edit |
| --- | --- |
| Status rules, day rules, pricing, the Sales Tracker entry | `server/src/modules/pre-order/pre-order.service.ts`, `pre-order.repository.ts` |
| Field limits | `pre-order.schema.ts` and `shared/modules/pre-order.ts` (client limits in the checkout and `bag-provider.tsx`) |
| Email wording | `renderPreOrderEmail()`, `renderOwnerAlert()` in `pre-order.mailer.ts` |
| Order status page | `client/features/pre-orders/components/order-status.tsx`, `client/app/(site)/order/`, `lookup()` in `pre-order.service.ts` |
| Daily limit, full days | `create()`/`fullDays()` in `pre-order.repository.ts` and `pre-order.service.ts`, `ScheduleForm` in `admin-pre-orders.tsx`, checkout's `fullDays` |
| Bag, bag bar, checkout | `client/features/pre-orders/components/bag-provider.tsx`, `bag-bar.tsx`, `checkout-sheet.tsx` |
| Schedule (days, cut-off, time), its CMS form | `server/src/modules/menu/menu.schema.ts` (`updatePreOrderSettingsSchemas`), `ScheduleForm` in `admin-pre-orders.tsx`, `lib/days.ts` (`pickupDays`, `cutoffText`, `timeText`) |
| Sheet CTA, menu notice, hand-over details modal (`HandoffConfirm` in `checkout-sheet.tsx`), landing CTA | `add-to-bag.tsx`, `pre-order-notice.tsx`, `preOrderHref` in `features/menu/components/landing-hero.tsx` |
| CMS page, bake list | `client/features/pre-orders/components/admin-pre-orders.tsx` |
| API calls | `client/features/pre-orders/api.ts` |
