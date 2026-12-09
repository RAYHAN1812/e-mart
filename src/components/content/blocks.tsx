import type { Block } from "@/lib/content/blocks";

export function Blocks({ blocks }: { blocks: Block[] }) {
  const faqs = blocks.filter((b) => b.type === "faq");
  return (
    <div className="max-w-prose space-y-4 leading-relaxed text-foreground/90">
      {blocks.map((b, i) => {
        switch (b.type) {
          case "heading":
            return (
              <h2 key={i} className="pt-4 font-display text-xl font-medium text-foreground">
                {b.text}
              </h2>
            );
          case "paragraph":
            return (
              <p key={i} className="whitespace-pre-line">
                {b.text}
              </p>
            );
          case "list":
            return (
              <ul key={i} className="list-disc space-y-1.5 pl-5 marker:text-primary">
                {b.items.map((item, j) => (
                  <li key={j}>{item}</li>
                ))}
              </ul>
            );
          case "faq":
            return (
              <details key={i} className="group rounded-lg border px-4 py-3 open:bg-surface">
                <summary className="cursor-pointer font-medium text-foreground marker:text-primary">
                  {b.question}
                </summary>
                <p className="mt-2">{b.answer}</p>
              </details>
            );
        }
      })}
      {faqs.length ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "FAQPage",
              mainEntity: faqs.map((f) => ({
                "@type": "Question",
                name: f.question,
                acceptedAnswer: { "@type": "Answer", text: f.answer },
              })),
            }).replace(/</g, "\\u003c"),
          }}
        />
      ) : null}
    </div>
  );
}
