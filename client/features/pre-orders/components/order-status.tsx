"use client";

import type { PreOrderLookup, PreOrderStatus } from "@common/modules/pre-order";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Money } from "@/features/sales-tracker/components/ui/primitives";
import { apiErrorMessage, isApiError } from "@/lib/api/errors";
import { cn } from "@/lib/utils";

import { lookupPreOrder } from "../api";
import { dayLabel } from "../lib/days";

const CODE = /^[2-9A-HJ-NP-Z]{6}$/;

const STEPS: { status: PreOrderStatus; label: string; detail: string }[] = [
  { status: "pending", label: "Received", detail: "We got your order and will confirm it soon." },
  { status: "confirmed", label: "Confirmed", detail: "We’ll bake it for you. Have the amount ready." },
  { status: "completed", label: "Handed over", detail: "Enjoy! Thank you for ordering." },
];

/** A box for the 6-character code; opens `/order/<code>`. */
export function OrderCodeForm({ initial = "" }: { initial?: string }) {
  const router = useRouter();
  const [code, setCode] = useState(initial);
  const valid = CODE.test(code);
  function submit(event: FormEvent) {
    event.preventDefault();
    if (valid) router.push(`/order/${code}`);
  }
  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
      <Label className="flex min-w-0 flex-1 flex-col items-stretch gap-1.5 text-base font-normal">
        <span className="text-label font-semibold text-foreground">Order code</span>
        <Input
          value={code}
          onChange={(e) =>
            setCode(
              e.target.value
                .toUpperCase()
                .replace(/[^0-9A-Z]/g, "")
                .slice(0, 6),
            )
          }
          placeholder="e.g. K7M3QX"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          className="h-11 font-mono text-body-lg tracking-widest"
        />
      </Label>
      <Button type="submit" size="pill" disabled={!valid}>
        Check
      </Button>
    </form>
  );
}

/** The customer's view of one pre-order: status, day and what they pay. Loaded in the browser (rate limit is per visitor). */
export function OrderStatus({ code }: { code: string }) {
  const [order, setOrder] = useState<PreOrderLookup | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const valid = CODE.test(code);

  useEffect(() => {
    if (!valid) return;
    let cancelled = false;
    lookupPreOrder(code).then(
      (found) => !cancelled && setOrder(found),
      (e) => {
        if (cancelled) return;
        setOrder(null);
        setError(
          isApiError(e) && e.statusCode === 404 ? "We couldn’t find an order with that code." : apiErrorMessage(e),
        );
      },
    );
    return () => {
      cancelled = true;
    };
  }, [code, valid]);

  if (!valid || order === null) {
    return (
      <div className="flex flex-col gap-4">
        <p role="alert" className="m-0 text-body-lg text-foreground-2">
          {valid ? error : "That isn’t an order code. It has 6 letters and numbers, like K7M3QX."}
        </p>
        <OrderCodeForm />
      </div>
    );
  }
  if (order === undefined) return <p className="m-0 text-body-lg text-muted-foreground">Looking up your order…</p>;

  const cancelled = order.status === "cancelled";
  const reached = STEPS.findIndex((step) => step.status === order.status);

  return (
    <article className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <p className="m-0 text-body-lg text-foreground-2">
          Hi {order.firstName}, here’s your pre-order for{" "}
          <strong className="text-foreground">{dayLabel(order.pickupDate)}</strong>
          {order.handoffTime && <>, {order.handoffTime}</>}.
        </p>
        <span className="font-mono text-label font-semibold tracking-widest text-muted-foreground">{order.code}</span>
      </header>

      {cancelled ? (
        <div role="status" className="rounded-card bg-danger-bg px-5 py-4 text-body text-danger-alert-text">
          <p className="m-0 font-semibold">This order was cancelled.</p>
          {order.cancelReason && <p className="m-0 mt-1">Reason: {order.cancelReason}</p>}
        </div>
      ) : (
        <ol aria-label="Order status" className="m-0 flex list-none flex-col gap-0 p-0">
          {STEPS.map((step, index) => {
            const done = index <= reached;
            const current = index === reached;
            return (
              <li key={step.status} aria-current={current ? "step" : undefined} className="flex gap-3">
                <div className="flex flex-col items-center">
                  <span
                    className={cn(
                      "mt-1 size-4 shrink-0 rounded-full border-2",
                      done ? "border-primary bg-primary" : "border-input bg-background",
                    )}
                  />
                  {index < STEPS.length - 1 && (
                    <span className={cn("w-0.5 flex-1", index < reached ? "bg-primary" : "bg-border")} />
                  )}
                </div>
                <div className="flex flex-col pb-5">
                  <span
                    className={cn("text-body-lg font-semibold", done ? "text-foreground" : "text-muted-foreground")}
                  >
                    {step.label}
                    {!done && <span className="sr-only"> (not yet)</span>}
                  </span>
                  {current && <span className="text-body text-foreground-2">{step.detail}</span>}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <section aria-label="Items" className="rounded-card border border-border bg-surface-product px-5 py-4">
        <ul className="m-0 flex list-none flex-col gap-1 p-0 text-body">
          {order.items.map((item) => (
            <li key={item.productName} className="flex justify-between gap-3">
              <span className="min-w-0 text-foreground">
                <span className="tabular font-bold">{item.quantity}×</span> {item.productName}
              </span>
              <Money amount={Math.round(item.price * 100 * item.quantity) / 100} className="text-foreground-2" />
            </li>
          ))}
          <li className="flex justify-between gap-3 border-t border-border pt-1.5 font-semibold text-foreground">
            <span>{order.status === "completed" ? "Paid" : "To pay at hand-over"}</span>
            <Money amount={order.total} />
          </li>
        </ul>
      </section>
    </article>
  );
}
