"use client";

import type { Notification } from "@common/modules/notification";
import { BellIcon, CheckCheckIcon, CheckIcon, EllipsisIcon, ListChecksIcon, Trash2Icon } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { formatPeso } from "@/features/sales-tracker/lib/money";
import { apiErrorMessage } from "@/lib/api/client";
import { cn } from "@/lib/utils";

import { useNotifications } from "./notifications-provider";

type Filter = "all" | "unread";

const isUnread = (notification: Notification) => notification.readAt === undefined;

/** `now`, `5m`, `3h`, `2d`, `1w`: how long ago the order was placed. */
const ago = (iso: string, now: number) => {
  const minutes = Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000));
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  return days < 7 ? `${days}d` : `${Math.floor(days / 7)}w`;
};

/** The current time, updated every minute, so "5m" ages while the panel is open. */
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** Runs a call with a busy flag and keeps its error text; resolves whether it worked. */
function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (failure) {
      setError(apiErrorMessage(failure));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

const MORE = "size-9 shrink-0 rounded-pill text-muted-foreground hover:bg-muted hover:text-foreground [&_svg]:size-5";

/** The box a card shows at its left while selecting. */
const Tick = ({ on }: { on: boolean }) => (
  <span
    aria-hidden="true"
    className={cn(
      "flex size-5 shrink-0 items-center justify-center rounded-sm border",
      on ? "border-primary bg-primary text-primary-foreground" : "border-input bg-surface-inset",
    )}
  >
    {on && <CheckIcon className="size-3.5" />}
  </span>
);

/**
 * One placed pre-order: the customer's name, each item with its quantity, the total and how long ago. Unread ones
 * are bold with a dot. The ⋯ top right holds Mark as read and Delete; while selecting, the whole row toggles a tick.
 */
const NotificationRow = ({
  notification,
  now,
  selecting,
  selected,
  onToggle,
}: {
  notification: Notification;
  now: number;
  selecting: boolean;
  selected: boolean;
  onToggle: () => void;
}) => {
  const { markRead, remove } = useNotifications();
  const { busy, error, run } = useAction();
  const unread = isUnread(notification);
  const name = notification.customerName;

  const body = (
    <span className="flex min-w-0 flex-1 flex-col gap-1">
      <span className={cn("truncate text-body-lg text-foreground", unread ? "font-bold" : "font-semibold")}>
        {name}
      </span>
      <span className={cn("flex flex-col text-body", unread ? "text-foreground" : "text-muted-foreground")}>
        {notification.items.map((item, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: lines are fixed once the order is placed
          <span key={index}>
            <span className="tabular font-bold">{item.quantity}×</span> {item.productName}
          </span>
        ))}
      </span>
      <span className="flex items-center gap-2 text-body">
        <span className="tabular font-bold text-foreground">{formatPeso(notification.total)}</span>
        <span aria-hidden="true" className="text-muted-foreground">
          ·
        </span>
        <time
          dateTime={notification.createdAt}
          title={new Date(notification.createdAt).toLocaleString()}
          className={cn("text-label", unread ? "font-semibold text-honey" : "text-muted-foreground")}
        >
          {ago(notification.createdAt, now)}
        </time>
      </span>
    </span>
  );

  if (selecting) {
    return (
      <li>
        <Button
          variant="bare"
          role="checkbox"
          aria-checked={selected}
          aria-label={`Select ${name}’s notification`}
          onClick={onToggle}
          className={cn(
            "h-auto w-full items-start justify-start gap-3 rounded-card px-3 py-3 text-left font-normal whitespace-normal hover:bg-muted",
            selected && "bg-muted",
          )}
        >
          <span className="pt-0.5">
            <Tick on={selected} />
          </span>
          {body}
        </Button>
      </li>
    );
  }

  return (
    <li className="relative flex items-start gap-2 rounded-card py-3 pr-1 pl-3 hover:bg-muted/60">
      {body}
      <div className="flex shrink-0 flex-col items-center gap-3">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button variant="bare" size="icon" aria-label={`Options for ${name}’s notification`} className={MORE} />
            }
            disabled={busy}
          >
            <EllipsisIcon aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            {unread && (
              <DropdownMenuItem onClick={() => void run(() => markRead(notification.id))}>
                <CheckIcon aria-hidden="true" />
                Mark as read
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => void run(() => remove(notification.id))} className="text-destructive">
              <Trash2Icon aria-hidden="true" />
              Delete notification
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {unread && (
          <span className="size-3 rounded-pill bg-honey">
            <span className="sr-only">Unread</span>
          </span>
        )}
      </div>
      {error && (
        <p role="alert" className="absolute right-3 bottom-1 text-label text-destructive">
          {error}
        </p>
      )}
    </li>
  );
};

const BAR_BUTTON = "h-9 rounded-pill px-3 text-label font-semibold";

/** Bar shown while selecting: Select all / n selected, Mark as read, Delete (asks once), Done. */
const SelectionBar = ({
  shown,
  selected,
  allSelected,
  unreadSelected,
  onSelectAll,
  onDone,
  onCleared,
}: {
  shown: Notification[];
  selected: string[];
  allSelected: boolean;
  unreadSelected: string[];
  onSelectAll: () => void;
  onDone: () => void;
  onCleared: () => void;
}) => {
  const { markManyRead, removeMany } = useNotifications();
  const { busy, error, run } = useAction();
  const [confirming, setConfirming] = useState(false);

  return (
    <div className="sticky top-0 z-10 flex flex-col gap-2 border-b border-border bg-popover py-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="bare"
          role="checkbox"
          aria-checked={allSelected}
          disabled={shown.length === 0}
          onClick={onSelectAll}
          className="h-9 gap-2 rounded-pill px-1.5 text-label font-semibold"
        >
          <Tick on={allSelected} />
          {selected.length > 0 ? `${selected.length} selected` : "Select all"}
        </Button>
        <span className="flex-1" />
        {confirming ? (
          <>
            <Button variant="outline" className={BAR_BUTTON} disabled={busy} onClick={() => setConfirming(false)}>
              Keep
            </Button>
            <Button
              variant="destructive"
              className={BAR_BUTTON}
              disabled={busy}
              onClick={() => void run(() => removeMany(selected)).then((ok) => ok && onDone())}
            >
              {busy ? "Deleting…" : `Delete ${selected.length}`}
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="outline"
              className={BAR_BUTTON}
              disabled={busy || unreadSelected.length === 0}
              onClick={() => void run(() => markManyRead(unreadSelected)).then((ok) => ok && onCleared())}
            >
              <CheckIcon aria-hidden="true" />
              Read
            </Button>
            <Button
              variant="outline"
              className={cn(BAR_BUTTON, "text-destructive")}
              disabled={busy || selected.length === 0}
              onClick={() => setConfirming(true)}
            >
              <Trash2Icon aria-hidden="true" />
              Delete
            </Button>
            <Button variant="ghost" className={BAR_BUTTON} onClick={onDone}>
              Done
            </Button>
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="text-label text-destructive">
          {error}
        </p>
      )}
    </div>
  );
};

/** Title with ⋯ (Mark all as read, Select), All / Unread, and the rows. */
const NotificationPanel = () => {
  const { notifications, error, markManyRead } = useNotifications();
  const now = useNow();
  const [filter, setFilter] = useState<Filter>("all");
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const headerAction = useAction();

  const all = notifications ?? [];
  const unread = all.filter(isUnread);
  const shown = filter === "unread" ? unread : all;
  // Only rows still shown count: ones deleted elsewhere, or read under Unread, drop out.
  const selected = shown.filter((n) => picked.has(n.id)).map((n) => n.id);
  const allSelected = shown.length > 0 && selected.length === shown.length;
  const unreadSelected = shown.filter((n) => picked.has(n.id) && isUnread(n)).map((n) => n.id);

  const stopSelecting = () => {
    setSelecting(false);
    setPicked(new Set());
  };

  const toggle = (id: string) =>
    setPicked((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <>
      <div className="flex items-center justify-between gap-2 px-1">
        <PopoverTitle className="font-display text-heading font-bold text-foreground">Notifications</PopoverTitle>
        {notifications && notifications.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button variant="bare" size="icon" aria-label="Notification options" className={MORE} />}
              disabled={headerAction.busy}
            >
              <EllipsisIcon aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem
                disabled={unread.length === 0}
                onClick={() => void headerAction.run(() => markManyRead(unread.map((n) => n.id)))}
              >
                <CheckCheckIcon aria-hidden="true" />
                Mark all as read
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setSelecting(true)}>
                <ListChecksIcon aria-hidden="true" />
                Select to read or delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      <fieldset className="m-0 flex gap-1.5 border-0 px-1">
        <legend className="sr-only">Show</legend>
        {(["all", "unread"] as const).map((value) => (
          <Button
            key={value}
            variant="bare"
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
            className={cn(
              "h-9 rounded-pill px-4 text-body font-semibold",
              filter === value ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-muted",
            )}
          >
            {value === "all" ? "All" : `Unread${unread.length > 0 ? ` (${unread.length})` : ""}`}
          </Button>
        ))}
      </fieldset>

      {(headerAction.error || (error && notifications === null)) && (
        <p role="alert" className="px-1 text-body text-destructive">
          {headerAction.error ?? error}
        </p>
      )}

      {selecting && shown.length > 0 && (
        <SelectionBar
          shown={shown}
          selected={selected}
          allSelected={allSelected}
          unreadSelected={unreadSelected}
          onSelectAll={() => setPicked(allSelected ? new Set() : new Set(shown.map((n) => n.id)))}
          onDone={stopSelecting}
          onCleared={() => setPicked(new Set())}
        />
      )}

      {notifications === null ? (
        !error && <p className="px-1 py-2 text-body text-muted-foreground">Loading…</p>
      ) : shown.length === 0 ? (
        <p className="px-1 py-6 text-center text-body text-muted-foreground">
          {filter === "unread" ? "No unread notifications" : "No notifications"}
        </p>
      ) : (
        <ul className="-mx-1.5 flex flex-col">
          {shown.map((notification) => (
            <NotificationRow
              key={notification.id}
              notification={notification}
              now={now}
              selecting={selecting}
              selected={picked.has(notification.id)}
              onToggle={() => toggle(notification.id)}
            />
          ))}
        </ul>
      )}
    </>
  );
};

/**
 * 44×44 bell beside the theme toggle in the CMS sidebar. The number is how many notification cards there are;
 * pressing it opens the panel. `side` is where it opens: right of the desktop rail, above in the phone drawer.
 */
export function NotificationBell({ side = "right" }: { side?: "right" | "top" }) {
  const { notifications } = useNotifications();
  const count = notifications?.length ?? 0;
  const label = count === 1 ? "1 notification" : `${count} notifications`;

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="secondary"
            size="icon-touch"
            aria-label={`Notifications, ${label}`}
            className="relative shrink-0 bg-muted text-foreground"
          />
        }
      >
        <BellIcon aria-hidden="true" />
        {count > 0 && (
          <span
            aria-hidden="true"
            className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-pill bg-primary px-1 text-micro font-bold text-primary-foreground tabular ring-2 ring-surface-2"
          >
            {count > 99 ? "99+" : count}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent
        side={side}
        align="end"
        sideOffset={8}
        collisionPadding={12}
        className="max-h-[calc(100dvh-24px)] w-[min(24rem,calc(100vw-24px))] gap-3 overflow-y-auto rounded-popover p-3 pt-4"
      >
        <NotificationPanel />
      </PopoverContent>
    </Popover>
  );
}
