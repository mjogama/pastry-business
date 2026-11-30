"use client";

import type { CostingNote, NoteDoc, NoteNode } from "@common/modules/costing";
import { ArrowLeftIcon, PlusIcon, SearchIcon, Trash2Icon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { apiErrorMessage } from "@/lib/api/errors";
import { cn } from "@/lib/utils";

import { createCostingNote, deleteCostingNote, listCostingNotes, saveCostingNote } from "../api";
import { EMPTY_DOC, NoteEditor } from "./note-editor";

const SAVE_DELAY_MS = 800;

type SaveState = "saved" | "unsaved" | "saving" | "error";

const updated = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Manila",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

/** The note's words, for the list preview and search. */
const plainText = (node: NoteNode): string =>
  node.text ?? (node.content ?? []).map(plainText).join(node.type === "doc" ? " " : " ");

const titleOf = (note: Pick<CostingNote, "title">) => note.title.trim() || "Untitled";

/**
 * Free notes for costing (ingredients, suppliers, sums): a list and a rich-text editor. Each change saves on its
 * own after a short pause; switching notes or leaving saves first.
 */
export function NotesPanel() {
  const [notes, setNotes] = useState<CostingNote[] | null | undefined>(undefined);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [state, setState] = useState<SaveState>("saved");
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<CostingNote | null>(null);

  /** The latest unsaved edit, by note. */
  const pending = useRef<{ id: string; title: string; content: NoteDoc } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saving = useRef<Promise<void> | null>(null);

  useEffect(() => {
    listCostingNotes().then(
      (list) => {
        setNotes(list);
        setSelectedId(
          (current) => current ?? (window.matchMedia("(min-width: 1024px)").matches ? (list[0]?.id ?? null) : null),
        );
      },
      (e) => {
        setNotes(null);
        setError(apiErrorMessage(e));
      },
    );
  }, []);

  const flush = useCallback(async (): Promise<void> => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (saving.current) await saving.current;
    const edit = pending.current;
    if (!edit) return;
    pending.current = null;
    setState("saving");
    saving.current = saveCostingNote(edit.id, { title: edit.title, content: edit.content })
      .then((saved) => {
        setNotes((list) => list?.map((n) => (n.id === saved.id ? { ...n, updatedAt: saved.updatedAt } : n)) ?? list);
        setState(pending.current ? "unsaved" : "saved");
        setError(null);
      })
      .catch((e: unknown) => {
        // Keep the edit so the next change (or leaving) tries again.
        pending.current ??= edit;
        setState("error");
        setError(apiErrorMessage(e));
      })
      .finally(() => {
        saving.current = null;
      });
    await saving.current;
  }, []);

  /** The list as last rendered, so an edit merges with the newest title and content, never a stale copy. */
  const latest = useRef<CostingNote[]>([]);
  latest.current = notes ?? [];

  const change = (id: string, patch: Partial<Pick<CostingNote, "title" | "content">>) => {
    const current = latest.current.find((n) => n.id === id);
    if (!current) return;
    const next = { ...current, ...patch };
    latest.current = latest.current.map((n) => (n.id === id ? next : n));
    setNotes((list) => list?.map((n) => (n.id === id ? { ...n, ...patch } : n)) ?? list);
    pending.current = { id, title: next.title, content: next.content };
    setState("unsaved");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), SAVE_DELAY_MS);
  };

  // Save before the tab closes, and warn while a save is outstanding.
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!pending.current && !saving.current) return;
      void flush();
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      void flush();
    };
  }, [flush]);

  async function select(id: string | null) {
    await flush();
    setSelectedId(id);
  }

  async function create() {
    setCreating(true);
    try {
      await flush();
      const note = await createCostingNote({ title: "", content: EMPTY_DOC });
      setNotes((list) => [note, ...(list ?? [])]);
      setSelectedId(note.id);
      setQuery("");
      setError(null);
    } catch (e) {
      setError(apiErrorMessage(e));
    } finally {
      setCreating(false);
    }
  }

  async function remove(note: CostingNote) {
    try {
      if (pending.current?.id === note.id) {
        if (timer.current) clearTimeout(timer.current);
        pending.current = null;
      }
      if (saving.current) await saving.current;
      await deleteCostingNote(note.id);
      setNotes((list) => list?.filter((n) => n.id !== note.id) ?? list);
      if (selectedId === note.id) setSelectedId(null);
      setConfirmDelete(null);
      setState("saved");
    } catch (e) {
      setError(apiErrorMessage(e));
    }
  }

  if (notes === undefined) return <p className="m-0 text-body text-muted-foreground">Loading notes…</p>;
  if (notes === null) {
    return (
      <p role="alert" className="m-0 rounded-card bg-danger-bg px-5 py-4 text-body text-danger-alert-text">
        Couldn’t load notes. {error}
      </p>
    );
  }

  const needle = query.trim().toLowerCase();
  const shown = needle
    ? notes.filter((n) => `${n.title} ${plainText(n.content)}`.toLowerCase().includes(needle))
    : notes;
  const selected = notes.find((n) => n.id === selectedId) ?? null;

  return (
    <div className="flex min-h-[32rem] flex-1 gap-5 lg:h-[calc(100dvh-14rem)]">
      <aside
        aria-label="Notes"
        className={cn("flex w-full flex-col gap-3 lg:w-72 lg:shrink-0", selected && "max-lg:hidden")}
      >
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <SearchIcon
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              aria-label="Search notes"
              placeholder="Search notes"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-11 pl-9"
            />
          </div>
          <Button size="pill" onClick={() => void create()} disabled={creating}>
            <PlusIcon aria-hidden="true" />
            New
          </Button>
        </div>
        {shown.length === 0 ? (
          <p className="m-0 py-4 text-body text-muted-foreground">
            {notes.length === 0 ? "No notes yet. Start one with New." : "No notes match."}
          </p>
        ) : (
          <ul className="m-0 flex min-h-0 list-none flex-col gap-1.5 overflow-y-auto p-0">
            {shown.map((note) => (
              <li key={note.id}>
                <Button
                  type="button"
                  variant="bare"
                  aria-current={note.id === selectedId ? "true" : undefined}
                  onClick={() => void select(note.id)}
                  className={cn(
                    "flex h-auto w-full flex-col items-stretch gap-0.5 rounded-control border px-3.5 py-2.5 text-left font-normal whitespace-normal outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none",
                    note.id === selectedId
                      ? "border-primary bg-surface-note"
                      : "border-border bg-surface-product hover:bg-muted",
                  )}
                >
                  <span className="truncate font-semibold text-foreground">{titleOf(note)}</span>
                  <span className="line-clamp-2 text-label text-muted-foreground">
                    {plainText(note.content).trim() || "Empty note"}
                  </span>
                  <span className="text-label-sm text-foreground-faint">
                    {updated.format(new Date(note.updatedAt))}
                  </span>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </aside>

      {selected ? (
        <section aria-label={titleOf(selected)} className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="flex items-center gap-2">
            <Button
              variant="nav"
              size="icon-touch"
              aria-label="All notes"
              className="lg:hidden"
              onClick={() => void select(null)}
            >
              <ArrowLeftIcon aria-hidden="true" />
            </Button>
            <Input
              aria-label="Title"
              placeholder="Untitled"
              maxLength={80}
              value={selected.title}
              onChange={(e) => change(selected.id, { title: e.target.value })}
              className="h-11 min-w-0 flex-1 border-transparent bg-transparent px-1 font-display text-section font-bold shadow-none focus-visible:border-border"
            />
            <span
              role="status"
              className={cn(
                "shrink-0 text-label",
                state === "error" ? "font-semibold text-destructive" : "text-muted-foreground",
              )}
            >
              {{ saved: "Saved", unsaved: "Editing…", saving: "Saving…", error: "Not saved" }[state]}
            </span>
            <Button
              variant="ghost"
              size="icon-touch"
              aria-label={`Delete ${titleOf(selected)}`}
              onClick={() => setConfirmDelete(selected)}
            >
              <Trash2Icon aria-hidden="true" />
            </Button>
          </div>
          {error && (
            <p role="alert" className="m-0 text-label text-destructive">
              {error}
            </p>
          )}
          <NoteEditor
            key={selected.id}
            content={selected.content}
            label={`${titleOf(selected)} note`}
            onChange={(content) => change(selected.id, { content })}
          />
        </section>
      ) : (
        <div className="hidden flex-1 items-center justify-center rounded-card border border-dashed border-border text-body text-muted-foreground lg:flex">
          Pick a note, or start a new one.
        </div>
      )}

      <Dialog open={confirmDelete !== null} onOpenChange={(open) => !open && setConfirmDelete(null)}>
        <DialogContent>
          {confirmDelete && (
            <>
              <DialogHeader>
                <DialogTitle>Delete “{titleOf(confirmDelete)}”?</DialogTitle>
                <DialogDescription>The note is gone for good.</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={() => setConfirmDelete(null)}>
                  Keep
                </Button>
                <Button variant="destructive" onClick={() => void remove(confirmDelete)}>
                  Delete note
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
