"use client";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Highlighter,
  Italic,
  List,
  RemoveFormatting,
  Underline,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { countWords, sanitizeRichText } from "@/lib/landing/rich-text";
import { cn } from "@/lib/utils";

const TEXT_COLORS = [
  ["#112018", "black"],
  ["#006B43", "green"],
  ["#DC2626", "red"],
  ["#EA580C", "orange"],
  ["#2563EB", "blue"],
  ["#7C3AED", "purple"],
  ["#FFFFFF", "white"],
] as const;
const HIGHLIGHT_COLORS = [
  ["#FEF08A", "yellow"],
  ["#FED7AA", "orange"],
  ["#BBF7D0", "green"],
  ["#BAE6FD", "blue"],
  ["#FECACA", "red"],
] as const;

/**
 * Lightweight, dependency-free rich text editor for landing page headings/subtitles.
 * Sanitizes output on every change and strips unsafe HTML on paste.
 */
export function RichTextEditor({
  id,
  label,
  value,
  onChange,
  placeholder,
  minHeight = "min-h-20",
  compact = false,
  disabled = false,
}: {
  id: string;
  /** What the field is called; a <label> can't name a text area made of a <div>. */
  label: string;
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: string;
  compact?: boolean;
  disabled?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [focused, setFocused] = useState(false);
  const lastHtml = useRef<string>(value);
  const [words, setWords] = useState(() => countWords(value));

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (value !== lastHtml.current && document.activeElement !== el) {
      el.innerHTML = sanitizeRichText(value);
      lastHtml.current = value;
      setWords(countWords(value));
    }
  }, [value]);

  useEffect(() => {
    const el = ref.current;
    if (el && el.innerHTML !== sanitizeRichText(value)) {
      el.innerHTML = sanitizeRichText(value);
    }
    // Initialize content on mount only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sync = () => {
    const el = ref.current;
    if (!el) return;
    const clean = sanitizeRichText(el.innerHTML);
    lastHtml.current = clean;
    setWords(countWords(clean));
    onChange(clean);
  };

  const exec = (cmd: string, val?: string) => {
    if (disabled) return;
    ref.current?.focus();
    try {
      // Bold, italic and underline must come as <b>, <i> and <u>: as inline styles the clean-up would drop them.
      const asTag = cmd === "bold" || cmd === "italic" || cmd === "underline";
      document.execCommand("styleWithCSS", false, asTag ? "false" : "true");
      document.execCommand(cmd, false, val);
    } catch {
      try {
        document.execCommand(cmd, false, val);
      } catch {}
    }
    sync();
  };

  const onPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const text = e.clipboardData.getData("text/plain");
    if (!text) return;
    try {
      document.execCommand("insertText", false, text);
    } catch {}
    sync();
  };

  /** A toolbar button. Pressing the mouse must not take the selection away; the click works for the keyboard too. */
  const tool = (name: string, cmd: string, look: ReactNode, arg?: string) => (
    <button
      key={name}
      type="button"
      title={name}
      aria-label={name}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => exec(cmd, arg)}
      className={cn(
        "grid place-items-center rounded text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-40",
        arg ? "size-6" : "size-7",
      )}
    >
      {look}
    </button>
  );
  const divider = <span className="mx-1 h-4 w-px bg-border" aria-hidden />;

  return (
    <div
      className={cn(
        "overflow-hidden rounded-md border bg-background transition-shadow",
        focused ? "border-primary ring-2 ring-primary/15" : "border-input",
        disabled && "opacity-60",
      )}
    >
      <div
        role="group"
        aria-label={`${label}: text style`}
        className="flex flex-wrap items-center gap-0.5 border-b bg-secondary/40 px-1.5 py-1"
      >
        {tool("Bold", "bold", <Bold className="size-3.5" />)}
        {tool("Italic", "italic", <Italic className="size-3.5" />)}
        {tool("Underline", "underline", <Underline className="size-3.5" />)}
        {divider}
        {tool("Align left", "justifyLeft", <AlignLeft className="size-3.5" />)}
        {tool("Align center", "justifyCenter", <AlignCenter className="size-3.5" />)}
        {tool("Align right", "justifyRight", <AlignRight className="size-3.5" />)}
        {compact ? null : (
          <>
            {divider}
            {tool("Bullet list", "insertUnorderedList", <List className="size-3.5" />)}
          </>
        )}
        {divider}
        {TEXT_COLORS.map(([hex, name]) =>
          tool(
            `Text color ${name}`,
            "foreColor",
            <span className="size-4 rounded-full border border-black/15" style={{ backgroundColor: hex }} />,
            hex,
          ),
        )}
        {divider}
        <Highlighter className="mr-0.5 size-3 text-muted-foreground" aria-hidden />
        {HIGHLIGHT_COLORS.map(([hex, name]) =>
          tool(
            `Highlight ${name}`,
            "hiliteColor",
            <span className="size-4 rounded border border-black/15" style={{ backgroundColor: hex }} />,
            hex,
          ),
        )}
        {divider}
        {tool("Clear formatting", "removeFormat", <RemoveFormatting className="size-3.5" />)}
      </div>

      <div className="relative">
        {!value && placeholder ? (
          <span
            aria-hidden
            className="pointer-events-none absolute top-2.5 left-3 text-sm text-muted-foreground select-none"
          >
            {placeholder}
          </span>
        ) : null}
        <div
          id={id}
          ref={ref}
          contentEditable={!disabled}
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label={label}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            sync();
          }}
          onInput={sync}
          onPaste={onPaste}
          className={cn(
            "px-3 py-2.5 text-sm leading-relaxed outline-none [&_ol]:list-inside [&_ol]:list-decimal [&_ul]:list-inside [&_ul]:list-disc",
            minHeight,
          )}
        />
      </div>

      <div className="flex items-center justify-between border-t bg-secondary/20 px-2.5 py-1 text-[11px] text-muted-foreground">
        <span>Supports bold, colors, highlights & Bangla</span>
        <span className="tabular-nums">
          {words} {words === 1 ? "word" : "words"}
        </span>
      </div>
    </div>
  );
}
