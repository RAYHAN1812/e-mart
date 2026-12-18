import { Fragment, type CSSProperties, type ReactNode } from "react";
import { parseRichText, type RichNode } from "@/lib/landing/rich-text";

function renderNodes(nodes: RichNode[], keyPrefix: string): ReactNode[] {
  return nodes.map((node, i) => {
    const key = `${keyPrefix}-${i}`;
    if (node.type === "text") return <Fragment key={key}>{node.value}</Fragment>;
    if (node.tag === "br") return <br key={key} />;
    const style: CSSProperties = {
      ...(node.color ? { color: node.color } : {}),
      ...(node.bg ? { backgroundColor: node.bg, padding: "0.05em 0.25em", borderRadius: "0.2em" } : {}),
      ...(node.align ? { textAlign: node.align } : {}),
    };
    const hasStyle = Object.keys(style).length > 0;
    const children = renderNodes(node.children, key);
    switch (node.tag) {
      case "b":
        return (
          <strong key={key} style={hasStyle ? style : undefined} className="font-bold">
            {children}
          </strong>
        );
      case "i":
        return (
          <em key={key} style={hasStyle ? style : undefined} className="italic">
            {children}
          </em>
        );
      case "u":
        return (
          <span key={key} style={hasStyle ? style : undefined} className="underline underline-offset-2">
            {children}
          </span>
        );
      case "mark":
        return (
          <mark
            key={key}
            style={hasStyle ? style : { backgroundColor: "#FEF08A", color: "#1A1A1A" }}
            className="rounded px-1 py-0.5"
          >
            {children}
          </mark>
        );
      case "p":
        return (
          <p key={key} style={hasStyle ? style : undefined} className="mb-1.5 last:mb-0">
            {children}
          </p>
        );
      case "ul":
        return (
          <ul key={key} className="my-1.5 list-inside list-disc space-y-1">
            {children}
          </ul>
        );
      case "ol":
        return (
          <ol key={key} className="my-1.5 list-inside list-decimal space-y-1">
            {children}
          </ol>
        );
      case "li":
        return (
          <li key={key} style={hasStyle ? style : undefined}>
            {children}
          </li>
        );
      case "span":
      default:
        return (
          <span key={key} style={hasStyle ? style : undefined}>
            {children}
          </span>
        );
    }
  });
}

/**
 * Renders sanitized rich text strictly as React elements (never uses `dangerouslySetInnerHTML`).
 * If `html` is empty, renders `fallback` as plain text.
 */
export function RichTextView({
  html,
  fallback,
  className,
}: {
  html?: string | null;
  fallback?: string | null;
  className?: string;
}) {
  const nodes = parseRichText(html);
  if (!nodes.length) {
    if (!fallback) return null;
    return <span className={className}>{fallback}</span>;
  }
  return <span className={className}>{renderNodes(nodes, "rt")}</span>;
}
