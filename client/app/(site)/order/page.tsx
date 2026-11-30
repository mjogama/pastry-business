import type { Metadata } from "next";
import { Suspense } from "react";

import { CONTAINER, SiteFooter, SiteTopBar } from "@/features/menu/components/site-chrome";
import { FooterSkeleton, TopBarSkeleton } from "@/features/menu/components/skeletons";
import { OrderCodeForm } from "@/features/pre-orders/components/order-status";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Check your pre-order", robots: { index: false } };

/** Enter an order code to see its status. */
export default function OrderLookupPage() {
  return (
    <>
      <Suspense fallback={<TopBarSkeleton page="menu" />}>
        <SiteTopBar page="menu" />
      </Suspense>
      <main className={cn(CONTAINER, "flex max-w-xl flex-1 flex-col gap-6 pt-7 pb-page-end")}>
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-menu-title font-bold tracking-menu-title text-foreground">
            Check your pre-order
          </h1>
          <p className="m-0 text-body-lg text-muted-foreground">The code is in your confirmation email.</p>
        </div>
        <OrderCodeForm />
      </main>
      <Suspense fallback={<FooterSkeleton />}>
        <SiteFooter />
      </Suspense>
    </>
  );
}
