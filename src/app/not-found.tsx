import Link from "next/link";

/** Fallback for addresses outside every section of the site. */
export default function NotFound() {
  return (
    <main className="theme-store grid min-h-dvh place-items-center px-4 text-center">
      <div>
        <p className="font-display text-6xl font-bold text-primary">404</p>
        <h1 className="mt-4 font-display text-2xl font-bold">Page not found</h1>
        <p className="mt-3 text-muted-foreground">The link may be wrong or the page was removed.</p>
        <Link
          href="/"
          className="mt-8 inline-flex h-11 items-center rounded-full bg-primary px-6 font-medium text-primary-foreground"
        >
          Go to homepage
        </Link>
      </div>
    </main>
  );
}
