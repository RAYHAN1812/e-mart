"use client";

/** Last resort, when even the page frame fails. It can't use the site's styles, so it brings its own. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, font: "16px/1.5 system-ui, sans-serif", color: "#1a1a1a", background: "#fff" }}>
        <title>This page didn&apos;t load</title>
        <main style={{ maxWidth: 480, margin: "20vh auto 0", padding: 16, textAlign: "center" }}>
          <h1 style={{ fontSize: 24 }}>This page didn&apos;t load</h1>
          <p>Something went wrong on our side. Please try again in a moment.</p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              minHeight: 44,
              padding: "0 24px",
              border: 0,
              borderRadius: 999,
              background: "#1a1a1a",
              color: "#fff",
              font: "inherit",
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
