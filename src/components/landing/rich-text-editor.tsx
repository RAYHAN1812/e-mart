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
import { useEffect, useRef, useState } from "react";
import { countWords, sanitizeRichText } from "@/lib/landing/rich-text";
import { cn } from "@/lib/utils";

const TEXT_COLORS = ["#112018", "#006B43", "#DC2626", "#EA580C", "#2563EB", "#7C3AED", "#FFFFFF"];
const HIGHLIGHT_COLORS = ["#FEF08A", "#FED7AA", "#BBF7D0", "#BAE6FD", "#FECACA"];

/**
 * Lightweight, dependency-free rich text editor for landing page headings/subtitles.
 * Sanitizes output on every change and strips unsafe HTML on paste.
 */
export function RichTextEditor({
  id,
  value,
  onChange,
  placeholder,
  minHeight = "min-h-20",
  compact = false,
  disabled = false,
}: {
  id: string;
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
      document.execCommand("styleWithCSS", false, "true");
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

  const btn =
    "grid size-7 place-items-center rounded text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-40";

  return (
    <div
      className={cn(
        "overflow-hidden rounded-md border bg-background transition-shadow",
        focused ? "border-primary ring-2 ring-primary/15" : "border-input",
        disabled && "opacity-60",
      )}
    >
      <div className="flex flex-wrap items-center gap-0.5 border-b bg-secondary/40 px-1.5 py-1">
        <button
          type="button"
          className={btn}
          title="Bold"
          aria-label="Bold"
          disabled={disabled}
          onMouseDown={(e) => {
            e.preventDefault();
            exec("bold");
          }}
        >
          <Bold className="size-3.5" />
        </button>
        <button
          type="button"
          className={btn}
          title="Italic"
          aria-label="Italic"
          disabled={disabled}
          onMouseDown={(e) => {
            e.preventDefault();
            exec("italic");
          }}
        >
          <Italic className="size-3.5" />
        </button>
        <button
          type="button"
          className={btn}
          title="Underline"
          aria-label="Underline"
          disabled={disabled}
          onMouseDown={(e) => {
            e.preventDefault();
            exec("underline");
          }}
        >
          <Underline className="size-3.5" />
        </button>
        <span className="mx-1 h-4 w-px bg-border" aria-hidden />
        <button
          type="button"
          className={btn}
          title="Align left"
          aria-label="Align left"
          disabled={disabled}
          onMouseDown={(e) => {
            e.preventDefault();
            exec("justifyLeft");
          }}
        >
          <AlignLeft className="size-3.5" />
        </button>
        <button
          type="button"
          className={btn}
          title="Align center"
          aria-label="Align center"
          disabled={disabled}
          onMouseDown={(e) => {
            e.preventDefault();
            exec("justifyCenter");
          }}
        >
          <AlignCenter className="size-3.5" />
        </button>
        <button
          type="button"
          className={btn}
          title="Align right"
          aria-label="Align right"
          disabled={disabled}
          onMouseDown={(e) => {
            e.preventDefault();
            exec("justifyRight");
          }}
        >
          <AlignRight className="size-3.5" />
        </button>
        {!compact ? (
          <>
            <span className="mx-1 h-4 w-px bg-border" aria-hidden />
            <button
              type="button"
              className={btn}
              title="Bullet list"
              aria-label="Bullet list"
              disabled={disabled}
              onMouseDown={(e) => {
                e.preventDefault();
                exec("insertUnorderedList");
              }}
            >
              <List className="size-3.5" />
            </button>
          </>
        ) : null}
        <span className="mx-1 h-4 w-px bg-border" aria-hidden />
        <div className="flex items-center gap-0.5" role="group" aria-label="Text color">
          {TEXT_COLORS.map((hex) => (
            <button
              key={hex}
              type="button"
              title={`Text color ${hex}`}
              aria-label={`Text color ${hex}`}
              disabled={disabled}
              onMouseDown={(e) => {
                e.preventDefault();
                exec("foreColor", hex);
              }}
              className="size-4 rounded-full border border-black/15 transition-transform hover:scale-110"
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>
        <span className="mx-1 h-4 w-px bg-border" aria-hidden />
        <div className="flex items-center gap-0.5" role="group" aria-label="Highlight color">
          <Highlighter className="mr-0.5 size-3 text-muted-foreground" aria-hidden />
          {HIGHLIGHT_COLORS.map((hex) => (
            <button
              key={hex}
              type="button"
              title={`Highlight ${hex}`}
              aria-label={`Highlight ${hex}`}
              disabled={disabled}
              onMouseDown={(e) => {
                e.preventDefault();
                exec("hiliteColor", hex);
              }}
              className="size-4 rounded border border-black/15 transition-transform hover:scale-110"
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>
        <span className="mx-1 h-4 w-px bg-border" aria-hidden />
        <button
          type="button"
          className={btn}
          title="Clear formatting"
          aria-label="Clear formatting"
          disabled={disabled}
          onMouseDown={(e) => {
            e.preventDefault();
            exec("removeFormat");
          }}
        >
          <RemoveFormatting className="size-3.5" />
        </button>
      </div>

      <div className="relative">
        {!value && placeholder ? (
          <span
            aria-hidden
            className="pointer-events-none absolute top-2.5 left-3 text-sm text-muted-foreground/70 select-none"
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
