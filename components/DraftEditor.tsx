"use client";

import { useState } from "react";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { ListItem } from "@tiptap/extension-list";
import { BetweenHorizontalStart, Bold, Heading, Italic, List, ListOrdered, Redo2, Trash2, Undo2, type LucideIcon } from "lucide-react";
import { toDoc, toMarkdown, type DocNode } from "@/lib/draft-doc";

const HEADING_LEVEL = 2;

// Only what a Markdown draft and its Word file can hold. Anything else a person pastes becomes plain text.
const EXTENSIONS = [
  StarterKit.configure({ strike: false, underline: false, link: false, codeBlock: false, trailingNode: false, listItem: false, heading: { levels: [1, 2, 3, 4, 5, 6] } }),
  // Word files made from a draft have one level of list, so an item holds one paragraph.
  ListItem.extend({ content: "paragraph" }),
  Table,
  TableRow,
  TableHeader.extend({ content: "paragraph+" }),
  TableCell.extend({ content: "paragraph+" }),
];

type Tool = { label: string; Icon: LucideIcon; run: (e: Editor) => void; on?: boolean; off?: boolean };

function Toolbar({ editor }: { editor: Editor }) {
  const at = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      heading: e.isActive("heading"),
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      bullets: e.isActive("bulletList"),
      numbers: e.isActive("orderedList"),
      table: e.isActive("table"),
      undo: e.can().undo(),
      redo: e.can().redo(),
    }),
  });
  const tools: Tool[] = [
    { label: "Undo", Icon: Undo2, run: (e) => e.chain().focus().undo().run(), off: !at.undo },
    { label: "Redo", Icon: Redo2, run: (e) => e.chain().focus().redo().run(), off: !at.redo },
    { label: "Bold", Icon: Bold, run: (e) => e.chain().focus().toggleBold().run(), on: at.bold },
    { label: "Italic", Icon: Italic, run: (e) => e.chain().focus().toggleItalic().run(), on: at.italic },
    ...(at.table
      ? [
          { label: "Add a row", Icon: BetweenHorizontalStart, run: (e: Editor) => e.chain().focus().addRowAfter().run() },
          { label: "Delete this row", Icon: Trash2, run: (e: Editor) => e.chain().focus().deleteRow().run() },
        ]
      : [
          { label: "Heading", Icon: Heading, run: (e: Editor) => e.chain().focus().toggleHeading({ level: HEADING_LEVEL }).run(), on: at.heading },
          { label: "Bulleted list", Icon: List, run: (e: Editor) => e.chain().focus().toggleBulletList().run(), on: at.bullets },
          { label: "Numbered list", Icon: ListOrdered, run: (e: Editor) => e.chain().focus().toggleOrderedList().run(), on: at.numbers },
        ]),
  ];
  return (
    <div className="draft-tools" role="toolbar" aria-label="Edit the document">
      {tools.map(({ label, Icon, run, on, off }) => (
        <button key={label} type="button" className={`icon-btn ${on ? "on" : ""}`} aria-label={label} title={label} aria-pressed={on} disabled={off} onMouseDown={(e) => e.preventDefault()} onClick={() => run(editor)}>
          <Icon size={16} />
        </button>
      ))}
    </div>
  );
}

/** The draft as a page to type on. "onChange" gets the whole draft as Markdown after each edit. */
export function DraftEditor({ markdown, onChange, children }: { markdown: string; onChange: (markdown: string) => void; children: React.ReactNode }) {
  // The editor keeps its own copy after it opens, so a save coming back never moves the cursor.
  const [start] = useState(() => toDoc(markdown));
  const editor = useEditor({
    extensions: EXTENSIONS,
    content: start,
    immediatelyRender: false,
    injectCSS: false,
    editorProps: { attributes: { class: "draft-text prose", role: "textbox", "aria-multiline": "true", "aria-label": "Document text", spellcheck: "true" } },
    onUpdate: ({ editor: e }) => onChange(toMarkdown(e.getJSON() as DocNode)),
  });
  return (
    <>
      <div className="draft-bar">
        {editor && <Toolbar editor={editor} />}
        <span className="spacer" />
        {children}
      </div>
      <EditorContent editor={editor} className="draft-paper" />
    </>
  );
}
