"use client";

import type { NoteDoc } from "@common/modules/costing";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Placeholder } from "@tiptap/extensions";
import { type Editor, EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  BoldIcon,
  CodeXmlIcon,
  Heading1Icon,
  Heading2Icon,
  Heading3Icon,
  ItalicIcon,
  LinkIcon,
  ListIcon,
  ListOrderedIcon,
  ListTodoIcon,
  type LucideIcon,
  MinusIcon,
  PilcrowIcon,
  QuoteIcon,
  Redo2Icon,
  StrikethroughIcon,
  UnderlineIcon,
  Undo2Icon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const EMPTY_DOC: NoteDoc = { type: "doc", content: [{ type: "paragraph" }] };

const extensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    link: { openOnClick: false, autolink: true, defaultProtocol: "https" },
  }),
  TaskList,
  TaskItem.configure({ nested: true }),
  Placeholder.configure({ placeholder: "Write prices, suppliers, sums… Use the bar above for headings and lists." }),
];

/**
 * A rich-text note (Tiptap): headings, bold, italic, underline, strike, lists, checklists, quotes, code and links.
 * Saved as JSON, never as HTML, so nothing from a note runs as markup. Remount with a `key` to load another note.
 */
export function NoteEditor({
  content,
  onChange,
  label,
}: {
  content: NoteDoc;
  onChange: (doc: NoteDoc) => void;
  label: string;
}) {
  const editor = useEditor({
    extensions,
    content,
    // The page is client-rendered after load, but Next still prerenders: render on the client only.
    immediatelyRender: false,
    editorProps: {
      attributes: { class: "note-content", "aria-label": label, "aria-multiline": "true", role: "textbox" },
    },
    onUpdate: ({ editor: current }) => onChange(current.getJSON() as NoteDoc),
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col rounded-card border border-border bg-surface-product">
      {editor && <Toolbar editor={editor} />}
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}

interface ToolProps {
  label: string;
  Icon: LucideIcon;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

const Tool = ({ label, Icon, active, disabled, onClick }: ToolProps) => (
  <Button
    type="button"
    variant="bare"
    title={label}
    aria-label={label}
    aria-pressed={active}
    disabled={disabled}
    // Keep the text selection: the editor would lose it on mouse down.
    onMouseDown={(e) => e.preventDefault()}
    onClick={onClick}
    className={cn(
      "inline-flex size-9 shrink-0 items-center justify-center rounded-control text-foreground-2 outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-40 motion-reduce:transition-none",
      active && "bg-primary text-primary-foreground hover:bg-primary",
    )}
  >
    <Icon aria-hidden="true" className="size-4.5" />
  </Button>
);

const Divider = () => <span aria-hidden="true" className="mx-1 h-6 w-px shrink-0 bg-border" />;

/** `https://…`, `mailto:…` or a bare domain; anything else (e.g. `javascript:`) is refused by the link extension. */
function setLink(editor: Editor) {
  const previous = (editor.getAttributes("link").href as string | undefined) ?? "";
  const url = window.prompt("Link address (leave empty to remove)", previous);
  if (url === null) return;
  const chain = editor.chain().focus().extendMarkRange("link");
  if (url.trim() === "") chain.unsetLink().run();
  else chain.setLink({ href: url.trim() }).run();
}

function Toolbar({ editor }: { editor: Editor }) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      paragraph: e.isActive("paragraph"),
      h1: e.isActive("heading", { level: 1 }),
      h2: e.isActive("heading", { level: 2 }),
      h3: e.isActive("heading", { level: 3 }),
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      strike: e.isActive("strike"),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      task: e.isActive("taskList"),
      quote: e.isActive("blockquote"),
      code: e.isActive("codeBlock"),
      link: e.isActive("link"),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });
  const run = (fn: (chain: ReturnType<Editor["chain"]>) => ReturnType<Editor["chain"]>) => () =>
    fn(editor.chain().focus()).run();

  return (
    <div
      role="toolbar"
      aria-label="Formatting"
      className="scrollbar-none flex items-center gap-0.5 overflow-x-auto border-b border-border px-2 py-1.5"
    >
      <Tool label="Undo" Icon={Undo2Icon} disabled={!state.canUndo} onClick={run((c) => c.undo())} />
      <Tool label="Redo" Icon={Redo2Icon} disabled={!state.canRedo} onClick={run((c) => c.redo())} />
      <Divider />
      <Tool label="Text" Icon={PilcrowIcon} active={state.paragraph} onClick={run((c) => c.setParagraph())} />
      <Tool
        label="Heading 1"
        Icon={Heading1Icon}
        active={state.h1}
        onClick={run((c) => c.toggleHeading({ level: 1 }))}
      />
      <Tool
        label="Heading 2"
        Icon={Heading2Icon}
        active={state.h2}
        onClick={run((c) => c.toggleHeading({ level: 2 }))}
      />
      <Tool
        label="Heading 3"
        Icon={Heading3Icon}
        active={state.h3}
        onClick={run((c) => c.toggleHeading({ level: 3 }))}
      />
      <Divider />
      <Tool label="Bold" Icon={BoldIcon} active={state.bold} onClick={run((c) => c.toggleBold())} />
      <Tool label="Italic" Icon={ItalicIcon} active={state.italic} onClick={run((c) => c.toggleItalic())} />
      <Tool label="Underline" Icon={UnderlineIcon} active={state.underline} onClick={run((c) => c.toggleUnderline())} />
      <Tool
        label="Strikethrough"
        Icon={StrikethroughIcon}
        active={state.strike}
        onClick={run((c) => c.toggleStrike())}
      />
      <Tool label="Link" Icon={LinkIcon} active={state.link} onClick={() => setLink(editor)} />
      <Divider />
      <Tool label="Bullet list" Icon={ListIcon} active={state.bullet} onClick={run((c) => c.toggleBulletList())} />
      <Tool
        label="Numbered list"
        Icon={ListOrderedIcon}
        active={state.ordered}
        onClick={run((c) => c.toggleOrderedList())}
      />
      <Tool label="Checklist" Icon={ListTodoIcon} active={state.task} onClick={run((c) => c.toggleTaskList())} />
      <Divider />
      <Tool label="Quote" Icon={QuoteIcon} active={state.quote} onClick={run((c) => c.toggleBlockquote())} />
      <Tool label="Code block" Icon={CodeXmlIcon} active={state.code} onClick={run((c) => c.toggleCodeBlock())} />
      <Tool label="Divider line" Icon={MinusIcon} onClick={run((c) => c.setHorizontalRule())} />
    </div>
  );
}
