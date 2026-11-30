import type { Metadata } from "next";
import { Suspense } from "react";

import { CONTAINER, SiteFooter, SiteTopBar } from "@/features/menu/components/site-chrome";
import { FooterSkeleton, TopBarSkeleton } from "@/features/menu/components/skeletons";
import { OrderStatus } from "@/features/pre-orders/components/order-status";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Your pre-order", robots: { index: false } };

/** A customer's pre-order by its code: status, day and total. No contact details are shown. */
/** Reads the code from the URL inside a Suspense boundary, so the rest of the page prerenders. */
async function OrderFromParams({ params }: { params: PageProps<"/order/[code]">["params"] }) {
  const { code } = await params;
  return <OrderStatus code={decodeURIComponent(code).toUpperCase()} />;
}

export default function OrderPage({ params }: PageProps<"/order/[code]">) {
  return (
    <>
      <Suspense fallback={<TopBarSkeleton page="menu" />}>
        <SiteTopBar page="menu" />
      </Suspense>
      <main className={cn(CONTAINER, "flex max-w-xl flex-1 flex-col gap-6 pt-7 pb-page-end")}>
        <h1 className="font-display text-menu-title font-bold tracking-menu-title text-foreground">Your pre-order</h1>
        <Suspense fallback={<p className="m-0 text-body-lg text-muted-foreground">Looking up your order…</p>}>
          <OrderFromParams params={params} />
        </Suspense>
      </main>
      <Suspense fallback={<FooterSkeleton />}>
        <SiteFooter />
      </Suspense>
    </>
  );
}
