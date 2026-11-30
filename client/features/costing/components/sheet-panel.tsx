"use client";

import { ExternalLinkIcon } from "lucide-react";
import { type FormEvent, useEffect, useId, useState } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiErrorMessage } from "@/lib/api/errors";
import { cn } from "@/lib/utils";

import { getCostingSheet, saveCostingSheet } from "../api";

const sheetUrl = (sheetId: string) => `https://docs.google.com/spreadsheets/d/${sheetId}/edit`;

/**
 * The Sheet tab: the owner's Google Sheet, embedded live. Editing in the frame needs the browser signed in to a
 * Google account with access (some browsers block that sign-in inside a frame), so "Open in Google Sheets" is
 * always there.
 */
export function SheetPanel() {
  const [sheetId, setSheetId] = useState<string | null | undefined>(undefined);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    let active = true;
    getCostingSheet()
      .then((sheet) => active && setSheetId(sheet.sheetId))
      .catch((e) => {
        if (!active) return;
        setSheetId(null);
        setLoadError(apiErrorMessage(e));
      });
    return () => {
      active = false;
    };
  }, []);

  if (sheetId === undefined) return <p className="m-0 text-body text-muted-foreground">Loading sheet…</p>;
  if (loadError) {
    return (
      <p role="alert" className="m-0 rounded-card bg-danger-bg px-5 py-4 text-body text-danger-alert-text">
        Couldn’t load the sheet. {loadError}
      </p>
    );
  }

  if (!sheetId || editing) {
    return (
      <SheetLinkForm
        hasSheet={Boolean(sheetId)}
        onSaved={(next) => {
          setSheetId(next);
          setEditing(false);
        }}
        onCancel={sheetId ? () => setEditing(false) : undefined}
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="m-0 text-label text-muted-foreground">
          Changes save to Google Sheets. Sign in to Google in this browser to edit here.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="ghost" size="pill" onClick={() => setEditing(true)}>
            Change sheet
          </Button>
          <a
            href={sheetUrl(sheetId)}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(buttonVariants({ variant: "outline", size: "pill" }))}
          >
            <ExternalLinkIcon aria-hidden="true" />
            Open in Google Sheets
          </a>
        </div>
      </div>
      <iframe
        key={sheetId}
        title="Costing sheet (Google Sheets)"
        src={`${sheetUrl(sheetId)}?rm=minimal`}
        allow="clipboard-read; clipboard-write"
        className="h-[70vh] min-h-[420px] w-full rounded-card border border-input bg-card"
      />
    </div>
  );
}

function SheetLinkForm({
  hasSheet,
  onSaved,
  onCancel,
}: {
  hasSheet: boolean;
  onSaved: (sheetId: string | null) => void;
  onCancel?: () => void;
}) {
  const id = useId();
  const [link, setLink] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(next: string | null) {
    setSaving(true);
    setError(null);
    try {
      onSaved((await saveCostingSheet(next)).sheetId);
    } catch (e) {
      setError(apiErrorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (link.trim()) void save(link.trim());
  }

  return (
    <form onSubmit={submit} className="flex max-w-2xl flex-col gap-3">
      <p className="m-0 text-body text-muted-foreground">
        Show a Google Sheet here. In Google Sheets, copy the link from the address bar (or Share → Copy link) and paste
        it below. Only people you share the sheet with in Google can open it.
      </p>
      <Label htmlFor={`${id}-link`} className="text-label">
        Google Sheets link
      </Label>
      <Input
        id={`${id}-link`}
        type="url"
        inputMode="url"
        required
        maxLength={500}
        placeholder="https://docs.google.com/spreadsheets/d/…"
        value={link}
        onChange={(e) => setLink(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error && (
        <p id={`${id}-error`} role="alert" className="m-0 text-label text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="pill" disabled={saving}>
          {saving ? "Saving…" : "Show sheet"}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" size="pill" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
        )}
        {hasSheet && (
          <Button type="button" variant="ghost" size="pill" onClick={() => void save(null)} disabled={saving}>
            Remove sheet
          </Button>
        )}
      </div>
    </form>
  );
}
